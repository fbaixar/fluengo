package app.fluengo

import app.fluengo.data.ApiError
import app.fluengo.data.CodeRequest
import app.fluengo.data.CodeRequested
import app.fluengo.data.ConfirmRequest
import app.fluengo.data.CourseDetail
import app.fluengo.data.CoursesResponse
import app.fluengo.data.CurrentSession
import app.fluengo.data.FluiResponse
import app.fluengo.data.LessonResponse
import app.fluengo.data.LoginRequest
import app.fluengo.data.ProgressResponse
import app.fluengo.data.SessionResponse
import app.fluengo.data.SpeechRequest
import app.fluengo.data.SpeechResponse
import app.fluengo.data.SyncRequest
import app.fluengo.data.SyncResponse
import app.fluengo.domain.Answer
import app.fluengo.domain.Grade
import app.fluengo.domain.GuestLesson
import app.fluengo.domain.LESSON_ATTEMPTS
import app.fluengo.domain.Lesson
import app.fluengo.domain.Session
import app.fluengo.domain.Step
import app.fluengo.domain.Submission
import app.fluengo.domain.gradeStep
import app.fluengo.domain.lessonXp
import app.fluengo.domain.normalize
import app.fluengo.domain.resumeSession
import app.fluengo.domain.stageFor
import app.fluengo.domain.startSession
import app.fluengo.domain.stripAccents
import app.fluengo.domain.submit
import java.io.File
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Test

/** Os mesmos casos que o `npm test` confere do lado do TypeScript. */
object Cases {
    val root: JsonObject =
        Json.parseToJsonElement(File("../parity/cases.json").readText()).jsonObject

    /** Sem tolerar campo desconhecido: contrato novo obriga a mudar o Kotlin. */
    val strict = Json { explicitNulls = false }

    fun <T> read(serializer: KSerializer<T>, element: JsonElement): T =
        strict.decodeFromJsonElement(serializer, element)

    val wire get() = root.getValue("wire").jsonObject
    val lesson get() = read(LessonResponse.serializer(), wire.getValue("lesson"))
}

private fun JsonObject.text(key: String) = getValue(key).jsonPrimitive.content

class ParityTest {
    private val root = Cases.root

    @Test
    fun normalizaComoOTypeScript() {
        for (item in root.getValue("text").jsonArray.map { it.jsonObject }) {
            val input = item.text("input")
            assertEquals(input, item.text("normalize"), normalize(input))
            assertEquals(input, item.text("stripAccents"), stripAccents(input))
        }
    }

    @Test
    fun corrigeComoOTypeScript() {
        for (item in root.getValue("grades").jsonArray.map { it.jsonObject }) {
            val step = Cases.read(Step.serializer(), item.getValue("step"))
            val answer = Cases.read(Answer.serializer(), item.getValue("answer"))
            assertEquals(item.toString(), item.text("result"), gradeStep(step, answer, item.text("course")).wire)
        }
    }

    @Test
    fun andaNaLicaoComoOTypeScript() {
        assertEquals(root.getValue("attempts").jsonPrimitive.int, LESSON_ATTEMPTS)
        val (lesson, _) = Cases.lesson
        val version = "a".repeat(64)
        for (script in root.getValue("sessions").jsonArray.map { it.jsonObject }) {
            var session = startSession(lesson, version)
            for ((index, move) in script.getValue("steps").jsonArray.map { it.jsonObject }.withIndex()) {
                val grade = Submission.of(move.text("grade"))
                val next = submit(lesson, session, move.text("stepId"), grade)
                val label = "${script.text("name")} #$index"
                assertEquals(label, move.text("feedback"), next.feedback.wire)
                assertEquals(label, Cases.read(Session.serializer(), move.getValue("session")), next.session)
                session = next.session
            }
        }
    }

    @Test
    fun retomaComoOTypeScript() {
        val lesson: Lesson = Cases.lesson.lesson
        for (item in root.getValue("resumes").jsonArray.map { it.jsonObject }) {
            val saved = Cases.read(Session.serializer(), item.getValue("saved"))
            val queue = item.getValue("queue").jsonArray.map { it.jsonPrimitive.content }
            assertEquals(item.text("name"), queue, resumeSession(lesson, "a".repeat(64), saved).queue)
        }
    }

    @Test
    fun daXpEFaseSemContaComoOTypeScript() {
        val history = mutableListOf<GuestLesson>()
        for (item in root.getValue("guestXp").jsonArray.map { it.jsonObject }) {
            val xp = lessonXp(history, item.text("lessonId"), item.text("day"))
            assertEquals(item.toString(), item.getValue("xp").jsonPrimitive.int, xp)
            history += GuestLesson(item.text("lessonId"), "en", item.text("day"), xp)
        }
        for (item in root.getValue("stages").jsonArray.map { it.jsonObject }) {
            val stage = stageFor(
                item.getValue("xp").jsonPrimitive.int,
                item.getValue("hatched").jsonPrimitive.boolean,
            )
            assertEquals(item.toString(), item.text("stage"), stage)
        }
    }

    @Test
    fun leAsRespostasDaApi() {
        val wire = Cases.wire
        fun <T> read(serializer: KSerializer<T>, key: String) = Cases.read(serializer, wire.getValue(key))
        read(CoursesResponse.serializer(), "courses")
        read(CourseDetail.serializer(), "course")
        read(LessonResponse.serializer(), "lesson")
        read(SessionResponse.serializer(), "session")
        read(CurrentSession.serializer(), "currentSession")
        read(CodeRequested.serializer(), "codeRequested")
        read(ProgressResponse.serializer(), "progress")
        read(FluiResponse.serializer(), "flui")
        read(SyncResponse.serializer(), "syncResponse")
        read(ApiError.serializer(), "error")
        read(SpeechResponse.serializer(), "speechResponse")
        assertEquals(9, Cases.lesson.lesson.steps.size)
    }

    @Test
    fun escreveOsPedidosComoOContrato() {
        fun <T> same(serializer: KSerializer<T>, key: String) {
            val expected = Cases.wire.getValue(key)
            val written = Cases.strict.encodeToJsonElement(serializer, Cases.read(serializer, expected))
            assertEquals(key, expected, written)
        }
        same(LoginRequest.serializer(), "loginRequest")
        same(CodeRequest.serializer(), "codeRequest")
        same(ConfirmRequest.serializer(), "confirmRequest")
        same(SpeechRequest.serializer(), "speechRequest")
        same(SyncRequest.serializer(), "syncRequest")
        assertEquals(Grade.SKIPPED.wire, "skipped")
    }
}
