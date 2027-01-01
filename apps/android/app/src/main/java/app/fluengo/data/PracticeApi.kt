// Revisão do dia e jogo de pares: rotas da API, formatos e regras puras da parte.
package app.fluengo.data

import app.fluengo.domain.Answer
import app.fluengo.domain.Grade
import app.fluengo.domain.LESSON_ATTEMPTS
import app.fluengo.domain.Step
import app.fluengo.domain.gradeStep
import java.text.Normalizer
import java.util.Locale
import kotlin.random.Random
import kotlinx.serialization.Serializable

@Serializable
data class ReviewItem(val itemId: String, val vocabularyId: String, val target: String, val pt: String, val dueOn: String)

@Serializable
data class ReviewQueueResponse(val items: List<ReviewItem>)

@Serializable
data class ReviewAnswerRequest(val eventId: String, val itemId: String, val text: String, val occurredAt: String)

@Serializable
data class ReviewAnswerResponse(val eventId: String, val result: String, val xpAwarded: Int)

/** Fila do dia: `GET /review?course=`. */
suspend fun Api.reviewQueue(course: String): List<ReviewItem> = read(
    ReviewQueueResponse.serializer(),
    call("GET", "/review?course=${segment(course)}", signed = true),
).items

/** Envia a resposta da revisão: `POST /review/answers`, sempre com o dono esperado. */
suspend fun Api.reviewAnswer(owner: String, request: ReviewAnswerRequest): ReviewAnswerResponse = read(
    ReviewAnswerResponse.serializer(),
    call(
        "POST",
        "/review/answers",
        write(ReviewAnswerRequest.serializer(), request),
        signed = true,
        headers = mapOf("x-fluengo-expected-user" to owner),
    ),
)

/** Palavras das lições já concluídas, na ordem do vocabulário e sem repetir id. */
suspend fun Api.gameWords(lessonIds: List<String>): List<GameWord> {
    val words = mutableListOf<GameWord>()
    val seen = mutableSetOf<String>()
    for (lessonId in lessonIds) {
        for (word in lesson(lessonId).lesson.vocabulary) {
            if (seen.add(word.id)) words += GameWord(word.id, word.target, word.pt)
        }
    }
    return words
}

// Revisão: as mesmas regras de revisão do site.

const val REVIEW_PER_DAY = 20
const val REVIEW_ATTEMPTS = LESSON_ATTEMPTS

data class Hint(val first: String, val words: Int, val letters: Int)

fun limitQueue(items: List<ReviewItem>): List<ReviewItem> = items.take(REVIEW_PER_DAY)

/**
 * Corrige a resposta como `gradeText(text, [target])` do site: uma só resposta aceita, sem as
 * regras de contração do inglês nem de pronome opcional, que valem para frases inteiras.
 */
fun gradeReview(text: String, target: String): Grade =
    gradeStep(Step.Typing("review", "", listOf(target), "", ""), Answer.Typing(text), "")

fun wireGrade(value: String): Grade? = when (value) {
    "correct" -> Grade.CORRECT
    "accent" -> Grade.ACCENT
    "incorrect" -> Grade.INCORRECT
    else -> null
}

/**
 * Respostas da revisão ainda não enviadas, guardadas por dono no aparelho. Ficam sob o prefixo
 * `lesson.<dono>.review.` para a exclusão da conta apagá-las; a lição lê a chave exata
 * `lesson.<dono>.<id>`, então os dois não se misturam.
 */
class ReviewOutbox(private val store: KeyValue, private val owner: String) {
    private fun prefix() = "lesson.$owner.review."

    fun all(): List<ReviewAnswerRequest> = store.keys(prefix()).mapNotNull { key ->
        store.get(key)?.let { saved ->
            runCatching { wireJson.decodeFromString(ReviewAnswerRequest.serializer(), saved) }.getOrNull()
        }
    }.sortedWith(compareBy<ReviewAnswerRequest> { it.occurredAt }.thenBy { it.eventId })

    fun put(request: ReviewAnswerRequest) {
        val saved = wireJson.encodeToString(ReviewAnswerRequest.serializer(), request)
        store.commit(mapOf(prefix() + request.eventId to saved))
    }

    fun remove(eventId: String) {
        store.commit(mapOf(prefix() + eventId to null))
    }

    /**
     * Reenvia com os mesmos ids; sai do aparelho o que o servidor aceitou ou recusou de vez.
     * Devolve quantas foram recusadas, para a tela contar a quem respondeu.
     */
    suspend fun deliver(submit: suspend (ReviewAnswerRequest) -> Unit): Int {
        var refused = 0
        for (request in all()) {
            try {
                submit(request)
                remove(request.eventId)
            } catch (e: ApiException) {
                if (!reviewRefused(e)) return refused
                remove(request.eventId)
                refused++
            }
        }
        return refused
    }
}

/** Recusa que não muda com nova tentativa: só ela apaga a resposta guardada. */
fun reviewRefused(error: ApiException): Boolean {
    if (error.kind != ApiException.Kind.SERVER) return false
    return when (error.code) {
        "VALIDATION_FAILED", "EVENT_CONFLICT", "NOT_FOUND", "FORBIDDEN", "LESSON_CHANGED" -> true
        else -> false
    }
}

private val hintLetters = Regex("[\\p{L}\\p{N}]")
private val hintSpaces = Regex("\\s+")

/** Pista curta que não entrega a resposta inteira: primeira letra, palavras e letras. */
fun hintParts(target: String): Hint {
    val trimmed = target.trim()
    val words = trimmed.split(hintSpaces).count { it.isNotEmpty() }
    val letters = hintLetters.findAll(trimmed).count()
    val first = trimmed.firstOrNull()?.toString()?.lowercase(Locale.ROOT).orEmpty()
    return Hint(first, words, letters)
}

// Jogo de pares: as mesmas regras de `apps/web/src/game/rounds.ts` e `synonyms.ts`.

data class GameWord(val id: String, val target: String, val pt: String)

const val ROUND_SIZE = 5

/** Palavras sorteadas por partida: dá umas 60 rodadas sem travar o celular de quem já viu milhares. */
const val MAX_WORDS = 400

data class GamePair(val id: String, val target: String, val pt: String)

data class GameRound(
    val pairs: List<GamePair>,
    /** Ordem dos ids na coluna da palavra estudada. */
    val left: List<String>,
    /** Ordem dos ids na coluna da tradução. */
    val right: List<String>,
)

sealed interface RoundsResult

data class ReadyRounds(val rounds: List<GameRound>) : RoundsResult

data class TooFewWords(val have: Int, val need: Int) : RoundsResult

private val apostrophes = Regex("['’‘`´]")
private val separators = Regex("[^\\p{L}\\p{M}\\p{N}]+")

/** Compara traduções ignorando caixa, espaços e pontuação. */
fun translationKey(value: String): String =
    Normalizer.normalize(value, Normalizer.Form.NFC)
        .lowercase(Locale.ROOT)
        .replace(apostrophes, "")
        .replace(separators, " ")
        .trim()

/** Mulberry32: pequeno, rápido e determinístico para a mesma semente. */
fun seededRandom(seed: Int): () -> Double {
    var state = seed
    return {
        state += 0x6d2b79f5
        var value = state
        value = (value xor (value ushr 15)) * (value or 1)
        value = value xor (value + ((value xor (value ushr 7)) * (value or 61)))
        (((value xor (value ushr 14)).toLong() and 0xffffffffL).toDouble()) / 4294967296.0
    }
}

fun randomSeed(): Int = Random.nextInt()

fun <T> shuffle(items: List<T>, random: () -> Double): List<T> {
    val result = items.toMutableList()
    for (index in result.size - 1 downTo 1) {
        val pick = minOf(index, (random() * (index + 1)).toInt())
        val current = result[index]
        result[index] = result[pick]
        result[pick] = current
    }
    return result
}

private val parentheses = Regex("\\([^)]*\\)")
private val alternativesSplit = Regex("[,/;|]+|\\s+(?:ou|or)\\s+", RegexOption.IGNORE_CASE)

/** Alternativas de uma tradução (ex.: "obrigado, obrigada" → obrigado / obrigada). */
fun translationAlternatives(value: String): List<String> {
    val cleaned = value.replace(parentheses, " ")
    val parts = cleaned.split(alternativesSplit).map(::translationKey).filter { it.isNotEmpty() }
    val full = translationKey(value)
    return (parts + full).filter { it.isNotEmpty() }.distinct()
}

private fun acceptedTranslations(words: List<GameWord>): Map<String, Set<String>> {
    val acceptedByTarget = LinkedHashMap<String, MutableSet<String>>()
    for (word in words) {
        val key = translationKey(word.target)
        val accepted = acceptedByTarget.getOrPut(key) { LinkedHashSet() }
        for (alternative in translationAlternatives(word.pt)) accepted.add(alternative)
    }
    return acceptedByTarget
}

// Palavras da língua estudada que um aluno pode trocar sem errar: não entram na mesma rodada.
// A chave é a palavra-alvo, então a lista serve a qualquer língua de apoio (pt-BR, es...).
private val synonymGroups: Map<String, List<List<String>>> = mapOf(
    "en" to listOf(
        listOf("hi", "hello"),
        // Dois pares, e não um trio: "see you" (até mais) não troca com "bye" (tchau).
        listOf("bye", "goodbye"),
        listOf("goodbye", "see you"),
        listOf("thanks", "thank you"),
        listOf("big", "large"),
        listOf("sorry", "excuse me"),
        listOf("I'd like", "wanted"),
    ),
    // Pares usted/tú ficam de fora: a carta mostra "o senhor ou a senhora" ou "você".
    "es" to listOf(
        listOf("Hasta luego", "nos vemos"),
        listOf("¿Cómo estás?", "¿cómo vas?"),
        listOf("¿Y tú?", "¿y vos?"),
        listOf("libra", "medio kilo"),
        listOf("falta", "me falta"),
        listOf("Hola", "¿Qué más?"),
    ),
    "pt" to emptyList(),
    "it" to emptyList(),
)

private fun targetLanguageKey(locale: String): String = when (locale) {
    "en-US" -> "en"
    "es-CO" -> "es"
    "it-IT" -> "it"
    else -> "pt"
}

/** Para cada palavra-alvo, os sinônimos dela na língua estudada pelo curso. */
private fun synonymsByTarget(locale: String): Map<String, Set<String>> {
    val synonyms = LinkedHashMap<String, MutableSet<String>>()
    for (group in synonymGroups[targetLanguageKey(locale)].orEmpty()) {
        val keys = group.map(::translationKey)
        for (key in keys) {
            synonyms.getOrPut(key) { LinkedHashSet() }.addAll(keys)
        }
    }
    return synonyms
}

private fun intersects(left: Set<String>, right: List<String>): Boolean = right.any { it in left }

private class Graph(val compatible: List<Set<Int>>, val order: List<Int>)

/**
 * Duas palavras são compatíveis quando não repetem o target, não são sinônimas e nenhuma
 * tradução aceita de uma (pelo vocabulário recebido) coincide com uma alternativa da opção
 * da outra — assim nenhuma ligação cruzada válida é tratada como erro.
 */
private fun compatibilityGraph(
    words: List<GameWord>,
    acceptedByTarget: Map<String, Set<String>>,
    locale: String,
): Graph {
    val count = words.size
    val targetKeys = words.map { translationKey(it.target) }
    val optionAlts = words.map { translationAlternatives(it.pt) }
    val synonyms = synonymsByTarget(locale)
    val compatible = List(count) { mutableSetOf<Int>() }
    for (left in 0 until count) {
        val acceptedLeft = acceptedByTarget.getValue(targetKeys[left])
        for (right in left + 1 until count) {
            if (targetKeys[left] == targetKeys[right]) continue
            if (synonyms[targetKeys[left]]?.contains(targetKeys[right]) == true) continue
            if (intersects(acceptedLeft, optionAlts[right])) continue
            val acceptedRight = acceptedByTarget.getValue(targetKeys[right])
            if (intersects(acceptedRight, optionAlts[left])) continue
            compatible[left].add(right)
            compatible[right].add(left)
        }
    }
    // Palavras mais restritas primeiro, para espalhar conflitos entre as rodadas.
    val order = (0 until count).sortedWith(compareBy<Int> { compatible[it].size }.thenBy { it })
    return Graph(compatible, order)
}

/**
 * Teto do grupo que cabe em cada final da lista: palavras incompatíveis entre si dividem a
 * mesma "cor" e só uma delas pode entrar. Para de contar quando já dá uma rodada.
 */
private fun colorBounds(candidates: List<Int>, compatible: List<Set<Int>>): List<Int> {
    val bounds = MutableList(candidates.size) { ROUND_SIZE }
    val colors = mutableListOf<MutableList<Int>>()
    for (index in candidates.indices.reversed()) {
        val vertex = candidates[index]
        val color = colors.firstOrNull { members -> members.all { other -> other !in compatible[vertex] } }
        if (color != null) color.add(vertex) else colors.add(mutableListOf(vertex))
        if (colors.size >= ROUND_SIZE) break
        bounds[index] = colors.size
    }
    return bounds
}

/** Primeiro grupo de 5 compatíveis; sem ele, o maior que existir (o `have` de `too-few`). */
private fun bestGroup(active: List<Int>, compatible: List<Set<Int>>): List<Int> {
    var best: List<Int> = emptyList()
    fun search(chosen: List<Int>, candidates: List<Int>) {
        if (best.size == ROUND_SIZE) return
        val bounds = colorBounds(candidates, compatible)
        for (index in candidates.indices) {
            if (best.size == ROUND_SIZE) return
            if (chosen.size + minOf(candidates.size - index, bounds[index]) <= best.size) return
            val vertex = candidates[index]
            val next = candidates.subList(index + 1, candidates.size).filter { it in compatible[vertex] }
            val nextChosen = chosen + vertex
            if (nextChosen.size > best.size) best = nextChosen
            if (nextChosen.size == ROUND_SIZE) return
            if (next.isNotEmpty()) search(nextChosen, next)
        }
    }
    search(emptyList(), active)
    return best
}

/**
 * Monta rodadas completas de 5 pares sem repetir target nem tradução, sem sinônimos e sem
 * ligação cruzada que o vocabulário recebido considere certa. Antes de devolver `too-few`,
 * procura o maior grupo compatível. O resultado é estável para a mesma semente.
 */
fun buildRounds(words: List<GameWord>, seed: Int, locale: String = "en-US"): RoundsResult {
    val seen = mutableSetOf<String>()
    val unique = mutableListOf<GameWord>()
    for (word in words) {
        if (seen.add(word.id)) unique += word
    }

    val random = seededRandom(seed)
    val shuffled = shuffle(unique, random).take(MAX_WORDS)
    // As traduções aceitas vêm de todo o vocabulário: a alternativa pode ter ficado fora do sorteio.
    val accepted = acceptedTranslations(unique)
    val graph = compatibilityGraph(shuffled, accepted, locale)
    var active = graph.order.toMutableList()
    val rounds = mutableListOf<GameRound>()
    var tooFewHave = 0

    while (active.size >= ROUND_SIZE) {
        val chosenIndices = bestGroup(active, graph.compatible)
        if (chosenIndices.size < ROUND_SIZE) {
            tooFewHave = chosenIndices.size
            break
        }
        val chosenSet = chosenIndices.toSet()
        active = active.filter { it !in chosenSet }.toMutableList()
        val chosen = chosenIndices.map { shuffled[it] }
        val pairs = shuffle(chosen.map { GamePair(it.id, it.target, it.pt) }, random)
        val ids = pairs.map { it.id }
        rounds += GameRound(pairs, shuffle(ids, random), shuffle(ids, random))
    }

    if (rounds.isEmpty()) {
        if (tooFewHave == 0) tooFewHave = bestGroup(active, graph.compatible).size
        return TooFewWords(tooFewHave, ROUND_SIZE)
    }
    return ReadyRounds(rounds)
}
