package expo.modules.lustrefold

import android.content.ComponentCallbacks
import android.content.Context
import android.content.res.Configuration
import android.os.Handler
import android.os.Looper
import android.view.View
import android.view.ViewGroup
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * When a foldable opens or closes, Android stretches the old layout over the
 * new screen until JS has drawn the right one. This covers the app in its own
 * background color from the moment the fold is known, and fades out once JS
 * calls `uncover`, or after a while if it never does.
 */
class LustreFoldModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private val giveUp = Runnable { fadeOut() }
  private var context: Context? = null
  private var screen: Configuration? = null
  private var cover: View? = null

  // Written on the main thread, read on the JS thread.
  @Volatile private var coverNumber = 0

  private val callbacks = object : ComponentCallbacks {
    override fun onConfigurationChanged(next: Configuration) {
      val before = screen
      screen = Configuration(next)
      if (before != null && isFold(before, next)) cover()
    }

    override fun onLowMemory() = Unit
  }

  override fun definition() = ModuleDefinition {
    Name("LustreFold")

    OnCreate {
      val application = appContext.reactContext?.applicationContext ?: return@OnCreate
      context = application
      screen = Configuration(application.resources.configuration)
      application.registerComponentCallbacks(callbacks)
    }

    OnDestroy {
      context?.unregisterComponentCallbacks(callbacks)
      main.post { clear() }
    }

    Function("currentCover") { coverNumber }

    Function("uncover") { number: Int ->
      main.post { if (number == coverNumber) fadeOut() }
      Unit
    }
  }

  // Turning a tablet keeps its smallest width, and the system animates that itself.
  private fun isFold(before: Configuration, next: Configuration): Boolean {
    if (before.smallestScreenWidthDp == next.smallestScreenWidthDp) return false
    return before.screenWidthDp != next.screenWidthDp || before.densityDpi != next.densityDpi
  }

  private fun cover() {
    val activity = appContext.currentActivity ?: return
    val content = activity.findViewById<ViewGroup>(android.R.id.content) ?: return
    clear()
    val view = View(activity)
    view.setBackgroundColor(CANVAS)
    // Takes the taps meant for a layout nobody can see.
    view.isClickable = true
    view.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO
    content.addView(view, ViewGroup.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    cover = view
    coverNumber += 1
    main.postDelayed(giveUp, GIVE_UP_MS)
  }

  private fun fadeOut() {
    val view = cover ?: return
    main.removeCallbacks(giveUp)
    view.animate().alpha(0f).setDuration(FADE_MS).withEndAction { if (cover === view) clear() }
  }

  private fun clear() {
    main.removeCallbacks(giveUp)
    val view = cover ?: return
    cover = null
    view.animate().cancel()
    (view.parent as? ViewGroup)?.removeView(view)
  }

  private companion object {
    /** `color.canvas` in src/theme/tokens.ts. */
    const val CANVAS = 0xFFF4F4F6.toInt()
    const val FADE_MS = 160L
    const val GIVE_UP_MS = 2000L
  }
}
