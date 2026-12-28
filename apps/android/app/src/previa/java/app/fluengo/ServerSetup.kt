// Só na versão de teste: a pessoa diz no aparelho qual é o servidor. O endereço não passa pela
// compilação nem pelo repositório.
package app.fluengo

import android.app.Activity
import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import app.fluengo.data.KeyValue
import app.fluengo.data.OkHttpTransport
import app.fluengo.data.ScopedKeyValue
import app.fluengo.data.parseServer
import app.fluengo.data.serverAnswers
import app.fluengo.data.serverScope
import app.fluengo.ui.Flui
import app.fluengo.ui.LinkButton
import app.fluengo.ui.Page
import app.fluengo.ui.PrimaryButton
import app.fluengo.ui.Status
import app.fluengo.ui.Title
import kotlinx.coroutines.launch

private const val KEY = "server.url"

object ServerSetup {
    fun connection(store: KeyValue, vault: KeyValue): Connection {
        // Sem escolha ainda, nada chama a API: a tela do endereço vem antes.
        val address = store.get(KEY) ?: return Connection(BuildConfig.API_URL, store, vault)
        val scope = serverScope(address)
        return Connection(
            address,
            ScopedKeyValue(store, scope, shared = setOf("language")),
            ScopedKeyValue(vault, scope),
        )
    }

    @Composable
    fun Gate(content: @Composable (accountExtra: @Composable () -> Unit) -> Unit) {
        val activity = LocalActivity.current as Activity
        val app = activity.application as FluengoApp
        val current = remember { app.store.get(KEY) }
        var editing by rememberSaveable { mutableStateOf(false) }
        if (current == null || editing) {
            ServerScreen(app, activity, current) { editing = false }
        } else {
            content { LinkButton(stringResource(R.string.server_change), { editing = true }) }
        }
    }
}

@Composable
private fun ServerScreen(app: FluengoApp, activity: Activity, current: String?, cancel: () -> Unit) {
    var typed by rememberSaveable { mutableStateOf(current ?: "https://") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Int?>(null) }
    val scope = rememberCoroutineScope()

    fun connect() {
        if (busy) return
        val address = parseServer(typed)
        if (address == null) {
            error = R.string.server_invalid
            return
        }
        busy = true
        error = null
        scope.launch {
            if (!serverAnswers(OkHttpTransport(), address)) {
                busy = false
                error = R.string.server_silent
                return@launch
            }
            if (address != current) {
                // A sessão é do servidor antigo: encerra lá antes de mudar.
                if (current != null) app.fluengo.logout()
                app.store.commit(mapOf(KEY to address))
                app.rebuild()
            }
            activity.startActivity(
                Intent(activity, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK),
            )
        }
    }

    if (current != null) BackHandler(onBack = cancel)
    Page(
        footer = {
            PrimaryButton(stringResource(R.string.server_connect), ::connect, enabled = !busy)
            if (current != null) LinkButton(stringResource(R.string.back), cancel)
        },
    ) {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Flui(R.drawable.flui_acenando, 120.dp)
        }
        Title(stringResource(R.string.server_title), centered = true)
        Text(stringResource(R.string.server_hint))
        OutlinedTextField(
            value = typed,
            onValueChange = {
                typed = it
                error = null
            },
            label = { Text(stringResource(R.string.server_label)) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(
                keyboardType = KeyboardType.Uri,
                autoCorrectEnabled = false,
                imeAction = ImeAction.Done,
            ),
            keyboardActions = KeyboardActions(onDone = { connect() }),
            modifier = Modifier.fillMaxWidth(),
        )
        if (current != null) Text(stringResource(R.string.server_switch_warning))
        if (busy) Status(stringResource(R.string.checking))
        error?.let { Status(stringResource(it)) }
    }
}
