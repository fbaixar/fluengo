// A lição: um passo por tela, a correção e o resultado. Só desenha o que recebe.
@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package app.fluengo.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.animateIntAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.text.drawText
import androidx.compose.material3.Icon
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.foundation.background
import androidx.compose.ui.graphics.Color
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.material3.LocalContentColor
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.LocalTextStyle
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.intl.LocaleList
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.fluengo.R
import app.fluengo.data.Course
import app.fluengo.data.LessonState
import app.fluengo.domain.Answer
import app.fluengo.domain.Feedback
import app.fluengo.domain.Line
import app.fluengo.domain.Pairing
import app.fluengo.domain.Step
import app.fluengo.domain.WordTiming
import app.fluengo.domain.highlightedWords
import app.fluengo.domain.wordRanges

/** Situação da fala: conferindo, ouvindo ou um recado. */
data class SpeechUi(val listening: Boolean = false, val checking: Boolean = false, val message: String? = null)

data class Outcome(val signedIn: Boolean, val sent: Boolean, val expired: Boolean = false)

class LessonActions(
    val exit: () -> Unit,
    val seen: (String) -> Unit,
    val answer: (Answer) -> Unit,
    val proceed: () -> Unit,
    val speakNow: () -> Unit,
    val sendHeard: () -> Unit,
    val skipSpeech: () -> Unit,
    /** Fala o texto no idioma-alvo e avisa se conseguiu. */
    val listen: (String, (Boolean) -> Unit) -> Unit,
    val account: () -> Unit,
    val shareStreak: suspend () -> Int? = { null },
    val signUp: () -> Unit = account,
    val questions: () -> Unit = {},
    /** Leva o passo em que a pessoa está; `null` no fim da lição. */
    val report: (String?) -> Unit = {},
    /** Como `listen`, dizendo qual personagem fala: cada um tem a própria voz gravada. */
    val listenAs: (String, String, (Boolean) -> Unit) -> Unit = { text, _, done -> listen(text, done) },
    /** Baixa os tempos por palavra de todas as falas; `null` se faltar algum ou não conferir. */
    val timings: suspend (List<Line>) -> List<List<WordTiming>>? = { null },
    /** Toca todas as falas em ordem, avisando a fala atual e a posição no arquivo. */
    val listenDialogue: (List<Line>, (Int) -> Unit, (Int, Double) -> Unit, (Boolean) -> Unit) -> Unit =
        { _, _, _, done -> done(false) },
    /** Interrompe qualquer áudio em curso. */
    val stopAudio: () -> Unit = {},
    /** Carta de um par: `true` fala no idioma estudado, `false` no de quem usa. */
    val say: (String, Boolean) -> Unit = { _, _ -> },
)

@Composable
private fun LessonLinks(actions: LessonActions, stepId: String?) {
    FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        LinkButton(
            stringResource(R.string.questions_open),
            actions.questions,
            Modifier.testTag("lesson-questions"),
        )
        LinkButton(
            stringResource(R.string.questions_error_button),
            { actions.report(stepId) },
            Modifier.testTag("report-error"),
        )
    }
}

@Composable
private fun targetName(course: Course) = stringResource(
    when (course.locale) {
        "en-US" -> R.string.language_en
        "es-CO" -> R.string.language_es_name
        "it-IT" -> R.string.language_it
        else -> R.string.language_pt_name
    },
)

@Composable
fun LessonScreen(
    course: Course,
    lessonTitle: String,
    goal: String,
    state: LessonState,
    speech: SpeechUi,
    outcome: Outcome,
    actions: LessonActions,
    level: String? = null,
) {
    if (state.finished) {
        val label = if (level == null) course.title else course.title + " - " + levelLabel(level)
        Done(goal, state.xp, outcome, actions) {
            ShareCard(lessonTitle, label, state.xp, state.accuracy, actions.shareStreak)
        }
        return
    }
    val step = state.step ?: return
    val still = LocalReducedMotion.current
    AnimatedContent(
        targetState = state,
        contentKey = { "${it.screen}:${it.feedback != null}" },
        transitionSpec = {
            if (still) {
                fadeIn(tween(0)) togetherWith fadeOut(tween(0))
            } else {
                (slideInHorizontally { it / 4 } + fadeIn()) togetherWith (slideOutHorizontally { -it / 4 } + fadeOut())
            }
        },
        label = "passo",
    ) { shown ->
        val current = shown.step ?: step
        val feedback = shown.feedback
        key(shown.screen) {
            if (feedback != null) {
                FeedbackPage(course, lessonTitle, shown, feedback.first, feedback.second, actions)
            } else {
                StepPage(course, lessonTitle, shown, current, speech, actions)
            }
        }
    }
}

@Composable
private fun TopBar(state: LessonState, exit: () -> Unit) {
    val target = state.done.toFloat() / state.total.coerceAtLeast(1)
    val progress = if (LocalReducedMotion.current) null else animateFloatAsState(target, label = "progresso")
    val exitLabel = stringResource(R.string.lesson_exit)
    val progressLabel = stringResource(R.string.lesson_progress)
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        TextButton(exit, Modifier.size(56.dp).testTag("exit").semantics { contentDescription = exitLabel }) {
            Icon(Glyph.close, null)
        }
        LinearProgressIndicator(
            progress = { progress?.value ?: target },
            modifier = Modifier.weight(1f).heightIn(min = 10.dp).semantics { contentDescription = progressLabel },
        )
        Text(
            if (state.reviewing) stringResource(R.string.lesson_review) else "${state.done} / ${state.total}",
            Modifier.padding(end = 12.dp),
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

@Composable
private fun Kicker(course: Course, lessonTitle: String) {
    Text(
        "${course.title} · $lessonTitle",
        style = MaterialTheme.typography.labelMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

private fun withLocale(style: TextStyle, tag: String): TextStyle =
    style.copy(localeList = LocaleList(tag))

private fun highlightedLine(
    text: String,
    timings: List<WordTiming>?,
    position: Double?,
    style: SpanStyle,
): AnnotatedString {
    val ranges = wordRanges(text)
    val count = if (timings != null && position != null) highlightedWords(timings, position) else 0
    return buildAnnotatedString {
        append(text)
        for (index in 0 until minOf(count, ranges.size)) {
            val range = ranges[index]
            if (!range.isEmpty()) addStyle(style, range.first, range.last + 1)
        }
    }
}

@Composable
private fun ListenButton(
    label: String,
    text: String,
    language: String,
    locale: String,
    listen: (String, (Boolean) -> Unit) -> Unit,
) {
    var failed by remember(text) { mutableStateOf(false) }
    var playing by remember(text) { mutableStateOf(false) }
    var showTranscript by remember(text) { mutableStateOf(false) }
    // Tocar de novo encerra o anterior; só o aviso do último toque apaga o destaque.
    var turn by remember(text) { mutableIntStateOf(0) }
    val playingState = stringResource(R.string.audio_playing)
    val colors = MaterialTheme.colorScheme
    Column {
        TextButton(
            onClick = {
                failed = false
                val mine = ++turn
                playing = true
                listen(text) { ok ->
                    failed = !ok
                    if (mine == turn) playing = false
                }
            },
            modifier = Modifier.semantics { if (playing) stateDescription = playingState },
            colors = if (playing) {
                ButtonDefaults.textButtonColors(
                    containerColor = colors.primaryContainer,
                    contentColor = colors.onPrimaryContainer,
                )
            } else {
                ButtonDefaults.textButtonColors()
            },
        ) {
            Icon(Glyph.speaker, null)
            Text(label, Modifier.padding(start = 8.dp))
        }
        TextButton(onClick = { showTranscript = !showTranscript }) {
            Text(stringResource(if (showTranscript) R.string.transcript_hide else R.string.transcript_show))
        }
        if (showTranscript) {
            Text(text, style = withLocale(LocalTextStyle.current, locale))
        }
        if (failed) Status(stringResource(R.string.voice_failed, language, text))
    }
}

/** Alternativa marcável, com o estado lido pelo TalkBack. */
@Composable
internal fun PairMark(number: Int) {
    // A carta já anuncia o número na descrição do estado.
    Row(Modifier.clearAndSetSemantics {}, verticalAlignment = Alignment.CenterVertically) {
        Icon(Glyph.check, null, Modifier.size(18.dp))
        Text(number.toString(), style = MaterialTheme.typography.titleSmall)
    }
}

@Composable
private fun Pick(
    text: String,
    selected: Boolean,
    modifier: Modifier = Modifier,
    pairNumber: Int? = null,
    enabled: Boolean = true,
    style: TextStyle? = null,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    val still = LocalReducedMotion.current
    val pulse = remember { Animatable(0f) }
    LaunchedEffect(selected, enabled, still) {
        if (!still && (selected || !enabled)) {
            pulse.snapTo(1f)
            pulse.animateTo(0f, tween(330))
        }
    }
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (selected) colors.primaryContainer else colors.surface,
        border = BorderStroke(2.dp, if (selected) colors.primary else colors.outline),
        modifier = modifier.graphicsLayer {
            translationY = -pulse.value * 12.dp.toPx()
            rotationZ = pulse.value * 6f
        }.selectable(selected = selected, enabled = enabled, role = Role.RadioButton, onClick = onClick),
    ) {
        Box(Modifier.heightIn(min = 56.dp).padding(12.dp), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                if (pairNumber != null) PairMark(pairNumber)
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    if (selected) Icon(Glyph.check, null, Modifier.size(20.dp))
                    Text(text, style = style ?: LocalTextStyle.current, textAlign = TextAlign.Center)
                }
            }
        }
    }
}

@Composable
private fun StepPage(
    course: Course,
    lessonTitle: String,
    state: LessonState,
    step: Step,
    speech: SpeechUi,
    actions: LessonActions,
) {
    var option by rememberSaveable { mutableStateOf<String?>(null) }
    var built by rememberSaveable { mutableStateOf(listOf<Int>()) }
    var typed by rememberSaveable { mutableStateOf("") }
    var pickedTarget by rememberSaveable { mutableStateOf<Int?>(null) }
    var pickedPt by rememberSaveable { mutableStateOf<Int?>(null) }
    var matched by rememberSaveable { mutableStateOf(listOf<Int>()) }
    var warning by remember { mutableStateOf<Int?>(null) }
    val view = LocalView.current
    val language = targetName(course)

    fun check() {
        when (step) {
            is Step.Choose -> option?.let { actions.answer(Answer.Choose(it)) } ?: run { warning = R.string.need_option }
            is Step.Listen -> option?.let { actions.answer(Answer.Listen(it)) } ?: run { warning = R.string.need_option }
            is Step.Order ->
                if (built.isEmpty()) warning = R.string.need_order
                else actions.answer(Answer.Order(built.map { step.tokens[it] }))
            is Step.Typing ->
                if (typed.isBlank()) warning = R.string.need_type else actions.answer(Answer.Typing(typed))
            is Step.Match ->
                if (matched.size < step.pairs.size) warning = R.string.need_match
                else actions.answer(Answer.Match(step.pairs))
            else -> Unit
        }
    }

    fun match(target: Int?, pt: Int?) {
        if (step !is Step.Match) return
        warning = null
        if (target == null || pt == null) {
            pickedTarget = target
            pickedPt = pt
            return
        }
        pickedTarget = null
        pickedPt = null
        if (target == pt) {
            view.buzz(true)
            matched = matched + target
        } else {
            actions.answer(
                Answer.Match(matched.map { step.pairs[it] } + Pairing(step.pairs[target].target, step.pairs[pt].pt)),
            )
        }
    }

    Page(
        header = { TopBar(state, actions.exit) },
        footer = {
            when (step) {
                is Step.Teach, is Step.Tip, is Step.Dialogue ->
                    PrimaryButton(stringResource(R.string.continue_), { actions.seen(step.id) })
                is Step.Speak -> {
                    val busy = speech.listening || speech.checking
                    if (state.heard != null) {
                        PrimaryButton(stringResource(R.string.speak_send), actions.sendHeard, enabled = !busy)
                        LinkButton(stringResource(R.string.speak_now), actions.speakNow, enabled = !busy)
                    } else {
                        PrimaryButton(stringResource(R.string.speak_now), actions.speakNow, enabled = !busy)
                    }
                    LinkButton(stringResource(R.string.speak_skip), actions.skipSpeech)
                }
                else -> PrimaryButton(stringResource(R.string.check), ::check)
            }
        },
    ) {
        Kicker(course, lessonTitle)
        Title(
            when (step) {
                is Step.Teach -> stringResource(R.string.title_teach)
                is Step.Tip -> step.title
                is Step.Dialogue -> stringResource(R.string.title_dialogue)
                is Step.Choose -> step.prompt
                is Step.Listen -> step.prompt
                is Step.Order -> stringResource(R.string.title_order)
                is Step.Typing -> stringResource(R.string.title_type, language)
                is Step.Match -> stringResource(R.string.title_match)
                is Step.Speak -> stringResource(R.string.title_speak)
            },
        )
        when (step) {
            is Step.Teach -> {
                Speech(R.drawable.flui_acenando) {
                    Text(
                        step.target,
                        style = withLocale(MaterialTheme.typography.titleLarge, course.locale),
                    )
                    Text(step.pt, style = withLocale(LocalTextStyle.current, course.from))
                }
                ListenButton(
                    stringResource(R.string.listen),
                    step.target,
                    language,
                    course.locale,
                    actions.listen,
                )
                SpeedPicker()
                step.note?.let { Text(it) }
            }
            is Step.Tip -> {
                Speech(R.drawable.flui_pensando) {
                    val kind = stringResource(
                        when (step.kind) {
                            "gramatica" -> R.string.tip_gramatica
                            "pronuncia" -> R.string.tip_pronuncia
                            "cultura" -> R.string.tip_cultura
                            else -> R.string.tip_falso_cognato
                        },
                    )
                    Text(stringResource(R.string.tip_kind, kind))
                }
                Text(step.body)
            }
            is Step.Dialogue -> {
                var timings by remember(step.id) { mutableStateOf<List<List<WordTiming>>?>(null) }
                var playing by remember(step.id) { mutableStateOf(false) }
                // A conversa já tocou até o fim: o botão passa a oferecer repetir.
                var heard by remember(step.id) { mutableStateOf(false) }
                var activeLine by remember(step.id) { mutableStateOf<Int?>(null) }
                var linePosition by remember(step.id) { mutableStateOf<Double?>(null) }
                var turn by remember(step.id) { mutableIntStateOf(0) }
                LaunchedEffect(step.id, step.lines) {
                    timings = actions.timings(step.lines)
                }
                DisposableEffect(step.id) {
                    onDispose { actions.stopAudio() }
                }
                Text(stringResource(R.string.dialogue_hint))
                SpeedPicker()
                timings?.let {
                    val palette = MaterialTheme.colorScheme
                    val playingState = stringResource(R.string.audio_playing)
                    TextButton(
                        onClick = {
                            if (playing) {
                                turn++
                                actions.stopAudio()
                                playing = false
                                activeLine = null
                                linePosition = null
                            } else {
                                val mine = ++turn
                                playing = true
                                activeLine = null
                                linePosition = null
                                actions.listenDialogue(
                                    step.lines,
                                    { index ->
                                        if (turn == mine) {
                                            activeLine = index
                                            linePosition = null
                                        }
                                    },
                                    { index, seconds ->
                                        if (turn == mine && activeLine == index) linePosition = seconds
                                    },
                                    { completed ->
                                        if (turn == mine) {
                                            if (completed) heard = true
                                            playing = false
                                            activeLine = null
                                            linePosition = null
                                        }
                                    },
                                )
                            }
                        },
                        modifier = Modifier.semantics { if (playing) stateDescription = playingState },
                        colors = if (playing) {
                            ButtonDefaults.textButtonColors(
                                containerColor = palette.primaryContainer,
                                contentColor = palette.onPrimaryContainer,
                            )
                        } else {
                            ButtonDefaults.textButtonColors()
                        },
                    ) {
                        Icon(Glyph.speaker, null)
                        Text(
                            stringResource(
                                when {
                                    playing -> R.string.stop_audio
                                    heard -> R.string.repeat_conversation
                                    else -> R.string.listen_conversation
                                },
                            ),
                            Modifier.padding(start = 8.dp),
                        )
                    }
                }
                val colors = MaterialTheme.colorScheme
                // Mesmas cores do site: fala atual em amarelo com borda azul, palavras ditas em azul.
                val wordStyle = SpanStyle(background = Brand.blue, color = Color.White)
                val activeColors = colors.copy(
                    primary = Brand.navy,
                    onSurface = Brand.navy,
                    onSurfaceVariant = Brand.navy,
                )
                step.lines.forEachIndexed { index, line ->
                    val active = playing && activeLine == index
                    val lineTimings = timings?.getOrNull(index)
                    val position = if (active) linePosition else null
                    val requester = remember(index) { BringIntoViewRequester() }
                    LaunchedEffect(active) { if (active) requester.bringIntoView() }
                    var open by rememberSaveable(line.target) { mutableStateOf(false) }
                    MaterialTheme(colorScheme = if (active) activeColors else colors) {
                        CompositionLocalProvider(
                            LocalContentColor provides if (active) Brand.navy else LocalContentColor.current,
                        ) {
                            Column(
                                Modifier
                                    .fillMaxWidth()
                                    .bringIntoViewRequester(requester)
                                    .background(
                                        if (active) Brand.gold else colors.surfaceVariant,
                                        RoundedCornerShape(16.dp),
                                    )
                                    .then(
                                        if (active) Modifier.border(3.dp, Brand.blue, RoundedCornerShape(16.dp))
                                        else Modifier,
                                    )
                                    .then(if (LocalReducedMotion.current) Modifier else Modifier.animateContentSize())
                                    .padding(12.dp),
                            ) {
                                Column(Modifier.fillMaxWidth().clickable { open = !open }.heightIn(min = 48.dp)) {
                                    Text(line.speaker, style = MaterialTheme.typography.labelMedium)
                                    Text(
                                        highlightedLine(line.target, lineTimings, position, wordStyle),
                                        style = withLocale(LocalTextStyle.current, course.locale),
                                    )
                                    if (open) Text(
                                        line.pt,
                                        color = colors.onSurfaceVariant,
                                        style = withLocale(LocalTextStyle.current, course.from),
                                    )
                                }
                                ListenButton(
                                    stringResource(R.string.listen_speaker, line.speaker),
                                    line.target,
                                    language,
                                    course.locale,
                                ) { text, done -> actions.listenAs(text, line.speaker, done) }
                            }
                        }
                    }
                }
            }
            is Step.Choose, is Step.Listen -> {
                if (step is Step.Listen) {
                    Speech(R.drawable.flui_lendo) {
                        ListenButton(
                            stringResource(R.string.listen_phrase),
                            step.target,
                            language,
                            course.locale,
                            actions.listen,
                        )
                    }
                    SpeedPicker()
                } else {
                    Speech(R.drawable.flui_pensando) { Text(stringResource(R.string.choose_hint)) }
                }
                val options = if (step is Step.Choose) step.options else (step as Step.Listen).options
                val optionsLocale = if (step is Step.Choose) course.locale else course.from
                Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    options.forEach { item ->
                        Pick(
                            item.text,
                            option == item.id,
                            Modifier.fillMaxWidth(),
                            style = withLocale(LocalTextStyle.current, optionsLocale),
                        ) {
                            option = item.id
                            warning = null
                        }
                    }
                }
            }
            is Step.Order -> {
                Speech(R.drawable.flui_pensando) { Text(step.pt) }
                val builtLabel = stringResource(R.string.order_built)
                val bankLabel = stringResource(R.string.order_bank)
                val places = remember { mutableMapOf<Int, Rect>() }
                @Composable
                fun chips(indices: List<Int>, label: String, sentence: Boolean = false) {
                    val zone = if (sentence) -1 else -2
                    FlowRow(
                        Modifier.fillMaxWidth().heightIn(min = 64.dp)
                            .testTag(if (sentence) "sentence" else "bank")
                            .onGloballyPositioned { places[zone] = it.boundsInRoot() }
                            .background(
                                if (sentence) MaterialTheme.colorScheme.surfaceVariant
                                else MaterialTheme.colorScheme.surface,
                                RoundedCornerShape(16.dp),
                            )
                            .padding(8.dp)
                            .semantics { contentDescription = label },
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                    ) {
                        indices.forEach { index ->
                            key(index) {
                                Piece(index, places, drop = { point ->
                                    val rest = built - index
                                    if (places[-1]?.contains(point) == true) {
                                        val slots = rest.mapNotNull { places[it] }.map {
                                            Slot(it.left, it.top, it.width, it.height)
                                        }
                                        built = rest.toMutableList().apply {
                                            add(dropIndex(point.x, point.y, slots), index)
                                        }
                                        warning = null
                                    } else if (places[-2]?.contains(point) == true) {
                                        built = rest
                                    }
                                }) {
                                    OutlinedButton(
                                        onClick = {
                                            warning = null
                                            built = if (sentence) built - index else built + index
                                        },
                                        modifier = Modifier.heightIn(min = 48.dp)
                                            .testTag(if (sentence) "built-$index" else "bank-$index"),
                                    ) { Text(step.tokens[index]) }
                                }
                            }
                        }
                    }
                }
                chips(built, builtLabel, true)
                chips(step.tokens.indices.filter { it !in built }, bankLabel)
                Text(stringResource(R.string.order_hint), color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            is Step.Typing -> {
                Speech(R.drawable.flui_pensando) { Text(step.pt) }
                OutlinedTextField(
                    value = typed,
                    onValueChange = {
                        typed = it.take(500)
                        warning = null
                    },
                    label = { Text(stringResource(R.string.type_label)) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(
                        capitalization = KeyboardCapitalization.None,
                        autoCorrectEnabled = false,
                        imeAction = ImeAction.Done,
                    ),
                    keyboardActions = KeyboardActions(onDone = { check() }),
                    modifier = Modifier.fillMaxWidth().testTag("answer"),
                )
            }
            is Step.Match -> {
                Text(stringResource(R.string.match_hint))
                val places = remember { mutableMapOf<Int, Rect>() }
                val count = step.pairs.size
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    for (left in listOf(true, false)) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                            repeat(count) { i ->
                                val index = if (left) i else (i + 1) % count
                                val id = if (left) index else index + count
                                val pairNumber = matched.indexOf(index).takeIf { it >= 0 }?.plus(1)
                                val done = pairNumber != null
                                val linked = pairNumber?.let { stringResource(R.string.matched, it) }
                                Piece(id, places, !done, drop = { point ->
                                    val other = (0 until count).firstOrNull {
                                        it !in matched && places[if (left) it + count else it]?.contains(point) == true
                                    }
                                    if (other != null) {
                                        if (left) match(index, other) else match(other, index)
                                    }
                                }) {
                                    val pair = step.pairs[index]
                                    Pick(
                                        if (left) pair.target else pair.pt,
                                        (if (left) pickedTarget else pickedPt) == index,
                                        Modifier.fillMaxWidth().testTag(
                                            if (!left) "pair-pt-$index" else if (done) "linked-$index" else "pair-$index",
                                        ).semantics { if (linked != null) stateDescription = linked },
                                        pairNumber = pairNumber,
                                        enabled = !done,
                                        style = withLocale(
                                            LocalTextStyle.current,
                                            if (left) course.locale else course.from,
                                        ),
                                    ) {
                                        actions.say(if (left) pair.target else pair.pt, left)
                                        if (left) match(index, pickedPt) else match(pickedTarget, index)
                                    }
                                }
                            }
                        }
                    }
                }
            }
            is Step.Speak -> {
                Speech(R.drawable.flui_acenando) {
                    Text(
                        step.target,
                        style = withLocale(MaterialTheme.typography.titleLarge, course.locale),
                    )
                    Text(step.pt, style = withLocale(LocalTextStyle.current, course.from))
                }
                ListenButton(
                    stringResource(R.string.listen_example),
                    step.target,
                    language,
                    course.locale,
                    actions.listen,
                )
                Text(stringResource(R.string.speak_notice), color = MaterialTheme.colorScheme.onSurfaceVariant)
                SpeedPicker()
                if (speech.listening) Status(stringResource(R.string.listening))
                if (speech.checking) Status(stringResource(R.string.checking))
                if (state.heard != null && !speech.checking) Status(stringResource(R.string.speak_pending))
                speech.message?.let { Status(it) }
            }
        }
        warning?.let { Status(stringResource(it)) }
        LessonLinks(actions, step.id)
    }
}

@Composable
private fun Expected(step: Step) {
    val lines = when (step) {
        is Step.Choose -> listOf(step.options.first { it.id == step.answerId }.text)
        is Step.Listen -> listOf("${step.target} = ${step.options.first { it.id == step.answerId }.text}")
        is Step.Order -> listOf(step.answers[0].joinToString(" "))
        is Step.Typing -> listOf(step.accepted[0])
        is Step.Match -> step.pairs.map { "${it.target} = ${it.pt}" }
        is Step.Speak -> listOf(step.target)
        else -> emptyList()
    }
    lines.forEach { Text(it, style = MaterialTheme.typography.titleMedium) }
}

private fun hintOf(step: Step) = when (step) {
    is Step.Choose -> step.hint to step.explain
    is Step.Listen -> step.hint to step.explain
    is Step.Order -> step.hint to step.explain
    is Step.Typing -> step.hint to step.explain
    is Step.Match -> step.hint to step.explain
    is Step.Speak -> step.hint to step.explain
    else -> "" to ""
}

@Composable
private fun FeedbackPage(
    course: Course,
    lessonTitle: String,
    state: LessonState,
    step: Step,
    feedback: Feedback,
    actions: LessonActions,
) {
    val right = feedback.right
    val hint = feedback == Feedback.HINT
    val view = LocalView.current
    LaunchedEffect(Unit) { view.buzz(right) }
    val colors = MaterialTheme.colorScheme
    val (tip, explain) = hintOf(step)
    Page(
        header = { TopBar(state, actions.exit) },
        footer = {
            PrimaryButton(stringResource(if (hint) R.string.try_again else R.string.continue_), actions.proceed)
        },
    ) {
        Kicker(course, lessonTitle)
        Title(
            stringResource(
                when {
                    right -> R.string.right_title
                    hint -> R.string.hint_title
                    else -> R.string.explain_title
                },
            ),
            Modifier.semantics { liveRegion = LiveRegionMode.Assertive },
        )
        Speech(if (right) R.drawable.flui_comemorando else R.drawable.flui_pensando) {
            if (hint) Text(tip) else Expected(step)
        }
        // Texto e sinal junto com a cor: a cor não é o único aviso.
        Column(
            Modifier
                .fillMaxWidth()
                .background(if (right) colors.primaryContainer else colors.errorContainer, RoundedCornerShape(16.dp))
                .padding(16.dp),
        ) {
            val ink = if (right) colors.onPrimaryContainer else colors.onErrorContainer
            Icon(if (right) Glyph.check else Glyph.close, null, tint = ink)
            Text(
                stringResource(if (right) R.string.verdict_right else R.string.verdict_wrong),
                style = MaterialTheme.typography.titleMedium,
                color = ink,
            )
            if (feedback == Feedback.ACCENT) Text(stringResource(R.string.accent_warning), color = ink)
        }
        if (!hint) Text(explain)
        LessonLinks(actions, step.id)
    }
}

@Composable
private fun Confetti() {
    if (LocalReducedMotion.current) return
    val fall = remember { Animatable(0f) }
    LaunchedEffect(Unit) { fall.animateTo(1f, tween(1800, easing = LinearEasing)) }
    val colors = listOf(Brand.gold, Brand.mint, Brand.blue)
    Canvas(Modifier.fillMaxSize()) {
        val t = fall.value
        if (t >= 1f) return@Canvas
        for (i in 0 until 28) {
            val x = size.width * ((i * 37) % 97) / 97f
            val y = -20f + (size.height + 40f) * ((t * 1.6f - (i % 7) * 0.08f).coerceIn(0f, 1f))
            val at = Offset(x, y)
            rotate(t * 540f + i * 23f, pivot = at) {
                drawRect(colors[i % colors.size], at, Size(8.dp.toPx(), 12.dp.toPx()), alpha = 1f - t * t)
            }
        }
    }
}

@Composable
private fun Done(goal: String, xp: Int?, outcome: Outcome, actions: LessonActions, share: @Composable () -> Unit) {
    val view = LocalView.current
    val still = LocalReducedMotion.current
    var played by rememberSaveable { mutableStateOf(false) }
    var skip by remember { mutableStateOf(played) }
    val playing = !still && !skip
    val progress = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        if (!played) {
            played = true
            view.buzz(true)
        }
    }
    LaunchedEffect(playing) {
        if (playing) {
            progress.animateTo(1f, tween(2050, easing = LinearEasing))
            skip = true
        }
    }
    SceneScreen(
        hero = {
            Flui(R.drawable.flui_comemorando, 206.dp)
            if (xp != null) {
                val total = stringResource(R.string.done_xp, xp)
                val pattern = stringResource(R.string.xp_counter)
                val frames = remember(xp, pattern) {
                    Array(41) { pattern.format((xp * it / 40f).toInt()) }
                }
                val style = MaterialTheme.typography.titleLarge.copy(color = Brand.navy)
                val measurer = androidx.compose.ui.text.rememberTextMeasurer()
                Text(
                    frames.last(),
                    Modifier.background(Brand.gold, CircleShape)
                        .padding(horizontal = 24.dp, vertical = 8.dp)
                        .clearAndSetSemantics { contentDescription = total }
                        .drawWithCache {
                            val labels = frames.map { measurer.measure(it, style) }
                            onDrawWithContent {
                                val label = labels[if (playing) (progress.value * 80).toInt().coerceAtMost(40) else 40]
                                drawText(label, topLeft = Offset((size.width - label.size.width) / 2, 0f))
                            }
                        },
                    style = style,
                )
            }
        },
        scene = sceneFor("es-co-a1-u05"),
        overlay = { if (playing) Confetti() },
    ) {
        Title(stringResource(R.string.done_title), centered = true)
        Text(goal, Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
        Status(
            stringResource(
                when {
                    !outcome.signedIn -> R.string.done_guest
                    outcome.expired -> R.string.expired_text
                    outcome.sent -> R.string.done_sent
                    else -> R.string.done_waiting
                },
            ),
        )
        share()
        PrimaryButton(stringResource(R.string.back_to_trail), actions.exit)
        if (!outcome.signedIn) LinkButton(stringResource(R.string.sign_up), actions.signUp, Modifier.fillMaxWidth())
        if (outcome.expired) LinkButton(stringResource(R.string.sign_in), actions.account, Modifier.fillMaxWidth())
        if (playing) LinkButton(stringResource(R.string.skip_party), { skip = true }, Modifier.fillMaxWidth())
        LessonLinks(actions, null)
    }
}
