// Voz (áudio gravado ou TextToSpeech) e reconhecimento (SpeechRecognizer) do Android, na ordem de
// idiomas do DESIGN.md.
package app.fluengo.device

import android.content.Context
import android.content.Intent
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import app.fluengo.domain.Line
import app.fluengo.domain.recordedName
import java.io.IOException
import java.util.Locale

/** Idiomas aceitos para o idioma-alvo do curso, do preferido ao último. */
fun voiceLocales(target: String): List<String> =
    if (target == "es-CO") listOf("es-CO", "es-MX", "es-US", "es-419") else listOf(target)

private class Utterance(val id: String, val started: () -> Unit, val done: (Boolean) -> Unit)

/** Velocidades oferecidas; a escolha fica só neste aparelho. */
val SPEEDS = listOf(0.5f, 0.75f, 1f, 1.25f, 1.5f)

private fun audioPreferences(context: Context) = context.getSharedPreferences("audio", Context.MODE_PRIVATE)

fun readSpeed(context: Context): Float =
    audioPreferences(context).getFloat("speed", 1f).takeIf { it in SPEEDS } ?: 1f

fun saveSpeed(context: Context, speed: Float) =
    audioPreferences(context).edit().putFloat("speed", speed).apply()

/** Fala que chegou antes de o motor de voz ficar pronto. */
private class Pending(val done: (Boolean) -> Unit, val run: () -> Unit)

/** Um arquivo tocando. */
private class Clip(val player: MediaPlayer, val done: (Boolean) -> Unit) {
    var watch: Runnable? = null
    var tick: Runnable? = null
}

/** Diálogo tocando fala por fala. */
private class DialogueRun(
    val lines: List<Line>,
    val target: String,
    val onLine: (Int) -> Unit,
    val onPosition: (Int, Double) -> Unit,
    val onDone: (Boolean) -> Unit,
) {
    var index = 0
}

/** Prazo sem avançar até desistir de um arquivo, igual ao do site. */
private const val STALL_MS = 6000L

/** `audioBase` é o endereço do site, onde estão os áudios gravados. */
class Voice(context: Context, private val audioBase: String? = null) {
    private var clip: Clip? = null
    private val app = context.applicationContext
    private val main = Handler(Looper.getMainLooper())
    private var ready: Boolean? = null
    private var waiting: Pending? = null
    private var current: Utterance? = null
    private var dialogue: DialogueRun? = null
    private var count = 0

    private val engine: TextToSpeech = TextToSpeech(context.applicationContext) { status ->
        main.post {
            ready = status == TextToSpeech.SUCCESS
            val pending = waiting
            waiting = null
            pending?.run?.invoke()
        }
    }

    init {
        engine.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                main.post { current?.takeIf { it.id == utteranceId }?.started?.invoke() }
            }

            override fun onDone(utteranceId: String?) = finish(utteranceId, true)

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) = finish(utteranceId, false)
        })
    }

    private fun finish(id: String?, spoken: Boolean) {
        main.post {
            val running = current
            if (running != null && running.id == id) {
                current = null
                running.done(spoken)
            }
        }
    }

    private fun select(target: String): Boolean {
        for (tag in voiceLocales(target)) {
            val locale = Locale.forLanguageTag(tag)
            if (engine.isLanguageAvailable(locale) >= TextToSpeech.LANG_COUNTRY_AVAILABLE) {
                return engine.setLanguage(locale) >= TextToSpeech.LANG_AVAILABLE
            }
        }
        val base = Locale(target.substringBefore('-'))
        return engine.isLanguageAvailable(base) >= TextToSpeech.LANG_AVAILABLE &&
            engine.setLanguage(base) >= TextToSpeech.LANG_AVAILABLE
    }

    /**
     * `done(false)` quando não há como falar. Todo curso pede o áudio gravado ao servidor; o
     * que faltar sai na voz do aparelho. `recorded = false` para texto nunca gravado.
     */
    fun speak(
        text: String,
        target: String,
        done: (Boolean) -> Unit,
        rate: Float = 1f,
        started: () -> Unit = {},
        speaker: String = "",
        recorded: Boolean = true,
    ) {
        stop()
        val base = audioBase
        if (!recorded || base == null) return speakDevice(text, target, done, rate, started)
        val url = "$base/audio/$target/${recordedName(text, speaker)}"
        play(
            url,
            rate * readSpeed(app),
            done,
            started,
            missing = { speakDevice(text, target, done, rate, started) },
        )
    }

    /**
     * Toca todas as falas em ordem, na voz de cada personagem. `onLine` avisa a fala atual;
     * `onPosition` traz a posição do arquivo em segundos; na voz do aparelho só `onLine` é chamado.
     */
    fun speakDialogue(
        lines: List<Line>,
        target: String,
        onLine: (Int) -> Unit,
        onPosition: (Int, Double) -> Unit,
        onDone: (Boolean) -> Unit,
    ) {
        stop()
        if (lines.isEmpty()) return onDone(false)
        val run = DialogueRun(lines, target, onLine, onPosition, onDone)
        dialogue = run
        playDialogueLine(run)
    }

    private fun playDialogueLine(run: DialogueRun) {
        if (dialogue !== run) return
        if (run.index >= run.lines.size) {
            dialogue = null
            run.onDone(true)
            return
        }
        val index = run.index
        val line = run.lines[index]
        run.onLine(index)
        if (dialogue !== run) return
        val done: (Boolean) -> Unit = { ok ->
            if (dialogue === run) {
                if (ok) {
                    run.index = index + 1
                    playDialogueLine(run)
                } else {
                    dialogue = null
                    run.onDone(false)
                }
            }
        }
        val base = audioBase
        if (base == null) {
            speakDevice(line.target, run.target, done, 1f, {})
        } else {
            val url = "$base/audio/${run.target}/${recordedName(line.target, line.speaker)}"
            play(
                url,
                readSpeed(app),
                done,
                {},
                missing = {
                    if (dialogue === run) {
                        run.onLine(index)
                        if (dialogue === run) speakDevice(line.target, run.target, done, 1f, {})
                    }
                },
                progress = { seconds -> if (dialogue === run) run.onPosition(index, seconds) },
            )
        }
    }

    private fun release(running: Clip) {
        running.watch?.let(main::removeCallbacks)
        running.tick?.let(main::removeCallbacks)
        running.player.release()
    }

    private fun play(
        url: String,
        rate: Float,
        done: (Boolean) -> Unit,
        started: () -> Unit,
        missing: () -> Unit,
        progress: (Double) -> Unit = {},
    ) {
        val player = MediaPlayer()
        val running = Clip(player, done)
        clip = running
        var prepared = false
        var position = -1
        fun end(then: () -> Unit) {
            if (clip !== running) return
            clip = null
            release(running)
            then()
        }
        // Arquivo travado não avisa nada. Quem já ouviu um pedaço não ouve a frase de novo.
        val watch = object : Runnable {
            override fun run() {
                if (clip !== running) return
                if (prepared && player.currentPosition != position) {
                    position = player.currentPosition
                    main.postDelayed(this, STALL_MS)
                } else {
                    // Só conta como ouvido o que chegou a avançar.
                    end { if (position > 0) done(true) else missing() }
                }
            }
        }
        running.watch = watch
        val tick = object : Runnable {
            override fun run() {
                if (clip !== running) return
                if (prepared) {
                    val seconds = runCatching { player.currentPosition }.getOrDefault(0) / 1000.0
                    progress(seconds)
                }
                main.postDelayed(this, 60L)
            }
        }
        running.tick = tick
        player.setOnPreparedListener {
            if (clip === running) {
                // Aparelho que recusa mudar a velocidade toca na normal.
                runCatching { player.playbackParams = player.playbackParams.setSpeed(rate) }
                player.start()
                prepared = true
                started()
                main.postDelayed(tick, 60L)
            }
        }
        player.setOnCompletionListener { end { done(true) } }
        player.setOnErrorListener { _, _, _ ->
            // Quem ja ouviu um pedaco nao ouve a frase de novo. A posicao e lida antes de liberar.
            val played = position > 0 || prepared && runCatching { player.currentPosition }.getOrDefault(0) > 0
            end { if (played) done(false) else missing() }
            true
        }
        main.postDelayed(watch, STALL_MS)
        try {
            player.setDataSource(url)
            player.prepareAsync()
        } catch (e: IOException) {
            end(missing)
        } catch (e: IllegalArgumentException) {
            end(missing)
        }
    }

    private fun speakDevice(text: String, target: String, done: (Boolean) -> Unit, rate: Float, started: () -> Unit) {
        when (ready) {
            null -> {
                halt()
                waiting = Pending(done) { speakDevice(text, target, done, rate, started) }
            }
            false -> done(false)
            true -> {
                halt()
                if (!select(target)) return done(false)
                val id = "fluengo-${++count}"
                current = Utterance(id, started, done)
                // O "mais devagar" da ligação continua valendo em cima da escolha da pessoa.
                engine.setSpeechRate(rate * readSpeed(app))
                if (engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) finish(id, false)
            }
        }
    }

    private fun halt() {
        val pending = waiting
        waiting = null
        val running = current
        current = null
        val playing = clip
        clip = null
        playing?.let(::release)
        if (ready == true) engine.stop()
        running?.done?.invoke(true)
        playing?.done?.invoke(true)
        pending?.done?.invoke(true)
    }

    fun stop() {
        val running = dialogue
        dialogue = null
        halt()
        running?.onDone?.invoke(false)
    }

    fun shutdown() {
        stop()
        engine.shutdown()
    }
}

enum class HearingFailure { NONE, UNAVAILABLE, LANGUAGE, DENIED, NETWORK }

class Recognizer(private val context: Context) {
    private var active: SpeechRecognizer? = null

    fun available() = SpeechRecognizer.isRecognitionAvailable(context)

    /** Só chamar depois do toque e com a permissão do microfone concedida. Na thread principal. */
    fun listen(target: String, heard: (String) -> Unit, failed: (HearingFailure) -> Unit) {
        stop()
        if (!available()) return failed(HearingFailure.UNAVAILABLE)
        val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
        active = recognizer
        fun over(act: () -> Unit) {
            if (active !== recognizer) return
            stop()
            act()
        }
        recognizer.setRecognitionListener(object : RecognitionListener {
            override fun onResults(results: Bundle) {
                val text = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull().orEmpty()
                over { if (text.isBlank()) failed(HearingFailure.NONE) else heard(text) }
            }

            override fun onError(error: Int) = over {
                failed(
                    when (error) {
                        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> HearingFailure.DENIED
                        // ERROR_LANGUAGE_NOT_SUPPORTED e ERROR_LANGUAGE_UNAVAILABLE (API 31+).
                        12, 13 -> HearingFailure.LANGUAGE
                        SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> HearingFailure.NETWORK
                        else -> HearingFailure.NONE
                    },
                )
            }

            override fun onReadyForSpeech(params: Bundle?) = Unit
            override fun onBeginningOfSpeech() = Unit
            override fun onRmsChanged(rmsdB: Float) = Unit
            override fun onBufferReceived(buffer: ByteArray?) = Unit
            override fun onEndOfSpeech() = Unit
            override fun onPartialResults(partialResults: Bundle?) = Unit
            override fun onEvent(eventType: Int, params: Bundle?) = Unit
        })
        recognizer.startListening(
            Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, voiceLocales(target).first())
                .putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName),
        )
    }

    fun stop() {
        val recognizer = active ?: return
        active = null
        recognizer.cancel()
        recognizer.destroy()
    }
}
