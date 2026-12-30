package app.fluengo

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.test.platform.app.InstrumentationRegistry
import app.fluengo.data.CallCorrection
import app.fluengo.data.CallSummary
import app.fluengo.data.CallWord
import app.fluengo.domain.CallEnd
import app.fluengo.domain.CallLine
import app.fluengo.domain.CallNotice
import app.fluengo.domain.CallPhase
import app.fluengo.domain.CallState
import app.fluengo.ui.CallActions
import app.fluengo.ui.CallIntroScreen
import app.fluengo.ui.CallScreen
import app.fluengo.ui.CallSummaryScreen
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.SummaryUi
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** Aviso, chamada e resumo, também em escuro, 360 dp e texto grande. */
class CallUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val resources = InstrumentationRegistry.getInstrumentation().targetContext.resources
    private fun text(id: Int) = resources.getString(id)
    private val done = mutableListOf<String>()

    private val actions = CallActions(
        type = { done += "type:$it" },
        retry = { done += "retry" },
        resume = { done += "resume" },
        write = { done += "write" },
        mute = { done += "mute" },
        slow = { done += "slow" },
        hangUp = { done += "hangUp" },
    )
    private val talking = CallState(
        phase = CallPhase.PAUSED,
        caption = CallLine("Nice! And you?", "Legal! E você?"),
        heard = "I like <b>music</b>",
        suggestion = CallLine("Me too.", "Eu também."),
        notice = CallNotice.OFFLINE,
        canRetry = true,
        secondsLeft = 245,
    )

    private fun show(content: @Composable () -> Unit) = compose.setContent {
        DeviceConfigurationOverride(
            DeviceConfigurationOverride.ForcedSize(DpSize(360.dp, 640.dp)) then
                DeviceConfigurationOverride.DarkMode(true) then
                DeviceConfigurationOverride.FontScale(2f),
        ) {
            FluengoTheme { content() }
        }
    }

    @Test
    fun oAvisoVemAntesDeLigar() {
        show { CallIntroScreen({ done += "accept" }, { done += "back" }) }
        compose.onNodeWithText(text(R.string.call_notice_ai)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.call_accept)).performClick()
        compose.onNodeWithText(text(R.string.call_not_now)).performClick()
        assertEquals(listOf("accept", "back"), done)
    }

    @Test
    fun pausadaOfereceReenviarFalarEEscrever() {
        show { CallScreen(talking, actions) }
        compose.onNodeWithText(text(R.string.call_hang_up)).assertIsDisplayed()
        // O texto da pessoa aparece como foi dito, sem virar marcação.
        compose.onNodeWithText(resources.getString(R.string.call_you, "I like <b>music</b>")).assertExists()
        for (id in listOf(R.string.call_send_again, R.string.call_talk, R.string.call_write, R.string.call_mute)) {
            compose.onNodeWithText(text(id)).performScrollTo().performClick()
        }
        compose.onNodeWithText(text(R.string.call_hang_up)).performClick()
        assertEquals(listOf("retry", "resume", "write", "mute", "hangUp"), done)
    }

    @Test
    fun ajudaETraducaoAparecemQuandoPedidas() {
        show { CallScreen(talking, actions) }
        compose.onNodeWithText("Me too.").assertDoesNotExist()
        compose.onNodeWithText(text(R.string.call_help)).performScrollTo().performClick()
        compose.onNodeWithText("Me too.").assertExists()
        compose.onNodeWithText("Legal! E você?").assertDoesNotExist()
        compose.onNodeWithText(text(R.string.call_translation)).performScrollTo().performClick()
        compose.onNodeWithText("Legal! E você?").assertExists()
    }

    @Test
    fun escreveEEnviaUmaVez() {
        show { CallScreen(CallState(phase = CallPhase.TYPING, secondsLeft = 300), actions) }
        compose.onNodeWithText(text(R.string.call_send)).performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("call-input").performScrollTo().performTextInput("Hello")
        compose.onNodeWithText(text(R.string.call_send)).performScrollTo().performClick()
        assertEquals(listOf("type:Hello"), done)
        compose.onNodeWithText(text(R.string.call_send)).assertIsNotEnabled()
    }

    @Test
    fun resumoFalhaTentaDeNovoEMostraAsCorrecoes() {
        var summary by mutableStateOf<SummaryUi>(SummaryUi.Failed(null))
        show { CallSummaryScreen(CallEnd.USER, summary, { done += "retry" }, { done += "again" }, {}) }
        compose.onNodeWithText(text(R.string.call_summary_retry)).performScrollTo().performClick()
        compose.runOnIdle {
            summary = SummaryUi.Ready(
                CallSummary(
                    listOf(CallCorrection("I has a dog", "I have a dog", "Com I, use have.")),
                    listOf(CallWord("dog", "cachorro")),
                ),
            )
        }
        compose.onNodeWithText("I have a dog", substring = true).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText("cachorro", substring = true).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.call_again)).performClick()
        assertEquals(listOf("retry", "again"), done)
    }
}
