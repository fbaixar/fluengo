// Encaixe das partes do aplicativo: cada uma traz as suas rotas e os seus itens do menu, no seu
// próprio arquivo. Quem acrescenta uma tela não precisa mexer na navegação principal.
package app.fluengo.ui

import androidx.annotation.StringRes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.Fluengo
import app.fluengo.device.Voice

/** O que cada parte recebe. `open` leva a uma rota; `reconnects` muda quando a rede volta. */
internal class Screens(
    val app: Fluengo,
    val voice: Voice,
    val reconnects: () -> Int,
    val open: (String) -> Unit,
    val back: () -> Unit,
    val home: () -> Unit,
)

internal class MenuEntry(@param:StringRes val title: Int, @param:StringRes val text: Int, val route: String)

private val accountMenu = listOf(MenuEntry(R.string.account, R.string.menu_account, "account"))
private val menu = practiceMenu + storiesMenu + placementMenu + nestMenu + communityMenu + profileMenu + reminderMenu + accountMenu

internal fun NavGraphBuilder.features(screens: Screens) {
    composable("menu") {
        // A chamada só aparece quando o servidor tem o serviço ligado.
        val entries = if (callEnabled(screens)) menu + callMenu else menu
        MenuScreen(entries, screens.open, screens.back)
    }
    practiceRoutes(screens)
    storiesRoutes(screens)
    placementRoutes(screens)
    nestRoutes(screens)
    communityRoutes(screens)
    questionsRoutes(screens)
    profileRoutes(screens)
    reminderRoutes(screens)
    callRoutes(screens)
}

@Composable
internal fun MenuScreen(entries: List<MenuEntry>, open: (String) -> Unit, back: () -> Unit) {
    Page {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.menu))
        for (entry in entries) {
            Surface(
                onClick = { open(entry.route) },
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surface,
                shadowElevation = 2.dp,
                modifier = Modifier.fillMaxWidth().testTag("menu-" + entry.route),
            ) {
                Column(Modifier.heightIn(min = 64.dp).padding(16.dp, 12.dp)) {
                    Text(stringResource(entry.title), style = MaterialTheme.typography.titleMedium)
                    Text(
                        stringResource(entry.text),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyMedium,
                    )
                }
            }
        }
    }
}
