// Formatos da API (packages/contracts). Sem valores padrão nos pedidos: o que se lê é o que vai.
@file:OptIn(ExperimentalSerializationApi::class)

package app.fluengo.data

import app.fluengo.domain.Answer
import app.fluengo.domain.Lesson
import kotlinx.serialization.ExperimentalSerializationApi
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonClassDiscriminator

@Serializable
data class Course(val id: String, val title: String, val from: String, val locale: String, val levels: List<String>)

@Serializable
data class CoursesResponse(val courses: List<Course>)

@Serializable
data class LessonSummary(
    val id: String,
    val order: Int,
    val title: String,
    val goal: String,
    val minutes: Int,
    val review: String,
)

@Serializable
data class CourseUnit(
    val id: String,
    val course: String,
    val level: String,
    val order: Int,
    val title: String,
    val goal: String,
    val lessons: List<LessonSummary>,
)

@Serializable
data class CourseDetail(val course: Course, val units: List<CourseUnit>)

@Serializable
data class LessonResponse(val lesson: Lesson, val version: String)

@Serializable
data class User(val id: String, val email: String, val role: String)

@Serializable
data class SessionResponse(val user: User, val token: String? = null, val deviceToken: String? = null)

@Serializable
data class CurrentSession(val user: User? = null)

@Serializable
data class CodeRequested(val expiresInSeconds: Int, val requestId: String)

@Serializable
data class Achievement(val id: String, val title: String, val current: Int, val target: Int)

@Serializable
data class ProgressResponse(
    val course: String,
    val level: String,
    val xp: Int,
    val studyDays: Int,
    val weeklyGoal: Int,
    val daysThisWeek: Int,
    val completedLessonIds: List<String>,
    val nextAchievements: List<Achievement>,
)

@Serializable
data class FluiResponse(
    val xp: Int,
    val seeds: Int,
    val stage: String,
    val name: String? = null,
    val displayName: String,
    val affection: Int,
    val reactions: List<String>,
    val owned: List<String>,
    val food: Map<String, Int>,
    val wearing: Map<String, String>,
)

@Serializable
data class SyncResult(val eventId: String, val status: String, val code: String? = null)

@Serializable
data class SyncResponse(val results: List<SyncResult>)

@Serializable
data class ErrorBody(val code: String, val message: String, val fields: List<String>? = null)

@Serializable
data class ApiError(val error: ErrorBody)

@Serializable
data class LoginRequest(val email: String, val password: String, val client: String)

@Serializable
data class CodeRequest(val email: String)

@Serializable
data class ConfirmRequest(
    val requestId: String,
    val email: String,
    val code: String,
    val password: String,
    val client: String,
    val acceptance: Acceptance? = null,
)

/** O que a pessoa marcou ao criar a conta. `adult` só vai verdadeiro. */
@Serializable
data class Acceptance(val adult: Boolean, val marketing: MarketingRequest)

@Serializable
data class MarketingRequest(val granted: Boolean, val textVersion: String)

@Serializable
data class MarketingChoice(val granted: Boolean)

/** Muda quando o texto das novidades mudar de sentido. */
const val MARKETING_TEXT_VERSION = "2026-12-30"

@Serializable
data class SpeechRequest(val lessonId: String, val lessonVersion: String, val stepId: String, val transcript: String)

@Serializable
data class SpeechResponse(val result: String)

@Serializable
@JsonClassDiscriminator("kind")
sealed class SyncEvent {
    abstract val eventId: String
    abstract val lessonId: String

    @Serializable
    @SerialName("answer")
    data class Answered(
        override val eventId: String,
        override val lessonId: String,
        val lessonVersion: String,
        val stepId: String,
        val answer: Answer,
        val occurredAt: String,
    ) : SyncEvent()

    @Serializable
    @SerialName("lessonCompleted")
    data class LessonCompleted(
        override val eventId: String,
        override val lessonId: String,
        val lessonVersion: String,
        val occurredAt: String,
    ) : SyncEvent()
}

@Serializable
data class SyncRequest(val guest: Boolean? = null, val timeZone: String? = null, val events: List<SyncEvent>)
