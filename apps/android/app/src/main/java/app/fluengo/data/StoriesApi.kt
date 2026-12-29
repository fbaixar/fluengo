// Histórias e a marca local de leitura. Sem tela e sem classes do Android.
package app.fluengo.data

import app.fluengo.domain.LESSON_ATTEMPTS
import kotlinx.serialization.Serializable

@Serializable
data class StoryTitle(val target: String, val pt: String)

@Serializable
data class StoryCharacter(val id: String, val name: String, val role: String)

@Serializable
data class StoryLine(val speaker: String, val target: String, val pt: String, val say: String? = null)

@Serializable
data class StoryGlossary(val target: String, val pt: String)

@Serializable
data class StoryOption(val id: String, val text: String)

@Serializable
data class StoryQuestion(
    val id: String,
    val type: String,
    val prompt: String,
    val options: List<StoryOption>,
    val answerId: String,
    val hint: String,
    val explain: String,
    val target: String? = null,
)

@Serializable
data class StoryScene(val id: String, val lines: List<StoryLine>, val question: StoryQuestion? = null)

@Serializable
data class Story(
    val id: String,
    val course: String,
    val level: String,
    val fromUnitId: String,
    val title: StoryTitle,
    val summary: String,
    val minutes: Int,
    val review: String,
    val characters: List<StoryCharacter>,
    val glossary: List<StoryGlossary>,
    val scenes: List<StoryScene>,
)

@Serializable
data class StorySummary(
    val id: String,
    val level: String,
    val fromUnitId: String,
    val title: StoryTitle,
    val summary: String,
    val minutes: Int,
    val review: String,
)

@Serializable
data class StoriesResponse(val stories: List<StorySummary>)

@Serializable
data class StoryResponse(val story: Story, val version: String)

@Serializable
data class StoryCompletedRequest(
    val eventId: String,
    val course: String,
    val storyId: String,
    val occurredAt: String,
)

@Serializable
data class StoryCompletedResponse(val eventId: String, val xpAwarded: Int)

suspend fun Api.stories(course: String): List<StorySummary> =
    read(StoriesResponse.serializer(), call("GET", "/courses/${segment(course)}/stories")).stories

suspend fun Api.story(id: String): StoryResponse =
    read(StoryResponse.serializer(), call("GET", "/stories/${segment(id)}"))

suspend fun Api.completeStory(owner: String, request: StoryCompletedRequest): StoryCompletedResponse =
    read(
        StoryCompletedResponse.serializer(),
        call(
            "POST",
            "/progress/stories",
            write(StoryCompletedRequest.serializer(), request),
            signed = true,
            headers = mapOf("x-fluengo-expected-user" to owner),
        ),
    )

/** Sessão vencida na conclusão: dá para entrar na conta e reenviar o mesmo pedido. */
fun storyNeedsAccount(error: ApiException): Boolean =
    error.kind == ApiException.Kind.SERVER && error.code == "UNAUTHENTICATED"

enum class StoryState { NEW, READING, READ }

/** Nova, em andamento ou lida, como o site guarda: separado por dono, curso e história. */
class StoryMarks(private val store: KeyValue) {
    fun state(owner: String, course: String, storyId: String): StoryState =
        when (store.get(key(owner, course, storyId))) {
            "read" -> StoryState.READ
            "reading" -> StoryState.READING
            else -> StoryState.NEW
        }

    fun opened(owner: String, course: String, storyId: String) {
        val key = key(owner, course, storyId)
        if (store.get(key) == "read") return
        store.put(key, "reading")
    }

    fun read(owner: String, course: String, storyId: String) {
        store.put(key(owner, course, storyId), "read")
    }

    private fun key(owner: String, course: String, storyId: String) = "stories.$owner.$course.$storyId"
}

/** Pergunta de compreensão: duas tentativas; na última mostra a resposta e a explicação. */
data class StoryAnswer(
    val chosen: String? = null,
    val misses: Int = 0,
    val right: Boolean = false,
    val asked: Boolean = false,
) {
    val resolved get() = right || misses >= LESSON_ATTEMPTS

    fun choose(optionId: String) = copy(chosen = optionId, asked = false)

    fun check(answerId: String): StoryAnswer {
        val pick = chosen ?: return copy(asked = true)
        if (pick == answerId) return copy(right = true, asked = false)
        val total = misses + 1
        return copy(
            misses = total,
            chosen = if (total < LESSON_ATTEMPTS) null else chosen,
            asked = false,
        )
    }
}
