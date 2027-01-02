// Perfil público, comunidade e ranking. Nada aqui leva e-mail nem id interno da conta.
package app.fluengo.data

import java.text.Collator
import java.util.Locale
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive

@Serializable
data class Badge(
    val kind: String,
    val language: String? = null,
    val week: String,
    val weekNumber: Int,
)

@Serializable
data class Person(
    val publicId: String,
    val fluiName: String? = null,
    val initial: String,
    val country: String? = null,
    val badges: List<Badge> = emptyList(),
)

@Serializable
data class ProfileResponse(
    val publicId: String,
    val fluiName: String? = null,
    val initial: String,
    val country: String? = null,
    val badges: List<Badge> = emptyList(),
    val community: Boolean,
    val helped: Int,
    val nextHelpXp: Int,
)

/** `country` como elemento JSON para o nulo ir escrito mesmo com `explicitNulls = false`. */
@Serializable
data class ProfileRequest(
    val country: JsonElement,
    val community: Boolean,
)

@Serializable
data class RankingEntry(
    val position: Int,
    val xp: Int,
    val person: Person,
    val me: Boolean = false,
)

@Serializable
data class RankingPlace(
    val position: Int,
    val xp: Int,
)

@Serializable
data class RankingResponse(
    val language: String,
    val week: String,
    val weekNumber: Int,
    val endsAt: String,
    val entries: List<RankingEntry>,
    val me: RankingPlace? = null,
    val participating: Boolean,
)

suspend fun Api.profile() =
    read(ProfileResponse.serializer(), call("GET", "/profile", signed = true))

suspend fun Api.setProfile(owner: String, country: String?, community: Boolean): ProfileResponse {
    val element: JsonElement = if (country == null) JsonNull else JsonPrimitive(country)
    return read(
        ProfileResponse.serializer(),
        call(
            "PUT",
            "/profile",
            write(ProfileRequest.serializer(), ProfileRequest(element, community)),
            signed = true,
            headers = expectedUser(owner),
        ),
    )
}

suspend fun Api.ranking(language: String, week: String) = read(
    RankingResponse.serializer(),
    call("GET", "/ranking?language=${segment(language)}&week=${segment(week)}", signed = true),
)

/** Idioma que se aprende no curso: `en` e `en-es` jogam juntos no ranking. */
fun communityLanguage(course: String?): String = when (course) {
    "es-CO", "es-en", "es-it" -> "es"
    "pt-BR", "pt-en", "pt-it" -> "pt"
    "it", "it-es", "it-en" -> "it"
    else -> "en"
}

fun isItalianCourse(course: String?): Boolean = course == "it" || course == "it-es" || course == "it-en"

/** Bandeira em emoji a partir de duas letras maiúsculas (ISO 3166-1). */
fun flag(country: String?): String {
    if (country == null || country.length != 2 || country.any { it !in 'A'..'Z' }) return ""
    return buildString {
        for (letter in country) appendCodePoint(0x1F1E6 + (letter - 'A'))
    }
}

fun countryName(country: String?, language: String): String {
    if (country == null || country.length != 2 || country.any { it !in 'A'..'Z' }) return ""
    val name = Locale.Builder().setRegion(country).build().getDisplayCountry(Locale.forLanguageTag(language))
    return name.ifBlank { country }
}

data class CountryOption(val code: String, val name: String)

/** Países em ordem alfabética no idioma pedido; Brasil e Colômbia primeiro. */
fun countryOptions(language: String): List<CountryOption> {
    val display = Locale.forLanguageTag(language)
    val collator = Collator.getInstance(display)
    val all = Locale.getISOCountries().map { code ->
        val name = Locale.Builder().setRegion(code).build().getDisplayCountry(display)
        CountryOption(code, name.ifBlank { code })
    }.sortedWith(
        object : Comparator<CountryOption> {
            override fun compare(a: CountryOption, b: CountryOption) = collator.compare(a.name, b.name)
        },
    )
    val first = listOf("BR", "CO").mapNotNull { code -> all.firstOrNull { it.code == code } }
    return first + all.filterNot { it.code == "BR" || it.code == "CO" }
}
