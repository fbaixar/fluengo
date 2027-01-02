package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.HttpResponse
import app.fluengo.data.Transport
import app.fluengo.data.communityLanguage
import app.fluengo.data.exportFileName
import app.fluengo.data.formatDateTime
import app.fluengo.data.translationAlternatives
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EnglishLocaleTest {
    private fun api(body: String, status: Int = 200) = Api(
        "https://api.test", Transport { HttpResponse(status, body) }, { "pt-BR" }, { null }, { null },
    )

    @Test
    fun featureFlagDefaultsOffForOldServer() = runBlocking {
        assertFalse(api("""{"locale":"pt-BR"}""").locale("pt-BR").englishEnabled)
        assertFalse(api("""{"locale":"pt-BR","englishEnabled":false}""").locale("pt-BR").englishEnabled)
        assertTrue(api("""{"locale":"en-US","englishEnabled":true}""").locale("en-US").englishEnabled)
        // Sem saber o pais, o servidor responde locale null.
        assertTrue(api("""{"locale":null,"englishEnabled":true}""").locale("pt-BR").englishEnabled)
        try {
            api("{}", 500).locale("pt-BR")
            throw AssertionError("Expected API error")
        } catch (_: ApiException) { }
    }

    @Test
    fun italianInterfaceIsIndependentOfItalianCourses() = runBlocking {
        assertFalse(api("""{"italianEnabled":true}""").locale("it-IT").italianUiEnabled)
        val result = api("""{"locale":"it-IT","italianUiEnabled":true}""").locale("it-IT")
        assertTrue(result.italianUiEnabled)
        assertFalse(result.italianEnabled)
        assertEquals("en", communityLanguage("en-it"))
        assertEquals("es", communityLanguage("es-it"))
        assertEquals("pt", communityLanguage("pt-it"))
        assertEquals("fluengo-dati-2026-12-29.json", exportFileName(LocalDate.of(2026, 12, 29), Locale.ITALY))
    }

    @Test
    fun englishLearnersUseTargetLanguageAndLocalizedHelpers() {
        assertEquals("es", communityLanguage("es-en"))
        assertEquals("pt", communityLanguage("pt-en"))
        assertTrue(translationAlternatives("yes or no").containsAll(listOf("yes", "no")))
        assertEquals("12/29/2026 18:00", formatDateTime("2026-12-29T18:00:00Z", ZoneId.of("UTC"), Locale.US))
        assertEquals("fluengo-data-2026-12-29.json", exportFileName(LocalDate.of(2026, 12, 29), Locale.US))
    }
}
