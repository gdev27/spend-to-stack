package expo.modules.sharetext

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ShareTextModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ShareText")
    Events("onShare")

    Function("consumeSharedText") {
      val activity = appContext.currentActivity ?: return@Function null
      val text = sharedText(activity.intent) ?: return@Function null
      activity.intent?.removeExtra(Intent.EXTRA_TEXT)
      text
    }

    OnNewIntent { intent ->
      val text = sharedText(intent) ?: return@OnNewIntent
      sendEvent("onShare", mapOf("text" to text))
      intent.removeExtra(Intent.EXTRA_TEXT)
    }
  }

  private fun sharedText(intent: Intent?): String? {
    if (intent?.action != Intent.ACTION_SEND) return null
    val type = intent.type ?: return null
    if (!type.startsWith("text/")) return null
    return intent.getStringExtra(Intent.EXTRA_TEXT)?.takeIf { it.isNotBlank() }
  }
}
