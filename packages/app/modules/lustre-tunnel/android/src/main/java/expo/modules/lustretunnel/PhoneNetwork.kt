package expo.modules.lustretunnel

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import com.lustre.tailnet.Platform
import java.net.NetworkInterface
import java.net.SocketException
import org.json.JSONArray
import org.json.JSONObject

/** Tells the Go side about the phone's network, which it may not read itself. */
class PhoneNetwork(context: Context) : Platform {
  private val connectivity = context.getSystemService(ConnectivityManager::class.java)

  /** True while the Tailscale app is on: a VPN that gave this phone a tailnet address. */
  override fun hasTailscaleApp(): Boolean {
    val network = connectivity.activeNetwork ?: return false
    if (!isVpn(network)) return false
    val addresses = connectivity.getLinkProperties(network)?.linkAddresses ?: return false
    return addresses.any { isTailnetHost(it.address.hostAddress ?: "") }
  }

  override fun defaultInterface(): String {
    val network = underlyingNetwork() ?: return ""
    return connectivity.getLinkProperties(network)?.interfaceName ?: ""
  }

  override fun interfacesJSON(): String {
    val list = JSONArray()
    for (item in NetworkInterface.getNetworkInterfaces()) {
      // The Tailscale app's own interface: a tunnel through a tunnel.
      if (item.name.startsWith("tun")) continue
      val described = try {
        describe(item)
      } catch (_: SocketException) {
        continue // it went away while being read
      }
      list.put(described)
    }
    return list.toString()
  }

  private fun underlyingNetwork(): Network? {
    val active = connectivity.activeNetwork ?: return null
    if (!isVpn(active)) return active
    @Suppress("DEPRECATION")
    val candidates = connectivity.allNetworks.filter { reachesInternet(it) && !isVpn(it) }
    // Mobile data stays listed while the phone is on Wi-Fi, and Android uses the Wi-Fi.
    return candidates.firstOrNull { !isMobile(it) } ?: candidates.firstOrNull()
  }

  private fun isMobile(network: Network): Boolean =
    connectivity.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) ?: false

  private fun isVpn(network: Network): Boolean =
    connectivity.getNetworkCapabilities(network)?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) ?: false

  private fun reachesInternet(network: Network): Boolean =
    connectivity.getNetworkCapabilities(network)?.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) ?: false

  private fun describe(item: NetworkInterface): JSONObject {
    val addresses = JSONArray()
    for (entry in item.interfaceAddresses) {
      val address = entry.address.hostAddress?.substringBefore('%') ?: continue
      addresses.put("$address/${entry.networkPrefixLength}")
    }
    val described = JSONObject()
    described.put("name", item.name)
    described.put("index", item.index)
    described.put("mtu", item.mtu)
    described.put("up", item.isUp)
    described.put("loopback", item.isLoopback)
    described.put("multicast", item.supportsMulticast())
    described.put("addresses", addresses)
    return described
  }
}
