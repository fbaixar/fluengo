package app.fluengo

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.HttpResponse
import app.fluengo.data.LessonRun
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.Transport
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.LessonActions
import app.fluengo.ui.LessonScreen
import app.fluengo.ui.Outcome
import app.fluengo.ui.SpeechUi
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** A lição inteira, com todos os tipos de passo, feita pelos toques na tela. */
class LessonUiTest {
    @get:Rule
    val compose = createComposeRule()

    private fun tap(value: String) {
        compose.onNodeWithText(value).performScrollTo().performClick()
    }

    /** Botões do rodapé não rolam. */
    private fun press(id: Int) {
        compose.onNodeWithText(text(id)).performClick()
    }

    @Test
    fun fazALicaoInteira() {
        val app = Fluengo(
            Api("https://api.test", Transport { HttpResponse(200, """{"result":"correct"}""") }, { "pt-BR" }, { null }, { null }),
            MemoryKeyValue(),
            MemoryKeyValue(),
        )
        val content = Fixtures.lesson
        lateinit var run: LessonRun
        var state by mutableStateOf(LessonRun(app, "en", content).state)
        run = LessonRun(app, "en", content) { state = it }
        val actions = LessonActions(
            exit = {},
            seen = { run.seen() },
            answer = { run.answer(it) },
            proceed = { run.proceed() },
            speakNow = { runBlocking { run.speak("Nice to meet you") } },
            sendHeard = {},
            skipSpeech = { run.skipSpeech() },
            listen = { _, done -> done(true) },
            account = {},
        )
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                LessonScreen(
                    Fixtures.course.course,
                    content.lesson.title,
                    content.lesson.goal,
                    state,
                    SpeechUi(),
                    Outcome(signedIn = false, sent = false),
                    actions,
                )
            }
        }

        press(R.string.continue_) // ensino
        press(R.string.continue_) // dica
        press(R.string.continue_) // conversa

        tap("hello")
        press(R.string.check)
        press(R.string.continue_)

        tap("tchau")
        press(R.string.check)
        press(R.string.continue_)

        for (word in listOf("I", "am", "Ana")) tap(word)
        press(R.string.check)
        press(R.string.continue_)

        compose.onNodeWithTag("answer").performScrollTo().performTextInput("hello")
        press(R.string.check)
        press(R.string.continue_)

        val pairs = listOf("bye" to "tchau", "hello" to "olá", "thanks" to "obrigado")
        for ((target, translation) in pairs) {
            tap(translation)
            tap(target)
        }
        for ((index, pair) in pairs.withIndex()) {
            val description = text(R.string.matched, index + 1)
            assertEquals(true, description.contains((index + 1).toString()))
            for (word in pair.toList()) {
                compose.onNodeWithText(word).assertIsNotEnabled()
                    .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, description))
            }
        }
        press(R.string.check)
        press(R.string.continue_)

        press(R.string.speak_now)
        press(R.string.continue_)

        compose.onNodeWithText(text(R.string.done_title)).performScrollTo().assertIsDisplayed()
        assertEquals(20, state.xp)
    }
}
