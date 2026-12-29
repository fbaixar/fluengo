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
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import app.fluengo.R
import app.fluengo.data.countryName
import app.fluengo.data.countryOptions

data class AccountUi(
    val email: String? = null,
    val busy: Boolean = false,
    /** Mensagem de erro da API, já no idioma. */
    val error: String? = null,
    /** Pedido de cadastro à espera do código. */
    val requestId: String? = null,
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
    val confirmWithProfile: (String, String, String, String?, Boolean) -> Unit =
        { email, code, password, _, _ -> confirm(email, code, password) },
)

@Composable
internal fun Field(
    value: String,
    change: (String) -> Unit,
    label: String,
    type: KeyboardType,
    autofill: ContentType,
    tag: String,
) {
    OutlinedTextField(
        value = value,
        onValueChange = change,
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
) {
    Row(
        modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(value = checked, role = Role.Checkbox, onValueChange = onChange),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Checkbox(checked = checked, onCheckedChange = null)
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
) {
    var open by remember { mutableStateOf(false) }
    val current = country?.let { countryName(it, language) }?.takeIf { it.isNotEmpty() }
        ?: stringResource(R.string.community_no_country)
    val options = remember(language) { countryOptions(language) }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.community_country_label), style = MaterialTheme.typography.labelLarge)
        Surface(
            onClick = { open = true },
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
fun AccountScreen(state: AccountUi, actions: AccountActions, extra: @Composable () -> Unit = {}) {
    var creating by rememberSaveable { mutableStateOf(false) }
    var recovering by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf(state.known.orEmpty()) }
    // Senha, códigos e nova senha não vão para o estado salvo.
    var password by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var resetCode by remember { mutableStateOf("") }
    var newPassword by remember { mutableStateOf("") }
    var country by rememberSaveable { mutableStateOf<String?>(null) }
    var participate by rememberSaveable { mutableStateOf(false) }
    val language = LocalConfiguration.current.locales[0].toLanguageTag()
    LaunchedEffect(state.resetId) {
        resetCode = ""
        newPassword = ""
    }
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
                )
                Field(
                    newPassword,
                    { newPassword = it.take(128) },
                    stringResource(R.string.profile_reset_new_password),
                    KeyboardType.Password,
                    ContentType.NewPassword,
                    "reset-password",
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
                })
            }
            LinkButton(stringResource(R.string.profile_reset_back), {
                recovering = false
                resetCode = ""
                newPassword = ""
                actions.restart()
            })
            extra()
            return@SceneScreen
        }
        Title(stringResource(if (creating) R.string.sign_up else R.string.sign_in), centered = true)
        val waiting = creating && state.requestId != null
        if (waiting) {
            Status(stringResource(R.string.code_sent))
            Field(code, { code = it.filter(Char::isDigit).take(6) }, stringResource(R.string.code), KeyboardType.Number, ContentType.SmsOtpCode, "code")
        } else {
            Field(email, { email = it.trim() }, stringResource(R.string.email), KeyboardType.Email, ContentType.EmailAddress, "email")
        }
        if (!creating || waiting) {
            Field(
                password,
                { password = it.take(128) },
                stringResource(R.string.password),
                KeyboardType.Password,
                if (creating) ContentType.NewPassword else ContentType.Password,
                "password",
            )
        }
        if (waiting) {
            CountryPicker(country, language, { country = it }, Modifier.fillMaxWidth())
            CheckRow(
                participate,
                { participate = it },
                stringResource(R.string.community_participate),
                Modifier.testTag("signup-participate"),
            )
            Text(stringResource(R.string.community_join_explain))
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
                    { actions.confirmWithProfile(email, code, password, country, participate) },
                    modifier = Modifier.testTag("confirm-signup"),
                    enabled = !state.busy && code.length == 6 && password.length >= 8,
                )
                LinkButton(stringResource(R.string.other_email), actions.restart)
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
            })
        }
        LinkButton(stringResource(if (creating) R.string.sign_in else R.string.sign_up), {
            creating = !creating
            actions.restart()
        })
        if (state.expired) LinkButton(stringResource(R.string.sign_out), actions.logout)
        extra()
    }
}
