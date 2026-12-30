package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.ConversationRequest
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.Transport
import app.fluengo.data.callNotice
import app.fluengo.data.conversationStatus
import app.fluengo.data.conversationSummary
import app.fluengo.data.conversationTurn
import app.fluengo.domain.CALL_MAX_MESSAGES
import app.fluengo.domain.CallDevice
import app.fluengo.domain.CallEnd
import app.fluengo.domain.CallLine
import app.fluengo.domain.CallMessage
import app.fluengo.domain.CallNotice
import app.fluengo.domain.CallPhase
import app.fluengo.domain.CallReply
import app.fluengo.domain.CallTurn
import app.fluengo.domain.FluiCall
import app.fluengo.domain.MicFailure
import app.fluengo.domain.callGreeting
import app.fluengo.domain.callNudges
import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Voz, microfone, servidor e relógio simulados. */
private class FakeDevice(private val hasVoice: Boolean = true) : CallDevice {
    class Spoken(val text: String, val slow: Boolean, val started: () -> Unit, val done: (Boolean) -> Unit) {
        var stopped = false
    }

    class Mic(val heard: (String) -> Unit, val failed: (MicFailure) -> Unit) {
        var stopped = false
    }

    class Sent(val messages: List<CallMessage>, val done: (CallReply) -> Unit) {
        var cancelled = false
    }

    private class Alarm(val at: Long, val act: () -> Unit)

    val spoken = mutableListOf<Spoken>()
    val mics = mutableListOf<Mic>()
    val sent = mutableListOf<Sent>()
    private val alarms = mutableListOf<Alarm>()
    private var time = 1_000L

    override fun now() = time

    override fun after(millis: Long, act: () -> Unit): () -> Unit {
        val alarm = Alarm(time + millis, act)
        alarms += alarm
        return { alarms -= alarm }
    }

    override fun speak(text: String, slow: Boolean, started: () -> Unit, done: (Boolean) -> Unit): () -> Unit {
        val item = Spoken(text, slow, started, done)
        spoken += item
        if (!hasVoice) done(false)
        // Como a voz do aparelho: calar também avisa que acabou.
        return {
            if (!item.stopped) {
                item.stopped = true
                done(true)
            }
        }
    }

    override fun listen(heard: (String) -> Unit, failed: (MicFailure) -> Unit): () -> Unit {
        val mic = Mic(heard, failed)
        mics += mic
        return { mic.stopped = true }
    }

    override fun send(messages: List<CallMessage>, done: (CallReply) -> Unit): () -> Unit {
        val item = Sent(messages, done)
        sent += item
        return { item.cancelled = true }
    }

    fun advance(millis: Long) {
        val until = time + millis
        while (true) {
            val next = alarms.filter { it.at <= until }.minByOrNull { it.at } ?: break
            alarms -= next
            time = next.at
            next.act()
        }
        time = until
    }

    fun finishVoice() {
        val item = spoken.last()
        item.started()
        item.done(true)
    }

    fun answer(turnsLeft: Int = 19) = sent.last().done(
        CallReply.Answered(CallTurn(CallLine("Nice! And you?", "Legal! E você?"), CallLine("Me too.", "Eu também."), turnsLeft)),
    )

    fun fail(notice: CallNotice) = sent.last().done(CallReply.Failed(notice))
}

class CallTest {
    private val greeting = CallLine("Hi! How are you?", "Oi! Como vai?")

    private fun call(device: FakeDevice, noMic: CallNotice? = null) = FluiCall(
        device,
        greeting,
        listOf(CallLine("Take your time.", "Sem pressa."), CallLine("No rush.", "Calma.")),
        maxSeconds = 300,
        noMic = noMic,
    )

    /** Liga e deixa o microfone aberto. */
    private fun open(device: FakeDevice) = call(device).also {
        it.start()
        device.finishVoice()
    }

    @Test
    fun cumprimentaOuvePensaFalaEReabreOMicrofone() {
        val device = FakeDevice()
        val call = call(device)
        call.start()
        call.start()
        assertEquals(1, device.spoken.size)
        assertEquals(CallPhase.CALLING, call.state.phase)
        assertTrue(device.mics.isEmpty())
        device.spoken[0].started()
        assertEquals(CallPhase.SPEAKING, call.state.phase)
        device.spoken[0].done(true)
        assertEquals(CallPhase.LISTENING, call.state.phase)

        device.mics[0].heard(" Fine thanks ")
        assertEquals(CallPhase.THINKING, call.state.phase)
        assertTrue(device.mics[0].stopped)
        assertEquals(
            listOf(CallMessage("flui", "Hi! How are you?"), CallMessage("student", "Fine thanks")),
            device.sent[0].messages,
        )
        device.answer()
        assertEquals(CallPhase.SPEAKING, call.state.phase)
        assertEquals("Me too.", call.state.suggestion?.text)
        assertEquals(1, device.mics.size)
        device.finishVoice()
        assertEquals(CallPhase.LISTENING, call.state.phase)
        assertEquals(2, device.mics.size)
    }

    @Test
    fun falaSemFimEAbandonadaDepoisDoPrazo() {
        val device = FakeDevice()
        val call = call(device)
        call.start()
        device.spoken[0].started()
        device.advance(7_000)
        assertEquals(CallPhase.SPEAKING, call.state.phase)
        device.advance(5_000)
        assertTrue(device.spoken[0].stopped)
        assertEquals(CallPhase.LISTENING, call.state.phase)
        assertEquals(1, device.mics.size)
    }

    @Test
    fun maisDevagarRepeteAUltimaFalaComOMicrofoneFechado() {
        val device = FakeDevice()
        val call = open(device)
        call.toggleSlow()
        assertTrue(device.mics[0].stopped)
        assertEquals("Hi! How are you?", device.spoken[1].text)
        assertTrue(device.spoken[1].slow)
    }

    @Test
    fun mudoFechaOMicrofoneEReabreAoVoltar() {
        val device = FakeDevice()
        val call = open(device)
        call.toggleMute()
        assertTrue(device.mics[0].stopped)
        assertEquals(CallPhase.PAUSED, call.state.phase)
        call.toggleMute()
        assertEquals(CallPhase.LISTENING, call.state.phase)
    }

    @Test
    fun acabaQuandoOsTurnosAcabamDepoisDeOFluiFalar() {
        val device = FakeDevice()
        val call = open(device)
        device.mics[0].heard("bye")
        device.answer(turnsLeft = 0)
        assertEquals(CallPhase.SPEAKING, call.state.phase)
        device.finishVoice()
        assertEquals(CallPhase.ENDED, call.state.phase)
        assertEquals(CallEnd.TURNS, call.state.end)
    }

    @Test
    fun silencioDaTresJanelasComAjudaSemIaAntesDePausar() {
        val device = FakeDevice()
        val call = open(device)
        for (help in listOf("Take your time.", "No rush.")) {
            device.mics.last().failed(MicFailure.SILENCE)
            device.advance(400)
            assertEquals(help, call.state.caption?.text)
            device.finishVoice()
            assertEquals(CallPhase.LISTENING, call.state.phase)
            assertEquals(greeting, call.state.caption)
        }
        device.mics.last().failed(MicFailure.SILENCE)
        assertEquals(3, device.mics.size)
        assertEquals(CallPhase.PAUSED, call.state.phase)
        assertEquals(CallNotice.SILENCE, call.state.notice)
        assertTrue(device.sent.isEmpty())
        call.resume()
        assertEquals(CallPhase.LISTENING, call.state.phase)
    }

    @Test
    fun microfoneQueNaoRespondeContaComoSilencio() {
        val device = FakeDevice()
        open(device)
        device.advance(31_000)
        assertTrue(device.mics[0].stopped)
        device.finishVoice()
        assertEquals(2, device.mics.size)
    }

    @Test
    fun permissaoNegadaOuIdiomaSemReconhecimentoTrocaParaEscrever() {
        for ((failure, notice) in listOf(
            MicFailure.DENIED to CallNotice.DENIED,
            MicFailure.UNSUPPORTED to CallNotice.UNSUPPORTED,
        )) {
            val device = FakeDevice()
            val call = open(device)
            device.mics[0].failed(failure)
            assertEquals(CallPhase.TYPING, call.state.phase)
            assertEquals(notice, call.state.notice)
            call.type("I typed")
            device.answer()
            device.finishVoice()
            assertEquals(CallPhase.TYPING, call.state.phase)
            assertEquals(1, device.mics.size)
        }
    }

    @Test
    fun semMicrofoneComecaNoTecladoENaoMandaVazio() {
        val device = FakeDevice()
        val call = call(device, CallNotice.DENIED)
        call.start()
        device.finishVoice()
        assertEquals(CallPhase.TYPING, call.state.phase)
        assertEquals(CallNotice.DENIED, call.state.notice)
        call.type("   ")
        assertTrue(device.sent.isEmpty())
        assertTrue(device.mics.isEmpty())
    }

    @Test
    fun semVozFicaALegendaPeloTempoDeLeitura() {
        val device = FakeDevice(hasVoice = false)
        val call = call(device)
        call.start()
        assertEquals(CallPhase.SPEAKING, call.state.phase)
        assertTrue(call.state.noVoice)
        device.advance(6_000)
        assertEquals(CallPhase.LISTENING, call.state.phase)
    }

    @Test
    fun segundoPlanoDesligaVozEMicrofoneAteUmToque() {
        val device = FakeDevice()
        val call = call(device)
        call.start()
        call.hidden(true)
        assertTrue(device.spoken[0].stopped)
        assertEquals(CallNotice.BACKGROUND, call.state.notice)
        call.hidden(false)
        device.advance(5_000)
        assertTrue(device.mics.isEmpty())
        call.resume()
        assertEquals(CallPhase.LISTENING, call.state.phase)
        call.hidden(true)
        assertTrue(device.mics[0].stopped)
    }

    @Test
    fun respostaEmSegundoPlanoViraLegendaSemSom() {
        val device = FakeDevice()
        val call = open(device)
        device.mics[0].heard("hi")
        call.hidden(true)
        device.answer()
        assertEquals(1, device.spoken.size)
        assertEquals(CallPhase.PAUSED, call.state.phase)
        assertEquals("Nice! And you?", call.state.caption?.text)
    }

    @Test
    fun ligarSemRedeOuEmSegundoPlanoNaoFalaNemOuve() {
        val device = FakeDevice()
        val call = call(device)
        call.hidden(true)
        call.start()
        assertEquals(CallPhase.PAUSED, call.state.phase)
        assertTrue(device.spoken.isEmpty() && device.mics.isEmpty())
        call.hidden(false)
        call.resume()
        assertEquals(CallPhase.LISTENING, call.state.phase)
    }

    @Test
    fun maisDevagarEmPausaNaoReabreOMicrofone() {
        val device = FakeDevice()
        val call = open(device)
        call.hidden(true)
        call.hidden(false)
        call.toggleSlow()
        assertTrue(call.state.slow)
        assertEquals(CallPhase.PAUSED, call.state.phase)
        assertEquals(1, device.spoken.size)
        assertEquals(1, device.mics.size)
    }

    @Test
    fun ultimaRespostaEmPausaEncerraAoRetomar() {
        for (interrupted in listOf(false, true)) {
            for (go in listOf(FluiCall::resume, FluiCall::write)) {
                val device = FakeDevice()
                val call = open(device)
                device.mics[0].heard("bye")
                if (!interrupted) call.hidden(true)
                device.answer(turnsLeft = 0)
                call.hidden(true)
                call.hidden(false)
                assertEquals(CallPhase.PAUSED, call.state.phase)
                go(call)
                assertEquals(CallEnd.TURNS, call.state.end)
                assertEquals(1, device.sent.size)
            }
        }
    }

    @Test
    fun falhaEsperaUmToqueERepeteOMesmoTexto() {
        for (notice in listOf(CallNotice.OFFLINE, CallNotice.LIMIT, CallNotice.UNAVAILABLE)) {
            val device = FakeDevice()
            val call = open(device)
            device.mics[0].heard("hi")
            device.fail(notice)
            device.advance(60_000)
            assertEquals(1, device.sent.size)
            assertEquals(CallPhase.PAUSED, call.state.phase)
            assertEquals(notice, call.state.notice)
            assertTrue(call.state.canRetry)
            call.retry()
            assertEquals(device.sent[0].messages, device.sent[1].messages)
        }
    }

    @Test
    fun falarDeNovoDescartaAFraseQueNaoFoi() {
        val device = FakeDevice()
        val call = open(device)
        device.mics[0].heard("first")
        device.fail(CallNotice.OFFLINE)
        call.resume()
        device.mics[1].heard("second")
        assertEquals(listOf("Hi! How are you?", "second"), device.sent[1].messages.map { it.text })
    }

    @Test
    fun emPausaDaParaSeguirEscrevendo() {
        val device = FakeDevice()
        val call = open(device)
        call.toggleMute()
        call.write()
        assertEquals(CallPhase.TYPING, call.state.phase)
        call.type("I write")
        assertEquals("I write", device.sent[0].messages.last().text)
    }

    @Test
    fun respostaQueNaoChegaECanceladaNoPrazo() {
        val device = FakeDevice()
        val call = open(device)
        device.mics[0].heard("hi")
        device.advance(15_000)
        assertTrue(device.sent[0].cancelled)
        assertEquals(CallNotice.UNAVAILABLE, call.state.notice)
        // Atrasada, não muda mais nada.
        device.answer()
        assertEquals(CallPhase.PAUSED, call.state.phase)
    }

    @Test
    fun oTempoAcabaETudoDesliga() {
        val device = FakeDevice()
        val call = open(device)
        call.toggleMute()
        device.advance(300_000)
        assertEquals(CallPhase.ENDED, call.state.phase)
        assertEquals(CallEnd.TIME, call.state.end)
        assertEquals(0, call.state.secondsLeft)
    }

    @Test
    fun encerrarDesligaTudoEIgnoraOQueChegaDepois() {
        for (phase in listOf(CallPhase.CALLING, CallPhase.LISTENING, CallPhase.THINKING, CallPhase.SPEAKING)) {
            val device = FakeDevice()
            val call = call(device)
            call.start()
            if (phase != CallPhase.CALLING) device.finishVoice()
            if (phase == CallPhase.THINKING || phase == CallPhase.SPEAKING) device.mics[0].heard("hi")
            if (phase == CallPhase.SPEAKING) device.answer()
            assertEquals(phase, call.state.phase)
            call.hangUp()
            val before = device.spoken.size to device.mics.size
            if (phase == CallPhase.THINKING) {
                assertTrue(device.sent[0].cancelled)
                device.answer()
            }
            device.spoken.last().done(true)
            device.mics.lastOrNull()?.heard?.invoke("late")
            device.advance(60_000)
            assertEquals(before, device.spoken.size to device.mics.size)
            assertEquals(CallPhase.ENDED, call.state.phase)
            assertEquals(CallEnd.USER, call.state.end)
        }
    }

    @Test
    fun oHistoricoEnviadoRespeitaOTeto() {
        val device = FakeDevice()
        open(device)
        repeat(30) {
            device.mics.last().heard("line $it")
            device.answer()
            device.finishVoice()
        }
        assertEquals(CALL_MAX_MESSAGES, device.sent.last().messages.size)
        assertEquals("line 29", device.sent.last().messages.last().text)
    }

    @Test
    fun falasFixasVaoNoIdiomaAlvoComATraducaoDeQuemEstuda() {
        assertTrue(callGreeting("en-US", "pt-BR").text.startsWith("Hi!"))
        assertTrue(callGreeting("en-US", "pt-BR").translation.startsWith("Oi!"))
        assertTrue(callGreeting("pt-BR", "es-CO").translation.startsWith("¡Hola!"))
        val nudges = callNudges("es-CO", "pt-BR", "Me ajuda")
        assertEquals(2, nudges.size)
        assertTrue(nudges[1].text.contains("Me ajuda") && nudges[1].translation.contains("Me ajuda"))
    }

    private fun api(requests: MutableList<HttpRequest> = mutableListOf(), answer: () -> HttpResponse) = Api(
        "https://api.test",
        Transport {
            requests += it
            answer()
        },
        { "pt-BR" },
        { "segredo" },
        { null },
    )

    @Test
    fun rotasDaChamadaLevamAContaDeQuemLigou() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        val request = ConversationRequest("c1", "en", listOf(CallMessage("student", "hi")))
        val turn = api(requests) {
            HttpResponse(
                200,
                """{"reply":{"text":"Nice!","translation":"Legal!"},"suggestion":{"text":"Me too.","translation":"Eu também."},"turnsLeft":3}""",
            )
        }.conversationTurn(request)
        assertEquals(3, turn.turnsLeft)
        val summary = api(requests) {
            HttpResponse(200, """{"corrections":[{"said":"a","better":"b","why":"c"}],"words":[{"word":"w","translation":"t"}]}""")
        }.conversationSummary(request)
        assertEquals("b", summary.corrections[0].better)
        assertEquals(listOf("/conversation/turns", "/conversation/summary"), requests.map { it.url.removePrefix("https://api.test") })
        assertTrue(requests.all { it.headers["Authorization"] == "Bearer segredo" })
        assertEquals("""{"callId":"c1","course":"en","messages":[{"from":"student","text":"hi"}]}""", requests[0].body)
    }

    @Test
    fun servicoComDefeitoContaComoDesligadoEFaltaDeRedeNao() = runBlocking {
        val status = mutableListOf<HttpRequest>()
        assertTrue(api(status) { HttpResponse(200, """{"enabled":true,"maxTurns":20,"maxSeconds":300}""") }.conversationStatus().enabled)
        assertFalse(status.single().headers.containsKey("Authorization"))
        assertFalse(api { HttpResponse(503, "") }.conversationStatus().enabled)
        val offline = runCatching { api { throw IOException("sem rede") }.conversationStatus() }.exceptionOrNull()
        assertEquals(ApiException.Kind.OFFLINE, (offline as ApiException).kind)
    }

    @Test
    fun oMotivoDaFalhaVemDoServidor() {
        assertEquals(CallNotice.OFFLINE, callNotice(ApiException(ApiException.Kind.OFFLINE)))
        assertEquals(CallNotice.LIMIT, callNotice(ApiException(ApiException.Kind.SERVER, "RATE_LIMITED")))
        assertEquals(CallNotice.UNAVAILABLE, callNotice(ApiException(ApiException.Kind.INVALID)))
        assertNull(CallReply.Failed(CallNotice.LIMIT).detail)
    }
}
