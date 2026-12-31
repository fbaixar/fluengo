// Chamada com o Flui: aviso antes de ligar, a chamada e o resumo.
@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package app.fluengo.ui

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.SystemClock
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.ApiException
import app.fluengo.data.CallSummary
import app.fluengo.data.ConversationRequest
import app.fluengo.data.ConversationStatus
import app.fluengo.data.Course
import app.fluengo.data.Fluengo
import app.fluengo.data.callNotice
import app.fluengo.data.conversationStatus
import app.fluengo.data.conversationSummary
import app.fluengo.data.conversationTurn
import app.fluengo.device.HearingFailure
import app.fluengo.device.Recognizer
import app.fluengo.device.Voice
import app.fluengo.device.onlineFlow
import app.fluengo.domain.CALL_MAX_TEXT
import app.fluengo.domain.CallDevice
import app.fluengo.domain.CallEnd
import app.fluengo.domain.CallMessage
import app.fluengo.domain.CallNotice
import app.fluengo.domain.CallPhase
import app.fluengo.domain.CallReply
import app.fluengo.domain.CallState
import app.fluengo.domain.FluiCall
import app.fluengo.domain.MicFailure
import app.fluengo.domain.callGreeting
import app.fluengo.domain.callNudges
import java.util.UUID
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

internal val callMenu = listOf(MenuEntry(R.string.call_menu_title, R.string.call_menu, "call"))

internal fun NavGraphBuilder.callRoutes(screens: Screens) {
    composable("call") { CallRoute(screens) }
}

@Composable
internal fun callEnabled(screens: Screens): Boolean {
    var enabled by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(screens.reconnects()) {
        try {
            enabled = screens.app.api.conversationStatus().enabled
        } catch (e: ApiException) {
            // Sem rede: vale o que já se sabia.
        }
    }
    return enabled
}

internal sealed interface SummaryUi {
    data object None : SummaryUi
    data object Waiting : SummaryUi
    data class Ready(val summary: CallSummary) : SummaryUi
    data class Failed(val detail: String?) : SummaryUi
}

/** A chamada sobrevive à rotação, com a voz e o microfone dela; sair da tela desliga tudo. */
internal class CallModel(
    private val app: Fluengo,
    private val courseId: String,
    context: Context,
) : ViewModel(), CallDevice {
    private val voice = Voice(context)
    private val recognizer = Recognizer(context)
    private var course: Course? = null
    private var callId = ""
    private var call: FluiCall? = null
    private var startedAt = 0L
    private var returnedAt = 0L
    private var background = false
    private var offline = false

    var status by mutableStateOf<ConversationStatus?>(null)
        private set
    var state by mutableStateOf<CallState?>(null)
        private set
    var summary by mutableStateOf<SummaryUi>(SummaryUi.None)
        private set

    fun canHear() = recognizer.available()

    suspend fun load() {
        course = app.api.course(courseId).course
        status = app.api.conversationStatus()
    }

    /** Cada chamada pede a própria autorização: ligar de novo volta ao aviso. */
    fun again() {
        call = null
        state = null
        returnedAt = now()
    }

    /** O segundo toque de um toque duplo em Ligar de novo não autoriza nada. */
    fun canAccept() = now() - returnedAt >= 600

    fun connect(noMic: CallNotice?, help: String) {
        val course = course ?: return
        val open = status?.takeIf { it.enabled } ?: return
        // Toque duplo: a chamada em andamento vale.
        if (state != null && state?.phase != CallPhase.ENDED) return
        callId = UUID.randomUUID().toString()
        startedAt = now()
        summary = SummaryUi.None
        val next = FluiCall(
            device = this,
            greeting = callGreeting(course.locale, course.from),
            nudges = callNudges(course.locale, course.from, help),
            maxSeconds = open.maxSeconds,
            noMic = noMic,
        ) { changed ->
            val ended = changed.phase == CallPhase.ENDED && state?.phase != CallPhase.ENDED
            state = changed
            if (ended) summarize()
        }
        call = next
        next.hidden(background || offline)
        next.start()
    }

    /** Um pedido por chamada; outro, só por toque depois de falhar. */
    fun summarize() {
        val messages = call?.messages().orEmpty()
        if (messages.none { it.from == "student" } || summary is SummaryUi.Waiting) return
        val mine = callId
        summary = SummaryUi.Waiting
        viewModelScope.launch {
            val result = try {
                SummaryUi.Ready(app.api.conversationSummary(ConversationRequest(mine, courseId, messages)))
            } catch (e: ApiException) {
                SummaryUi.Failed(e.detail)
            }
            // Já ligou de novo: o resumo antigo não entra na tela.
            if (mine == callId) summary = result
        }
    }

    fun type(text: String) = call?.type(text)
    fun retry() = call?.retry()
    fun resume() = call?.resume()
    fun write() = call?.write()
    fun toggleMute() = call?.toggleMute()
    fun toggleSlow() = call?.toggleSlow()

    /** Encerrar fica onde estava Ligar de novo: o segundo toque de um toque duplo não vale. */
    fun hangUp() {
        if (now() - startedAt >= 600) call?.hangUp()
    }

    fun background(on: Boolean) {
        background = on
        call?.hidden(background || offline)
    }

    fun offline(on: Boolean) {
        offline = on
        call?.hidden(background || offline)
    }

    override fun onCleared() {
        call?.hangUp()
        recognizer.stop()
        voice.shutdown()
    }

    override fun now() = SystemClock.elapsedRealtime()

    override fun after(millis: Long, act: () -> Unit): () -> Unit {
        val job = viewModelScope.launch {
            delay(millis)
            act()
        }
        return { job.cancel() }
    }

    override fun speak(text: String, slow: Boolean, started: () -> Unit, done: (Boolean) -> Unit): () -> Unit {
        // As respostas da conversa nunca foram gravadas.
        voice.speak(text, course?.locale.orEmpty(), done, if (slow) 0.7f else 1f, started, recorded = false)
        return voice::stop
    }

    override fun listen(heard: (String) -> Unit, failed: (MicFailure) -> Unit): () -> Unit {
        recognizer.listen(course?.locale.orEmpty(), heard) {
            failed(
                when (it) {
                    HearingFailure.NONE -> MicFailure.SILENCE
                    HearingFailure.DENIED -> MicFailure.DENIED
                    HearingFailure.NETWORK -> MicFailure.NETWORK
                    HearingFailure.UNAVAILABLE, HearingFailure.LANGUAGE -> MicFailure.UNSUPPORTED
                },
            )
        }
        return recognizer::stop
    }

    override fun send(messages: List<CallMessage>, done: (CallReply) -> Unit): () -> Unit {
        val request = ConversationRequest(callId, courseId, messages)
        val job = viewModelScope.launch {
            done(
                try {
                    CallReply.Answered(app.api.conversationTurn(request))
                } catch (e: ApiException) {
                    CallReply.Failed(callNotice(e), e.detail)
                },
            )
        }
        return { job.cancel() }
    }
}

@Composable
private fun CallRoute(screens: Screens) {
    val app = screens.app
    if (app.userId == null) {
        InviteScreen(InviteTo.CALL, { screens.open("account") }, screens.back)
        return
    }
    val courseId = app.courseId.orEmpty()
    val context = LocalContext.current.applicationContext
    // A chamada é de quem ligou: outra conta no aparelho começa outra.
    val model = viewModel(key = "call:${app.owner}:$courseId") { CallModel(app, courseId, context) }
    // No meio da chamada a tela fica, para dar para encerrar a voz e o microfone.
    val calling = model.state?.let { it.phase != CallPhase.ENDED } ?: false
    if (app.expired && !calling) {
        AccountExpired(back = screens.back, signIn = { screens.open("account") })
        return
    }
    val status = model.status
    if (status == null) {
        val load = loading("call:$courseId", screens.reconnects()) { model.load() }
        Loaded(load, back = screens.back) { Loading() }
        return
    }
    if (!status.enabled) {
        CallUnavailableScreen(screens.back)
        return
    }

    val activity = LocalActivity.current
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) {
        if (activity?.isChangingConfigurations != true) model.background(true)
    }
    LifecycleEventEffect(Lifecycle.Event.ON_START) { model.background(false) }
    LaunchedEffect(model) { context.onlineFlow().collect { model.offline(!it) } }

    val help = stringResource(R.string.call_help)
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        model.connect(if (granted) null else CallNotice.DENIED, help)
    }
    // O microfone só é pedido neste toque, depois do aviso.
    fun connect() {
        if (!model.canAccept()) return
        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        when {
            !model.canHear() -> model.connect(CallNotice.UNSUPPORTED, help)
            granted -> model.connect(null, help)
            else -> permission.launch(Manifest.permission.RECORD_AUDIO)
        }
    }

    val state = model.state
    when {
        state == null -> CallIntroScreen(::connect, screens.back)
        state.phase == CallPhase.ENDED -> CallSummaryScreen(state.end, model.summary, model::summarize, model::again, screens.back)
        else -> {
            val view = LocalView.current
            // Sem toque na tela, ela apagaria no meio da conversa.
            DisposableEffect(view) {
                view.keepScreenOn = true
                onDispose { view.keepScreenOn = false }
            }
            CallScreen(
                state,
                CallActions(
                    type = { model.type(it) },
                    retry = { model.retry() },
                    resume = { model.resume() },
                    write = { model.write() },
                    mute = { model.toggleMute() },
                    slow = { model.toggleSlow() },
                    hangUp = { model.hangUp() },
                ),
            )
        }
    }
}

@Composable
internal fun CallUnavailableScreen(back: () -> Unit) {
    Page {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.call_menu_title))
        Speech(R.drawable.flui_pensando) { Text(stringResource(R.string.call_off)) }
    }
}

@Composable
internal fun CallIntroScreen(accept: () -> Unit, back: () -> Unit) {
    Page(
        footer = {
            PrimaryButton(stringResource(R.string.call_accept), accept)
            LinkButton(stringResource(R.string.call_not_now), back)
        },
    ) {
        Title(stringResource(R.string.call_menu_title))
        Text(stringResource(R.string.call_test), color = MaterialTheme.colorScheme.onSurfaceVariant)
        Speech(R.drawable.flui_acenando) { Text(stringResource(R.string.call_intro)) }
        Subtitle(stringResource(R.string.call_before))
        Text(stringResource(R.string.call_notice_voice))
        Text(stringResource(R.string.call_notice_ai))
        Text(stringResource(R.string.call_notice_personal))
        Text(stringResource(R.string.call_notice_age))
        Text(stringResource(R.string.call_consent), fontWeight = FontWeight.Bold)
    }
}

@Composable
private fun Subtitle(text: String) {
    Text(text, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
}

class CallActions(
    val type: (String) -> Unit,
    val retry: () -> Unit,
    val resume: () -> Unit,
    val write: () -> Unit,
    val mute: () -> Unit,
    val slow: () -> Unit,
    val hangUp: () -> Unit,
)

private fun phaseText(phase: CallPhase) = when (phase) {
    CallPhase.IDLE, CallPhase.CALLING -> R.string.call_calling
    CallPhase.SPEAKING -> R.string.call_speaking
    CallPhase.LISTENING -> R.string.call_listening
    CallPhase.TYPING -> R.string.call_typing
    CallPhase.THINKING -> R.string.call_thinking
    CallPhase.PAUSED -> R.string.call_paused
    CallPhase.ENDED -> R.string.call_ended
}

private fun noticeText(notice: CallNotice) = when (notice) {
    CallNotice.SILENCE -> R.string.call_silence
    CallNotice.DENIED -> R.string.call_denied
    CallNotice.UNSUPPORTED -> R.string.call_unsupported
    CallNotice.BACKGROUND -> R.string.call_background
    CallNotice.OFFLINE -> R.string.call_offline
    CallNotice.LIMIT -> R.string.call_limit
    CallNotice.UNAVAILABLE -> R.string.call_unavailable
}

@Composable
fun CallScreen(state: CallState, actions: CallActions) {
    var help by rememberSaveable { mutableStateOf(false) }
    var translated by rememberSaveable { mutableStateOf(false) }
    val phase = state.phase
    val clock = "${state.secondsLeft / 60}:${(state.secondsLeft % 60).toString().padStart(2, '0')}"
    val timeLeft = stringResource(R.string.call_time_left, clock)
    Page(
        // Encerrar fica sempre à vista.
        footer = { PrimaryButton(stringResource(R.string.call_hang_up), actions.hangUp) },
    ) {
        Title(stringResource(R.string.call_title))
        Text(clock, Modifier.semantics { contentDescription = timeLeft }, style = MaterialTheme.typography.titleMedium)
        Flui(
            if (phase == CallPhase.THINKING) R.drawable.flui_pensando else R.drawable.flui_acenando,
            160.dp,
            Modifier.align(Alignment.CenterHorizontally),
        )
        val status = stringResource(phaseText(phase))
        Status(if (state.muted) stringResource(R.string.call_muted, status) else status)
        state.notice?.let { Status(state.detail ?: stringResource(noticeText(it))) }
        if (state.noVoice) Status(stringResource(R.string.call_no_voice))
        state.caption?.let { caption ->
            Column(
                Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(caption.text, style = MaterialTheme.typography.headlineSmall)
                if (translated) Text(caption.translation, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        val suggestion = state.suggestion
        if (help && suggestion != null) {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(stringResource(R.string.call_can_answer))
                Text(suggestion.text, style = MaterialTheme.typography.titleMedium)
                if (translated) Text(suggestion.translation, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (state.heard.isNotEmpty()) Text(stringResource(R.string.call_you, state.heard))
        if (phase == CallPhase.TYPING) CallInput(actions.type)
        if (phase == CallPhase.PAUSED) {
            if (state.canRetry) PrimaryButton(stringResource(R.string.call_send_again), actions.retry)
            PrimaryButton(stringResource(R.string.call_talk), actions.resume)
            LinkButton(stringResource(R.string.call_write), actions.write, Modifier.fillMaxWidth())
        }
        FlowRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Toggle(stringResource(R.string.call_help), help, suggestion != null) { help = !help }
            Toggle(stringResource(R.string.call_slow), state.slow, onClick = actions.slow)
            Toggle(stringResource(R.string.call_translation), translated) { translated = !translated }
            Toggle(stringResource(R.string.call_mute), state.muted, onClick = actions.mute)
        }
    }
}

@Composable
private fun Toggle(text: String, on: Boolean, enabled: Boolean = true, onClick: () -> Unit) {
    FilterChip(selected = on, onClick = onClick, label = { Text(text) }, enabled = enabled)
}

@Composable
private fun CallInput(send: (String) -> Unit) {
    // Só na memória: a conversa não vai para o estado salvo do sistema.
    var text by remember { mutableStateOf("") }
    fun submit() {
        if (text.isBlank()) return
        send(text)
        text = ""
    }
    OutlinedTextField(
        value = text,
        onValueChange = { text = it.take(CALL_MAX_TEXT) },
        label = { Text(stringResource(R.string.call_answer)) },
        keyboardOptions = KeyboardOptions(
            capitalization = KeyboardCapitalization.Sentences,
            imeAction = ImeAction.Send,
        ),
        keyboardActions = KeyboardActions(onSend = { submit() }),
        modifier = Modifier.fillMaxWidth().testTag("call-input"),
    )
    PrimaryButton(stringResource(R.string.call_send), ::submit, enabled = text.isNotBlank())
}

@Composable
internal fun CallSummaryScreen(
    end: CallEnd?,
    summary: SummaryUi,
    retry: () -> Unit,
    again: () -> Unit,
    back: () -> Unit,
) {
    Page(
        footer = {
            PrimaryButton(stringResource(R.string.call_again), again)
            LinkButton(stringResource(R.string.back), back)
        },
    ) {
        Title(stringResource(R.string.call_ended))
        Speech(R.drawable.flui_comemorando) {
            Text(
                stringResource(
                    when (end) {
                        CallEnd.TIME -> R.string.call_end_time
                        CallEnd.TURNS -> R.string.call_end_turns
                        else -> R.string.call_end_user
                    },
                ),
            )
        }
        when (summary) {
            SummaryUi.None -> Text(stringResource(R.string.call_no_summary))
            SummaryUi.Waiting -> Status(stringResource(R.string.call_summary_wait))
            is SummaryUi.Failed -> {
                Status(summary.detail ?: stringResource(R.string.call_summary_failed))
                LinkButton(stringResource(R.string.call_summary_retry), retry, Modifier.fillMaxWidth())
            }
            is SummaryUi.Ready -> CallSummaryContent(summary.summary)
        }
    }
}

@Composable
private fun CallSummaryContent(summary: CallSummary) {
    Subtitle(stringResource(R.string.call_better))
    if (summary.corrections.isEmpty()) Text(stringResource(R.string.call_nothing))
    for (item in summary.corrections) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Labeled(stringResource(R.string.call_said), item.said)
            Labeled(stringResource(R.string.call_better_way), item.better)
            Labeled(stringResource(R.string.call_why), item.why)
        }
    }
    if (summary.words.isEmpty()) return
    Subtitle(stringResource(R.string.call_words))
    for (item in summary.words) Labeled(item.word, item.translation)
}

@Composable
private fun Labeled(label: String, text: String) {
    Column(Modifier.semantics(mergeDescendants = true) {}) {
        Text(label, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(text)
    }
}
