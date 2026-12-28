package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.HttpResponse
import app.fluengo.data.LessonRun
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.ScopedKeyValue
import app.fluengo.data.Transport
import app.fluengo.data.parseServer
import app.fluengo.data.serverAnswers
import app.fluengo.data.serverScope
import app.fluengo.domain.Answer
import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerAddressTest {
    @Test
    fun aceitaSoHttps() {
        assertEquals("https://fluengo.example", parseServer("  https://fluengo.example/ "))
        assertEquals("https://fluengo.example:8443/api", parseServer("HTTPS://fluengo.example:8443/api"))
        for (bad in listOf(
            "", "fluengo.example", "http://fluengo.example", "https://", "https://eu:senha@fluengo.example",
            "https://fluengo.example/?a=1", "https://fluengo.example/#x", "https://com espaco",
        )) {
            assertNull(bad, parseServer(bad))
        }
    }

    @Test
    fun confereHealthAntesDeAceitar() = runBlocking {
        var asked = ""
        val ok = Transport { asked = it.url; HttpResponse(200, """{"status":"ok"}""") }
        assertTrue(serverAnswers(ok, "https://fluengo.example"))
        assertEquals("https://fluengo.example/health", asked)
        assertFalse(serverAnswers(Transport { HttpResponse(200, "<html></html>") }, "https://outro.example"))
        assertFalse(serverAnswers(Transport { HttpResponse(503, """{"status":"ok"}""") }, "https://a.example"))
        assertFalse(serverAnswers(Transport { throw IOException("sem rede") }, "https://a.example"))
    }

    @Test
    fun trocarDeServidorEncerraASessaoENaoMisturaProgresso() = runBlocking {
        val server = FakeServer()
        val store = MemoryKeyValue()
        val vault = MemoryKeyValue()

        fun app(base: String): Fluengo {
            lateinit var app: Fluengo
            val api = Api("https://api.test", server, { "pt-BR" }, { app.token }, { app.knownDevice })
            app = Fluengo(
                api,
                ScopedKeyValue(store, serverScope(base), shared = setOf("language")),
                ScopedKeyValue(vault, serverScope(base)),
            )
            return app
        }

        val first = app("https://um.example")
        first.language = "es-CO"
        first.login("a@example.com", "senha-segura-1")
        val run = LessonRun(first, "en", Cases.lesson)
        repeat(3) { run.seen() }
        server.offline = true
        run.answer(Answer.Choose("a"))
        // A troca encerra a sessão, mesmo sem o servidor antigo responder.
        first.logout()
        server.offline = false
        assertNull(app("https://um.example").token)

        val second = app("https://dois.example")
        assertNull(second.userId)
        assertNull(second.token)
        assertEquals(0, second.pending())
        assertEquals("es-CO", second.language)

        // Voltando ao primeiro, o que não subiu ainda é da mesma conta.
        val back = app("https://um.example")
        back.login("a@example.com", "senha-segura-1")
        assertEquals(1, back.pending())
    }
}
