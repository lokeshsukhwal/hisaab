package expo.modules.paymentnotifications

import android.content.ComponentName
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

class PaymentNotificationsModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PaymentNotifications")

    Events("onPayment")

    OnCreate { instance = this@PaymentNotificationsModule }
    OnDestroy { if (instance === this@PaymentNotificationsModule) instance = null }

    /** Has the user switched on "Notification access" for Hisaab? */
    Function("isEnabled") {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners") ?: ""
      val me = ComponentName(context, HisaabNotificationListener::class.java).flattenToString()
      enabled.split(":").any { it == me }
    }

    /** Opens the system screen where the user grants notification access. */
    Function("openSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    /** Returns every payment notification captured since the last call, and clears the queue. */
    AsyncFunction("drain") {
      NotificationStore.drain(context)
    }
  }

  companion object {
    @Volatile
    private var instance: PaymentNotificationsModule? = null

    fun emit(item: JSONObject) {
      val m = instance ?: return
      runCatching {
        m.sendEvent(
          "onPayment",
          mapOf(
            "pkg" to item.optString("pkg"),
            "title" to item.optString("title"),
            "text" to item.optString("text"),
            "postedAt" to item.optDouble("postedAt")
          )
        )
      }
    }
  }
}
