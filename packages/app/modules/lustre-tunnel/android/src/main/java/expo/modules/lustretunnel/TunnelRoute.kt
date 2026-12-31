package expo.modules.lustretunnel

import java.io.IOException
import java.net.Authenticator
import java.net.PasswordAuthentication
import java.net.Proxy
import java.net.ProxySelector
import java.net.SocketAddress
import java.net.URI

/**
 * Sends every request for the clinic server through the tunnel: the API, `/ws`,
 * the updater, crash reports and the alarm's check all ask Java which way to go.
 * That is why no code above this one knows the tunnel exists.
 */
class TunnelRoute(private val system: ProxySelector?) : ProxySelector() {
  override fun select(uri: URI): List<Proxy> {
    val others = system?.select(uri) ?: listOf(Proxy.NO_PROXY)
    val host = uri.host ?: return others
    if (!isTailnetHost(host)) return others
    return Tunnel.waysToServer() ?: others
  }

  override fun connectFailed(uri: URI, address: SocketAddress, error: IOException) {
    if (Tunnel.isProxy(address)) Tunnel.noteFailure() else system?.connectFailed(uri, address, error)
  }
}

/** Java asks this one for the password of a SOCKS proxy; there is no per-connection way to give it. */
class TunnelPassword : Authenticator() {
  override fun getPasswordAuthentication(): PasswordAuthentication? =
    if (requestingProtocol.startsWith("SOCKS")) Tunnel.passwordFor(requestingPort) else null
}

/** The same rule as `isTailnetAddress` in src/api/variant.ts. */
fun isTailnetHost(host: String): Boolean {
  val name = host.removeSurrounding("[", "]").removeSuffix(".").lowercase()
  if (name.endsWith(".ts.net") || name.startsWith("fd7a:115c:a1e0:")) return true
  val octets = name.split(".").map { it.toIntOrNull() ?: return false }
  return octets.size == 4 && octets[0] == 100 && octets[1] in 64..127
}
