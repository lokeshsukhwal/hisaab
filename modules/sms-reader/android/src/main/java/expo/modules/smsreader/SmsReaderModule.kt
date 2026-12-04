package expo.modules.smsreader

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.provider.Telephony
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Tiny, read-only SMS bridge for Hisaab.
 *  - readInbox(sinceMs, maxCount): messages from the phone inbox, newest first
 *  - "onSms" event: fires for every new SMS while the app is running
 * The app never sends, deletes or uploads messages.
 */
class SmsReaderModule : Module() {
  private var receiver: BroadcastReceiver? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SmsReader")

    Events("onSms")

    AsyncFunction("readInbox") { sinceMs: Double, maxCount: Int ->
      val out = mutableListOf<Map<String, Any?>>()
      val projection = arrayOf(
        Telephony.Sms.ADDRESS,
        Telephony.Sms.BODY,
        Telephony.Sms.DATE
      )
      context.contentResolver.query(
        Telephony.Sms.Inbox.CONTENT_URI,
        projection,
        "${Telephony.Sms.DATE} > ?",
        arrayOf(sinceMs.toLong().toString()),
        "${Telephony.Sms.DATE} DESC"
      )?.use { c ->
        val iAddr = c.getColumnIndexOrThrow(Telephony.Sms.ADDRESS)
        val iBody = c.getColumnIndexOrThrow(Telephony.Sms.BODY)
        val iDate = c.getColumnIndexOrThrow(Telephony.Sms.DATE)
        while (c.moveToNext() && out.size < maxCount) {
          out.add(
            mapOf(
              "sender" to c.getString(iAddr),
              "body" to c.getString(iBody),
              "receivedAt" to c.getLong(iDate).toDouble()
            )
          )
        }
      }
      out
    }

    OnStartObserving("onSms") {
      if (receiver != null) return@OnStartObserving
      val r = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
          if (intent?.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
          val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
          if (parts.isEmpty()) return
          // long SMS arrive in several parts — join them back into one message
          val body = parts.joinToString("") { it.messageBody ?: "" }
          sendEvent(
            "onSms",
            mapOf(
              "sender" to parts[0].originatingAddress,
              "body" to body,
              "receivedAt" to parts[0].timestampMillis.toDouble()
            )
          )
        }
      }
      val filter = IntentFilter(Telephony.Sms.Intents.SMS_RECEIVED_ACTION)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        // SMS_RECEIVED is a protected system broadcast, so EXPORTED is required to receive it
        context.registerReceiver(r, filter, Context.RECEIVER_EXPORTED)
      } else {
        context.registerReceiver(r, filter)
      }
      receiver = r
    }

    OnStopObserving("onSms") {
      receiver?.let { runCatching { context.unregisterReceiver(it) } }
      receiver = null
    }
  }
}
