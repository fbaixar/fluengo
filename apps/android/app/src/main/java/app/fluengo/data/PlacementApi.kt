// Teste de nível: a correção fica só no servidor; o cliente guarda a tentativa e as perguntas.
package app.fluengo.data

import kotlinx.serialization.Serializable

/** Espelha `learningConfig.placement.maxQuestions` só para o texto do progresso. */
const val PLACEMENT_MAX_QUESTIONS = 12

@Serializable
data class PlacementOption(val id: String, val text: String)

@Serializable
data class PlacementQuestion(val questionId: String, val prompt: String, val options: List<PlacementOption>)

@Serializable
data class PlacementStartRequest(val course: String)

@Serializable
data class PlacementStartResponse(val attemptId: String, val number: Int, val question: PlacementQuestion)

@Serializable
data class PlacementAnswerRequest(
    val attemptId: String,
    val questionId: String,
    val optionId: String? = null,
    val dontKnow: Boolean? = null,
)

@Serializable
data class PlacementAnswerResponse(
    val done: Boolean,
    val number: Int? = null,
    val question: PlacementQuestion? = null,
    val level: String? = null,
    val suggestedLessonId: String? = null,
)

sealed interface PlacementReply {
    data class Next(val number: Int, val question: PlacementQuestion) : PlacementReply
    data class Result(val level: String, val suggestedLessonId: String) : PlacementReply
}

fun PlacementAnswerResponse.reply(): PlacementReply {
    if (!done) {
        val number = number
        val question = question
        if (number != null && question != null) return PlacementReply.Next(number, question)
    } else {
        val level = level
        val suggested = suggestedLessonId
        if (level != null && suggested != null) return PlacementReply.Result(level, suggested)
    }
    throw ApiException(ApiException.Kind.INVALID)
}

fun optionPlacement(attemptId: String, questionId: String, optionId: String) =
    PlacementAnswerRequest(attemptId = attemptId, questionId = questionId, optionId = optionId)

fun dontKnowPlacement(attemptId: String, questionId: String) =
    PlacementAnswerRequest(attemptId = attemptId, questionId = questionId, dontKnow = true)

enum class PlacementFailure { OFFLINE, LIMIT, EXPIRED, UNAVAILABLE, OTHER }

fun classifyPlacement(error: ApiException, answering: Boolean): PlacementFailure = when {
    error.kind == ApiException.Kind.OFFLINE -> PlacementFailure.OFFLINE
    error.code == "RATE_LIMITED" -> PlacementFailure.LIMIT
    error.code == "NOT_FOUND" -> if (answering) PlacementFailure.EXPIRED else PlacementFailure.UNAVAILABLE
    error.code == "VALIDATION_FAILED" && answering -> PlacementFailure.EXPIRED
    else -> PlacementFailure.OTHER
}

suspend fun Api.startPlacement(owner: String, course: String): PlacementStartResponse =
    read(
        PlacementStartResponse.serializer(),
        call(
            "POST",
            "/placement",
            write(PlacementStartRequest.serializer(), PlacementStartRequest(course)),
            signed = true,
            headers = mapOf("x-fluengo-expected-user" to owner),
        ),
    )

suspend fun Api.answerPlacement(owner: String, request: PlacementAnswerRequest): PlacementReply =
    read(
        PlacementAnswerResponse.serializer(),
        call(
            "POST",
            "/placement/answers",
            write(PlacementAnswerRequest.serializer(), request),
            signed = true,
            headers = mapOf("x-fluengo-expected-user" to owner),
        ),
    ).reply()
