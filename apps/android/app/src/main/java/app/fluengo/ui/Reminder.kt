// Lembrete diário: ligar, escolher o horário e pedir a permissão na hora certa.
package app.fluengo.ui

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.device.ReminderSettings
import app.fluengo.device.formatReminderTime
import app.fluengo.device.loadReminder
import app.fluengo.device.scheduleReminder
import app.fluengo.device.updateReminder

data class ReminderUi(val settings: ReminderSettings = ReminderSettings(), val denied: Boolean = false)

class ReminderActions(
    val back: () -> Unit,
    val setEnabled: (Boolean) -> Unit,
    val setHour: (Int) -> Unit,
    val setMinute: (Int) -> Unit,
    val openSettings: () -> Unit,
)

internal val reminderMenu = listOf(MenuEntry(R.string.reminder_title, R.string.reminder_menu, "reminder"))

@Composable
fun ReminderScreen(ui: ReminderUi, actions: ReminderActions) {
    val settings = ui.settings
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.reminder_title))
        Speech(R.drawable.flui_acenando) { Text(stringResource(R.string.reminder_intro)) }
        Text(
            stringResource(if (settings.enabled) R.string.reminder_state_on else R.string.reminder_state_off),
            style = MaterialTheme.typography.titleMedium,
        )
        Text(
            stringResource(R.string.reminder_time),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Text(
            formatReminderTime(settings.hour, settings.minute),
            Modifier.fillMaxWidth().testTag("reminder-time"),
            style = MaterialTheme.typography.headlineLarge,
            textAlign = TextAlign.Center,
        )
        Stepper(
            label = stringResource(R.string.reminder_hour),
            value = settings.hour.toString().padStart(2, '0'),
            lessText = "− 1 h",
            moreText = "+ 1 h",
            onLess = { actions.setHour((settings.hour + 23) % 24) },
            onMore = { actions.setHour((settings.hour + 1) % 24) },
        )
        Stepper(
            label = stringResource(R.string.reminder_minute),
            value = settings.minute.toString().padStart(2, '0'),
            lessText = "− 5 min",
            moreText = "+ 5 min",
            onLess = { actions.setMinute((settings.minute + 55) % 60) },
            onMore = { actions.setMinute((settings.minute + 5) % 60) },
        )
        PrimaryButton(
            stringResource(if (settings.enabled) R.string.reminder_disable else R.string.reminder_enable),
            { actions.setEnabled(!settings.enabled) },
            modifier = Modifier.testTag("reminder-toggle"),
        )
        if (ui.denied) {
            Status(stringResource(R.string.reminder_denied))
            LinkButton(stringResource(R.string.reminder_settings), actions.openSettings, Modifier.fillMaxWidth())
        }
        if (settings.enabled) {
            Status(stringResource(R.string.reminder_on_note, formatReminderTime(settings.hour, settings.minute)))
        }
    }
}

@Composable
private fun Stepper(
    label: String,
    value: String,
    lessText: String,
    moreText: String,
    onLess: () -> Unit,
    onMore: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(label, style = MaterialTheme.typography.titleMedium)
            Text(value, style = MaterialTheme.typography.titleLarge)
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = onLess,
                modifier = Modifier.weight(1f).heightIn(min = 48.dp),
            ) { Text(lessText, textAlign = TextAlign.Center) }
            OutlinedButton(
                onClick = onMore,
                modifier = Modifier.weight(1f).heightIn(min = 48.dp),
            ) { Text(moreText, textAlign = TextAlign.Center) }
        }
    }
}

@Composable
internal fun ReminderFlow(back: () -> Unit) {
    val context = LocalContext.current
    var settings by remember { mutableStateOf(loadReminder(context)) }
    var denied by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) {
        if (settings.enabled) scheduleReminder(context, settings)
    }
    fun save(next: ReminderSettings) {
        settings = next.copy(hour = next.hour.coerceIn(0, 23), minute = next.minute.coerceIn(0, 59))
        updateReminder(context, settings)
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            denied = false
            save(settings.copy(enabled = true))
        } else {
            denied = true
        }
    }
    val actions = ReminderActions(
        back = back,
        setEnabled = { enabled ->
            if (!enabled) {
                denied = false
                save(settings.copy(enabled = false))
            } else {
                val ask = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) !=
                    PackageManager.PERMISSION_GRANTED
                if (ask) permission.launch(Manifest.permission.POST_NOTIFICATIONS)
                else {
                    denied = false
                    save(settings.copy(enabled = true))
                }
            }
        },
        setHour = { hour -> save(settings.copy(hour = hour)) },
        setMinute = { minute -> save(settings.copy(minute = minute)) },
        openSettings = {
            context.startActivity(
                Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
            )
        },
    )
    ReminderScreen(ReminderUi(settings, denied), actions)
}

internal fun NavGraphBuilder.reminderRoutes(screens: Screens) {
    composable("reminder") { ReminderFlow(screens.back) }
}
