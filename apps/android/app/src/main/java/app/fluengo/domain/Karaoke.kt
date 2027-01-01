// Tempos por palavra das falas gravadas (karaokê do diálogo). Só vale quando todas as falas têm
// um par de tempos por palavra.
package app.fluengo.domain

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive

data class WordTiming(val start: Double, val end: Double)

/** Palavras do texto, na mesma divisão usada ao gerar os tempos. */
fun timingWords(text: String): List<String> = text.split(" ")

/** Trechos de cada palavra dentro do texto original, para destacar sem mudar a frase. */
fun wordRanges(text: String): List<IntRange> {
    var start = 0
    return timingWords(text).map { word ->
        val range = start until start + word.length
        start += word.length + 1
        range
    }
}

private fun timingNumber(element: JsonElement?): Double? {
    val primitive = element as? JsonPrimitive ?: return null
    if (primitive.isString) return null
    return primitive.content.toDoubleOrNull()?.takeIf { it.isFinite() }
}

/** `null` quando o conteúdo não tem exatamente um par válido por palavra. */
fun parseTimings(body: String, wordCount: Int): List<WordTiming>? {
    if (wordCount <= 0) return null
    val root = runCatching { Json.parseToJsonElement(body) }.getOrNull() as? JsonArray ?: return null
    if (root.size != wordCount) return null
    val timings = ArrayList<WordTiming>(wordCount)
    for (item in root) {
        val pair = item as? JsonArray ?: return null
        if (pair.size != 2) return null
        val start = timingNumber(pair[0]) ?: return null
        val end = timingNumber(pair[1]) ?: return null
        if (start < 0 || end < start) return null
        timings += WordTiming(start, end)
    }
    return timings
}

/** Os tempos de todas as falas, ou `null` se alguma faltar ou não conferir. */
fun parseDialogueTimings(lines: List<Line>, bodies: List<String?>): List<List<WordTiming>>? {
    if (lines.isEmpty() || bodies.size != lines.size) return null
    val all = ArrayList<List<WordTiming>>(lines.size)
    for ((index, line) in lines.withIndex()) {
        val body = bodies[index] ?: return null
        val parsed = parseTimings(body, timingWords(line.target).size) ?: return null
        all += parsed
    }
    return all
}

/** Quantas palavras já começaram até a posição (em segundos do arquivo). */
fun highlightedWords(timings: List<WordTiming>, position: Double): Int =
    timings.count { it.start <= position }
