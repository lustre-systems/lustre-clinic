package expo.modules.lustretunnel

import android.content.Context
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.os.SystemClock
import android.util.Log
import com.lustre.tailnet.Node
import com.lustre.tailnet.Tailnet
import java.io.IOException
import java.net.Authenticator
import java.net.HttpURLConnection
import java.net.InetSocketAddress
import java.net.PasswordAuthentication
import java.net.Proxy
import java.net.ProxySelector
import java.net.SocketAddress
import java.net.URL
import java.util.concurrent.atomic.AtomicInteger
import kotlin.concurrent.thread

/** The one tailnet node of this process, shared by the app and the alarm. */
object Tunnel {
  private const val TAG = "LustreTunnel"
  private const val JOIN_TIMEOUT_MS = 30_000L
  private const val UP_TIMEOUT_MS = 10_000L
  // How long the Tailscale app goes first after the tunnel failed. Outlasts the
  // minute between two checks in src/tunnel/watch.ts.
  private const val DISTRUST_MS = 90_000L

  private lateinit var app: Context
  private lateinit var store: TunnelStore
  private lateinit var phone: PhoneNetwork
  private lateinit var guard: CrashGuard

  private var node: Node? = null
  private var watching = false
  @Volatile private var resting = false
  @Volatile private var failedAt: Long? = null
  private val fallbacks = AtomicInteger()

  val joined get() = store.nodeId != null
  val enabled get() = store.enabled
  val nodeId get() = store.nodeId
  val rolledBack get() = store.rolledBack

  fun install(context: Context) {
    app = context
    store = TunnelStore(context)
    phone = PhoneNetwork(context)
    guard = CrashGuard(context, store)
    if (guard.keepsCrashing()) rollBack("crashed")
    ProxySelector.setDefault(TunnelRoute(ProxySelector.getDefault()))
    Authenticator.setDefault(TunnelPassword())
    startInBackground()
  }

  fun hasTailscaleApp(): Boolean = phone.hasTailscaleApp()

  /** True while requests really go through it, not only while it is switched on. */
  fun carriesTraffic(): Boolean = inUse() && runningNode()?.isUp == true && !isDistrusted()

  fun setEnabled(on: Boolean) {
    store.enabled = on
    if (on) {
      store.enabledAt = System.currentTimeMillis()
      store.rolledBack = null
    }
    if (on) startInBackground() else stop()
  }

  /** Switched off by the phone itself. It stays off until the operator switches it on again. */
  fun rollBack(reason: String) {
    Log.w(TAG, "rolled back: $reason")
    store.rolledBack = reason
    store.unfinishedStarts = 0
    setEnabled(false)
  }

  fun rollbackHeard() {
    store.rolledBack = null
  }

  /** Returns the node's ID. Throws if the key is refused, and leaves nothing behind then. */
  fun join(key: String, hostname: String, controlUrl: String): String {
    leave()
    store.hostname = hostname
    store.controlUrl = controlUrl
    try {
      val joining = start(key)
      joining.waitUntilUp(JOIN_TIMEOUT_MS)
      val id = joining.nodeID()
      store.nodeId = id
      return id
    } catch (error: Exception) {
      leave()
      throw error
    }
  }

  @Synchronized
  fun leave() {
    stop()
    store.forgetNode()
  }

  /** Whether the server answers through the tunnel, whatever the switch says. */
  fun reaches(url: String, timeoutMs: Int): Boolean {
    val running = start()
    try {
      running.waitUntilUp(UP_TIMEOUT_MS)
      val proxy = proxyOf(running)
      // The first connection of a new tunnel can outlast the short limit that
      // lets the Tailscale app take over, and it is what opens the way.
      return answers(url, proxy, timeoutMs) || answers(url, proxy, timeoutMs)
    } catch (error: Exception) {
      Log.w(TAG, "check failed: ${error.message}")
      return false
    } finally {
      if (!inUse()) stop()
    }
  }

  /** Whether the server answers through the Tailscale app. */
  fun reachesDirectly(url: String, timeoutMs: Int): Boolean =
    phone.hasTailscaleApp() && answers(url, Proxy.NO_PROXY, timeoutMs)

  /** Lets the Tailscale app go first for a while. */
  fun stepAside() {
    failedAt = SystemClock.elapsedRealtime()
  }

  /** Requests the tunnel failed and the Tailscale app took over, since the last call. */
  fun takeFallbacks(): Int = fallbacks.getAndSet(0)

  /** Off without forgetting it is on: the clinic is closed and nobody is looking. */
  fun rest() {
    resting = true
    stop()
  }

  fun wake() {
    if (!resting) return
    resting = false
    startInBackground()
  }

  /** For the alarm: gives a tunnel that is still starting time to be ready, then runs [work]. */
  fun <T> whileUp(timeoutMs: Long, work: () -> T): T {
    val wasResting = resting
    resting = false
    try {
      if (inUse() && !phone.hasTailscaleApp()) waitQuietly(timeoutMs)
      return work()
    } finally {
      if (wasResting) rest()
    }
  }

  /** Null when the tunnel has no say, so the phone's own settings apply. */
  fun waysToServer(): List<Proxy>? {
    if (!inUse()) return null
    val running = try {
      start()
    } catch (error: Exception) {
      Log.w(TAG, "could not start: ${error.message}")
      return null
    }
    val tunnel = proxyOf(running)
    // Without the Tailscale app these addresses lead to strangers on the
    // carrier's network, and requests are plain HTTP: never send them there.
    if (!phone.hasTailscaleApp()) return listOf(tunnel)
    if (!running.isUp || isDistrusted()) return listOf(Proxy.NO_PROXY, tunnel)
    return listOf(tunnel, Proxy.NO_PROXY)
  }

  fun isProxy(address: SocketAddress): Boolean {
    val running = runningNode() ?: return false
    return (address as? InetSocketAddress)?.port == running.proxyPort().toInt()
  }

  fun noteFailure() {
    stepAside()
    if (phone.hasTailscaleApp()) fallbacks.incrementAndGet()
  }

  fun passwordFor(port: Int): PasswordAuthentication? {
    val running = runningNode() ?: return null
    if (port != running.proxyPort().toInt()) return null
    return PasswordAuthentication(running.proxyUser(), running.proxyPassword().toCharArray())
  }

  private fun inUse(): Boolean = store.enabled && joined && !resting

  private fun isDistrusted(): Boolean {
    val at = failedAt ?: return false
    return SystemClock.elapsedRealtime() - at < DISTRUST_MS
  }

  private fun startInBackground() {
    if (!inUse()) return
    guard.starting()
    thread(name = "tunnel-start") {
      waitQuietly(UP_TIMEOUT_MS)
      guard.started()
    }
  }

  private fun waitQuietly(timeoutMs: Long) {
    try {
      start().waitUntilUp(timeoutMs)
    } catch (error: Exception) {
      Log.w(TAG, "not up yet: ${error.message}")
    }
  }

  @Synchronized
  private fun runningNode(): Node? = node

  @Synchronized
  private fun start(key: String = ""): Node {
    node?.let { return it }

    val config = Tailnet.newConfig()
    config.stateDir = store.stateDir.path
    config.hostname = store.hostname
    config.controlURL = store.controlUrl
    config.authKey = key

    val started = Tailnet.start(config, phone)
    node = started
    failedAt = null
    watchNetwork()
    return started
  }

  @Synchronized
  private fun stop() {
    node?.stop()
    node = null
  }

  private fun proxyOf(running: Node): Proxy {
    val address = InetSocketAddress("127.0.0.1", running.proxyPort().toInt())
    return Proxy(Proxy.Type.SOCKS, address)
  }

  private fun answers(url: String, proxy: Proxy, timeoutMs: Int): Boolean {
    val connection = URL(url).openConnection(proxy) as HttpURLConnection
    connection.connectTimeout = timeoutMs
    connection.readTimeout = timeoutMs
    // A kept connection would answer for a tunnel that takes no new ones.
    connection.setRequestProperty("Connection", "close")
    try {
      return connection.responseCode == HttpURLConnection.HTTP_OK
    } catch (error: IOException) {
      Log.w(TAG, "no answer: ${error.message}")
      return false
    } finally {
      connection.disconnect()
    }
  }

  private fun watchNetwork() {
    if (watching) return
    watching = true
    val callback = object : ConnectivityManager.NetworkCallback() {
      override fun onLinkPropertiesChanged(network: Network, link: LinkProperties) = networkChanged()

      override fun onLost(network: Network) = networkChanged()
    }
    app.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(callback)
  }

  private fun networkChanged() {
    failedAt = null
    runningNode()?.networkChanged()
  }
}
