// Lição e resposta nos formatos de packages/contracts.
package app.fluengo.domain

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

@Serializable
data class Option(val id: String, val text: String)

@Serializable
data class Pairing(val target: String, val pt: String)

@Serializable
data class Line(val speaker: String, val target: String, val pt: String)

@Serializable
data class Vocabulary(
    val id: String,
    val target: String,
    val pt: String,
    val example: String,
    val examplePt: String,
)

@Serializable
sealed class Step {
    abstract val id: String

    @Serializable
    @SerialName("teach")
    data class Teach(override val id: String, val target: String, val pt: String, val note: String? = null) : Step()

    @Serializable
    @SerialName("tip")
    data class Tip(override val id: String, val kind: String, val title: String, val body: String) : Step()

    @Serializable
    @SerialName("dialogue")
    data class Dialogue(override val id: String, val lines: List<Line>) : Step()

    @Serializable
    @SerialName("choose")
    data class Choose(
        override val id: String,
        val prompt: String,
        val options: List<Option>,
        val answerId: String,
        val hint: String,
        val explain: String,
    ) : Step()

    @Serializable
    @SerialName("listen")
    data class Listen(
        override val id: String,
        val target: String,
        val prompt: String,
        val options: List<Option>,
        val answerId: String,
        val hint: String,
        val explain: String,
    ) : Step()

    @Serializable
    @SerialName("order")
    data class Order(
        override val id: String,
        val pt: String,
        val tokens: List<String>,
        val answers: List<List<String>>,
        val hint: String,
        val explain: String,
    ) : Step()

    @Serializable
    @SerialName("type")
    data class Typing(
        override val id: String,
        val pt: String,
        val accepted: List<String>,
        val hint: String,
        val explain: String,
    ) : Step()

    @Serializable
    @SerialName("match")
    data class Match(
        override val id: String,
        val pairs: List<Pairing>,
        val hint: String,
        val explain: String,
    ) : Step()

    @Serializable
    @SerialName("speak")
    data class Speak(
        override val id: String,
        val target: String,
        val pt: String,
        val hint: String,
        val explain: String,
    ) : Step()

    val isExercise get() = this !is Teach && this !is Tip && this !is Dialogue
}

@Serializable
data class Lesson(
    val id: String,
    val unitId: String,
    val order: Int,
    val title: String,
    val goal: String,
    val minutes: Int,
    val review: String,
    val vocabulary: List<Vocabulary>,
    val steps: List<Step>,
)

@Serializable
sealed class Answer {
    @Serializable
    @SerialName("choose")
    data class Choose(val optionId: String) : Answer()

    @Serializable
    @SerialName("listen")
    data class Listen(val optionId: String) : Answer()

    @Serializable
    @SerialName("order")
    data class Order(val tokens: List<String>) : Answer()

    @Serializable
    @SerialName("type")
    data class Typing(val text: String) : Answer()

    @Serializable
    @SerialName("match")
    data class Match(val pairs: List<Pairing>) : Answer()

    /** Transcrição reconhecida ou pular, nunca os dois. */
    @Serializable
    @SerialName("speak")
    data class Speak(val transcript: String? = null, val skipped: Boolean? = null) : Answer()
}
