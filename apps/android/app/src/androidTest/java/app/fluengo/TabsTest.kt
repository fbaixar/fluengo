package app.fluengo

import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.TabBar
import app.fluengo.ui.isTab
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** A barra de baixo cabe em tela estreita com texto grande e leva a cada parte. */
class TabsTest {
    @get:Rule
    val compose = createComposeRule()

    @Test
    fun todasAsPartesFicamAVista() {
        val opened = mutableListOf<String>()
        compose.setContent {
            DeviceConfigurationOverride(
                DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 640.dp)) then
                    DeviceConfigurationOverride.FontScale(2f),
            ) {
                FluengoTheme { TabBar("trail") { opened += it } }
            }
        }
        val routes = listOf("trail", "nest", "ranking", "stories", "menu")
        compose.onNodeWithTag("tab-trail").assertIsSelected()
        for (route in routes) compose.onNodeWithTag("tab-$route").assertIsDisplayed().performClick()
        compose.runOnIdle { assertEquals(routes, opened) }
    }

    @Test
    fun naLicaoABarraSome() {
        assertTrue(isTab("nest"))
        assertFalse(isTab("lesson/{id}"))
        assertFalse(isTab(null))
    }
}
