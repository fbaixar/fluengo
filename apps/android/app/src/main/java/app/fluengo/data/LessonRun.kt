// Uma lição em andamento: o mesmo caminho do LessonPlayer do site.
package app.fluengo.data

import app.fluengo.domain.Answer
import app.fluengo.domain.Feedback
import app.fluengo.domain.Grade
import app.fluengo.domain.Step
import app.fluengo.domain.StepRecord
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
    val accuracy: Int? = null,
)

internal fun accuracyPercent(records: Collection<StepRecord>): Int? {
    val answered = records.filterNot { it.skipped }
    if (answered.isEmpty()) return null
    return Math.round(100.0 * answered.count { it.solved && it.errors == 0 } / answered.size).toInt()
}

class LessonRun(
    private val app: Fluengo,
    private val courseId: String,
    private val content: LessonResponse,
    private val changed: (LessonState) -> Unit = {},
) {
    private val lesson = content.lesson

    /** Quem abriu a lição é o dono de tudo o que ela gravar, mesmo que a sessão vença no meio. */
    val owner = app.owner
    private var saved = open()
    private var feedback: Pair<Step, Feedback>? = null
    private var xp: Int? = null
    private var screen = 0

    var state = snapshot()
        private set

    private fun open(): SavedRun {
        val kept = app.savedRun(owner, lesson.id)
        val session = resumeSession(lesson, content.version, kept?.session)
        if (kept != null && session === kept.session) return kept
        return SavedRun(app.newRun(), 0, session).also { app.startRun(owner, it) }
    }

    private val session get() = saved.session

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
            heard = step?.takeIf { it is Step.Speak && feedback == null }?.let { app.heard(owner, lesson.id) },
            screen = screen,
            accuracy = if (step == null) accuracyPercent(session.records.values) else null,
        )
    }

    private fun publish() {
        state = snapshot()
        changed(state)
    }

    /**
     * O passo que espera resposta; `null` enquanto a correção está na tela ou depois que outra
     * conta assumiu o aparelho.
     */
    private fun waiting() = if (feedback == null && app.owner == owner) currentStep(lesson, session) else null

    fun seen(stepId: String? = null) {
        val step = waiting() ?: return
        // O toque repetido na tela que está saindo ainda carrega o passo anterior: não vale.
        if (stepId != null && step.id != stepId) return
        if (step.isExercise) return
        advance(step, Submission.SEEN, null)
    }

    fun answer(answer: Answer) {
        val step = waiting() ?: return
        if (!step.isExercise) return
        advance(step, Submission.of(gradeStep(step, answer, courseId)), answer)
    }

    fun skipSpeech() {
        val step = waiting() as? Step.Speak ?: return
        advance(step, Submission.SKIPPED, Answer.Speak(skipped = true))
    }

    /** A fala é corrigida pela API. Se falhar, fica guardada para a próxima tentativa. */
    suspend fun speak(transcript: String) {
        val step = waiting() as? Step.Speak ?: return
        val said = transcript.take(500)
        if (said.isBlank()) return
        app.keepHeard(owner, lesson.id, said)
        publish()
        val result = app.api.speech(SpeechRequest(lesson.id, content.version, step.id, said))
        if (waiting() !== step) return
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
        val event = answer?.let {
            val id = app.eventId("${saved.run}/${saved.turn}")
            SyncEvent.Answered(id, lesson.id, content.version, step.id, it, app.now())
        }
        val next = SavedRun(saved.run, saved.turn + 1, turn.session)
        // Grava já: sair na última correção não perde a conclusão.
        app.record(owner, courseId, next, content.version, event)?.let { xp = it }
        saved = next
        if (turn.feedback == Feedback.SEEN || turn.feedback == Feedback.SKIPPED) screen++
        else feedback = step to turn.feedback
        publish()
    }
}
