// Entrar, criar conta (com o código do e-mail) e sair.
package app.fluengo.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import app.fluengo.R

data class AccountUi(
    val email: String? = null,
    val busy: Boolean = false,
    /** Mensagem de erro da API, já no idioma. */
    val error: String? = null,
    /** Pedido de cadastro à espera do código. */
    val requestId: String? = null,
)

class AccountActions(
    val back: () -> Unit,
    val login: (String, String) -> Unit,
    val requestCode: (String) -> Unit,
    val confirm: (String, String, String) -> Unit,
    val restart: () -> Unit,
    val logout: () -> Unit,
)

@Composable
private fun Field(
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
fun AccountScreen(state: AccountUi, actions: AccountActions) {
    var creating by rememberSaveable { mutableStateOf(false) }
    var email by rememberSaveable { mutableStateOf("") }
    // Senha e código não vão para o estado salvo.
    var password by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    Page(footer = { LinkButton(stringResource(R.string.back), actions.back) }) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) { Flui(R.drawable.flui_acenando, 120.dp) }
        if (state.email != null) {
            Title(stringResource(R.string.account), centered = true)
            Text(stringResource(R.string.signed_as, state.email))
            PrimaryButton(stringResource(R.string.sign_out), actions.logout, enabled = !state.busy)
            return@Page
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
                    { actions.confirm(email, code, password) },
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
        LinkButton(stringResource(if (creating) R.string.sign_in else R.string.sign_up), {
            creating = !creating
            actions.restart()
        })
    }
}
