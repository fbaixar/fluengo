// O que o aparelho repete de packages/learning. Cada função é provada contra
// apps/android/parity/cases.json; mude os dois lados juntos.
package app.fluengo.domain

import java.text.Normalizer
import kotlinx.serialization.Serializable

private val apostrophes = Regex("['’‘`´]")
private val separators = Regex("[^\\p{L}\\p{M}\\p{N}]+")
private val marks = Regex("\\p{M}")

fun normalize(value: String): String =
    Normalizer.normalize(value, Normalizer.Form.NFC)
        .lowercase()
        .replace(apostrophes, "")
        .replace(separators, " ")
        .trim()

fun stripAccents(value: String): String =
    Normalizer.normalize(value, Normalizer.Form.NFD).replace(marks, "")

enum class Grade {
    CORRECT, ACCENT, INCORRECT, SKIPPED;

    val wire = name.lowercase()
}

private fun verdict(ok: Boolean) = if (ok) Grade.CORRECT else Grade.INCORRECT

private val englishWord = Regex("""[\p{L}\p{M}\p{N}]+(?:'[\p{L}\p{M}\p{N}]+)*""")
private val sSubjects = setOf("it", "he", "she", "that", "there", "here", "what", "where", "who", "how")
private val dSubjects = setOf("i", "you", "he", "she", "it", "we", "they")
private val suffixes = mapOf("'m" to "am", "'re" to "are", "'ve" to "'ve", "'ll" to "will")

// Só contrações que existem: "I cann't", "I don't've" e "she've" continuam erradas.
private val bases = mapOf(
    "'m" to setOf("i"),
    "'re" to setOf("you", "we", "they", "there", "what", "where", "who", "how"),
    "'ve" to setOf(
        "i", "you", "we", "they", "who", "would", "could", "should", "might", "must",
        "wouldn't", "couldn't", "shouldn't", "mightn't", "mustn't",
    ),
)
private val negatives = listOf(
    "do", "does", "did", "is", "are", "was", "were", "have", "has", "had",
    "would", "could", "should", "must", "might", "need",
).associateBy { "${it}n't" } + mapOf("can't" to "can", "won't" to "will")

private val skipped = setOf(
    "not", "already", "just", "never", "ever", "always", "also", "recently", "really",
    "finally", "only", "still", "both", "all", "i", "you", "he", "she", "it", "we", "they",
)
private val hasBefore = setOf("been", "got")

// Particípios que não se confundem com o verbo na forma base, e os que se confundem.
private val participles = setOf(
    "been", "got", "gotten", "done", "gone", "made", "had", "seen", "said", "told", "found", "left",
    "lost", "met", "bought", "brought", "thought", "taught", "caught", "built", "sent", "spent",
    "paid", "felt", "kept", "slept", "heard", "held", "stood", "understood", "won", "begun",
    "drunk", "sung", "swum", "known", "grown", "shown", "flown", "thrown", "drawn", "worn", "eaten",
    "written", "taken", "given", "driven", "broken", "chosen", "spoken", "forgotten", "fallen",
    "hidden", "ridden", "woken", "stolen", "beaten", "sold", "sat", "led", "meant", "dreamt",
    "learnt", "agreed",
)
private val samePast = setOf("come", "become", "run", "put", "cut", "read", "hit", "hurt", "let", "set", "cost", "shut")
private val notPast = setOf("bed", "red", "wed", "shed", "sled", "hundred")
private val regularPast = Regex("[^e]ed$")
private fun isPast(word: String) =
    word in participles || (regularPast.containsMatchIn(word) && word !in notPast)

// Fim da frase ou da oração: "Yes, I'm." não vale por "Yes, I am.".
private val clauseEnd = Regex("""^(?:[^\p{L}\p{M}\p{N}]*$|["'”»)]* *[.,;:!?…])""")

// "'s" e "'d" viram uma só palavra: is e would, salvo antes de been, got, better ou particípio.
// Aceitar as duas leituras aprovaria "She has 20 years old" no lugar de "She's 20 years old".
// "'ve" só é have como auxiliar: "Can I've a sandwich?" continua errado.
// Com `nouns`, "'s" depois de qualquer nome é verbo ("The show's sold out"). Só vale para o texto
// do aluno: no gabarito, "my brother's car" aprovaria "my brother is car".
private fun expandEnglish(value: String, nouns: Boolean = false): List<String> {
    val text = Normalizer.normalize(value, Normalizer.Form.NFC).lowercase()
        .replace(apostrophes, "'")
    val expanded = mutableListOf<String>()
    for (match in englishWord.findAll(text)) {
        var word = match.value
        val last = clauseEnd.containsMatchIn(text.substring(match.range.last + 1))
        val tail = mutableListOf<String>()
        while ('\'' in word) {
            val at = word.lastIndexOf('\'')
            val base = word.substring(0, at)
            val suffix = word.substring(at)
            val isNoun = nouns && suffix == "'s" && word != "let's" && '\'' !in base
            if (last && (suffix == "'ll" || isNoun || base in sSubjects || base in dSubjects)) break
            when {
                isNoun || (suffix == "'s" && base in sSubjects) -> tail.add(0, suffix)
                suffix == "'d" && base in dSubjects -> tail.add(0, suffix)
                word == "let's" -> tail.add(0, "us")
                else -> {
                    val verb = negatives[word]
                    if (verb != null) {
                        tail.add(0, "not")
                        word = verb
                        break
                    }
                    val auxiliary = suffixes[suffix] ?: break
                    val allowed = bases[suffix]
                    if (if (allowed != null) base !in allowed else '\'' in base) break
                    tail.add(0, auxiliary)
                }
            }
            word = base
        }
        if (word == "cannot") {
            expanded.add("can")
            expanded.add("not")
        } else {
            expanded.add(normalize(word))
        }
        expanded.addAll(tail)
    }
    return expanded.mapIndexed { i, word ->
        fun next() = expanded.drop(i + 1).firstOrNull { it !in skipped }.orEmpty()
        when (word) {
            "'s" -> if (next() in hasBefore) "has" else "is"
            "'d" -> next().let { if (it == "better" || isPast(it)) "had" else "would" }
            "'ve" -> next().let { if (i == expanded.lastIndex || isPast(it) || it in samePast) "have" else word }
            else -> word
        }
    }
}

private class FirstPerson(val pronoun: String, val ending: Regex, val verbs: Set<String>, val others: Set<String>)

private val beforeVerb = setOf(
    "não", "no", "nao", "também", "también", "tambien", "já", "ya", "nunca", "siempre",
    "sempre", "nos", "me", "te", "se", "lo", "la", "los", "las", "le", "les", "lhe",
    "o", "a", "os", "as", "solo", "sólo", "só", "ainda", "aún", "aun", "todavía",
    "realmente", "piu", "più", "anche", "già", "gia", "ancora", "appena", "proprio",
    "veramente", "non", "mai",
)
private val firstPerson = mapOf(
    "es-CO" to FirstPerson(
        "yo",
        Regex("""(o|é|í|aba|ía)$"""),
        verbs = setOf(
            "soy", "estoy", "voy", "doy", "fui", "vi", "di", "he", "sé", "hice", "dije", "tuve",
            "estuve", "puse", "quise", "pude", "supe", "vine", "traje", "anduve", "era", "iba",
        ),
        others = setOf(
            "hizo", "dijo", "tuvo", "estuvo", "puso", "quiso", "pudo", "supo", "vino", "trajo",
            "anduvo", "esté", "dé", "qué", "cuánto", "cuándo", "cómo", "yo", "mí",
        ),
    ),
    "pt-BR" to FirstPerson(
        "eu",
        Regex("""([^ã]o|i|ava|ia)$"""),
        verbs = setOf(
            "sou", "estou", "vou", "dou", "fiz", "tive", "estive", "pude", "pus", "quis",
            "soube", "trouxe", "disse", "vim", "era",
        ),
        others = setOf(
            "foi", "vai", "sai", "cai", "dói", "veio", "quando", "quanto", "aqui", "ali",
        ),
    ),
    "it-IT" to FirstPerson(
        "io",
        Regex("""([^i]o|avo|evo|ivo|etti|ai|i)$"""),
        verbs = setOf(
            "sono", "ho", "sto", "vado", "faccio", "dico", "vengo", "tengo", "posso", "voglio",
            "devo", "so", "do", "esco", "bevo", "metto", "leggo", "scrivo", "dormo", "parlo",
            "mangio", "abito", "lavoro", "studio", "gioco", "feci", "vidi", "dissi", "presi", "misi",
        ),
        others = setOf(
            "io", "no", "oggi", "domani", "poi", "qui", "qua", "così", "cosi", "mai", "lui", "lei",
            "noi", "voi", "molto", "poco", "tutto", "questo", "quello", "adesso", "dopo", "prima",
            "subito", "quando", "quanto", "dove", "come", "perché", "perche", "cio", "ciò", "non",
            "anche",
        ),
    ),
)

// "No, yo puedo ir" é o contrário de "No puedo ir": depois de negação o pronome sempre conta.
private val negation = setOf(
    "no", "não", "nao", "nunca", "jamás", "jamas", "jamais", "tampoco", "nem", "ni", "non",
    "mai", "nessuno", "niente",
)
private val clauseStart = setOf(
    "y", "e", "mas", "ma", "pero", "perché", "perche", "porque", "que", "então", "entonces",
    "allora", "cuando", "quando", "si", "aunque", "embora", "hoy", "hoje", "oggi", "ayer", "ontem",
    "ieri", "mañana", "amanhã", "domani", "ahora", "agora", "adesso", "después", "depois", "dopo",
    "luego", "poi", "também", "también", "anche", "siempre", "sempre", "ya", "já", "già", "se",
)
private val anyWord = Regex("""[\p{L}\p{M}\p{N}]+""")
private val pause = Regex("[.,;:!?]")

// Em espanhol e português, "yo" e "eu" são opcionais antes de verbo na primeira pessoa: "Yo quiero
// ir" vale por "Quiero ir". Só no começo da oração: "Eu pode ir", "No yo puedo" e "Ana y vamos"
// são erros.
private fun dropFirstPerson(value: String, course: String): String {
    val target = when (course) {
        "es-en", "es-it" -> "es-CO"
        "pt-en", "pt-it" -> "pt-BR"
        "it", "it-es", "it-en" -> "it-IT"
        else -> course
    }
    val rule = firstPerson[target] ?: return normalize(value)
    val text = Normalizer.normalize(value, Normalizer.Form.NFC).lowercase().replace(apostrophes, "")
    val found = anyWord.findAll(text).toList()
    val words = found.map { it.value }
    return words.filterIndexed { i, word ->
        if (word != rule.pronoun) return@filterIndexed true
        val previous = found.getOrNull(i - 1)
        if (previous != null && previous.value in negation) return@filterIndexed true
        if (previous != null && previous.value !in clauseStart) {
            val gap = text.substring(previous.range.last + 1, found[i].range.first)
            if (!pause.containsMatchIn(gap)) return@filterIndexed true
        }
        val verb = words.drop(i + 1).firstOrNull { it !in beforeVerb }.orEmpty()
        verb !in rule.verbs && (verb in rule.others || !rule.ending.containsMatchIn(verb))
    }.joinToString(" ")
}

private fun gradeText(answer: String, accepted: List<String>, course: String): Grade {
    val given = normalize(answer)
    if (given.isEmpty()) return Grade.INCORRECT
    if (accepted.any { normalize(it) == given }) return Grade.CORRECT
    if (course == "en" || course == "en-es" || course == "en-it") {
        val expanded = listOf(expandEnglish(answer), expandEnglish(answer, nouns = true))
        if (accepted.any { expandEnglish(it) in expanded }) return Grade.CORRECT
    }
    val reduced = dropFirstPerson(answer, course)
    if (accepted.any { dropFirstPerson(it, course) == reduced }) return Grade.CORRECT
    val plain = stripAccents(given)
    val plainReduced = stripAccents(reduced)
    val close = accepted.any {
        stripAccents(normalize(it)) == plain || stripAccents(dropFirstPerson(it, course)) == plainReduced
    }
    return if (close) Grade.ACCENT else Grade.INCORRECT
}

/** Cada peça só pode ser usada quantas vezes aparece; a sequência é comparada peça a peça. */
private fun gradeOrder(step: Step.Order, given: List<String>): Grade {
    val left = step.tokens.toMutableList()
    for (token in given) if (!left.remove(token)) return Grade.INCORRECT
    fun matches(key: (String) -> String) =
        step.answers.any { answer -> answer.map(key) == given.map(key) }
    if (matches(::normalize)) return Grade.CORRECT
    return if (matches { stripAccents(normalize(it)) }) Grade.ACCENT else Grade.INCORRECT
}

/**
 * A fala com transcrição não é corrigida aqui: quem decide é a API (`POST /grade/speech`),
 * que sabe ler números, horas e preços.
 */
fun gradeStep(step: Step, answer: Answer, course: String): Grade = when {
    step is Step.Choose && answer is Answer.Choose -> verdict(answer.optionId == step.answerId)
    step is Step.Listen && answer is Answer.Listen -> verdict(answer.optionId == step.answerId)
    step is Step.Order && answer is Answer.Order -> gradeOrder(step, answer.tokens)
    step is Step.Typing && answer is Answer.Typing -> gradeText(answer.text, step.accepted, course)
    step is Step.Match && answer is Answer.Match ->
        verdict(answer.pairs.size == step.pairs.size && answer.pairs.toSet().containsAll(step.pairs))
    step is Step.Speak && answer is Answer.Speak && answer.skipped == true -> Grade.SKIPPED
    else -> throw IllegalArgumentException("Resposta que não serve para o passo.")
}

// Andamento da lição: pista, nova tentativa, erros que voltam no fim e retomada.

const val LESSON_ATTEMPTS = 2
private const val LESSON_RETURNS = 1

@Serializable
data class StepRecord(
    val errors: Int = 0,
    val returns: Int = 0,
    val solved: Boolean = false,
    val skipped: Boolean = false,
)

@Serializable
data class Session(
    val lessonId: String,
    val lessonVersion: String,
    val queue: List<String>,
    val attempts: Int,
    val records: Map<String, StepRecord>,
)

enum class Submission {
    CORRECT, ACCENT, INCORRECT, SKIPPED, SEEN;

    companion object {
        fun of(wire: String) = valueOf(wire.uppercase())
        fun of(grade: Grade) = valueOf(grade.name)
    }
}

enum class Feedback {
    CORRECT, ACCENT, SKIPPED, SEEN, HINT, EXPLAIN, IGNORED;

    val wire = name.lowercase()
    val right get() = this == CORRECT || this == ACCENT
}

data class Turn(val session: Session, val feedback: Feedback)

fun startSession(lesson: Lesson, version: String) =
    Session(lesson.id, version, lesson.steps.map { it.id }, 0, emptyMap())

/** Recomeça se o salvo não for desta lição e versão. */
fun resumeSession(lesson: Lesson, version: String, saved: Session?): Session {
    val ids = lesson.steps.map { it.id }.toSet()
    return if (saved != null && saved.lessonId == lesson.id && saved.lessonVersion == version &&
        ids.containsAll(saved.queue)
    ) saved else startSession(lesson, version)
}

fun currentStep(lesson: Lesson, session: Session): Step? =
    lesson.steps.firstOrNull { it.id == session.queue.firstOrNull() }

/** `stepId` evita que um toque duplo responda o passo seguinte. */
fun submit(lesson: Lesson, session: Session, stepId: String, grade: Submission): Turn {
    val step = currentStep(lesson, session)
    if (step == null || step.id != stepId) return Turn(session, Feedback.IGNORED)
    val fits = if (step.isExercise) {
        grade != Submission.SEEN && (grade != Submission.SKIPPED || step is Step.Speak)
    } else {
        grade == Submission.SEEN
    }
    require(fits) { "\"$grade\" não vale para este passo." }

    val rest = session.queue.drop(1)
    if (grade == Submission.SEEN) return Turn(session.copy(queue = rest, attempts = 0), Feedback.SEEN)

    var record = session.records[stepId] ?: StepRecord()
    fun save(queue: List<String>, attempts: Int, feedback: Feedback) = Turn(
        session.copy(queue = queue, attempts = attempts, records = session.records + (stepId to record)),
        feedback,
    )

    when (grade) {
        Submission.INCORRECT -> {
            record = record.copy(errors = record.errors + 1, solved = false)
            val attempts = session.attempts + 1
            if (attempts < LESSON_ATTEMPTS) return save(session.queue, attempts, Feedback.HINT)
        }
        // Pular nunca pesa, mesmo depois de tentativas.
        Submission.SKIPPED -> {
            record = record.copy(errors = 0, solved = false, skipped = true)
            return save(rest, 0, Feedback.SKIPPED)
        }
        else -> record = record.copy(solved = true)
    }

    val comesBack = record.errors > 0 && record.returns < LESSON_RETURNS
    if (comesBack) record = record.copy(returns = record.returns + 1)
    val feedback = when (grade) {
        Submission.INCORRECT -> Feedback.EXPLAIN
        Submission.ACCENT -> Feedback.ACCENT
        else -> Feedback.CORRECT
    }
    return save(if (comesBack) rest + stepId else rest, 0, feedback)
}

/** Espelha `guest.lessonsPerCourse` e `guestLessonIds` de `@fluengo/learning`. */
const val GUEST_LESSONS = 2

/** `lessonIds` na ordem da trilha. A que não é do curso não é barrada aqui: quem responde é a API. */
fun needsAccount(signedIn: Boolean, lessonIds: List<String>, lessonId: String) =
    !signedIn && lessonIds.indexOf(lessonId) >= GUEST_LESSONS

// XP e fase de quem estuda sem conta. Com conta, quem decide é o servidor.

@Serializable
data class GuestLesson(val lessonId: String, val courseId: String, val day: String, val xp: Int)

private const val XP_FIRST = 20
private const val XP_REPEAT = 5
private const val REPEATS_PER_DAY = 3

fun lessonXp(history: List<GuestLesson>, lessonId: String, day: String): Int {
    if (history.none { it.lessonId == lessonId }) return XP_FIRST
    val seen = mutableSetOf<String>()
    var repeats = 0
    for (entry in history) {
        if (entry.lessonId in seen && entry.day == day && entry.xp > 0) repeats++
        seen += entry.lessonId
    }
    return if (repeats < REPEATS_PER_DAY) XP_REPEAT else 0
}

private val stages = listOf("ovo" to 0, "filhote" to 20, "jovem" to 300, "adulto" to 900, "guardiao" to 2000)

/** `hatched`: já concluiu a primeira lição. */
fun stageFor(xp: Int, hatched: Boolean): String =
    if (!hatched) "ovo" else stages.last { xp >= it.second }.first
