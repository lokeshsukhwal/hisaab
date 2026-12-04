package expo.modules.paymentnotifications

import android.app.Notification
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Runs in the background (Android keeps it alive once the user grants "Notification access").
 * Only notifications from known UPI / bank apps that mention a rupee amount are kept;
 * everything else (chats, email, etc.) is ignored and never stored.
 */
class HisaabNotificationListener : NotificationListenerService() {

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    sbn ?: return
    val pkg = sbn.packageName ?: return
    if (!PAYMENT_PACKAGES.contains(pkg)) return
    val extras = sbn.notification?.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
      ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
    if (!AMOUNT.containsMatchIn("$title $text")) return

    val item = JSONObject()
      .put("pkg", pkg)
      .put("title", title)
      .put("text", text)
      .put("postedAt", sbn.postTime.toDouble())
    NotificationStore.add(applicationContext, item)
    PaymentNotificationsModule.emit(item)
  }

  companion object {
    private val AMOUNT = Regex("(₹|Rs\\.?|INR)\\s*[0-9]", RegexOption.IGNORE_CASE)
    val PAYMENT_PACKAGES = setOf(
      "com.google.android.apps.nbu.paisa.user", // Google Pay
      "com.phonepe.app",
      "net.one97.paytm",
      "in.org.npci.upiapp", // BHIM
      "com.dreamplug.androidapp", // CRED
      "in.amazon.mShop.android.shopping",
      "com.mobikwik_new",
      "com.freecharge.android",
      "money.super.payments",
      "com.navi.android",
      "com.snapwork.hdfc",
      "com.csam.icici.bank.imobile",
      "com.sbi.lotusintouch",
      "com.sbi.upi",
      "com.axis.mobile",
      "com.msf.kbank.mobile",
      "com.idfcfirstbank.optimus",
      "com.fss.pnbpsp",
      "com.bankofbaroda.mconnect",
      "money.jupiter",
      "com.fi.money"
    )
  }
}

/** Small persistent queue so nothing is lost while the app is closed. */
object NotificationStore {
  private const val PREFS = "hisaab_payment_notifications"
  private const val KEY = "queue"
  private const val MAX = 500

  @Synchronized
  fun add(ctx: Context, item: JSONObject) {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val arr = JSONArray(prefs.getString(KEY, "[]"))
    arr.put(item)
    val trimmed = JSONArray()
    val start = maxOf(0, arr.length() - MAX)
    for (i in start until arr.length()) trimmed.put(arr.get(i))
    prefs.edit().putString(KEY, trimmed.toString()).apply()
  }

  @Synchronized
  fun drain(ctx: Context): List<Map<String, Any?>> {
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val arr = JSONArray(prefs.getString(KEY, "[]"))
    prefs.edit().putString(KEY, "[]").apply()
    val out = mutableListOf<Map<String, Any?>>()
    for (i in 0 until arr.length()) {
      val o = arr.getJSONObject(i)
      out.add(
        mapOf(
          "pkg" to o.optString("pkg"),
          "title" to o.optString("title"),
          "text" to o.optString("text"),
          "postedAt" to o.optDouble("postedAt")
        )
      )
    }
    return out
  }
}
