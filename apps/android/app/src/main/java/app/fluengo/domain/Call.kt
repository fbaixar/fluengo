// A chamada com o Flui: quem fala, quem ouve e o que acontece quando algo falha. As mesmas regras de
// `apps/web/src/call/machine.ts`, sem tela, sem aparelho e sem relógio próprio.
// Turnos alternados: o microfone só abre depois que a voz do Flui termina.
package app.fluengo.domain

import kotlinx.serialization.Serializable

/** Espelha `conversationPolicy` dos contratos. */
const val CALL_MAX_TEXT = 500
const val CALL_MAX_MESSAGES = 41

/** Uma fala no idioma-alvo e a tradução no idioma de quem estuda. */
@Serializable
data class CallLine(val text: String, val translation: String)

@Serializable
data class CallMessage(val from: String, val text: String)

@Serializable
data class CallTurn(val reply: CallLine, val suggestion: CallLine, val turnsLeft: Int)

enum class CallPhase { IDLE, CALLING, SPEAKING, LISTENING, TYPING, THINKING, PAUSED, ENDED }

enum class CallNotice { SILENCE, DENIED, UNSUPPORTED, BACKGROUND, OFFLINE, LIMIT, UNAVAILABLE }

enum class CallEnd { USER, TIME, TURNS }

enum class MicFailure { SILENCE, DENIED, UNSUPPORTED, NETWORK }

sealed interface CallReply {
    data class Answered(val turn: CallTurn) : CallReply

    /** `detail` é a mensagem do servidor, quando há. */
    data class Failed(val notice: CallNotice, val detail: String? = null) : CallReply
}

data class CallState(
    val phase: CallPhase = CallPhase.IDLE,
    val caption: CallLine? = null,
    val heard: String = "",
    val suggestion: CallLine? = null,
    val notice: CallNotice? = null,
    val detail: String? = null,
    val muted: Boolean = false,
    val slow: Boolean = false,
    val noVoice: Boolean = false,
    val canRetry: Boolean = false,
    val secondsLeft: Int = 0,
    val end: CallEnd? = null,
)

/** O aparelho visto pela chamada. Toda função que abre algo devolve como fechar. */
interface CallDevice {
    /** Milissegundos de um relógio que só anda para a frente. */
    fun now(): Long
    fun after(millis: Long, act: () -> Unit): () -> Unit

    /** `done(false)` quando não há voz neste idioma. */
    fun speak(text: String, slow: Boolean, started: () -> Unit, done: (Boolean) -> Unit): () -> Unit
    fun listen(heard: (String) -> Unit, failed: (MicFailure) -> Unit): () -> Unit
    fun send(messages: List<CallMessage>, done: (CallReply) -> Unit): () -> Unit
}

class FluiCall(
    private val device: CallDevice,
    private val greeting: CallLine,
    /** Frases fixas de ajuda no silêncio: não gastam pedido à IA. */
    private val nudges: List<CallLine>,
    private val maxSeconds: Int,
    /** Por que não dá para ouvir; nulo quando o microfone pode ser usado. */
    private val noMic: CallNotice? = null,
    private val changed: (CallState) -> Unit = {},
) {
    private class Request {
        var cancel: () -> Unit = {}
        var stopDeadline: () -> Unit = {}
    }

    var state = CallState(secondsLeft = maxSeconds)
        private set
    private val history = mutableListOf<CallMessage>()
    private var typing = false
    private var away = false
    private var silences = 0
    private var turnsLeft = 1
    private var endsAt = 0L
    private var stopVoice: () -> Unit = {}
    private var stopMic: () -> Unit = {}
    private var stopTimer: () -> Unit = {}
    private var stopClock: () -> Unit = {}
    private var request: Request? = null

    /** O que ainda vale: cada fala, escuta ou pedido novo invalida os anteriores. */
    private var generation = 0

    fun messages(): List<CallMessage> = history.takeLast(CALL_MAX_MESSAGES)

    private fun set(next: CallState) {
        state = next
        changed(next)
    }

    private fun over() = state.phase == CallPhase.ENDED

    private fun timer(millis: Long, act: () -> Unit) {
        stopTimer()
        stopTimer = device.after(millis, act)
    }

    /** Cala a voz, fecha o microfone e esquece o que estava por vir. */
    private fun quiet() {
        generation++
        stopTimer()
        val voice = stopVoice
        val mic = stopMic
        stopTimer = {}
        stopVoice = {}
        stopMic = {}
        voice()
        mic()
    }

    private fun pause(notice: CallNotice?, detail: String? = null) {
        quiet()
        set(state.copy(phase = CallPhase.PAUSED, notice = notice, detail = detail))
    }

    private fun openTurn() {
        quiet()
        if (over()) return
        if (away) return pause(CallNotice.BACKGROUND)
        // A última resposta chegou em pausa: o servidor não aceita mais nenhuma fala.
        if (turnsLeft <= 0) return end(CallEnd.TURNS)
        if (typing) return set(state.copy(phase = CallPhase.TYPING))
        if (state.muted) return pause(null)
        val current = generation
        set(state.copy(phase = CallPhase.LISTENING, notice = null, detail = null))
        fun failed(failure: MicFailure) {
            if (current != generation) return
            quiet()
            when (failure) {
                MicFailure.DENIED, MicFailure.UNSUPPORTED -> {
                    typing = true
                    val notice = if (failure == MicFailure.DENIED) CallNotice.DENIED else CallNotice.UNSUPPORTED
                    set(state.copy(phase = CallPhase.TYPING, notice = notice))
                }
                MicFailure.NETWORK -> pause(CallNotice.OFFLINE)
                MicFailure.SILENCE ->
                    if (++silences >= LISTEN_WINDOWS) pause(CallNotice.SILENCE) else timer(REOPEN_MS, ::nudge)
            }
        }
        val stop = device.listen({ text -> if (current == generation) heard(text) }, ::failed)
        if (current != generation) return
        stopMic = stop
        timer(LISTEN_MS) { failed(MicFailure.SILENCE) }
    }

    private fun say(line: CallLine, after: () -> Unit) {
        quiet()
        val current = generation
        fun valid() = current == generation
        set(state.copy(caption = line, notice = state.notice.takeIf { typing }, detail = null))
        fun next() {
            if (!valid()) return
            stopTimer()
            after()
        }
        if (state.phase != CallPhase.CALLING) set(state.copy(phase = CallPhase.SPEAKING))
        // Prazo para desistir de uma fala sem fim, folgado para voz lenta.
        timer(8000L + line.text.length * 150L) {
            stopVoice()
            next()
        }
        val stop = device.speak(
            line.text,
            state.slow,
            started = { if (valid()) set(state.copy(phase = CallPhase.SPEAKING, noVoice = false)) },
            done = { spoken ->
                if (valid()) {
                    if (spoken) {
                        next()
                    } else {
                        // Sem voz, o tempo de ler a legenda.
                        set(state.copy(phase = CallPhase.SPEAKING, noVoice = true))
                        timer(1500L + line.text.length * 60L, ::next)
                    }
                }
            },
        )
        if (valid()) stopVoice = stop
    }

    /** O Flui ajuda, a legenda volta à pergunta e o microfone reabre. */
    private fun nudge() {
        val question = state.caption
        say(nudges[(silences - 1) % nudges.size]) {
            set(state.copy(caption = question))
            openTurn()
        }
    }

    private fun afterReply() = if (turnsLeft > 0) openTurn() else end(CallEnd.TURNS)

    private fun send() {
        quiet()
        val current = generation
        val mine = Request()
        request = mine
        set(state.copy(phase = CallPhase.THINKING, notice = state.notice.takeIf { typing }, detail = null, canRetry = false))
        fun settle(reply: CallReply) {
            // Encerrou enquanto esperava, ou o prazo já respondeu: não interessa mais.
            if (request !== mine || over()) return
            request = null
            mine.stopDeadline()
            when (reply) {
                is CallReply.Failed -> {
                    set(state.copy(canRetry = true))
                    pause(reply.notice, reply.detail)
                }
                is CallReply.Answered -> {
                    val turn = reply.turn
                    turnsLeft = turn.turnsLeft
                    history += CallMessage(FLUI, turn.reply.text)
                    set(state.copy(suggestion = turn.suggestion))
                    // Pausada no meio (segundo plano): vira legenda, sem som.
                    if (current != generation) {
                        set(state.copy(caption = turn.reply))
                        pause(CallNotice.BACKGROUND)
                    } else {
                        say(turn.reply, ::afterReply)
                    }
                }
            }
        }
        mine.stopDeadline = device.after(REPLY_MS) {
            mine.cancel()
            settle(CallReply.Failed(CallNotice.UNAVAILABLE))
        }
        mine.cancel = device.send(messages(), ::settle)
    }

    private fun heard(text: String) {
        val said = text.trim().take(CALL_MAX_TEXT).trim()
        if (said.isEmpty()) return
        silences = 0
        history += CallMessage(STUDENT, said)
        set(state.copy(heard = said))
        send()
    }

    /** A frase que não foi enviada sai do histórico. */
    private fun dropUnsent() {
        if (!state.canRetry) return
        history.removeAt(history.lastIndex)
        set(state.copy(canRetry = false))
    }

    private fun end(reason: CallEnd) {
        if (over()) return
        quiet()
        val open = request
        request = null
        open?.stopDeadline?.invoke()
        open?.cancel?.invoke()
        stopClock()
        set(state.copy(phase = CallPhase.ENDED, end = reason, canRetry = false))
    }

    private fun tick() {
        if (over() || state.phase == CallPhase.IDLE) return
        val left = ((endsAt - device.now() + 999) / 1000).coerceAtLeast(0).toInt()
        if (left != state.secondsLeft) set(state.copy(secondsLeft = left))
        if (left == 0) return end(CallEnd.TIME)
        stopClock()
        stopClock = device.after(TICK_MS, ::tick)
    }

    fun start() {
        if (state.phase != CallPhase.IDLE) return
        endsAt = device.now() + maxSeconds * 1000L
        typing = noMic != null
        history += CallMessage(FLUI, greeting.text)
        set(state.copy(phase = CallPhase.CALLING, notice = noMic))
        tick()
        // A rede caiu, ou a tela sumiu, enquanto a permissão era pedida.
        if (away) {
            set(state.copy(caption = greeting))
            return pause(CallNotice.BACKGROUND)
        }
        say(greeting, ::openTurn)
    }

    /** Texto digitado, no lugar da fala. */
    fun type(text: String) {
        if (state.phase != CallPhase.TYPING || text.isBlank()) return
        heard(text)
    }

    /** Volta a ouvir. */
    fun resume() {
        if (state.phase != CallPhase.PAUSED) return
        silences = 0
        dropUnsent()
        set(state.copy(muted = false))
        openTurn()
    }

    /** Em pausa, quem não pode ou não quer falar segue escrevendo. */
    fun write() {
        if (state.phase != CallPhase.PAUSED) return
        typing = true
        dropUnsent()
        set(state.copy(notice = null, detail = null))
        openTurn()
    }

    fun retry() {
        if (state.phase == CallPhase.PAUSED && state.canRetry) send()
    }

    fun toggleMute() {
        if (over() || state.phase == CallPhase.IDLE) return
        val muted = !state.muted
        set(state.copy(muted = muted))
        if (muted && state.phase == CallPhase.LISTENING) {
            pause(null)
        } else if (!muted && state.phase == CallPhase.PAUSED && state.notice == null) {
            openTurn()
        }
    }

    fun toggleSlow() {
        if (over() || state.phase == CallPhase.IDLE) return
        set(state.copy(slow = !state.slow))
        // Ligou: repete a última fala. Em pausa, não: só um toque para falar reabre o microfone.
        val caption = state.caption ?: return
        if (state.slow && state.phase != CallPhase.THINKING && state.phase != CallPhase.PAUSED) say(caption, ::afterReply)
    }

    /** Segundo plano, outra ligação ou sem internet. */
    fun hidden(hidden: Boolean) {
        away = hidden
        if (!hidden) return tick()
        when (state.phase) {
            CallPhase.CALLING, CallPhase.SPEAKING, CallPhase.LISTENING -> pause(CallNotice.BACKGROUND)
            // Pensando: o pedido segue, e a resposta chega sem som.
            CallPhase.THINKING -> generation++
            else -> Unit
        }
    }

    fun hangUp() {
        if (state.phase != CallPhase.IDLE) end(CallEnd.USER)
    }

    private companion object {
        const val FLUI = "flui"
        const val STUDENT = "student"

        /** Janelas de escuta antes de pausar. */
        const val LISTEN_WINDOWS = 3
        const val REOPEN_MS = 300L
        const val LISTEN_MS = 30_000L

        /** Antes do limite do cliente HTTP (15 s), que chegaria como falta de rede. */
        const val REPLY_MS = 14_000L
        const val TICK_MS = 500L
    }
}

private class CallTexts(val hello: String, val nudges: List<(String) -> String>)

/** Falas fixas do Flui (`greetings.ts`): a chamada começa e ajuda no silêncio sem pedido à IA. */
private fun callTexts(locale: String) = when (locale) {
    "es-CO" -> CallTexts(
        "¡Hola! Soy Flui. ¿De qué quieres hablar hoy?",
        listOf({ "Tranquilo, te escucho." }, { "Puede ser una sola palabra. O toca $it." }),
    )
    "pt-BR" -> CallTexts(
        "Oi! Eu sou o Flui. Sobre o que você quer conversar hoje?",
        listOf({ "Sem pressa. Estou ouvindo." }, { "Pode ser uma palavra só. Ou toque em $it." }),
    )
    "it-IT" -> CallTexts(
        "Ciao! Sono Flui. Di cosa vuoi parlare oggi?",
        listOf({ "Con calma. Ti ascolto." }, { "Va bene anche una parola sola. Oppure tocca $it." }),
    )
    else -> CallTexts(
        "Hi! I’m Flui. What would you like to talk about today?",
        listOf({ "Take your time. I’m listening." }, { "One word is fine. Or tap $it." }),
    )
}

/** A fala vai no idioma-alvo (`target`) e a tradução no de quem estuda (`learner`). */
fun callGreeting(target: String, learner: String) = CallLine(callTexts(target).hello, callTexts(learner).hello)

/** `help` é o nome do botão de ajuda, como aparece na tela. */
fun callNudges(target: String, learner: String, help: String): List<CallLine> {
    val translations = callTexts(learner).nudges
    return callTexts(target).nudges.mapIndexed { i, text -> CallLine(text(help), translations[i](help)) }
}
