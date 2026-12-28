package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.LessonRun
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.OkHttpTransport
import app.fluengo.domain.Answer
import app.fluengo.domain.Step
import java.io.File
import kotlinx.coroutines.delay
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Test

/**
 * O mesmo cliente do aplicativo contra a API de verdade, com o conteúdo do repositório. O CI sobe a
 * API em desenvolvimento e aponta a pasta onde ela grava os e-mails; sem isso, o teste é pulado.
 */
class LiveApiTest {
    private val base = System.getenv("FLUENGO_TEST_API").orEmpty()
    private val mail = System.getenv("FLUENGO_TEST_MAIL_DIR").orEmpty()

    private fun app(): Fluengo {
        lateinit var app: Fluengo
        val api = Api(base, OkHttpTransport(), { "pt-BR" }, { app.token }, { app.knownDevice })
        app = Fluengo(api, MemoryKeyValue(), MemoryKeyValue())
        return app
    }

    private suspend fun code(email: String): String {
        repeat(50) {
            val text = File(mail).listFiles().orEmpty()
                .map { it.readText() }
                .firstOrNull { it.startsWith("Para: $email\n") }
            val found = text?.let { Regex("\\b\\d{6}\\b").find(it) }
            if (found != null) return found.value
            delay(100)
        }
        error("O código não chegou.")
    }

    @Test
    fun visitanteFazALicaoCriaContaEOProgressoChega() = runBlocking {
        assumeTrue(base.isNotEmpty() && mail.isNotEmpty())
        val app = app()
        val course = app.api.courses("pt-BR").first { it.id == "en" }
        val first = app.api.course(course.id).units.first().lessons.first()
        val content = app.api.lesson(first.id)

        val run = LessonRun(app, course.id, content)
        var guard = 0
        while (!run.state.finished && guard++ < 100) {
            if (run.state.feedback != null) {
                run.proceed()
                continue
            }
            when (val step = run.state.step!!) {
                is Step.Teach, is Step.Tip, is Step.Dialogue -> run.seen()
                is Step.Choose -> run.answer(Answer.Choose(step.answerId))
                is Step.Listen -> run.answer(Answer.Listen(step.answerId))
                is Step.Order -> run.answer(Answer.Order(step.answers[0]))
                is Step.Typing -> run.answer(Answer.Typing(step.accepted[0]))
                is Step.Match -> run.answer(Answer.Match(step.pairs))
                is Step.Speak -> run.speak(step.target)
            }
        }
        assertTrue(run.state.finished)

        val email = "android-${System.nanoTime()}@example.com"
        val password = "senha-de-teste-123"
        val request = app.requestCode(email)
        app.confirm(request, email, code(email), password)
        assertNotNull(app.token)
        assertTrue(app.flush())

        val progress = app.progress(course.id)
        assertEquals(setOf(first.id), progress.completed)
        assertTrue(progress.xp > 0)

        app.logout()
        assertNull(app.token)
        app.login(email, password)
        assertEquals(progress.xp, app.progress(course.id).xp)
    }
}
