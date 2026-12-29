package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.StoryAnswer
import app.fluengo.data.StoryCompletedRequest
import app.fluengo.data.StoryMarks
import app.fluengo.data.StoryState
import app.fluengo.data.Transport
import app.fluengo.data.completeStory
import app.fluengo.data.stories
import app.fluengo.data.story
import app.fluengo.data.storyNeedsAccount
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class StoriesTest {
    private val listJson =
        """{"stories":[{"id":"en-story-one","level":"a1","fromUnitId":"en-a1-u01","title":{"target":"Just a coffee","pt":"Só um café"},"summary":"Resumo","minutes":5,"review":"ai-reviewed"}]}"""
    private val storyJson =
        """{"story":{"id":"en-story-one","course":"en","level":"a1","fromUnitId":"en-a1-u01","title":{"target":"Just a coffee","pt":"Só um café"},"summary":"Resumo","minutes":5,"review":"ai-reviewed","characters":[{"id":"ana","name":"Ana","role":"Cliente"}],"glossary":[{"target":"coffee","pt":"café"}],"scenes":[{"id":"c01","lines":[{"speaker":"narration","target":"Morning.","pt":"Manhã."},{"speaker":"ana","target":"A coffee, please.","pt":"Um café, por favor.","say":"a coffee please"}],"question":{"id":"s01","type":"choose","prompt":"O que ela pede?","options":[{"id":"a","text":"Um café"},{"id":"b","text":"Uma conta"}],"answerId":"a","hint":"Pista","explain":"Ela pede café."}}]},"version":"v1"}"""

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
    fun leListaEHistoria() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        val client = api(requests) { request ->
            when {
                request.method == "GET" && request.url == "https://api.test/courses/en/stories" ->
                    HttpResponse(200, listJson)
                request.method == "GET" && request.url == "https://api.test/stories/en-story-one" ->
                    HttpResponse(200, storyJson)
                else -> error("pedido inesperado: ${request.method} ${request.url}")
            }
        }
        val stories = client.stories("en")
        assertEquals(1, stories.size)
        assertEquals("Just a coffee", stories.single().title.target)
        assertEquals("Só um café", stories.single().title.pt)
        assertEquals(5, stories.single().minutes)

        val content = client.story("en-story-one")
        assertEquals("v1", content.version)
        assertEquals("en", content.story.course)
        val line = content.story.scenes.single().lines[1]
        assertEquals("ana", line.speaker)
        assertEquals("a coffee please", line.say)
        val question = content.story.scenes.single().question!!
        assertEquals("s01", question.id)
        assertEquals("choose", question.type)
        assertEquals(listOf("a", "b"), question.options.map { it.id })
        assertEquals(2, requests.size)
    }

    @Test
    fun concluiHistoriaComEventoEstavelEReenvio() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        var calls = 0
        val client = api(requests, token = "tok-u1") { request ->
            calls++
            assertEquals("POST", request.method)
            assertEquals("https://api.test/progress/stories", request.url)
            assertEquals("u1", request.headers["x-fluengo-expected-user"])
            assertEquals("Bearer tok-u1", request.headers["Authorization"])
            if (calls == 1) {
                HttpResponse(503, """{"error":{"code":"INTERNAL_ERROR","message":"x"}}""")
            } else {
                HttpResponse(200, """{"eventId":"e1","xpAwarded":10}""")
            }
        }
        val request = StoryCompletedRequest("e1", "en", "en-story-one", "2026-03-10T12:00:00Z")
        val failure = runCatching { client.completeStory("u1", request) }.exceptionOrNull()
        assertTrue(failure is ApiException)
        val done = client.completeStory("u1", request)
        assertEquals("e1", done.eventId)
        assertEquals(10, done.xpAwarded)
        assertEquals(2, requests.size)
        val first = Json.parseToJsonElement(requests[0].body!!).jsonObject
        val second = Json.parseToJsonElement(requests[1].body!!).jsonObject
        assertEquals(first, second)
        assertEquals("e1", second.getValue("eventId").jsonPrimitive.content)
        assertEquals("en", second.getValue("course").jsonPrimitive.content)
        assertEquals("en-story-one", second.getValue("storyId").jsonPrimitive.content)
        assertEquals("2026-03-10T12:00:00Z", second.getValue("occurredAt").jsonPrimitive.content)
    }

    @Test
    fun marcaNovaEmAndamentoELida() {
        val marks = StoryMarks(MemoryKeyValue())
        assertEquals(StoryState.NEW, marks.state("guest", "en", "s1"))
        marks.opened("guest", "en", "s1")
        assertEquals(StoryState.READING, marks.state("guest", "en", "s1"))
        marks.opened("guest", "en", "s1")
        assertEquals(StoryState.READING, marks.state("guest", "en", "s1"))
        marks.read("guest", "en", "s1")
        assertEquals(StoryState.READ, marks.state("guest", "en", "s1"))
        marks.opened("guest", "en", "s1")
        assertEquals(StoryState.READ, marks.state("guest", "en", "s1"))
        assertEquals(StoryState.NEW, marks.state("u1", "en", "s1"))
    }

    @Test
    fun conclusaoComSessaoVencidaPedeContaEFalhaComumNao() {
        assertTrue(storyNeedsAccount(ApiException(ApiException.Kind.SERVER, "UNAUTHENTICATED")))
        assertFalse(storyNeedsAccount(ApiException(ApiException.Kind.SERVER, "INTERNAL_ERROR")))
        assertFalse(storyNeedsAccount(ApiException(ApiException.Kind.SERVER, "ACCOUNT_CHANGED")))
        assertFalse(storyNeedsAccount(ApiException(ApiException.Kind.OFFLINE)))
        assertFalse(storyNeedsAccount(ApiException(ApiException.Kind.INVALID)))
    }

    @Test
    fun respostasDaHistoriaSeguemAsDuasTentativas() {
        var answer = StoryAnswer()
        assertFalse(answer.resolved)
        answer = answer.check("a")
        assertTrue(answer.asked)
        assertFalse(answer.resolved)

        answer = answer.choose("b").check("a")
        assertEquals(1, answer.misses)
        assertNull(answer.chosen)
        assertFalse(answer.resolved)

        answer = answer.choose("c").check("a")
        assertEquals(2, answer.misses)
        assertTrue(answer.resolved)
        assertEquals("c", answer.chosen)

        answer = StoryAnswer().choose("a").check("a")
        assertTrue(answer.right)
        assertTrue(answer.resolved)
        assertEquals(0, answer.misses)
    }
}
