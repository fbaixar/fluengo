package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.Fluengo
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.LessonRun
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.Transport
import app.fluengo.domain.Answer
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SecurityTest {
    private val store = MemoryKeyValue()
    private val vault = MemoryKeyValue()

    private fun client(transport: Transport): Fluengo {
        lateinit var app: Fluengo
        val api = Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice })
        app = Fluengo(api, store, vault)
        return app
    }

    @Test
    fun confirmaSomenteOEventoEnviado() = runBlocking {
        var result = ""
        val server = FakeServer()
        val app = client { request ->
            if (!request.url.endsWith("/progress/sync")) server.send(request)
            else {
                val id = FakeServer.events(request).single().getValue("eventId").jsonPrimitive.content
                HttpResponse(200, """{"results":[${result.replace("ID", id)}]}""")
            }
        }
        app.login("a@example.com", "teste")
        val run = LessonRun(app, "en", Cases.lesson)
        repeat(3) { run.seen() }
        run.answer(Answer.Choose("a"))
        for (bad in listOf(
            """{"eventId":"outro","status":"applied"}""",
            """{"eventId":"ID","status":"pending"}""",
            """{"eventId":"ID","status":"applied"},{"eventId":"ID","status":"duplicate"}""",
        )) {
            result = bad
            assertFalse(app.flush())
            assertEquals(1, app.pending())
        }
        // Recusado é definitivo: ficar na fila travaria o envio de tudo o que vem depois.
        result = """{"eventId":"ID","status":"rejected"}"""
        assertTrue(app.flush())
        assertEquals(0, app.pending())
    }

    @Test
    fun sessaoInvalidaNaoAlteraContaNemCredenciais() = runBlocking {
        for ((id, token, device) in listOf(
            Triple("guest", "ok", "ok"),
            Triple("u1.outro", "ok", "ok"),
            Triple("u1", "", "ok"),
            Triple("u1", "ok", "a\\nb"),
        )) {
            val app = client {
                HttpResponse(200, """{"user":{"id":"$id","role":"user","email":"a@example.com"},"token":"$token","deviceToken":"$device"}""")
            }
            val error = runCatching { app.login("a@example.com", "teste") }.exceptionOrNull()
            assertEquals(ApiException.Kind.INVALID, (error as? ApiException)?.kind)
            assertNull(app.userId)
            assertNull(app.token)
            assertNull(app.knownDevice)
        }
    }

    @Test
    fun representacaoDeRedeOmiteDadosPessoais() {
        val request = HttpRequest("POST", "https://api.test/privado", mapOf("Authorization" to "privado"), "privado")
        assertFalse(request.toString().contains("privado"))
        assertFalse(HttpResponse(200, "privado").toString().contains("privado"))
    }
}
