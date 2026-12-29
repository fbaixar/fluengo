package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.PlacementFailure
import app.fluengo.data.PlacementReply
import app.fluengo.data.Transport
import app.fluengo.data.answerPlacement
import app.fluengo.data.classifyPlacement
import app.fluengo.data.dontKnowPlacement
import app.fluengo.data.optionPlacement
import app.fluengo.data.startPlacement
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PlacementTest {
    private val startJson =
        """{"attemptId":"a1","number":1,"question":{"questionId":"en-p001","prompt":"O que você diz?","options":[{"id":"a","text":"Good morning!"},{"id":"b","text":"Good night!"}]}}"""
    private val nextJson =
        """{"done":false,"number":2,"question":{"questionId":"en-p002","prompt":"Complete","options":[{"id":"a","text":"I'm"},{"id":"b","text":"You"}]}}"""
    private val resultJson = """{"done":true,"level":"a1","suggestedLessonId":"en-a1-u01-l01"}"""

    private fun api(
        requests: MutableList<HttpRequest>,
        token: String? = null,
        answer: (HttpRequest) -> HttpResponse,
    ) = Api(
        "https://api.test",
        Transport { request ->
            requests += request
            answer(request)
        },
        { "pt-BR" },
        { token },
        { null },
    )

    @Test
    fun comecaComGuestNoCabecalhoEMandaSoOCurso() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        val client = api(requests) { request ->
            assertEquals("POST", request.method)
            assertEquals("https://api.test/placement", request.url)
            assertEquals("guest", request.headers["x-fluengo-expected-user"])
            assertFalse(request.headers.containsKey("Authorization"))
            HttpResponse(200, startJson)
        }
        val first = client.startPlacement("guest", "en")
        assertEquals("a1", first.attemptId)
        assertEquals(1, first.number)
        assertEquals("en-p001", first.question.questionId)
        assertEquals(2, first.question.options.size)
        val body = Json.parseToJsonElement(requests.single().body!!).jsonObject
        assertEquals(setOf("course"), body.keys)
        assertEquals("en", body.getValue("course").jsonPrimitive.content)
    }

    @Test
    fun respondeComOpcaoEDepoisNaoSei() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        var calls = 0
        val client = api(requests, token = "tok-u1") { request ->
            assertEquals("POST", request.method)
            assertEquals("https://api.test/placement/answers", request.url)
            assertEquals("u1", request.headers["x-fluengo-expected-user"])
            assertEquals("Bearer tok-u1", request.headers["Authorization"])
            calls++
            HttpResponse(200, if (calls == 1) nextJson else resultJson)
        }
        val next = client.answerPlacement("u1", optionPlacement("a1", "en-p001", "a"))
        val nextReply = next as PlacementReply.Next
        assertEquals(2, nextReply.number)
        assertEquals("en-p002", nextReply.question.questionId)

        val result = client.answerPlacement("u1", dontKnowPlacement("a1", "en-p002"))
        val resultReply = result as PlacementReply.Result
        assertEquals("a1", resultReply.level)
        assertEquals("en-a1-u01-l01", resultReply.suggestedLessonId)

        val first = Json.parseToJsonElement(requests[0].body!!).jsonObject
        assertEquals(setOf("attemptId", "questionId", "optionId"), first.keys)
        assertEquals("a", first.getValue("optionId").jsonPrimitive.content)
        val second = Json.parseToJsonElement(requests[1].body!!).jsonObject
        assertEquals(setOf("attemptId", "questionId", "dontKnow"), second.keys)
        assertTrue(second.getValue("dontKnow").jsonPrimitive.content.toBoolean())
    }

    @Test
    fun recusaRespostaForaDoContrato() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        val client = api(requests) { HttpResponse(200, """{"done":true,"level":"a1"}""") }
        val failure = runCatching {
            client.answerPlacement("guest", dontKnowPlacement("a1", "en-p001"))
        }.exceptionOrNull()
        assertTrue(failure is ApiException)
        assertEquals(ApiException.Kind.INVALID, (failure as ApiException).kind)
    }

    @Test
    fun classificaAsFalhasDoTeste() {
        assertEquals(
            PlacementFailure.OFFLINE,
            classifyPlacement(ApiException(ApiException.Kind.OFFLINE), answering = true),
        )
        assertEquals(
            PlacementFailure.LIMIT,
            classifyPlacement(ApiException(ApiException.Kind.SERVER, "RATE_LIMITED"), answering = true),
        )
        assertEquals(
            PlacementFailure.EXPIRED,
            classifyPlacement(ApiException(ApiException.Kind.SERVER, "NOT_FOUND"), answering = true),
        )
        assertEquals(
            PlacementFailure.UNAVAILABLE,
            classifyPlacement(ApiException(ApiException.Kind.SERVER, "NOT_FOUND"), answering = false),
        )
        assertEquals(
            PlacementFailure.EXPIRED,
            classifyPlacement(ApiException(ApiException.Kind.SERVER, "VALIDATION_FAILED"), answering = true),
        )
        assertEquals(
            PlacementFailure.OTHER,
            classifyPlacement(ApiException(ApiException.Kind.SERVER, "VALIDATION_FAILED"), answering = false),
        )
        assertEquals(
            PlacementFailure.OTHER,
            classifyPlacement(ApiException(ApiException.Kind.INVALID), answering = true),
        )
        val option = optionPlacement("a1", "en-p001", "b")
        assertEquals("b", option.optionId)
        assertNull(option.dontKnow)
        val unknown = dontKnowPlacement("a1", "en-p001")
        assertNull(unknown.optionId)
        assertEquals(true, unknown.dontKnow)
    }
}
