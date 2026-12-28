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
import app.fluengo.domain.Feedback
import app.fluengo.domain.Step
import java.io.IOException
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** A API de mentira: guarda os pedidos e responde o que o teste mandar. */
internal class FakeServer : Transport {
    var account = "u1"
    private fun user() = """{"id":"$account","email":"$account@example.com","role":"user"}"""
    val requests = mutableListOf<HttpRequest>()
    var offline = false
    var syncStatus = 200
    var userAlive = true

    override suspend fun send(request: HttpRequest): HttpResponse {
        requests += request
        if (offline) throw IOException("sem rede")
        val path = request.url.removePrefix("https://api.test").substringBefore('?')
        return when ("${request.method} $path") {
            "POST /session" -> HttpResponse(200, """{"user":${user()},"token":"tok-$account","deviceToken":"dev"}""")
            "GET /session" -> HttpResponse(200, """{"user":${if (userAlive) user() else "null"}}""")
            "DELETE /session" -> HttpResponse(204, "")
            "POST /grade/speech" -> HttpResponse(200, """{"result":"correct"}""")
            "POST /progress/sync" -> if (syncStatus != 200) {
                HttpResponse(syncStatus, """{"error":{"code":"UNAUTHENTICATED","message":"x"}}""")
            } else {
                val results = events(request).joinToString(",") {
                    """{"eventId":"${it.getValue("eventId").jsonPrimitive.content}","status":"applied"}"""
                }
                HttpResponse(200, """{"results":[$results]}""")
            }
            else -> HttpResponse(404, """{"error":{"code":"NOT_FOUND","message":"x"}}""")
        }
    }

    fun syncs() = requests.filter { it.url.endsWith("/progress/sync") }

    companion object {
        fun body(request: HttpRequest): JsonObject = Json.parseToJsonElement(request.body!!).jsonObject
        fun events(request: HttpRequest) = body(request).getValue("events").jsonArray.map { it.jsonObject }
    }
}

class FluengoTest {
    private val server = FakeServer()
    private val store = MemoryKeyValue()
    private val vault = MemoryKeyValue()
    private var ids = 0

    private fun app(): Fluengo {
        lateinit var app: Fluengo
        val api = Api("https://api.test", server, { app.language ?: "pt-BR" }, { app.token }, { app.knownDevice })
        app = Fluengo(
            api, store, vault,
            clock = { Instant.parse("2026-03-10T12:00:00Z") },
            zone = { ZoneId.of("America/Sao_Paulo") },
            newId = { "00000000-0000-4000-8000-%012d".format(++ids) },
        )
        return app
    }

    private val lesson = Cases.lesson

    /** Faz a lição inteira acertando tudo. */
    private suspend fun finish(run: LessonRun) {
        var guard = 0
        while (!run.state.finished && guard++ < 50) {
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
    }

    @Test
    fun visitanteConcluiEGanhaXpSemEnviarNada() = runBlocking {
        val app = app()
        val run = LessonRun(app, "en", lesson)
        finish(run)
        assertEquals(20, run.state.xp)
        val trail = app.progress("en")
        assertEquals(20, trail.xp)
        assertEquals("filhote", trail.stage)
        assertEquals(setOf(lesson.lesson.id), trail.completed)
        assertTrue(server.syncs().isEmpty())
    }

    @Test
    fun aoEntrarOProgressoDeVisitanteSobeUmaVezSo() = runBlocking {
        val app = app()
        finish(LessonRun(app, "en", lesson))
        app.login("ana@example.com", "senha-segura-1")
        app.flush()
        app.flush()

        val sync = server.syncs().single()
        assertEquals("u1", sync.headers["x-fluengo-expected-user"])
        assertEquals("Bearer tok-u1", sync.headers["Authorization"])
        val body = FakeServer.body(sync)
        assertTrue(body.getValue("guest").jsonPrimitive.boolean)
        assertEquals("America/Sao_Paulo", body.getValue("timeZone").jsonPrimitive.content)
        // Seis exercícios respondidos e a conclusão.
        assertEquals(7, FakeServer.events(sync).size)
        assertEquals(0, app.pending())
    }

    @Test
    fun semRedeAFilaFicaESobeComOMesmoEventId() = runBlocking {
        val app = app()
        app.login("ana@example.com", "senha-segura-1")
        val run = LessonRun(app, "en", lesson)
        run.seen(); run.seen(); run.seen()
        server.offline = true
        run.answer(Answer.Choose("a"))
        app.flush()
        val queued = app.pending()
        assertEquals(1, queued)
        val first = FakeServer.events(server.syncs().last()).single().getValue("eventId")

        // O aplicativo foi morto e aberto de novo.
        server.offline = false
        val again = app()
        again.flush()
        assertEquals(first, FakeServer.events(server.syncs().last()).single().getValue("eventId"))
        assertEquals(0, again.pending())
        val sent = server.syncs().size
        again.flush()
        assertEquals(sent, server.syncs().size)
    }

    @Test
    fun aLicaoRetomaOndeParou() = runBlocking {
        val app = app()
        val run = LessonRun(app, "en", lesson)
        run.seen(); run.seen()
        assertEquals("s03", LessonRun(app(), "en", lesson).state.step!!.id)
    }

    @Test
    fun erroDaPistaENaoDuplicaComToqueRepetido() = runBlocking {
        val app = app()
        val run = LessonRun(app, "en", lesson)
        run.seen(); run.seen(); run.seen()
        run.answer(Answer.Choose("b"))
        run.answer(Answer.Choose("b"))
        assertEquals(Feedback.HINT, run.state.feedback!!.second)
        assertEquals(1, app.pending())
    }

    @Test
    fun falaSemRedeFicaGuardadaESobeQuandoVolta() = runBlocking {
        val app = app()
        val run = LessonRun(app, "en", lesson)
        run.seen(); run.seen(); run.seen()
        for (answer in listOf(
            Answer.Choose("a"), Answer.Listen("b"), Answer.Order(listOf("I", "am", "Ana")),
            Answer.Typing("hello"), Answer.Match((lesson.lesson.steps[7] as Step.Match).pairs),
        )) {
            run.answer(answer)
            run.proceed()
        }
        server.offline = true
        val failure = runCatching { run.speak("Nice to meet you") }.exceptionOrNull()
        assertEquals(ApiException.Kind.OFFLINE, (failure as ApiException).kind)
        assertEquals("Nice to meet you", LessonRun(app(), "en", lesson).state.heard)

        server.offline = false
        run.speak(run.state.heard!!)
        assertNull(run.state.heard)
        assertEquals(Feedback.CORRECT, run.state.feedback!!.second)
    }

    @Test
    fun sessaoRecusadaPedeSenhaSemPerderAFilaNemODono() = runBlocking {
        val app = app()
        app.login("ana@example.com", "senha-segura-1")
        val run = LessonRun(app, "en", lesson)
        run.seen(); run.seen(); run.seen()
        run.answer(Answer.Choose("a"))
        server.syncStatus = 401
        app.flush()
        assertNull(app.token)
        assertEquals("u1", app.userId)
        assertTrue(app.expired)
        server.syncStatus = 200
        app.login("ana@example.com", "senha-segura-1")
        app.flush()
        assertEquals(0, app.pending())
    }

    @Test
    fun sairApagaOTokenEMandaOAparelhoConhecidoNaProximaEntrada() = runBlocking {
        val app = app()
        app.login("ana@example.com", "senha-segura-1")
        app.logout()
        assertNull(app.token)
        assertNull(app.email)
        app.login("ana@example.com", "senha-segura-1")
        assertEquals("dev", server.requests.last().headers["x-fluengo-device"])
        assertTrue(store.keys("").none { store.get(it)!!.contains("tok") })
    }
}
