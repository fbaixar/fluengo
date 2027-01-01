package app.fluengo

import app.fluengo.domain.Line
import app.fluengo.domain.WordTiming
import app.fluengo.domain.highlightedWords
import app.fluengo.domain.parseDialogueTimings
import app.fluengo.domain.parseTimings
import app.fluengo.domain.timingWords
import app.fluengo.domain.wordRanges
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class KaraokeTest {
    @Test
    fun leUmParDeTemposPorPalavra() {
        val timings = parseTimings("[[0,0.4],[0.5,1.1],[1.2,1.8]]", 3)
        assertEquals(
            listOf(WordTiming(0.0, 0.4), WordTiming(0.5, 1.1), WordTiming(1.2, 1.8)),
            timings,
        )
        assertNull(parseTimings("[[0,0.4],[0.5,1.1]]", 3))
        assertNull(parseTimings("[[0,0.4],[0.5]]", 2))
        assertNull(parseTimings("nao e json", 1))
        assertNull(parseTimings("""[["0",0.4]]""", 1))
        assertNull(parseTimings("[[-1,0.4]]", 1))
        assertNull(parseTimings("[[0.5,0.4]]", 1))
        assertNull(parseTimings("[]", 0))
    }

    @Test
    fun oDialogoSoValeQuandoTodasAsFalasConferem() {
        val lines = listOf(
            Line("Ana", "Hello there", "Olá"),
            Line("Nora", "Hi", "Oi"),
        )
        val bodies = listOf("[[0,0.5],[0.6,1]]", "[[0,0.4]]")
        assertEquals(
            listOf(
                listOf(WordTiming(0.0, 0.5), WordTiming(0.6, 1.0)),
                listOf(WordTiming(0.0, 0.4)),
            ),
            parseDialogueTimings(lines, bodies),
        )
        assertNull(parseDialogueTimings(lines, listOf(bodies[0], null)))
        assertNull(parseDialogueTimings(lines, listOf(bodies[0], "[[0,0.4],[0.5,0.9]]")))
        assertNull(parseDialogueTimings(lines, listOf(bodies[0])))
        assertNull(parseDialogueTimings(emptyList(), emptyList()))
    }

    @Test
    fun destacaAsPalavrasJaDitasEAAtual() {
        val timings = listOf(WordTiming(0.0, 0.4), WordTiming(0.5, 0.9), WordTiming(1.2, 1.5))
        assertEquals(0, highlightedWords(timings, -0.1))
        assertEquals(1, highlightedWords(timings, 0.0))
        assertEquals(1, highlightedWords(timings, 0.45))
        assertEquals(2, highlightedWords(timings, 0.5))
        assertEquals(2, highlightedWords(timings, 1.1))
        assertEquals(3, highlightedWords(timings, 1.2))
        assertEquals(3, highlightedWords(timings, 9.0))
    }

    @Test
    fun osTrechosNaoMudamAFrase() {
        val text = "Olá, meu nome é Ana"
        assertEquals(listOf("Olá,", "meu", "nome", "é", "Ana"), timingWords(text))
        val ranges = wordRanges(text)
        assertEquals(listOf("Olá,", "meu", "nome", "é", "Ana"), ranges.map { text.substring(it) })
        val spaced = "a  b"
        assertEquals(listOf("a", "", "b"), timingWords(spaced))
        assertEquals(listOf("a", "", "b"), wordRanges(spaced).map { spaced.substring(it) })
    }
}
