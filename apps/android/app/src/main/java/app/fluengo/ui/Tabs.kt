// Barra de baixo: as partes principais sempre à vista. O resto fica em Menu.
package app.fluengo.ui

import androidx.annotation.StringRes
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import app.fluengo.R

private class Tab(val route: String, @param:StringRes val label: Int, val icon: ImageVector)

private val tabs by lazy {
    listOf(
        Tab("trail", R.string.trail, Glyph.trail),
        Tab("nest", R.string.nest_tab, Glyph.nest),
        Tab("ranking", R.string.ranking_tab, Glyph.trophy),
        Tab("stories", R.string.stories_title, Glyph.book),
        Tab("menu", R.string.menu, Glyph.menu),
    )
}

internal fun isTab(route: String?) = tabs.any { it.route == route }

@Composable
internal fun TabBar(current: String?, open: (String) -> Unit) {
    NavigationBar(containerColor = MaterialTheme.colorScheme.surface) {
        for (tab in tabs) {
            NavigationBarItem(
                selected = tab.route == current,
                onClick = { open(tab.route) },
                icon = { Icon(tab.icon, null) },
                label = {
                    Text(
                        stringResource(tab.label),
                        style = MaterialTheme.typography.labelSmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                },
                modifier = Modifier.testTag("tab-" + tab.route),
            )
        }
    }
}
