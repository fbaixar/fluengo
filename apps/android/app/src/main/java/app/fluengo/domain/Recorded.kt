// Áudio gravado: o nome do arquivo vem de quem fala e do texto. É a mesma conta do site
// (`apps/web/src/audio/recorded.ts`) e do gerador dos arquivos.
package app.fluengo.domain

import java.text.Normalizer
import java.util.Locale

private val accents = Regex("[\\u0300-\\u036f]")

/** Quem fala, sem acento nem maiúscula; narração e falas soltas ficam sem nome. */
private fun who(speaker: String): String {
    val clean = Normalizer.normalize(speaker, Normalizer.Form.NFD)
        .replace(accents, "")
        .lowercase(Locale.ROOT)
        .trim()
    return if (clean == "narration") "" else clean
}

private fun hash(value: String, seed: Long): String {
    var result = seed.toInt()
    for (char in value) result = (result xor char.code) * 16777619
    return Integer.toHexString(result).padStart(8, '0')
}

fun recordedName(text: String, speaker: String = ""): String {
    val key = "${who(speaker)}\n$text"
    return "${hash(key, 0x811c9dc5)}${hash(key, 0x050c5d1f)}.mp3"
}

/** Nome do arquivo de tempos por palavra, ao lado do áudio gravado. */
fun recordedTimingsName(text: String, speaker: String = ""): String =
    recordedName(text, speaker).removeSuffix(".mp3") + ".json"
