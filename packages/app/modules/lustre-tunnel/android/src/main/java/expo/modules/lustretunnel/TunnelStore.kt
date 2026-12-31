package expo.modules.lustretunnel

import android.content.Context
import java.io.File

/** What this phone remembers about the tunnel. The join key is never stored. */
class TunnelStore(context: Context) {
  private val preferences = context.getSharedPreferences("lustre_tunnel", Context.MODE_PRIVATE)

  /** Out of backups: a copy of these keys on a second phone would be this phone. */
  val stateDir = File(context.noBackupFilesDir, "tailnet")

  var nodeId: String?
    get() = preferences.getString("nodeId", null)
    set(value) = preferences.edit().putString("nodeId", value).apply()

  var hostname: String
    get() = preferences.getString("hostname", null) ?: "lustre-phone"
    set(value) = preferences.edit().putString("hostname", value).apply()

  /** Empty for Tailscale's own. */
  var controlUrl: String
    get() = preferences.getString("controlUrl", null) ?: ""
    set(value) = preferences.edit().putString("controlUrl", value).apply()

  var enabled: Boolean
    get() = preferences.getBoolean("enabled", false)
    set(value) = preferences.edit().putBoolean("enabled", value).apply()

  fun forgetNode() {
    nodeId = null
    stateDir.deleteRecursively()
  }
}
