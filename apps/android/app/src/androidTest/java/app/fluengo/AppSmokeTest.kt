package app.fluengo

import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

/** O aplicativo inteiro contra a API que o CI sobe no computador do emulador. */
class AppSmokeTest {
    @get:Rule
    val compose = createEmptyComposeRule()

    private fun waitForText(value: String) =
        compose.waitUntil(30_000) { compose.onAllNodesWithText(value).fetchSemanticsNodes().isNotEmpty() }

    private fun waitForTag(tag: String) =
        compose.waitUntil(30_000) { compose.onAllNodesWithTag(tag).fetchSemanticsNodes().isNotEmpty() }

    @Test
    fun abreEscolheIdiomaCursoELicao() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("fluengoSmoke") == "true")
        ActivityScenario.launch(MainActivity::class.java).use {
            waitForText("Falo português 🇧🇷")
            compose.onNodeWithText("Falo português 🇧🇷").performClick()
            waitForText("Inglês")
            compose.onNodeWithText("Inglês").performClick()
            waitForTag("lesson-1")
            compose.onNodeWithTag("lesson-1").performClick()
            waitForTag("exit")
            compose.onNodeWithTag("exit").performClick()
            waitForTag("lesson-1")
        }
    }
}
