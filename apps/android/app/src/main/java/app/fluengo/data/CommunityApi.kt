// Formatos públicos da comunidade (apoio provisório para as dúvidas da lição).
package app.fluengo.data

import kotlinx.serialization.Serializable

@Serializable
data class Badge(val kind: String, val language: String? = null, val week: String, val weekNumber: Int)

@Serializable
data class Person(
    val publicId: String,
    val fluiName: String? = null,
    val initial: String,
    val country: String? = null,
    val badges: List<Badge> = emptyList(),
)
