package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ErrorKind
import app.fluengo.data.ErrorReportRequest
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.ReportReason
import app.fluengo.data.ReplyDrafts
import app.fluengo.data.Transport
import app.fluengo.data.askQuestion
import app.fluengo.data.canSendPost
import app.fluengo.data.deletePost
import app.fluengo.data.errorReportContent
import app.fluengo.data.errorReportId
import app.fluengo.data.markHelped
import app.fluengo.data.questions
import app.fluengo.data.replyToQuestion
import app.fluengo.data.reportError
import app.fluengo.data.reportPost
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private class RecordingTransport : Transport {
    val requests = mutableListOf<HttpRequest>()
    var reply: (HttpRequest) -> HttpResponse = { HttpResponse(204, "") }

    override suspend fun send(request: HttpRequest): HttpResponse {
        requests += request
        return reply(request)
    }
}

class QuestionsApiTest {
    private val questionsJson = """
        {
          "questions": [
            {
              "id": "11111111-1111-4111-8111-111111111111",
              "text": "Como se diz olá?",
              "createdAt": "2026-12-29T12:00:00Z",
              "author": {
                "publicId": "FL-2ABC34",
                "fluiName": "Luna-Flui",
                "initial": "L",
                "country": "BR",
                "badges": []
              },
              "mine": false,
              "answers": [
                {
                  "id": "22222222-2222-4222-8222-222222222222",
                  "text": "Hello.",
                  "createdAt": "2026-12-29T12:05:00Z",
                  "author": {
                    "publicId": "FL-2ABC35",
                    "fluiName": null,
                    "initial": "F",
                    "country": null,
                    "badges": []
                  },
                  "mine": true,
                  "helped": false
                }
              ]
            }
          ],
          "more": true
        }
    """.trimIndent()

    @Test
    fun listaEContinuaComAntesESessao() = runBlocking {
        val transport = RecordingTransport().apply { reply = { HttpResponse(200, questionsJson) } }
        val api = Api("https://api.test", transport, { "pt-BR" }, { "tok" }, { null })

        val first = api.questions("en-pre-a1-u01")
        assertTrue(first.more)
        assertEquals("Luna-Flui", first.questions.single().author?.fluiName)
        assertEquals("Hello.", first.questions.single().answers.single().text)
        val get = transport.requests.single()
        assertEquals("GET", get.method)
        assertEquals("https://api.test/lessons/en-pre-a1-u01/questions", get.url)
        assertEquals("Bearer tok", get.headers["Authorization"])
        assertNull(get.headers["x-fluengo-expected-user"])

        api.questions("en-pre-a1-u01", "11111111-1111-4111-8111-111111111111")
        assertEquals(
            "https://api.test/lessons/en-pre-a1-u01/questions?before=11111111-1111-4111-8111-111111111111",
            transport.requests.last().url,
        )
    }

    @Test
    fun escreveComDonoEIdsDoCliente() = runBlocking {
        val createdQuestion =
            """{"id":"33333333-3333-4333-8333-333333333333","text":"Oi?","createdAt":"2026-12-29T12:10:00Z","author":null,"mine":true,"answers":[]}"""
        val createdAnswer =
            """{"id":"44444444-4444-4444-8444-444444444444","text":"Olá.","createdAt":"2026-12-29T12:11:00Z","author":null,"mine":true,"helped":false}"""
        val helped =
            """{"answer":{"id":"44444444-4444-4444-8444-444444444444","text":"Olá.","createdAt":"2026-12-29T12:11:00Z","author":null,"mine":false,"helped":true}}"""
        val transport = RecordingTransport().apply {
            reply = { request ->
                when {
                    request.url.endsWith("/questions") && request.method == "POST" -> HttpResponse(200, createdQuestion)
                    request.url.endsWith("/answers") -> HttpResponse(200, createdAnswer)
                    request.url.endsWith("/helped") -> HttpResponse(200, helped)
                    else -> HttpResponse(204, "")
                }
            }
        }
        val api = Api("https://api.test", transport, { "pt-BR" }, { "tok" }, { null })

        val question = api.askQuestion(
            "en-pre-a1-u01",
            "33333333-3333-4333-8333-333333333333",
            "Oi?",
            "u1",
        )
        assertEquals("Oi?", question.text)
        val ask = transport.requests.last()
        assertEquals("POST", ask.method)
        assertEquals("https://api.test/lessons/en-pre-a1-u01/questions", ask.url)
        assertEquals("u1", ask.headers["x-fluengo-expected-user"])
        assertEquals("Bearer tok", ask.headers["Authorization"])
        assertEquals("""{"id":"33333333-3333-4333-8333-333333333333","text":"Oi?"}""", ask.body)

        val answer = api.replyToQuestion(
            question.id,
            "44444444-4444-4444-8444-444444444444",
            "Olá.",
            "u1",
        )
        assertEquals("Olá.", answer.text)
        val reply = transport.requests.last()
        assertEquals("https://api.test/questions/${question.id}/answers", reply.url)
        assertEquals("u1", reply.headers["x-fluengo-expected-user"])
        assertEquals(
            """{"id":"44444444-4444-4444-8444-444444444444","text":"Olá."}""",
            reply.body,
        )

        val marked = api.markHelped(answer.id, "u1")
        assertTrue(marked.helped)
        val helpedRequest = transport.requests.last()
        assertEquals("https://api.test/answers/${answer.id}/helped", helpedRequest.url)
        assertNull(helpedRequest.body)
        assertEquals("u1", helpedRequest.headers["x-fluengo-expected-user"])

        api.deletePost(question.id, "u1")
        val deleted = transport.requests.last()
        assertEquals("DELETE", deleted.method)
        assertEquals("https://api.test/posts/${question.id}", deleted.url)
        assertEquals("u1", deleted.headers["x-fluengo-expected-user"])

        api.reportPost(answer.id, ReportReason.SPAM, "u1")
        val reported = transport.requests.last()
        assertEquals("https://api.test/posts/${answer.id}/reports", reported.url)
        assertEquals("""{"reason":"spam"}""", reported.body)
        assertEquals("u1", reported.headers["x-fluengo-expected-user"])
    }

    @Test
    fun avisoDeErroVaiSemContaESemCamposOpcionaisVazios() = runBlocking {
        val transport = RecordingTransport()
        val api = Api("https://api.test", transport, { "pt-BR" }, { "tok" }, { null })
        val id = "55555555-5555-4555-8555-555555555555"
        api.reportError(
            ErrorReportRequest(
                id = id,
                course = "en",
                lessonId = "en-pre-a1-u01-l01",
                lessonVersion = "a".repeat(64),
                kind = ErrorKind.TRANSLATION.wire,
            ),
        )
        val request = transport.requests.single()
        assertEquals("POST", request.method)
        assertEquals("https://api.test/error-reports", request.url)
        assertNull(request.headers["Authorization"])
        assertNull(request.headers["x-fluengo-expected-user"])
        val body = Json.parseToJsonElement(request.body!!).jsonObject
        assertEquals(id, body.getValue("id").jsonPrimitive.content)
        assertEquals("translation", body.getValue("kind").jsonPrimitive.content)
        assertEquals("en", body.getValue("course").jsonPrimitive.content)
        assertEquals("en-pre-a1-u01-l01", body.getValue("lessonId").jsonPrimitive.content)
        assertEquals("a".repeat(64), body.getValue("lessonVersion").jsonPrimitive.content)
        assertFalse(body.containsKey("stepId"))
        assertFalse(body.containsKey("note"))

        api.reportError(
            ErrorReportRequest(
                id = id,
                course = "en",
                lessonId = "en-pre-a1-u01-l01",
                lessonVersion = "a".repeat(64),
                kind = ErrorKind.OTHER.wire,
                stepId = "s03",
                note = "sem áudio",
            ),
        )
        val full = Json.parseToJsonElement(transport.requests.last().body!!).jsonObject
        assertEquals("s03", full.getValue("stepId").jsonPrimitive.content)
        assertEquals("sem áudio", full.getValue("note").jsonPrimitive.content)
    }

    @Test
    fun soEnviaApartirDeTresCaracteresSemEspacos() {
        assertFalse(canSendPost(""))
        assertFalse(canSendPost("   "))
        assertFalse(canSendPost(" a "))
        assertFalse(canSendPost("ab"))
        assertFalse(canSendPost("  ab  "))
        assertTrue(canSendPost("abc"))
        assertTrue(canSendPost("  a b  "))
    }

    @Test
    fun cadaDuvidaGuardaSeuRascunhoEId() {
        var drafts = ReplyDrafts().show("q1").edit("primeira resposta")
        assertEquals("primeira resposta", drafts.textFor())
        drafts = drafts.withId("id-1")
        drafts = drafts.show("q2").edit("outra")
        assertEquals("outra", drafts.textFor())
        assertNull(drafts.idFor())
        drafts = drafts.close().show("q1")
        assertEquals("primeira resposta", drafts.textFor())
        assertEquals("id-1", drafts.idFor())
        drafts = drafts.edit("texto novo")
        assertNull(drafts.idFor())
        drafts = drafts.edit("x".repeat(700))
        assertEquals(600, drafts.textFor().length)
    }

    @Test
    fun avisoDeErroSoMantemIdQuandoOConteudoNaoMuda() {
        var next = 0
        val newId = { next += 1; "id-$next" }
        val first = errorReportContent("translation", " O áudio não toca ")
        val firstSend = errorReportId(null, null, first, newId)
        assertEquals("id-1" to first, firstSend)
        val repeated = errorReportId(
            firstSend.first,
            firstSend.second,
            errorReportContent("translation", "O áudio não toca"),
            newId,
        )
        assertEquals("id-1" to first, repeated)
        val otherKind = errorReportContent("audio", "O áudio não toca")
        val changed = errorReportId(firstSend.first, firstSend.second, otherKind, newId)
        assertEquals("id-2", changed.first)
        val otherNote = errorReportContent("audio", "outra observação")
        val changedNote = errorReportId(changed.first, changed.second, otherNote, newId)
        assertEquals("id-3", changedNote.first)
    }
}
