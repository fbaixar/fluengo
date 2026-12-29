// Dúvidas da lição e aviso de erro: formatos e chamadas da API.
package app.fluengo.data

import kotlinx.serialization.Serializable

@Serializable
data class AnswerPost(
    val id: String,
    val text: String,
    val createdAt: String,
    val author: Person? = null,
    val mine: Boolean,
    val helped: Boolean,
)

@Serializable
data class QuestionPost(
    val id: String,
    val text: String,
    val createdAt: String,
    val author: Person? = null,
    val mine: Boolean,
    val answers: List<AnswerPost> = emptyList(),
)

@Serializable
data class QuestionsResponse(val questions: List<QuestionPost> = emptyList(), val more: Boolean = false)

@Serializable
data class PostRequest(val id: String, val text: String)

@Serializable
data class HelpedResponse(val answer: AnswerPost)

@Serializable
data class PostReportRequest(val reason: String)

@Serializable
data class ErrorReportRequest(
    val id: String,
    val course: String,
    val lessonId: String,
    val lessonVersion: String,
    val kind: String,
    val stepId: String? = null,
    val note: String? = null,
)

enum class ReportReason(val wire: String) {
    OFFENSIVE("offensive"),
    PERSONAL_DATA("personal-data"),
    SPAM("spam"),
    WRONG("wrong"),
    OTHER("other"),
}

enum class ErrorKind(val wire: String) {
    ANSWER("answer"),
    TRANSLATION("translation"),
    AUDIO("audio"),
    TEXT("text"),
    OTHER("other"),
}

private const val EXPECTED_USER = "x-fluengo-expected-user"

suspend fun Api.questions(lessonId: String, before: String? = null): QuestionsResponse {
    val query = if (before == null) "" else "?before=${segment(before)}"
    return read(
        QuestionsResponse.serializer(),
        call("GET", "/lessons/${segment(lessonId)}/questions$query", signed = true),
    )
}

suspend fun Api.askQuestion(lessonId: String, id: String, text: String, owner: String): QuestionPost =
    read(
        QuestionPost.serializer(),
        call(
            "POST",
            "/lessons/${segment(lessonId)}/questions",
            write(PostRequest.serializer(), PostRequest(id, text)),
            signed = true,
            headers = mapOf(EXPECTED_USER to owner),
        ),
    )

suspend fun Api.replyToQuestion(questionId: String, id: String, text: String, owner: String): AnswerPost =
    read(
        AnswerPost.serializer(),
        call(
            "POST",
            "/questions/${segment(questionId)}/answers",
            write(PostRequest.serializer(), PostRequest(id, text)),
            signed = true,
            headers = mapOf(EXPECTED_USER to owner),
        ),
    )

suspend fun Api.markHelped(answerId: String, owner: String): AnswerPost =
    read(
        HelpedResponse.serializer(),
        call(
            "POST",
            "/answers/${segment(answerId)}/helped",
            signed = true,
            headers = mapOf(EXPECTED_USER to owner),
        ),
    ).answer

suspend fun Api.deletePost(postId: String, owner: String) {
    call(
        "DELETE",
        "/posts/${segment(postId)}",
        signed = true,
        headers = mapOf(EXPECTED_USER to owner),
    )
}

suspend fun Api.reportPost(postId: String, reason: ReportReason, owner: String) {
    call(
        "POST",
        "/posts/${segment(postId)}/reports",
        write(PostReportRequest.serializer(), PostReportRequest(reason.wire)),
        signed = true,
        headers = mapOf(EXPECTED_USER to owner),
    )
}

suspend fun Api.reportError(request: ErrorReportRequest) {
    call("POST", "/error-reports", write(ErrorReportRequest.serializer(), request))
}
