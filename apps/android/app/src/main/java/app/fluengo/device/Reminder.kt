// Lembrete diário local: preferências, cálculo do próximo horário, alarme e notificação.
package app.fluengo.device

import android.Manifest
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import androidx.core.content.ContextCompat
import app.fluengo.MainActivity
import app.fluengo.R
import java.time.ZonedDateTime
import java.util.Locale

private const val PREFS = "fluengo"
private const val KEY_ENABLED = "reminder.enabled"
private const val KEY_HOUR = "reminder.hour"
private const val KEY_MINUTE = "reminder.minute"
private const val KEY_LANGUAGE = "language"
private const val CHANNEL = "daily-reminder"
private const val NOTIFICATION_ID = 6501
private const val REQUEST_ALARM = 6502
private const val REQUEST_OPEN = 6503
private const val ACTION_REMINDER = "app.fluengo.action.REMINDER"

const val DEFAULT_REMINDER_HOUR = 19
const val DEFAULT_REMINDER_MINUTE = 0

data class ReminderSettings(
    val enabled: Boolean = false,
    val hour: Int = DEFAULT_REMINDER_HOUR,
    val minute: Int = DEFAULT_REMINDER_MINUTE,
)

fun formatReminderTime(hour: Int, minute: Int) = "%02d:%02d".format(Locale.ROOT, hour, minute)

/** Próximo horário local estritamente depois de `now`, no fuso de `now`. */
fun nextReminder(now: ZonedDateTime, hour: Int, minute: Int): ZonedDateTime {
    val h = hour.coerceIn(0, 23)
    val m = minute.coerceIn(0, 59)
    val zone = now.zone
    val today = now.toLocalDate().atTime(h, m).atZone(zone)
    return if (today.isAfter(now)) today else now.toLocalDate().plusDays(1).atTime(h, m).atZone(zone)
}

private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

fun loadReminder(context: Context): ReminderSettings = prefs(context).let { p ->
    ReminderSettings(
        enabled = p.getBoolean(KEY_ENABLED, false),
        hour = p.getInt(KEY_HOUR, DEFAULT_REMINDER_HOUR).coerceIn(0, 23),
        minute = p.getInt(KEY_MINUTE, DEFAULT_REMINDER_MINUTE).coerceIn(0, 59),
    )
}

/** Guarda a escolha e deixa o alarme conforme ela. */
fun updateReminder(context: Context, settings: ReminderSettings) {
    val clean = settings.copy(hour = settings.hour.coerceIn(0, 23), minute = settings.minute.coerceIn(0, 59))
    prefs(context).edit()
        .putBoolean(KEY_ENABLED, clean.enabled)
        .putInt(KEY_HOUR, clean.hour)
        .putInt(KEY_MINUTE, clean.minute)
        .apply()
    if (clean.enabled) scheduleReminder(context, clean) else cancelReminder(context)
}

fun scheduleReminder(context: Context, settings: ReminderSettings = loadReminder(context)) {
    val manager = context.getSystemService(AlarmManager::class.java) ?: return
    if (!settings.enabled) {
        manager.cancel(alarmIntent(context))
        return
    }
    val next = nextReminder(ZonedDateTime.now(), settings.hour, settings.minute)
    manager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toInstant().toEpochMilli(), alarmIntent(context))
}

fun cancelReminder(context: Context) {
    context.getSystemService(AlarmManager::class.java)?.cancel(alarmIntent(context))
}

private fun alarmIntent(context: Context): PendingIntent {
    val intent = Intent(context, ReminderReceiver::class.java).setAction(ACTION_REMINDER)
    return PendingIntent.getBroadcast(
        context,
        REQUEST_ALARM,
        intent,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
}

/** Acorda no horário para avisar e remarca; também refaz o alarme após reinício, hora ou atualização. */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val settings = loadReminder(context)
        if (!settings.enabled) {
            cancelReminder(context)
            return
        }
        when (intent.action) {
            ACTION_REMINDER -> {
                showReminder(context)
                scheduleReminder(context, settings)
            }
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_MY_PACKAGE_REPLACED -> scheduleReminder(context, settings)
            else -> Unit
        }
    }
}

/** O texto segue o idioma escolhido no Fluengo, não o do aparelho. */
private fun localized(context: Context): Context {
    val tag = prefs(context).getString(KEY_LANGUAGE, null) ?: return context
    val config = Configuration(context.resources.configuration)
    config.setLocale(Locale.forLanguageTag(tag))
    return context.createConfigurationContext(config)
}

private fun ensureChannel(context: Context, text: Context) {
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    val channel = NotificationChannel(
        CHANNEL,
        text.getString(R.string.reminder_channel),
        NotificationManager.IMPORTANCE_DEFAULT,
    ).apply { description = text.getString(R.string.reminder_channel_description) }
    manager.createNotificationChannel(channel)
}

@SuppressLint("MissingPermission")
private fun showReminder(context: Context) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
        ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
    ) return
    val manager = context.getSystemService(NotificationManager::class.java) ?: return
    if (!manager.areNotificationsEnabled()) return
    val text = localized(context)
    ensureChannel(context, text)
    val open = PendingIntent.getActivity(
        context,
        REQUEST_OPEN,
        Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
        },
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )
    val message = text.getString(R.string.reminder_notification_text)
    val notification = Notification.Builder(context, CHANNEL)
        .setSmallIcon(R.drawable.ic_launcher_foreground)
        .setContentTitle(text.getString(R.string.reminder_notification_title))
        .setContentText(message)
        .setStyle(Notification.BigTextStyle().bigText(message))
        .setCategory(Notification.CATEGORY_REMINDER)
        .setAutoCancel(true)
        .setContentIntent(open)
        .build()
    manager.notify(NOTIFICATION_ID, notification)
}
