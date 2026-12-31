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

  /** Wall clock, because it is compared with when earlier processes ended. */
  var enabledAt: Long
    get() = preferences.getLong("enabledAt", 0)
    set(value) = preferences.edit().putLong("enabledAt", value).apply()

  /** Why this phone switched the tunnel off by itself, until the server has heard. */
  var rolledBack: String?
    get() = preferences.getString("rolledBack", null)
    set(value) = preferences.edit().putString("rolledBack", value).apply()

  /** Written at once: the process may be about to crash. */
  var unfinishedStarts: Int
    get() = preferences.getInt("unfinishedStarts", 0)
    set(value) {
      preferences.edit().putInt("unfinishedStarts", value).commit()
    }

  fun forgetNode() {
    nodeId = null
    stateDir.deleteRecursively()
  }
}
