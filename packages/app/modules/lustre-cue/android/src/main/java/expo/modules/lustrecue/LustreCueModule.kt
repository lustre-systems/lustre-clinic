package expo.modules.lustrecue

import android.media.AudioAttributes
import android.media.SoundPool
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The short sounds that confirm an action. They play as interface sounds, so a
 * phone on silent or vibrate stays quiet and music is not interrupted.
 */
class LustreCueModule : Module() {
  private var pool: SoundPool? = null
  private var sounds: Map<String, Int> = emptyMap()

  override fun definition() = ModuleDefinition {
    Name("LustreCue")

    OnCreate {
      val context = appContext.reactContext ?: return@OnCreate
      val attributes = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build()
      val created = SoundPool.Builder().setMaxStreams(2).setAudioAttributes(attributes).build()
      sounds = mapOf(
        "done" to created.load(context, R.raw.lustre_cue_done, 1),
        "settled" to created.load(context, R.raw.lustre_cue_settled, 1),
        "problem" to created.load(context, R.raw.lustre_cue_problem, 1),
      )
      pool = created
    }

    OnDestroy {
      pool?.release()
      pool = null
    }

    Function("play") { cue: String ->
      val sound = sounds[cue]
      if (sound != null) pool?.play(sound, 1f, 1f, 1, 0, 1f)
      Unit
    }
  }
}
