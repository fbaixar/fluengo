// Uma lição em andamento: o mesmo caminho do LessonPlayer do site.
package app.fluengo.data

import app.fluengo.domain.Answer
import app.fluengo.domain.Feedback
import app.fluengo.domain.Grade
import app.fluengo.domain.Step
import app.fluengo.domain.Submission
import app.fluengo.domain.currentStep
import app.fluengo.domain.gradeStep
import app.fluengo.domain.resumeSession
import app.fluengo.domain.submit

data class LessonState(
    /** O passo na tela: o atual ou o que acabou de ser corrigido. */
    val step: Step?,
    val feedback: Pair<Step, Feedback>?,
    val done: Int,
    val total: Int,
    val reviewing: Boolean,
    val finished: Boolean,
    /** XP ganho sem conta; com conta, `null`. */
    val xp: Int?,
    /** Fala guardada que espera a correção. */
    val heard: String?,
    /** Muda a cada tela, para o passo recomeçar. */
    val screen: Int,
)

class LessonRun(
    private val app: Fluengo,
    private val courseId: String,
    private val content: LessonResponse,
    private val changed: (LessonState) -> Unit = {},
) {
    private val lesson = content.lesson
    private var session = resumeSession(lesson, content.version, app.savedSession(lesson.id))
    private var feedback: Pair<Step, Feedback>? = null
    private var xp: Int? = null
    private var screen = 0

    var state = snapshot()
        private set

    private fun snapshot(): LessonState {
        val step = feedback?.first ?: currentStep(lesson, session)
        return LessonState(
            step = step,
            feedback = feedback,
            done = lesson.steps.size - session.queue.size,
            total = lesson.steps.size,
            reviewing = step != null && (session.records[step.id]?.returns ?: 0) > 0,
            finished = feedback == null && step == null,
            xp = xp,
            heard = step?.takeIf { it is Step.Speak && feedback == null }?.let { app.heard(lesson.id) },
            screen = screen,
        )
    }

    private fun publish() {
        state = snapshot()
        changed(state)
    }

    /** O passo que espera resposta; `null` enquanto a correção está na tela. */
    private fun waiting() = if (feedback == null) currentStep(lesson, session) else null

    fun seen() {
        val step = waiting() ?: return
        if (step.isExercise) return
        advance(step, Submission.SEEN, null)
    }

    fun answer(answer: Answer) {
        val step = waiting() ?: return
        if (!step.isExercise) return
        advance(step, Submission.of(gradeStep(step, answer)), answer)
    }

    fun skipSpeech() {
        val step = waiting() as? Step.Speak ?: return
        app.keepHeard(lesson.id, null)
        advance(step, Submission.SKIPPED, Answer.Speak(skipped = true))
    }

    /** A fala é corrigida pela API. Se falhar, fica guardada para a próxima tentativa. */
    suspend fun speak(transcript: String) {
        val step = waiting() as? Step.Speak ?: return
        val said = transcript.take(500)
        if (said.isBlank()) return
        app.keepHeard(lesson.id, said)
        publish()
        val result = app.api.speech(SpeechRequest(lesson.id, content.version, step.id, said))
        if (waiting() !== step) return
        app.keepHeard(lesson.id, null)
        val grade = if (result == Grade.CORRECT.wire) Submission.CORRECT else Submission.INCORRECT
        advance(step, grade, Answer.Speak(transcript = said))
    }

    fun proceed() {
        if (feedback == null) return
        feedback = null
        screen++
        publish()
    }

    private fun advance(step: Step, grade: Submission, answer: Answer?) {
        val turn = submit(lesson, session, step.id, grade)
        if (turn.feedback == Feedback.IGNORED) return
        if (answer != null) {
            app.enqueue(
                SyncEvent.Answered(app.eventId(), lesson.id, content.version, step.id, answer, app.now()),
            )
        }
        session = turn.session
        if (session.queue.isEmpty()) {
            // Registra já: sair na última correção não perde a conclusão.
            xp = app.completeLesson(courseId, lesson.id, content.version)
            app.clearSession(lesson.id)
        } else {
            app.saveSession(session)
        }
        if (turn.feedback == Feedback.SEEN || turn.feedback == Feedback.SKIPPED) screen++
        else feedback = step to turn.feedback
        publish()
    }
}
