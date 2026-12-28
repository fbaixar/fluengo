package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.KeyValue
import app.fluengo.data.LessonRun
import app.fluengo.data.MemoryKeyValue
import app.fluengo.domain.Answer
import app.fluengo.domain.Step
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** O disco do aparelho, com uma foto depois de cada gravação: é onde o processo pode morrer. */
private class Disk(
    store: Map<String, String> = emptyMap(),
    vault: Map<String, String> = emptyMap(),
) {
    val photos = mutableListOf<Pair<Map<String, String>, Map<String, String>>>()
    private val storeData = MemoryKeyValue(store)
    private val vaultData = MemoryKeyValue(vault)

    private fun recording(inner: MemoryKeyValue) = object : KeyValue {
        override fun get(key: String) = inner.get(key)
        override fun keys(prefix: String) = inner.keys(prefix)
        override fun put(key: String, value: String?) {
            inner.put(key, value)
            photo()
        }

        // Uma edição só: ou entra inteira, ou não entra.
        override fun commit(changes: Map<String, String?>) {
            changes.forEach { (key, value) -> inner.put(key, value) }
            photo()
        }
    }

    private fun photo() {
        photos += storeData.snapshot() to vaultData.snapshot()
    }

    fun now() = storeData.snapshot() to vaultData.snapshot()

    val store = recording(storeData)
    val vault = recording(vaultData)
}

private class Queued(val key: String, val kind: String, val step: String?, val eventId: String)

private fun queue(store: Map<String, String>) = store.filterKeys { it.startsWith("queue.") }.map { (key, saved) ->
    val event = Json.parseToJsonElement(saved).jsonObject.getValue("event").jsonObject
    Queued(
        key,
        event.getValue("kind").jsonPrimitive.content,
        event["stepId"]?.jsonPrimitive?.content,
        event.getValue("eventId").jsonPrimitive.content,
    )
}

class OwnershipTest {
    private val server = FakeServer()
    private val content = Cases.lesson
    private val id = content.lesson.id
    private var ids = 0

    private fun app(disk: Disk): Fluengo {
        lateinit var app: Fluengo
        val api = Api("https://api.test", server, { "pt-BR" }, { app.token }, { app.knownDevice })
        app = Fluengo(
            api, disk.store, disk.vault,
            clock = { Instant.parse("2026-03-10T12:00:00Z") },
            zone = { ZoneId.of("America/Sao_Paulo") },
            newId = { "00000000-0000-4000-8000-%012d".format(++ids) },
        )
        return app
    }

    private suspend fun step(run: LessonRun) {
        if (run.state.feedback != null) return run.proceed()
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

    private suspend fun finish(run: LessonRun) {
        var guard = 0
        while (!run.state.finished && guard++ < 50) step(run)
        assertTrue(run.state.finished)
    }

    private fun sentBy(account: String) = server.syncs()
        .filter { it.headers["x-fluengo-expected-user"] == account }
        .flatMap { FakeServer.events(it) }

    @Test
    fun sessaoVencidaNoMeioDaLicaoNaoLevaOProgressoParaOutraConta() = runBlocking {
        val disk = Disk()
        val app = app(disk)
        app.login("a@example.com", "senha-segura-1")
        val run = LessonRun(app, "en", content)
        repeat(4) { step(run) }

        server.userAlive = false
        app.validateSession()
        server.userAlive = true
        finish(run)

        server.account = "u2"
        app.login("b@example.com", "senha-segura-1")
        app.flush()
        assertTrue("A conta B recebeu progresso de A.", sentBy("u2").isEmpty())

        app.logout()
        server.account = "u1"
        app.login("a@example.com", "senha-segura-1")
        app.flush()
        assertEquals(1, sentBy("u1").count { it.getValue("kind").jsonPrimitive.content == "lessonCompleted" })
    }

    @Test
    fun morrerEntreGravacoesNaoDuplicaRespostaNemConclusao() = runBlocking {
        val disk = Disk()
        val first = app(disk)
        first.login("a@example.com", "senha-segura-1")
        disk.photos.clear()
        finish(LessonRun(first, "en", content))
        val exercises = queue(disk.now().first).count { it.kind == "answer" }

        for ((index, photo) in disk.photos.toList().withIndex()) {
            val restored = Disk(photo.first, photo.second)
            if (queue(photo.first).any { it.kind == "lessonCompleted" }) {
                assertFalse("foto $index: concluída, mas a lição ficou aberta", photo.first.containsKey("lesson.u1.$id"))
            } else {
                finish(LessonRun(app(restored), "en", content))
            }
            val events = queue(restored.now().first)
            assertEquals("foto $index: conclusões", 1, events.count { it.kind == "lessonCompleted" })
            assertEquals("foto $index: respostas", exercises, events.count { it.kind == "answer" })
        }
    }

    @Test
    fun respostaPerdidaERepetidaUsaOMesmoEventId() = runBlocking {
        val disk = Disk()
        val run = LessonRun(app(disk), "en", content)
        repeat(3) { step(run) }
        val before = disk.now()
        step(run)
        val original = queue(disk.now().first).single().eventId

        // O processo morreu antes de a gravação chegar ao disco.
        val restored = Disk(before.first, before.second)
        step(LessonRun(app(restored), "en", content))
        assertEquals(original, queue(restored.now().first).single().eventId)
    }

    @Test
    fun morrerDuranteAEntradaNaoDeixaProgressoDeVisitanteParaOutraConta() = runBlocking {
        val disk = Disk()
        val app = app(disk)
        finish(LessonRun(app, "en", content))
        disk.photos.clear()
        app.login("a@example.com", "senha-segura-1")

        for ((index, photo) in disk.photos.withIndex()) {
            if (photo.first["account.id"] == null) continue
            val left = photo.first.keys.filter { it.startsWith("queue.guest.") || it == "guest.history" }
            assertEquals("foto $index: ficou progresso sem dono", emptyList<String>(), left)
        }
    }
}
