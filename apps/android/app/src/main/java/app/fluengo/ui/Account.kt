// Entrar, criar conta (com o código do e-mail), recuperar senha e sair.
package app.fluengo.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import app.fluengo.R
import app.fluengo.data.countryName
import app.fluengo.data.countryOptions
import kotlinx.coroutines.delay

data class AccountUi(
    val email: String? = null,
    val busy: Boolean = false,
    /** Mensagem de erro da API, já no idioma. */
    val error: String? = null,
    /** Pedido de cadastro à espera do código. */
    val requestId: String? = null,
    /** Instante de vencimento do código, em milissegundos desde a época. */
    val requestDeadline: Long? = null,
    /** A sessão venceu; `known` é o e-mail de quem estava. */
    val expired: Boolean = false,
    val known: String? = null,
    /** Pedido de recuperação de senha à espera do código. */
    val resetId: String? = null,
)

class AccountActions(
    val back: () -> Unit,
    val login: (String, String) -> Unit,
    val requestCode: (String) -> Unit,
    val confirm: (String, String, String) -> Unit,
    val restart: () -> Unit,
    val logout: () -> Unit,
    val requestReset: (String) -> Unit = { _ -> },
    val confirmReset: (String, String, String) -> Unit = { _, _, _ -> },
    /** E-mail, código, senha, país, participar da comunidade e receber novidades. */
    val confirmWithProfile: (String, String, String, String?, Boolean, Boolean) -> Unit =
        { email, code, password, _, _, _ -> confirm(email, code, password) },
)

@Composable
internal fun Field(
    value: String,
    change: (String) -> Unit,
    label: String,
    type: KeyboardType,
    autofill: ContentType,
    tag: String,
    enabled: Boolean = true,
) {
    OutlinedTextField(
        value = value,
        onValueChange = change,
        enabled = enabled,
        label = { Text(label) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = type),
        visualTransformation = if (type == KeyboardType.Password) PasswordVisualTransformation() else VisualTransformation.None,
        modifier = Modifier.fillMaxWidth().testTag(tag).semantics { contentType = autofill },
    )
}

@Composable
internal fun CheckRow(
    checked: Boolean,
    onChange: (Boolean) -> Unit,
    text: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    Row(
        modifier.fillMaxWidth().heightIn(min = 48.dp)
            .toggleable(value = checked, enabled = enabled, role = Role.Checkbox, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked = checked, onCheckedChange = null, enabled = enabled)
        Text(text, Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodyMedium)
    }
}

@Composable
private fun CountryOptionRow(text: String, selected: Boolean, tag: String, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(12.dp),
        color = if (selected) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surface,
        contentColor = if (selected) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface,
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .testTag(tag)
            .semantics {
                this.selected = selected
                role = Role.Button
            },
    ) {
        Row(
            Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(text, Modifier.weight(1f))
            if (selected) Icon(Glyph.check, null, Modifier.size(20.dp))
        }
    }
}

@Composable
internal fun CountryPicker(
    country: String?,
    language: String,
    onChange: (String?) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    var open by remember { mutableStateOf(false) }
    val current = country?.let { countryName(it, language) }?.takeIf { it.isNotEmpty() }
        ?: stringResource(R.string.community_no_country)
    val options = remember(language) { countryOptions(language) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.community_country_label), style = MaterialTheme.typography.labelLarge)
        Surface(
            onClick = { open = true },
            enabled = enabled,
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surfaceVariant,
            contentColor = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .testTag("country-picker")
                .semantics { role = Role.Button },
        ) {
            Row(
                Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(current, Modifier.weight(1f))
                Icon(Glyph.down, null, Modifier.size(20.dp))
            }
        }
    }
    if (open) {
        Dialog(onDismissRequest = { open = false }) {
            Surface(
                shape = RoundedCornerShape(24.dp),
                color = MaterialTheme.colorScheme.surface,
                contentColor = MaterialTheme.colorScheme.onSurface,
                tonalElevation = 6.dp,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        stringResource(R.string.community_country_pick),
                        style = MaterialTheme.typography.titleLarge,
                        modifier = Modifier.semantics { heading() },
                    )
                    LazyColumn(
                        Modifier.fillMaxWidth().heightIn(max = 360.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp),
                    ) {
                        item(key = "none") {
                            CountryOptionRow(
                                text = stringResource(R.string.community_no_country),
                                selected = country == null,
                                tag = "country-none",
                                onClick = {
                                    onChange(null)
                                    open = false
                                },
                            )
                        }
                        items(options, key = { it.code }) { option ->
                            CountryOptionRow(
                                text = option.name,
                                selected = country == option.code,
                                tag = "country-${option.code}",
                                onClick = {
                                    onChange(option.code)
                                    open = false
                                },
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Requirement(text: String) {
    Text(
        text,
        Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
    )
}

private fun formatRemaining(seconds: Long): String {
    val safe = seconds.coerceAtLeast(0)
    return "${safe / 60}:${(safe % 60).toString().padStart(2, '0')}"
}

@Composable
fun AccountScreen(
    state: AccountUi,
    actions: AccountActions,
    extra: @Composable () -> Unit = {},
    startCreating: Boolean = false,
) {
    var creating by rememberSaveable { mutableStateOf(startCreating) }
    var recovering by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf(state.known.orEmpty()) }
    // Senha, códigos e nova senha não vão para o estado salvo.
    var password by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var resetCode by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var country by rememberSaveable { mutableStateOf<String?>(null) }
    var participate by rememberSaveable { mutableStateOf(false) }
    var adult by rememberSaveable { mutableStateOf(false) }
    var marketing by rememberSaveable { mutableStateOf(false) }
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    val language = LocalConfiguration.current.locales[0].toLanguageTag()
    // Código novo invalida o anterior; a senha já digitada continua valendo.
    LaunchedEffect(state.resetId) {
        resetCode = ""
        if (state.resetId == null) newPassword = ""
    }
    // Trocar de e-mail, de pedido ou de modalidade começa o cadastro de novo: nada do anterior fica.
    LaunchedEffect(state.requestId) {
        code = ""
        password = ""
        if (state.requestId == null) {
            country = null
            participate = false
            adult = false
            marketing = false
        }
    }
    LaunchedEffect(state.requestDeadline) {
        val deadline = state.requestDeadline ?: return@LaunchedEffect
        now = System.currentTimeMillis()
        while (now < deadline) {
            delay(1000)
            now = System.currentTimeMillis()
        }
    }
    val remaining = state.requestDeadline?.let {
        ((it - now + 999) / 1000).coerceAtLeast(0)
    } ?: 0L
    val codeExpired = state.requestDeadline != null && remaining <= 0
    SceneScreen(
        hero = { Flui(R.drawable.flui_acenando, 168.dp) },
        scene = sceneFor("en-pre-a1-u02"),
        heroShare = 0.28f,
    ) {
        LinkButton(stringResource(R.string.back), actions.back)
        if (state.email != null) {
            Title(stringResource(R.string.account), centered = true)
            Text(stringResource(R.string.signed_as, state.email))
            PrimaryButton(stringResource(R.string.sign_out), actions.logout, enabled = !state.busy)
            extra()
            return@SceneScreen
        }
        if (recovering) {
            Title(stringResource(R.string.profile_reset_title), centered = true)
            if (state.resetId == null) {
                Text(stringResource(R.string.profile_reset_request_text))
                Field(
                    email,
                    { email = it.trim() },
                    stringResource(R.string.email),
                    KeyboardType.Email,
                    ContentType.EmailAddress,
                    "email",
                    enabled = !state.busy,
                )
                state.error?.let { Status(it) }
                PrimaryButton(
                    stringResource(R.string.profile_reset_send),
                    { actions.requestReset(email) },
                    enabled = !state.busy && email.isNotEmpty(),
                )
            } else {
                Status(stringResource(R.string.profile_reset_code_sent, email))
                Field(
                    resetCode,
                    { resetCode = it.filter(Char::isDigit).take(6) },
                    stringResource(R.string.code),
                    KeyboardType.Number,
                    ContentType.SmsOtpCode,
                    "reset-code",
                    enabled = !state.busy,
                )
                Field(
                    newPassword,
                    { newPassword = it.take(128) },
                    stringResource(R.string.profile_reset_new_password),
                    KeyboardType.Password,
                    ContentType.NewPassword,
                    "reset-password",
                    enabled = !state.busy,
                )
                state.error?.let { Status(it) }
                PrimaryButton(
                    stringResource(R.string.profile_reset_confirm),
                    { actions.confirmReset(email, resetCode, newPassword) },
                    enabled = !state.busy && resetCode.length == 6 && newPassword.length >= 8,
                )
                LinkButton(
                    stringResource(R.string.profile_reset_resend),
                    { actions.requestReset(email) },
                    enabled = !state.busy,
                )
                LinkButton(stringResource(R.string.other_email), {
                    resetCode = ""
                    newPassword = ""
                    actions.restart()
                }, enabled = !state.busy)
            }
            LinkButton(stringResource(R.string.profile_reset_back), {
                recovering = false
                resetCode = ""
                newPassword = ""
                actions.restart()
            }, enabled = !state.busy)
            extra()
            return@SceneScreen
        }
        Title(stringResource(if (creating) R.string.sign_up else R.string.sign_in), centered = true)
        val waiting = creating && state.requestId != null
        val missingCode = waiting && code.length != 6
        val missingPassword = creating && password.length < 8
        val missingAdult = waiting && !adult
        val missingText = if (waiting) {
            listOfNotNull(
                if (missingCode) stringResource(R.string.signup_need_code) else null,
                if (missingPassword) stringResource(R.string.signup_need_password) else null,
                if (missingAdult) stringResource(R.string.signup_need_adult) else null,
            ).joinToString(" ")
        } else {
            ""
        }
        if (waiting) {
            Status(stringResource(R.string.code_sent_to, email))
            when {
                codeExpired -> Status(stringResource(R.string.code_expired))
                state.requestDeadline != null -> Status(
                    stringResource(R.string.code_valid_for, formatRemaining(remaining)),
                )
                else -> Status(stringResource(R.string.code_valid_for, formatRemaining(900)))
            }
            Field(code, { code = it.filter(Char::isDigit).take(6) }, stringResource(R.string.code), KeyboardType.Number, ContentType.SmsOtpCode, "code", !state.busy)
            if (missingCode) Requirement(stringResource(R.string.signup_need_code))
        } else {
            Field(email, { email = it.trim() }, stringResource(R.string.email), KeyboardType.Email, ContentType.EmailAddress, "email", !state.busy)
        }
        if (!creating || waiting) {
            Field(
                password,
                { password = it.take(128) },
                stringResource(R.string.password),
                KeyboardType.Password,
                if (creating) ContentType.NewPassword else ContentType.Password,
                "password",
                enabled = !state.busy,
            )
            if (waiting && missingPassword) Requirement(stringResource(R.string.signup_need_password))
        }
        if (waiting) {
            CountryPicker(country, language, { country = it }, Modifier.fillMaxWidth(), enabled = !state.busy)
            CheckRow(
                participate,
                { participate = it },
                stringResource(R.string.community_participate),
                Modifier.testTag("signup-participate"),
                enabled = !state.busy,
            )
            Text(stringResource(R.string.community_join_explain))
            CheckRow(
                adult,
                { adult = it },
                stringResource(R.string.signup_adult),
                Modifier.testTag("signup-adult"),
                enabled = !state.busy,
            )
            if (missingAdult) Requirement(stringResource(R.string.signup_need_adult))
            CheckRow(
                marketing,
                { marketing = it },
                stringResource(R.string.marketing_choice),
                Modifier.testTag("signup-marketing"),
                enabled = !state.busy,
            )
        }
        if (state.expired) Status(stringResource(R.string.expired_text))
        state.error?.let { Status(it) }
        when {
            !creating -> PrimaryButton(
                stringResource(R.string.sign_in),
                { actions.login(email, password) },
                enabled = !state.busy && email.isNotEmpty() && password.isNotEmpty(),
            )
            waiting -> {
                PrimaryButton(
                    stringResource(R.string.confirm_code),
                    { actions.confirmWithProfile(email, code, password, country, participate, marketing) },
                    modifier = Modifier
                        .testTag("confirm-signup")
                        .semantics { if (missingText.isNotEmpty()) stateDescription = missingText },
                    enabled = !state.busy && adult && code.length == 6 && password.length >= 8 && !codeExpired,
                )
                LinkButton(
                    stringResource(R.string.resend_code),
                    { actions.requestCode(email) },
                    modifier = Modifier.testTag("resend-code"),
                    enabled = !state.busy,
                )
                LinkButton(stringResource(R.string.other_email), {
                    code = ""
                    password = ""
                    actions.restart()
                }, enabled = !state.busy)
            }
            else -> PrimaryButton(
                stringResource(R.string.send_code),
                { actions.requestCode(email) },
                enabled = !state.busy && email.isNotEmpty(),
            )
        }
        if (!creating) {
            LinkButton(stringResource(R.string.profile_forgot_password), {
                recovering = true
                code = ""
                password = ""
                actions.restart()
            }, enabled = !state.busy)
        }
        LinkButton(stringResource(if (creating) R.string.sign_in else R.string.sign_up), {
            creating = !creating
            code = ""
            password = ""
            actions.restart()
        }, enabled = !state.busy)
        if (state.expired) LinkButton(stringResource(R.string.sign_out), actions.logout, enabled = !state.busy)
        extra()
    }
}
