package app.fluengo

import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.InviteScreen
import app.fluengo.ui.InviteTo
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** O convite para criar conta, em escuro, 360 dp e texto grande. */
class InviteUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val resources = InstrumentationRegistry.getInstrumentation().targetContext.resources

    @Test
    fun convidaLevaAContaEDeixaVoltar() {
        val done = mutableListOf<String>()
        compose.setContent {
            DeviceConfigurationOverride(
                DeviceConfigurationOverride.ForcedSize(DpSize(360.dp, 640.dp)) then
                    DeviceConfigurationOverride.DarkMode(true) then
                    DeviceConfigurationOverride.FontScale(2f),
            ) {
                FluengoTheme { InviteScreen(InviteTo.LESSON, { done += "account" }, { done += "back" }) }
            }
        }
        compose.onNodeWithText(resources.getString(R.string.invite_lesson_text)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("invite-account").performClick()
        compose.onNodeWithText(resources.getString(R.string.back)).performClick()
        assertEquals(listOf("account", "back"), done)
    }
}
