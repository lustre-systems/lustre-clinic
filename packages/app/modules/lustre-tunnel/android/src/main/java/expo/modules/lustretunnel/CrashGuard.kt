package expo.modules.lustretunnel

import android.app.ActivityManager
import android.app.ApplicationExitInfo
import android.content.Context
import android.os.Build
import androidx.annotation.RequiresApi

/**
 * Notices an app that keeps crashing with the tunnel on. The Go code runs inside
 * the app, so its crash is the app's, and nothing above would live to turn it off.
 */
class CrashGuard(private val context: Context, private val store: TunnelStore) {
  /** Asked once per process, before the tunnel starts. */
  fun keepsCrashing(): Boolean {
    if (!store.enabled) return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) return recentCrashes() >= MAX_CRASHES
    return store.unfinishedStarts >= MAX_UNFINISHED_STARTS
  }

  // Android 10 and older do not say why a process ended. A start that never
  // got to its end is the nearest thing.
  fun starting() {
    store.unfinishedStarts += 1
  }

  fun started() {
    store.unfinishedStarts = 0
  }

  @RequiresApi(Build.VERSION_CODES.R)
  private fun recentCrashes(): Int {
    val manager = context.getSystemService(ActivityManager::class.java)
    val since = maxOf(store.enabledAt, System.currentTimeMillis() - WINDOW_MS)
    val exits = manager.getHistoricalProcessExitReasons(context.packageName, 0, MAX_EXITS_READ)
    return exits.count { it.timestamp > since && isCrash(it.reason) }
  }

  @RequiresApi(Build.VERSION_CODES.R)
  private fun isCrash(reason: Int): Boolean =
    reason == ApplicationExitInfo.REASON_CRASH || reason == ApplicationExitInfo.REASON_CRASH_NATIVE

  private companion object {
    const val WINDOW_MS = 10 * 60_000L
    const val MAX_CRASHES = 2
    const val MAX_UNFINISHED_STARTS = 3
    const val MAX_EXITS_READ = 10
  }
}
