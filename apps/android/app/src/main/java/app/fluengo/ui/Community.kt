// Perfil público, ranking da semana e selos.
package app.fluengo.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraphBuilder
import app.fluengo.data.Person

internal val communityMenu = emptyList<MenuEntry>()

@Suppress("UnusedReceiverParameter", "UNUSED_PARAMETER")
internal fun NavGraphBuilder.communityRoutes(screens: Screens) = Unit

/** Autor de uma dúvida ou resposta; `null` quando a pessoa saiu da comunidade. */
@Composable
fun PersonRow(person: Person?, modifier: Modifier = Modifier) {
    Row(modifier.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(36.dp).background(MaterialTheme.colorScheme.primaryContainer, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            Text(person?.initial ?: "?", style = MaterialTheme.typography.titleMedium)
        }
        Text(
            person?.fluiName ?: person?.publicId ?: "—",
            Modifier.padding(start = 10.dp),
            style = MaterialTheme.typography.labelMedium,
        )
    }
}
