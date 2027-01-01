// Praticar: revisão do dia e jogo de pares.
package app.fluengo.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.ApiException
import app.fluengo.data.Course
import app.fluengo.data.Fluengo
import app.fluengo.data.GamePair
import app.fluengo.data.GameWord
import app.fluengo.data.LessonSummary
import app.fluengo.data.REVIEW_ATTEMPTS
import app.fluengo.data.ROUND_SIZE
import app.fluengo.data.ReadyRounds
import app.fluengo.data.ReviewAnswerRequest
import app.fluengo.data.ReviewAnswerResponse
import app.fluengo.data.ReviewItem
import app.fluengo.data.ReviewOutbox
import app.fluengo.data.TooFewWords
import app.fluengo.data.buildRounds
import app.fluengo.data.gameWords
import app.fluengo.data.gradeReview
import app.fluengo.data.hintParts
import app.fluengo.data.limitQueue
import app.fluengo.data.randomSeed
import app.fluengo.data.reviewAnswer
import app.fluengo.data.reviewQueue
import app.fluengo.data.reviewRefused
import app.fluengo.data.wireGrade
import app.fluengo.domain.Grade
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

internal val practiceMenu = listOf(
    MenuEntry(R.string.practice_review_title, R.string.practice_review_menu, "practice/review"),
    MenuEntry(R.string.practice_pairs_title, R.string.practice_pairs_menu, "practice/game"),
)

internal fun NavGraphBuilder.practiceRoutes(screens: Screens) {
    composable("practice/review") { PracticeReviewRoute(screens) }
    composable("practice/game") { PracticeGameRoute(screens) }
}

@Composable
fun PracticeAccountNeeded(back: () -> Unit, onAccount: () -> Unit) {
    Page {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.practice_review_account_title))
        Speech(R.drawable.flui_acenando) {
            Text(stringResource(R.string.practice_review_account_text))
        }
        PrimaryButton(stringResource(R.string.practice_account_action), onAccount)
    }
}

@Composable
internal fun AccountExpired(back: () -> Unit, signIn: () -> Unit) {
    Problem(
        title = stringResource(R.string.expired_title),
        text = stringResource(R.string.expired_text),
        retry = signIn,
        back = back,
        retryLabel = stringResource(R.string.sign_in),
    )
}

@Composable
private fun PracticeReviewRoute(screens: Screens) {
    val app = screens.app
    if (app.userId == null) {
        PracticeAccountNeeded(back = screens.back, onAccount = { screens.open("account") })
        return
    }
    if (app.expired) {
        AccountExpired(back = screens.back, signIn = { screens.open("account") })
        return
    }
    val courseId = app.courseId.orEmpty()
    val reconnects = screens.reconnects()
    val model = viewModel(key = "review:${app.owner}:$courseId") { ReviewModel(app, courseId) }
    val started = model.started
    if (started == null) {
        val load = loading("practice:review:${app.owner}:$courseId", reconnects) { model.load() }
        // Ao terminar, o modelo já tem a revisão e esta tela dá lugar a ela.
        Loaded(load, back = screens.back) { Loading() }
        return
    }
    DisposableEffect(Unit) { onDispose { screens.voice.stop() } }
    ReviewRunScreen(
        course = started.course,
        run = started.run,
        listen = { text, done -> screens.voice.speak(text, started.course.locale, done) },
        back = screens.back,
        home = screens.home,
        reconnects = reconnects,
    )
}

internal data class StartedReview(val course: Course, val run: ReviewRun)

/** A revisão sobrevive à rotação e à ida à conta: recarregar a fila perderia o que já foi feito. */
internal class ReviewModel(private val app: Fluengo, private val courseId: String) : ViewModel() {
    private val owner = app.owner
    var started by mutableStateOf<StartedReview?>(null)
        private set

    /** Somadas entre tentativas: a resposta recusada já saiu do aparelho. */
    private var refused = 0

    suspend fun load() {
        val course = app.api.course(courseId).course
        // O que ficou guardado sobe antes; o que ainda não subiu não é perguntado de novo.
        val outbox = app.reviewOutbox(owner)
        refused += outbox.deliver { app.api.reviewAnswer(owner, it) }
        val waiting = outbox.all().map { it.itemId }.toSet()
        val items = app.api.reviewQueue(courseId).filter { it.itemId !in waiting }
        val run = ReviewRun(
            items = items,
            submit = { app.api.reviewAnswer(owner, it) },
            scope = viewModelScope,
            outbox = outbox,
            refusedBefore = refused,
        )
        started = StartedReview(course, run)
    }
}

@Composable
private fun courseLanguage(course: Course): String = stringResource(
    when (course.locale) {
        "en-US" -> R.string.language_en
        "es-CO" -> R.string.language_es_name
        "it-IT" -> R.string.language_it
        else -> R.string.language_pt_name
    },
)

@Composable
private fun audienceLanguage(course: Course): String = stringResource(
    when (course.from) {
        "pt-BR" -> R.string.language_pt_name
        "en-US" -> R.string.language_en
        else -> R.string.language_es_name
    },
)

@Composable
private fun ListenButton(text: String, languageName: String, listen: (String, (Boolean) -> Unit) -> Unit) {
    var failed by remember(text) { mutableStateOf(false) }
    Column {
        TextButton(
            onClick = {
                failed = false
                listen(text) { ok -> failed = !ok }
            },
            modifier = Modifier.heightIn(min = 48.dp),
        ) {
            Icon(Glyph.speaker, null)
            Text(stringResource(R.string.practice_listen_word), Modifier.padding(start = 8.dp))
        }
        if (failed) Status(stringResource(R.string.voice_failed, languageName, text))
    }
}

internal data class PendingReview(
    val request: ReviewAnswerRequest,
    val index: Int,
    val sending: Boolean = false,
    val failure: ApiException? = null,
)

/** A revisão em andamento: o que foi escrito, corrigido e enviado. O reenvio usa o mesmo `eventId`. */
internal class ReviewRun(
    items: List<ReviewItem>,
    private val submit: suspend (ReviewAnswerRequest) -> ReviewAnswerResponse,
    private val scope: CoroutineScope,
    private val outbox: ReviewOutbox? = null,
    refusedBefore: Int = 0,
    private val createEventId: () -> String = { java.util.UUID.randomUUID().toString() },
    private val now: () -> String = { java.time.Instant.now().toString() },
) {
    val queue = limitQueue(items)
    var index by mutableIntStateOf(0)
        private set
    var input by mutableStateOf("")
        private set
    var attempts by mutableIntStateOf(0)
        private set
    var notice by mutableStateOf(false)
        private set
    var outcome by mutableStateOf<Grade?>(null)
        private set
    var resultInput by mutableStateOf("")
        private set
    var resultEventId by mutableStateOf<String?>(null)
        private set
    var answers by mutableStateOf<Map<Int, Grade>>(emptyMap())
        private set
    var responses by mutableStateOf<Map<Int, ReviewAnswerResponse>>(emptyMap())
        private set
    var pending by mutableStateOf(
        outbox?.all().orEmpty().associate { request ->
            request.eventId to PendingReview(request, queue.indexOfFirst { it.itemId == request.itemId })
        },
    )
        private set

    /** Posições recusadas de vez pelo servidor, e quantas são ao todo, com as de antes. */
    var refused by mutableStateOf<Set<Int>>(emptySet())
        private set
    var refusedCount by mutableIntStateOf(refusedBefore)
        private set
    private val inflight = mutableSetOf<String>()

    fun write(text: String) {
        input = text.take(500)
        notice = false
    }

    private fun send(id: String, entry: PendingReview) {
        if (!inflight.add(id)) return
        pending = pending + (id to entry.copy(sending = true, failure = null))
        scope.launch {
            try {
                val response = submit(entry.request)
                // Fora desta fila (sobrou de outra revisão), não entra no resumo.
                if (entry.index >= 0) responses = responses + (entry.index to response)
                pending = pending - id
                outbox?.remove(id)
            } catch (e: ApiException) {
                val current = pending[id]
                if (current != null) {
                    if (reviewRefused(e)) {
                        pending = pending - id
                        outbox?.remove(id)
                        refused = refused + entry.index
                        refusedCount++
                    } else {
                        pending = pending + (id to current.copy(sending = false, failure = e))
                    }
                }
            } finally {
                inflight.remove(id)
            }
        }
    }

    private fun finish(item: ReviewItem, text: String, grade: Grade) {
        if (resultEventId != null) return
        val id = createEventId()
        val request = ReviewAnswerRequest(id, item.itemId, text, now())
        resultInput = text
        outcome = grade
        resultEventId = id
        answers = answers + (index to grade)
        val entry = PendingReview(request, index)
        outbox?.put(request)
        pending = pending + (id to entry)
        send(id, entry)
    }

    fun check() {
        if (resultEventId != null) return
        val item = queue.getOrNull(index) ?: return
        val text = input
        if (text.trim().isEmpty()) {
            notice = true
            return
        }
        val grade = gradeReview(text, item.target)
        val used = attempts + 1
        notice = false
        if (grade == Grade.INCORRECT && used < REVIEW_ATTEMPTS) {
            attempts = used
            return
        }
        finish(item, text, grade)
    }

    fun retry(id: String) {
        val entry = pending[id] ?: return
        if (!entry.sending) send(id, entry)
    }

    /** Reenvia o que está parado; `failedOnly` deixa de fora o que ainda nem foi tentado. */
    fun retryAll(failedOnly: Boolean = false) {
        for (entry in pending.values) {
            if (!entry.sending && (!failedOnly || entry.failure != null)) send(entry.request.eventId, entry)
        }
    }

    /** O que veio guardado do aparelho e ainda não foi tentado. */
    fun sendWaiting() {
        for (entry in pending.values) {
            if (!entry.sending && entry.failure == null) send(entry.request.eventId, entry)
        }
    }

    fun advance() {
        if (resultEventId == null) return
        resultEventId = null
        outcome = null
        resultInput = ""
        input = ""
        attempts = 0
        notice = false
        index += 1
    }
}

/**
 * A revisão do dia: escreve na língua estudada, recebe pista na primeira tentativa errada e mostra
 * o resultado ao final. Só desenha o que recebe; os envios usam o mesmo `eventId` no reenvio.
 */
@Composable
fun ReviewScreen(
    course: Course,
    items: List<ReviewItem>,
    listen: (String, (Boolean) -> Unit) -> Unit,
    submit: suspend (ReviewAnswerRequest) -> ReviewAnswerResponse,
    back: () -> Unit,
    home: () -> Unit,
    createEventId: () -> String = { java.util.UUID.randomUUID().toString() },
    now: () -> String = { java.time.Instant.now().toString() },
) {
    val scope = rememberCoroutineScope()
    val run = remember { ReviewRun(items, submit, scope, createEventId = createEventId, now = now) }
    ReviewRunScreen(course, run, listen, back, home)
}

@Composable
private fun refusedText(count: Int): String =
    if (count == 1) stringResource(R.string.practice_refused_one)
    else stringResource(R.string.practice_refused_many, count)

/** O que ainda não chegou ao servidor, com o botão para tentar de novo. */
@Composable
private fun PendingAnswers(run: ReviewRun, failureMessage: (ApiException) -> String) {
    val pending = run.pending.values
    if (pending.isEmpty()) return
    val busy = pending.any { it.sending }
    val failure = pending.firstNotNullOfOrNull { it.failure }
    Status(
        if (pending.size == 1) stringResource(R.string.practice_pending_one)
        else stringResource(R.string.practice_pending_many, pending.size),
    )
    if (!busy && failure != null) Status(failureMessage(failure))
    LinkButton(
        stringResource(if (busy) R.string.practice_sending else R.string.practice_retry_send),
        { run.retryAll() },
        Modifier.fillMaxWidth(),
        enabled = !busy,
    )
}

@Composable
internal fun ReviewRunScreen(
    course: Course,
    run: ReviewRun,
    listen: (String, (Boolean) -> Unit) -> Unit,
    back: () -> Unit,
    home: () -> Unit,
    reconnects: Int = 0,
) {
    val queue = run.queue
    val total = queue.size
    val index = run.index
    val attempts = run.attempts
    val pending = run.pending
    val responses = run.responses
    val view = LocalView.current
    val offlineText = stringResource(R.string.practice_send_offline)
    val failedText = stringResource(R.string.practice_send_failed)
    val languageName = courseLanguage(course)

    fun failureMessage(error: ApiException): String =
        if (error.kind == ApiException.Kind.OFFLINE) offlineText else error.detail ?: failedText

    LaunchedEffect(run) { run.sendWaiting() }

    LaunchedEffect(run, reconnects) { if (reconnects > 0) run.retryAll(failedOnly = true) }

    LaunchedEffect(run.resultEventId) {
        val grade = run.outcome
        if (run.resultEventId != null && grade != null) view.buzz(grade == Grade.CORRECT || grade == Grade.ACCENT)
    }

    if (total == 0) {
        Page {
            LinkButton(stringResource(R.string.back), back)
            Text(
                stringResource(R.string.practice_review_title),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Title(stringResource(R.string.practice_empty_title))
            Speech(R.drawable.flui_acenando) {
                Text(stringResource(R.string.practice_empty_text))
            }
            if (run.refusedCount > 0) Status(refusedText(run.refusedCount))
            PendingAnswers(run, ::failureMessage)
            PrimaryButton(stringResource(R.string.back_to_trail), home)
        }
        return
    }

    val item = queue.getOrNull(index)
    if (item == null) {
        val finalOutcomes = queue.indices.map { position ->
            responses[position]?.let { wireGrade(it.result) } ?: run.answers[position] ?: Grade.INCORRECT
        }
        val correct = finalOutcomes.count { it == Grade.CORRECT || it == Grade.ACCENT }
        val incorrect = finalOutcomes.count { it == Grade.INCORRECT }
        val xp = responses.values.sumOf { it.xpAwarded }
        Page {
            LinkButton(stringResource(R.string.back), back)
            Text(
                stringResource(R.string.practice_review_title),
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            Title(stringResource(R.string.practice_done_title))
            Text(
                if (total == 1) stringResource(R.string.practice_reviewed_one)
                else stringResource(R.string.practice_reviewed_many, total),
            )
            Text(stringResource(R.string.practice_correct_count, correct))
            Text(stringResource(R.string.practice_review_count, incorrect))
            if (xp > 0) Text(stringResource(R.string.practice_xp_received, xp))
            if (run.refusedCount > 0) Status(refusedText(run.refusedCount))
            PendingAnswers(run, ::failureMessage)
            PrimaryButton(stringResource(R.string.back_to_trail), home)
        }
        return
    }

    val currentOutcome = run.outcome
    val currentEventId = run.resultEventId
    val resultPhase = currentEventId != null && currentOutcome != null
    val pendingEntry = currentEventId?.let { pending[it] }
    val pendingFailure = pendingEntry?.failure
    val response = responses[index]
    val progressLabel = stringResource(R.string.practice_review_progress)

    Page(
        footer = {
            if (!resultPhase) {
                PrimaryButton(
                    stringResource(if (attempts > 0) R.string.practice_try_again else R.string.check),
                    { run.check() },
                )
            } else {
                PrimaryButton(stringResource(R.string.continue_), { run.advance() })
            }
        },
    ) {
        LinkButton(stringResource(R.string.back), back)
        Text(
            stringResource(R.string.practice_review_title),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Title(stringResource(R.string.practice_how_say, item.pt))
        Text(stringResource(R.string.practice_progress_of, index + 1, total), style = MaterialTheme.typography.labelMedium)
        LinearProgressIndicator(
            progress = { index.toFloat() / total },
            modifier = Modifier.fillMaxWidth().heightIn(min = 10.dp).semantics { contentDescription = progressLabel },
        )
        if (!resultPhase) {
            Text(stringResource(R.string.practice_write_in, languageName))
            OutlinedTextField(
                value = run.input,
                onValueChange = run::write,
                label = { Text(stringResource(R.string.practice_answer_label, languageName)) },
                singleLine = true,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.None,
                    autoCorrectEnabled = false,
                    imeAction = ImeAction.Done,
                ),
                keyboardActions = KeyboardActions(onDone = { run.check() }),
                modifier = Modifier.fillMaxWidth().testTag("practice-answer"),
            )
            if (run.notice) Status(stringResource(R.string.practice_need_answer))
            if (attempts > 0) {
                val hint = hintParts(item.target)
                val letters = if (hint.letters == 1) {
                    stringResource(R.string.practice_hint_letters_one, hint.letters)
                } else {
                    stringResource(R.string.practice_hint_letters_many, hint.letters)
                }
                val count = if (hint.words > 1) {
                    stringResource(R.string.practice_hint_words, hint.words, letters)
                } else {
                    letters
                }
                Column(
                    Modifier.fillMaxWidth()
                        .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp))
                        .padding(16.dp)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(stringResource(R.string.practice_hint_title), style = MaterialTheme.typography.titleMedium)
                    Text(stringResource(R.string.practice_hint_word, hint.first, count))
                }
            }
        } else if (currentOutcome != null && currentEventId != null) {
            val good = currentOutcome == Grade.CORRECT || currentOutcome == Grade.ACCENT
            val title = stringResource(
                when (currentOutcome) {
                    Grade.CORRECT -> R.string.practice_right_title
                    Grade.ACCENT -> R.string.practice_accent_title
                    else -> R.string.practice_wrong_title
                },
            )
            val explanation = when (currentOutcome) {
                Grade.CORRECT -> stringResource(R.string.practice_right_text, item.target, item.pt)
                Grade.ACCENT -> stringResource(R.string.practice_accent_text, item.target, item.target, item.pt)
                else -> stringResource(R.string.practice_wrong_text, item.target, item.target, item.pt)
            }
            val colors = MaterialTheme.colorScheme
            val ink = if (good) colors.onPrimaryContainer else colors.onErrorContainer
            Column(
                Modifier.fillMaxWidth()
                    .background(if (good) colors.primaryContainer else colors.errorContainer, RoundedCornerShape(16.dp))
                    .padding(16.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(if (good) Glyph.check else Glyph.close, null, tint = ink)
                    Text(title, Modifier.padding(start = 8.dp), style = MaterialTheme.typography.titleMedium, color = ink)
                }
                Text(explanation, color = ink)
                Text(stringResource(R.string.practice_your_answer, run.resultInput), color = ink)
            }
            ListenButton(item.target, languageName, listen)
            when {
                pendingEntry?.sending == true -> Status(stringResource(R.string.practice_sending_answer))
                pendingFailure != null -> {
                    Status(failureMessage(pendingFailure))
                    LinkButton(stringResource(R.string.practice_try_again), { run.retry(currentEventId) })
                }
                pendingEntry != null -> Status(stringResource(R.string.practice_sending_answer))
                response != null -> Status(stringResource(R.string.practice_sent))
                index in run.refused -> Status(stringResource(R.string.practice_refused_now))
            }
        }
    }
}

private data class GameData(val course: Course, val words: List<GameWord>, val next: LessonSummary?)

@Composable
private fun PracticeGameRoute(screens: Screens) {
    val app = screens.app
    if (app.expired) {
        AccountExpired(back = screens.back, signIn = { screens.open("account") })
        return
    }
    val courseId = app.courseId.orEmpty()
    val reconnects = screens.reconnects()
    val load = loading("practice:game:${app.owner}:$courseId", reconnects) {
        val detail = app.api.course(courseId)
        val done = if (app.userId == null) {
            app.progress(courseId).completed.toList()
        } else {
            app.api.progress(courseId).completedLessonIds
        }
        val doneSet = done.toSet()
        val words = app.api.gameWords(done)
        val next = detail.units.flatMap { it.lessons }.firstOrNull { it.id !in doneSet }
        GameData(detail.course, words, next)
    }
    Loaded(load, back = screens.back) { data ->
        val next = data.next
        val openLesson: (() -> Unit)? = if (next == null) null else ({ screens.open("lesson/" + next.id) })
        key(data) {
            PairGameScreen(
                course = data.course,
                words = data.words,
                suggestedLesson = next?.title,
                onOpenLesson = openLesson,
                back = screens.back,
                say = { text, studied ->
                    screens.voice.speak(text, if (studied) data.course.locale else data.course.from, {})
                },
            )
        }
    }
}

private enum class Side(val wire: String) {
    TARGET("target"),
    TRANSLATION("translation"),
}

private data class Selection(val side: Side, val pairId: String)

private enum class CardState { IDLE, SELECTED, MATCHED, WRONG }

private sealed interface GameStatus {
    data class Right(val pair: GamePair) : GameStatus
    data object Wrong : GameStatus
}

private fun cardKey(side: Side, pairId: String) = "${side.wire}:$pairId"

private fun cardState(
    side: Side,
    pairId: String,
    matched: List<String>,
    selection: Selection?,
    wrong: List<String>,
): CardState = when {
    pairId in matched -> CardState.MATCHED
    cardKey(side, pairId) in wrong -> CardState.WRONG
    selection?.side == side && selection.pairId == pairId -> CardState.SELECTED
    else -> CardState.IDLE
}

/**
 * Jogo de ligar pares: monta as rodadas com as mesmas regras do site e deixa tocar ou usar o
 * leitor de tela para escolher uma palavra de cada coluna.
 */
@Composable
fun PairGameScreen(
    course: Course,
    words: List<GameWord>,
    suggestedLesson: String?,
    onOpenLesson: (() -> Unit)?,
    back: () -> Unit,
    seed: Int? = null,
    say: (String, Boolean) -> Unit = { _, _ -> },
) {
    // A partida continua na mesma rodada depois de girar o aparelho.
    val fallback = rememberSaveable(seed) { seed ?: randomSeed() }
    var replay by rememberSaveable(seed) { mutableIntStateOf(0) }
    val activeSeed = fallback + replay
    val result = remember(words, activeSeed, course.locale) { buildRounds(words, activeSeed, course.locale) }
    if (result is TooFewWords) {
        TooFewScreen(result, suggestedLesson, onOpenLesson, back)
        return
    }
    val rounds = (result as ReadyRounds).rounds
    if (rounds.isEmpty()) return
    var roundIndex by rememberSaveable { mutableIntStateOf(0) }
    var matched by rememberSaveable { mutableStateOf<List<String>>(emptyList()) }
    var selection by remember { mutableStateOf<Selection?>(null) }
    var wrong by remember { mutableStateOf<List<String>>(emptyList()) }
    var status by remember { mutableStateOf<GameStatus?>(null) }
    val view = LocalView.current

    val safeIndex = roundIndex.coerceIn(0, rounds.size - 1)
    val round = rounds[safeIndex]
    val complete = matched.size == round.pairs.size
    val lastRound = safeIndex + 1 >= rounds.size
    val pairById = round.pairs.associateBy { it.id }

    fun activate(side: Side, pairId: String) {
        if (pairId in matched) return
        val current = selection
        if (current == null) {
            wrong = emptyList()
            selection = Selection(side, pairId)
            status = null
            return
        }
        if (current.side == side) {
            wrong = emptyList()
            selection = if (current.pairId == pairId) null else Selection(side, pairId)
            status = null
            return
        }
        if (current.pairId == pairId) {
            val pair = pairById[pairId] ?: return
            wrong = emptyList()
            if (pairId !in matched) matched = matched + pairId
            selection = null
            status = GameStatus.Right(pair)
            view.buzz(true)
            return
        }
        wrong = listOf(cardKey(current.side, current.pairId), cardKey(side, pairId))
        selection = null
        status = GameStatus.Wrong
        view.buzz(false)
    }

    fun handleNext() {
        matched = emptyList()
        selection = null
        wrong = emptyList()
        status = null
        if (safeIndex + 1 < rounds.size) {
            roundIndex = safeIndex + 1
        } else {
            roundIndex = 0
            replay += 1
        }
    }

    val statusText = when (val currentStatus = status) {
        is GameStatus.Right ->
            stringResource(R.string.practice_pair_right, currentStatus.pair.target, currentStatus.pair.pt)
        is GameStatus.Wrong -> stringResource(R.string.practice_pair_wrong)
        null -> ""
    }
    val progressLabel = stringResource(R.string.practice_pairs_progress)
    val footer: (@Composable ColumnScope.() -> Unit)? = if (complete) {
        {
            PrimaryButton(
                stringResource(if (lastRound) R.string.practice_play_again else R.string.practice_next_round),
                { handleNext() },
            )
        }
    } else null

    Page(footer = footer) {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.practice_game_title))
        Text(
            stringResource(R.string.practice_round_of, safeIndex + 1, rounds.size),
            style = MaterialTheme.typography.labelMedium,
        )
        Text(
            stringResource(R.string.practice_free_play),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        LinearProgressIndicator(
            progress = { matched.size.toFloat() / round.pairs.size },
            modifier = Modifier.fillMaxWidth().heightIn(min = 10.dp).semantics { contentDescription = progressLabel },
        )
        Text(
            stringResource(R.string.practice_game_help),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    stringResource(R.string.practice_in_language, courseLanguage(course)),
                    Modifier.semantics { heading() },
                    style = MaterialTheme.typography.titleMedium,
                )
                for (pairId in round.left) {
                    val pair = pairById[pairId] ?: continue
                    GameCard(
                        text = pair.target,
                        state = cardState(Side.TARGET, pair.id, matched, selection, wrong),
                        pairNumber = matched.indexOf(pair.id).takeIf { it >= 0 }?.plus(1),
                        tag = "game-target-" + pair.id,
                        onClick = {
                            say(pair.target, true)
                            activate(Side.TARGET, pair.id)
                        },
                    )
                }
            }
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    stringResource(R.string.practice_in_language, audienceLanguage(course)),
                    Modifier.semantics { heading() },
                    style = MaterialTheme.typography.titleMedium,
                )
                for (pairId in round.right) {
                    val pair = pairById[pairId] ?: continue
                    GameCard(
                        text = pair.pt,
                        state = cardState(Side.TRANSLATION, pair.id, matched, selection, wrong),
                        pairNumber = matched.indexOf(pair.id).takeIf { it >= 0 }?.plus(1),
                        tag = "game-translation-" + pair.id,
                        onClick = {
                            say(pair.pt, false)
                            activate(Side.TRANSLATION, pair.id)
                        },
                    )
                }
            }
        }
        if (statusText.isNotEmpty()) Status(statusText)
        if (complete) {
            Title(
                stringResource(if (lastRound) R.string.practice_game_complete else R.string.practice_round_complete),
                Modifier.semantics { liveRegion = LiveRegionMode.Polite },
                centered = true,
            )
            Text(
                stringResource(if (lastRound) R.string.practice_replay_note else R.string.practice_next_round_note),
                Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun GameCard(
    text: String,
    state: CardState,
    pairNumber: Int?,
    tag: String,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val matched = state == CardState.MATCHED
    val wrong = state == CardState.WRONG
    val background = when (state) {
        CardState.MATCHED, CardState.SELECTED -> colors.primaryContainer
        CardState.WRONG -> colors.errorContainer
        CardState.IDLE -> colors.surface
    }
    val foreground = when (state) {
        CardState.MATCHED, CardState.SELECTED -> colors.onPrimaryContainer
        CardState.WRONG -> colors.onErrorContainer
        CardState.IDLE -> colors.onSurface
    }
    val borderColor = when (state) {
        CardState.MATCHED, CardState.SELECTED -> colors.primary
        CardState.WRONG -> colors.error
        CardState.IDLE -> colors.outline
    }
    val stateLabel = if (matched && pairNumber != null) {
        stringResource(R.string.matched, pairNumber)
    } else {
        when (state) {
            CardState.SELECTED -> stringResource(R.string.practice_state_selected)
            CardState.WRONG -> stringResource(R.string.practice_state_wrong)
            else -> null
        }
    }
    Surface(
        onClick = onClick,
        enabled = !matched,
        shape = RoundedCornerShape(16.dp),
        color = background,
        contentColor = foreground,
        border = BorderStroke(2.dp, borderColor),
        modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).testTag(tag).semantics {
            stateLabel?.let { stateDescription = it }
        },
    ) {
        Column(
            Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(horizontal = 10.dp, vertical = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            if (matched && pairNumber != null) PairMark(pairNumber)
            if (wrong) Icon(Glyph.close, null, Modifier.size(18.dp))
            Text(text, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun TooFewScreen(
    result: TooFewWords,
    suggestedLesson: String?,
    onOpenLesson: (() -> Unit)?,
    back: () -> Unit,
) {
    Page {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.practice_too_few_title))
        Text(stringResource(R.string.practice_too_few_note, ROUND_SIZE))
        Speech(R.drawable.flui_pensando) {
            val count = if (result.have == 1) {
                stringResource(R.string.practice_too_few_one, result.need)
            } else {
                stringResource(R.string.practice_too_few_many, result.have, result.need)
            }
            Text(count)
            Text(stringResource(R.string.practice_too_few_lesson))
        }
        if (suggestedLesson != null) Text(stringResource(R.string.practice_suggested_lesson, suggestedLesson))
        if (onOpenLesson != null) PrimaryButton(stringResource(R.string.practice_go_lesson), onOpenLesson)
    }
}
