// Meta semanal, senha, dados e aparelhos da conta.
package app.fluengo.ui

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.AccountDevice
import app.fluengo.data.ApiException
import app.fluengo.data.Fluengo
import app.fluengo.data.ProgressResponse
import app.fluengo.data.ProgressSummary
import app.fluengo.data.exportFileName
import app.fluengo.data.formatDateTime
import app.fluengo.data.marketing
import app.fluengo.data.progressSummary
import app.fluengo.data.setMarketing
import app.fluengo.data.setWeeklyGoal
import java.time.LocalDate
import java.time.ZoneId
import kotlinx.coroutines.launch

internal val profileMenu = listOf(
    MenuEntry(R.string.profile_title, R.string.menu_profile, "profile"),
)

internal fun NavGraphBuilder.profileRoutes(screens: Screens) {
    composable("profile") { ProfileRoute(screens) }
    composable("profile/password") { ChangePasswordRoute(screens) }
    composable("profile/devices") { DevicesRoute(screens) }
    composable("profile/export") { ExportRoute(screens) }
    composable("profile/delete") { DeleteRoute(screens) }
}

@Composable
private fun SignedIn(screens: Screens, content: @Composable () -> Unit) {
    val app = screens.app
    if (app.signedIn) {
        content()
    } else {
        val text = stringResource(if (app.userId == null) R.string.profile_need_account else R.string.expired_text)
        AccountGate(text, stringResource(R.string.profile_gate_button), { screens.open("account") }, screens.back)
    }
}

@Composable
private fun courseLabel(course: String): String = when (course) {
    "en" -> stringResource(R.string.profile_course_en)
    "en-it" -> stringResource(R.string.language_en)
    "en-es" -> stringResource(R.string.profile_course_en_es)
    "es-CO", "es-en", "es-it" -> stringResource(R.string.profile_course_es_co)
    "pt-BR", "pt-en", "pt-it" -> stringResource(R.string.profile_course_pt_br)
    "it", "it-es", "it-en" -> stringResource(R.string.profile_course_it)
    else -> course
}

class ProfileActions(
    val back: () -> Unit,
    val saveGoal: (course: String, days: Int) -> Unit,
    val password: () -> Unit,
    val devices: () -> Unit,
    val export: () -> Unit,
    val delete: () -> Unit,
    val logoutAll: () -> Unit,
)

@Composable
private fun CourseGoal(
    progress: ProgressResponse,
    chosen: Int,
    busy: Boolean,
    onChoose: (Int) -> Unit,
    onSave: () -> Unit,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = scheme.surface,
        shadowElevation = 1.dp,
        modifier = Modifier.fillMaxWidth().testTag("goal-${progress.course}"),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(courseLabel(progress.course), style = MaterialTheme.typography.titleMedium)
            Text(
                if (progress.daysThisWeek >= progress.weeklyGoal) {
                    stringResource(R.string.profile_goal_reached, progress.daysThisWeek)
                } else {
                    stringResource(R.string.profile_goal_progress, progress.daysThisWeek, progress.weeklyGoal)
                },
                color = scheme.onSurfaceVariant,
            )
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                for (day in 1..7) {
                    val active = day == chosen
                    Surface(
                        onClick = { onChoose(day) },
                        enabled = !busy,
                        shape = RoundedCornerShape(10.dp),
                        color = if (active) scheme.primary else scheme.surfaceVariant,
                        contentColor = if (active) scheme.onPrimary else scheme.onSurfaceVariant,
                        modifier = Modifier
                            .weight(1f)
                            .heightIn(min = 48.dp)
                            .testTag("goal-${progress.course}-$day")
                            .semantics {
                                selected = active
                                role = Role.RadioButton
                            },
                    ) {
                        Box(
                            Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(horizontal = 2.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(day.toString(), style = MaterialTheme.typography.labelLarge)
                        }
                    }
                }
            }
            PrimaryButton(
                stringResource(R.string.profile_goal_save),
                onSave,
                modifier = Modifier.testTag("goal-save-${progress.course}"),
                enabled = !busy && chosen != progress.weeklyGoal,
            )
        }
    }
}

@Composable
fun ProfileScreen(
    summary: ProgressSummary,
    busy: Boolean,
    notice: String?,
    error: String?,
    actions: ProfileActions,
    marketing: @Composable () -> Unit = {},
) {
    val scheme = MaterialTheme.colorScheme
    val courses = summary.courses
    // Só o que a pessoa mudou: salvar um curso não mexe na escolha dos outros, nem abrir outra tela.
    var drafts by rememberSaveable { mutableStateOf<Map<String, Int>>(HashMap()) }
    LaunchedEffect(courses) {
        val saved = courses.associate { it.course to it.weeklyGoal }
        drafts = HashMap(drafts.filter { (course, days) -> saved[course] != days })
    }
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.profile_title))
        Text(
            stringResource(R.string.profile_goal_title),
            style = MaterialTheme.typography.titleLarge,
            modifier = Modifier.semantics { heading() },
        )
        Text(stringResource(R.string.profile_goal_hint), color = scheme.onSurfaceVariant)
        if (courses.isEmpty()) {
            Text(stringResource(R.string.profile_goal_empty), color = scheme.onSurfaceVariant)
        } else {
            courses.forEach { progress ->
                CourseGoal(
                    progress = progress,
                    chosen = drafts[progress.course] ?: progress.weeklyGoal,
                    busy = busy,
                    onChoose = { day -> drafts = HashMap(drafts + (progress.course to day)) },
                    onSave = { actions.saveGoal(progress.course, drafts[progress.course] ?: progress.weeklyGoal) },
                )
            }
        }
        notice?.let { Status(it) }
        error?.let { Status(it) }
        Text(
            stringResource(R.string.profile_account_title),
            style = MaterialTheme.typography.titleLarge,
            modifier = Modifier.semantics { heading() },
        )
        LinkButton(stringResource(R.string.profile_change_password), actions.password, Modifier.fillMaxWidth())
        LinkButton(stringResource(R.string.profile_logout_all), actions.logoutAll, Modifier.fillMaxWidth(), enabled = !busy)
        LinkButton(stringResource(R.string.profile_devices), actions.devices, Modifier.fillMaxWidth())
        LinkButton(stringResource(R.string.profile_export), actions.export, Modifier.fillMaxWidth())
        marketing()
        LinkButton(stringResource(R.string.profile_delete), actions.delete, Modifier.fillMaxWidth())
    }
}

/** Novidades por e-mail: a escolha é da conta, e desmarcar vale na hora. */
@Composable
private fun MarketingRow(app: Fluengo, reconnects: Int) {
    var granted by remember { mutableStateOf<Boolean?>(null) }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(reconnects) {
        if (granted != null) return@LaunchedEffect
        try {
            granted = app.api.marketing(app.owner)
            failed = false
        } catch (e: ApiException) {
            failed = true
        }
    }
    CheckRow(
        granted == true,
        { next ->
            busy = true
            failed = false
            scope.launch {
                try {
                    granted = app.api.setMarketing(app.owner, next)
                } catch (e: ApiException) {
                    failed = true
                } finally {
                    busy = false
                }
            }
        },
        stringResource(R.string.marketing_choice),
        Modifier.testTag("profile-marketing"),
        enabled = !busy && granted != null,
    )
    if (failed) Status(stringResource(R.string.marketing_failed))
}

@Composable
private fun ProfileRoute(screens: Screens) {
    var signedOut by remember { mutableStateOf(false) }
    if (signedOut) {
        Page {
            Title(stringResource(R.string.profile_title))
            Status(stringResource(R.string.profile_logged_out))
            PrimaryButton(stringResource(R.string.profile_back_home), { screens.home() })
        }
        return
    }
    SignedIn(screens) {
        val app = screens.app
        val reconnects = screens.reconnects()
        val load = loading("profile-${app.owner}", reconnects) { app.api.progressSummary() }
        Loaded(load, back = screens.back) { initial ->
            var summary by remember(initial) { mutableStateOf(initial) }
            var busy by remember { mutableStateOf(false) }
            var notice by remember { mutableStateOf<String?>(null) }
            var error by remember { mutableStateOf<String?>(null) }
            val scope = rememberCoroutineScope()
            val offline = stringResource(R.string.offline_text)
            val serverError = stringResource(R.string.error_server)
            val savedText = stringResource(R.string.profile_goal_saved)
            fun saveGoal(course: String, days: Int) {
                if (busy) return
                busy = true
                notice = null
                error = null
                scope.launch {
                    try {
                        app.api.setWeeklyGoal(app.owner, course, days)
                        summary = summary.copy(
                            courses = summary.courses.map { item ->
                                if (item.course == course) item.copy(weeklyGoal = days) else item
                            },
                        )
                        notice = savedText
                    } catch (e: ApiException) {
                        error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                    } finally {
                        busy = false
                    }
                }
            }
            fun leaveAll() {
                if (busy) return
                busy = true
                notice = null
                error = null
                scope.launch {
                    try {
                        app.logoutAll()
                        busy = false
                        signedOut = true
                    } catch (e: ApiException) {
                        busy = false
                        error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                    }
                }
            }
            key(app.owner) {
                ProfileScreen(
                    summary,
                    busy,
                    notice,
                    error,
                    ProfileActions(
                        back = screens.back,
                        saveGoal = { course, days -> saveGoal(course, days) },
                        password = { screens.open("profile/password") },
                        devices = { screens.open("profile/devices") },
                        export = { screens.open("profile/export") },
                        delete = { screens.open("profile/delete") },
                        logoutAll = { leaveAll() },
                    ),
                    marketing = { MarketingRow(app, reconnects) },
                )
            }
        }
    }
}

class ChangePasswordActions(val back: () -> Unit, val submit: (String, String) -> Unit)

@Composable
fun ChangePasswordScreen(busy: Boolean, notice: String?, error: String?, actions: ChangePasswordActions) {
    var current by remember { mutableStateOf("") }
    var next by remember { mutableStateOf("") }
    LaunchedEffect(notice) {
        if (notice != null) {
            current = ""
            next = ""
        }
    }
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.profile_change_password))
        Text(stringResource(R.string.profile_change_password_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Field(
            current,
            { current = it.take(128) },
            stringResource(R.string.profile_current_password),
            KeyboardType.Password,
            ContentType.Password,
            "current-password",
            enabled = !busy,
        )
        Field(
            next,
            { next = it.take(128) },
            stringResource(R.string.profile_new_password),
            KeyboardType.Password,
            ContentType.NewPassword,
            "new-password",
            enabled = !busy,
        )
        notice?.let { Status(it) }
        error?.let { Status(it) }
        PrimaryButton(
            stringResource(R.string.profile_change_password_action),
            { actions.submit(current, next) },
            modifier = Modifier.testTag("change-password-submit"),
            enabled = !busy && current.isNotEmpty() && next.length >= 8,
        )
    }
}

@Composable
private fun ChangePasswordRoute(screens: Screens) {
    SignedIn(screens) {
        val app = screens.app
        var busy by remember { mutableStateOf(false) }
        var notice by remember { mutableStateOf<String?>(null) }
        var error by remember { mutableStateOf<String?>(null) }
        val scope = rememberCoroutineScope()
        val offline = stringResource(R.string.offline_text)
        val serverError = stringResource(R.string.error_server)
        val changedText = stringResource(R.string.profile_password_changed)
        fun submit(current: String, next: String) {
            if (busy) return
            busy = true
            notice = null
            error = null
            scope.launch {
                try {
                    app.changePassword(current, next)
                    notice = changedText
                } catch (e: ApiException) {
                    error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                } finally {
                    busy = false
                }
            }
        }
        ChangePasswordScreen(
            busy,
            notice,
            error,
            ChangePasswordActions(back = screens.back, submit = { current, next -> submit(current, next) }),
        )
    }
}

class DevicesActions(val back: () -> Unit, val disconnect: (AccountDevice) -> Unit)

@Composable
fun DevicesScreen(
    devices: List<AccountDevice>,
    busy: Boolean,
    notice: String?,
    error: String?,
    actions: DevicesActions,
) {
    val locale = LocalConfiguration.current.locales[0]
    var asked by remember { mutableStateOf<String?>(null) }
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.profile_devices))
        Text(stringResource(R.string.profile_devices_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
        notice?.let { Status(it) }
        error?.let { Status(it) }
        if (devices.isEmpty()) {
            Text(stringResource(R.string.profile_devices_empty), color = MaterialTheme.colorScheme.onSurfaceVariant)
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                devices.forEach { device ->
                    val name = if (device.platform == "android") {
                        stringResource(R.string.profile_device_android)
                    } else {
                        stringResource(R.string.profile_device_web)
                    }
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        shadowElevation = 1.dp,
                        modifier = Modifier.fillMaxWidth().testTag("device-${device.id}"),
                    ) {
                        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(name, style = MaterialTheme.typography.titleMedium)
                            if (device.current) {
                                Text(
                                    stringResource(R.string.profile_device_current),
                                    color = MaterialTheme.colorScheme.primary,
                                    style = MaterialTheme.typography.labelMedium,
                                )
                            }
                            Text(
                                stringResource(
                                    R.string.profile_device_last_seen,
                                    formatDateTime(device.lastSeenAt, ZoneId.systemDefault(), locale),
                                ),
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                            if (asked == device.id) {
                                Text(
                                    stringResource(
                                        if (device.current) R.string.profile_disconnect_this else R.string.profile_disconnect_other,
                                    ),
                                )
                                PrimaryButton(
                                    stringResource(R.string.profile_disconnect),
                                    {
                                        asked = null
                                        actions.disconnect(device)
                                    },
                                    modifier = Modifier.testTag("confirm-disconnect-${device.id}"),
                                    enabled = !busy,
                                )
                                LinkButton(stringResource(R.string.profile_cancel), { asked = null }, enabled = !busy)
                            } else {
                                LinkButton(
                                    stringResource(R.string.profile_disconnect),
                                    { asked = device.id },
                                    modifier = Modifier.testTag("ask-disconnect-${device.id}"),
                                    enabled = !busy,
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DevicesRoute(screens: Screens) {
    SignedIn(screens) {
        val app = screens.app
        val reconnects = screens.reconnects()
        val load = loading("devices-${app.owner}", reconnects) { app.accountDevices() }
        Loaded(load, back = screens.back) { initial ->
            var devices by remember(initial) { mutableStateOf(initial) }
            var busy by remember { mutableStateOf(false) }
            var notice by remember { mutableStateOf<String?>(null) }
            var error by remember { mutableStateOf<String?>(null) }
            val scope = rememberCoroutineScope()
            val offline = stringResource(R.string.offline_text)
            val serverError = stringResource(R.string.error_server)
            val removedText = stringResource(R.string.profile_device_removed)
            fun disconnect(device: AccountDevice) {
                if (busy) return
                busy = true
                notice = null
                error = null
                scope.launch {
                    try {
                        app.disconnectDevice(device)
                        busy = false
                        if (device.current) {
                            screens.home()
                        } else {
                            devices = devices.filterNot { it.id == device.id }
                            notice = removedText
                        }
                    } catch (e: ApiException) {
                        busy = false
                        error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                    }
                }
            }
            DevicesScreen(
                devices,
                busy,
                notice,
                error,
                DevicesActions(back = screens.back, disconnect = { device -> disconnect(device) }),
            )
        }
    }
}

class ExportActions(val back: () -> Unit, val export: () -> Unit)

@Composable
fun ExportScreen(busy: Boolean, notice: String?, error: String?, actions: ExportActions) {
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.profile_export))
        Text(stringResource(R.string.profile_export_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (busy) Status(stringResource(R.string.profile_export_busy))
        notice?.let { Status(it) }
        error?.let { Status(it) }
        PrimaryButton(
            stringResource(R.string.profile_export_action),
            actions.export,
            modifier = Modifier.testTag("export-action"),
            enabled = !busy,
        )
    }
}

internal enum class ExportStep { IDLE, LOADING, READY, CHOOSING, SAVED, CANCELLED, NOT_WRITTEN }

/** A exportação espera o seletor de arquivos, que pode recriar a atividade: o conteúdo mora aqui. */
internal class ExportModel(private val app: Fluengo) : ViewModel() {
    var step by mutableStateOf(ExportStep.IDLE)
        private set
    var failure by mutableStateOf<ApiException?>(null)
        private set
    private var content: String? = null

    val busy get() = step == ExportStep.LOADING || step == ExportStep.READY || step == ExportStep.CHOOSING

    fun start() {
        if (busy) return
        step = ExportStep.LOADING
        failure = null
        viewModelScope.launch {
            step = try {
                content = app.exportAccount()
                ExportStep.READY
            } catch (e: ApiException) {
                failure = e
                ExportStep.IDLE
            }
        }
    }

    /** O seletor abre uma vez só por pedido. */
    fun choosing() {
        step = ExportStep.CHOOSING
    }

    fun chosen(uri: Uri?, write: (Uri, String) -> Boolean, discard: (Uri) -> Unit) {
        val data = content
        content = null
        step = when {
            uri == null -> ExportStep.CANCELLED
            // O processo morreu com o seletor aberto: sem conteúdo, não sobra arquivo vazio.
            data == null || !write(uri, data) -> {
                discard(uri)
                ExportStep.NOT_WRITTEN
            }
            else -> ExportStep.SAVED
        }
    }
}

private fun writeDocument(context: Context, uri: Uri, data: String): Boolean = runCatching {
    context.contentResolver.openOutputStream(uri)?.use { it.write(data.toByteArray(Charsets.UTF_8)) } != null
}.getOrDefault(false)

@Composable
private fun ExportRoute(screens: Screens) {
    val app = screens.app
    val context = LocalContext.current
    val locale = LocalConfiguration.current.locales[0]
    val model = viewModel(key = "export:${app.owner}") { ExportModel(app) }
    // Fora do bloco da conta: o resultado do seletor chega mesmo se a sessão vencer enquanto isso.
    val launcher = rememberLauncherForActivityResult(
        ActivityResultContracts.CreateDocument("application/json"),
    ) { uri ->
        model.chosen(
            uri,
            write = { target, data -> writeDocument(context, target, data) },
            discard = { runCatching { DocumentsContract.deleteDocument(context.contentResolver, it) } },
        )
    }
    LaunchedEffect(model.step) {
        if (model.step == ExportStep.READY) {
            model.choosing()
            launcher.launch(exportFileName(LocalDate.now(), locale))
        }
    }
    SignedIn(screens) {
        val notice = when (model.step) {
            ExportStep.SAVED -> stringResource(R.string.profile_export_done)
            ExportStep.CANCELLED -> stringResource(R.string.profile_export_cancelled)
            else -> null
        }
        val failure = model.failure
        val error = when {
            model.step == ExportStep.NOT_WRITTEN -> stringResource(R.string.profile_export_write_error)
            failure == null -> null
            failure.kind == ApiException.Kind.OFFLINE -> stringResource(R.string.offline_text)
            else -> failure.detail ?: stringResource(R.string.error_server)
        }
        ExportScreen(model.busy, notice, error, ExportActions(back = screens.back, export = model::start))
    }
}

class DeleteAccountActions(val back: () -> Unit, val delete: (String) -> Unit, val home: () -> Unit)

@Composable
fun DeleteAccountScreen(deleted: Boolean, busy: Boolean, error: String?, actions: DeleteAccountActions) {
    if (deleted) {
        Page {
            Title(stringResource(R.string.profile_deleted_title), centered = true)
            Status(stringResource(R.string.profile_deleted_text))
            PrimaryButton(stringResource(R.string.profile_back_home), actions.home)
        }
        return
    }
    var password by remember { mutableStateOf("") }
    var confirm by remember { mutableStateOf(false) }
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.profile_delete_title))
        Text(stringResource(R.string.profile_delete_warning), color = MaterialTheme.colorScheme.error)
        Text(stringResource(R.string.profile_delete_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
        error?.let { Status(it) }
        Field(
            password,
            { password = it.take(128) },
            stringResource(R.string.profile_current_password),
            KeyboardType.Password,
            ContentType.Password,
            "delete-password",
            enabled = !busy,
        )
        CheckRow(
            confirm,
            { confirm = it },
            stringResource(R.string.profile_delete_confirm),
            Modifier.testTag("delete-confirm"),
            enabled = !busy,
        )
        PrimaryButton(
            stringResource(R.string.profile_delete_action),
            { actions.delete(password) },
            modifier = Modifier.testTag("delete-submit"),
            enabled = !busy && password.isNotEmpty() && confirm,
        )
    }
}

@Composable
private fun DeleteRoute(screens: Screens) {
    var deleted by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    if (deleted) {
        DeleteAccountScreen(
            true,
            false,
            null,
            DeleteAccountActions(back = screens.back, delete = {}, home = { screens.home() }),
        )
        return
    }
    SignedIn(screens) {
        val app = screens.app
        val scope = rememberCoroutineScope()
        val offline = stringResource(R.string.offline_text)
        val serverError = stringResource(R.string.error_server)
        fun remove(password: String) {
            if (busy) return
            busy = true
            error = null
            scope.launch {
                try {
                    app.deleteAccount(password)
                    deleted = true
                } catch (e: ApiException) {
                    error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                } finally {
                    busy = false
                }
            }
        }
        DeleteAccountScreen(
            false,
            busy,
            error,
            DeleteAccountActions(
                back = screens.back,
                delete = { password -> remove(password) },
                home = { screens.home() },
            ),
        )
    }
}
