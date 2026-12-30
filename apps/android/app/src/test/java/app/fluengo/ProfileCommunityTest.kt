package app.fluengo

import app.fluengo.data.Acceptance
import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.MARKETING_TEXT_VERSION
import app.fluengo.data.MarketingRequest
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.ProfileRequest
import app.fluengo.data.ProfileResponse
import app.fluengo.data.RankingResponse
import app.fluengo.data.Transport
import app.fluengo.data.communityLanguage
import app.fluengo.data.countryName
import app.fluengo.data.countryOptions
import app.fluengo.data.exportFileName
import app.fluengo.data.flag
import app.fluengo.data.formatDateTime
import app.fluengo.data.profile
import app.fluengo.data.setProfile
import app.fluengo.data.wireJson
import java.time.LocalDate
import java.time.ZoneId
import java.util.Locale
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProfileCommunityTest {
    @Test
    fun bandeiraSoComDuasLetrasMaiusculas() {
        assertEquals("\uD83C\uDDE7\uD83C\uDDF7", flag("BR"))
        assertEquals("\uD83C\uDDE8\uD83C\uDDF4", flag("CO"))
        assertEquals("", flag(null))
        assertEquals("", flag(""))
        assertEquals("", flag("BRA"))
        assertEquals("", flag("br"))
        assertEquals("", flag("B1"))
    }

    @Test
    fun nomeDoPaisNoIdiomaDaTela() {
        assertEquals("Brasil", countryName("BR", "pt-BR"))
        assertEquals("Brasil", countryName("BR", "es-CO"))
        assertEquals("Colombia", countryName("CO", "es-CO"))
        assertEquals("Colômbia", countryName("CO", "pt-BR"))
        assertEquals("", countryName(null, "pt-BR"))
        assertEquals("", countryName("B", "pt-BR"))
    }

    @Test
    fun paisesBrasilEColombiaPrimeiroEDepoisEmOrdem() {
        val pt = countryOptions("pt-BR")
        assertEquals(listOf("BR", "CO"), pt.take(2).map { it.code })
        assertEquals("Brasil", pt.first().name)
        assertTrue(pt.size > 100)
        assertTrue(pt.drop(2).any { it.code == "US" && it.name == "Estados Unidos" })
        val es = countryOptions("es-CO")
        assertEquals(listOf("BR", "CO"), es.take(2).map { it.code })
        assertEquals("Colombia", es[1].name)
    }

    @Test
    fun idiomaDoRankingSegueOCurso() {
        assertEquals("en", communityLanguage("en"))
        assertEquals("en", communityLanguage("en-es"))
        assertEquals("es", communityLanguage("es-CO"))
        assertEquals("pt", communityLanguage("pt-BR"))
        assertEquals("en", communityLanguage(null))
    }

    @Test
    fun dataLocalDoAparelhoEInvalidaVoltaComoVeio() {
        val saoPaulo = ZoneId.of("America/Sao_Paulo")
        val pt = Locale.forLanguageTag("pt-BR")
        assertEquals("29/12/2026 15:00", formatDateTime("2026-12-29T18:00:00Z", saoPaulo, pt))
        assertEquals("29/12/2026 18:00", formatDateTime("2026-12-29T18:00:00-03:00", saoPaulo, pt))
        assertEquals("texto-ruim", formatDateTime("texto-ruim", saoPaulo, pt))
        assertEquals("fluengo-dados-2026-12-29.json", exportFileName(LocalDate.of(2026, 12, 29)))
    }

    @Test
    fun perfilPublicoECRankingSeguemOContrato() {
        val profile = wireJson.decodeFromString(
            ProfileResponse.serializer(),
            """{"publicId":"FL-ABC234","fluiName":"Luna-Flui","initial":"L","country":"BR",""" +
                """"badges":[{"kind":"gold","language":"en","week":"2026-12-21","weekNumber":52}],""" +
                """"community":true,"helped":4,"nextHelpXp":12}""",
        )
        assertEquals("FL-ABC234", profile.publicId)
        assertEquals("Luna-Flui", profile.fluiName)
        assertEquals("BR", profile.country)
        assertEquals(1, profile.badges.size)
        assertEquals("gold", profile.badges.first().kind)
        assertEquals(52, profile.badges.first().weekNumber)
        assertEquals(4, profile.helped)
        assertEquals(12, profile.nextHelpXp)

        val ranking = wireJson.decodeFromString(
            RankingResponse.serializer(),
            """{"language":"en","week":"2026-12-21","weekNumber":52,"endsAt":"2026-12-28T00:00:00-03:00",""" +
                """"entries":[{"position":1,"xp":400,"person":{"publicId":"FL-ABC234","fluiName":null,""" +
                """"initial":"F","country":null,"badges":[]},"me":true}],""" +
                """"me":{"position":1,"xp":400},"participating":true}""",
        )
        assertEquals("en", ranking.language)
        assertEquals(52, ranking.weekNumber)
        assertEquals(1, ranking.entries.size)
        assertTrue(ranking.entries.first().me)
        assertNull(ranking.entries.first().person.fluiName)
        assertNull(ranking.entries.first().person.country)
        assertEquals(400, ranking.me?.xp)
        assertTrue(ranking.participating)
    }

    @Test
    fun pedidoDePerfilLevaPaisNuloExplicito() {
        val encoded = Json.parseToJsonElement(
            wireJson.encodeToString(ProfileRequest.serializer(), ProfileRequest(JsonNull, false)),
        ).jsonObject
        assertTrue(encoded.containsKey("country"))
        assertEquals(JsonNull, encoded["country"])
        assertFalse(encoded.getValue("community").jsonPrimitive.boolean)

        val withCountry = Json.parseToJsonElement(
            wireJson.encodeToString(ProfileRequest.serializer(), ProfileRequest(JsonPrimitive("BR"), true)),
        ).jsonObject
        assertEquals("BR", withCountry.getValue("country").jsonPrimitive.content)
        assertTrue(withCountry.getValue("community").jsonPrimitive.boolean)
    }

    @Test
    fun salvarPerfilMandaDonoEToken() = runBlocking {
        var sent: HttpRequest? = null
        val body = """{"publicId":"FL-ABC234","fluiName":null,"initial":"F","country":null,""" +
            """"badges":[],"community":false,"helped":0,"nextHelpXp":5}"""
        val transport = Transport { request ->
            sent = request
            HttpResponse(200, body)
        }
        val api = Api("https://api.test", transport, { "pt-BR" }, { "tok" }, { null })
        val response = api.setProfile("u1", null, false)
        assertEquals("FL-ABC234", response.publicId)
        assertEquals("PUT", sent?.method)
        assertTrue(sent?.url?.endsWith("/profile") == true)
        assertEquals("Bearer tok", sent?.headers?.get("Authorization"))
        assertEquals("u1", sent?.headers?.get("x-fluengo-expected-user"))
        val json = Json.parseToJsonElement(sent?.body!!).jsonObject
        assertTrue(json.containsKey("country"))
        assertEquals(JsonNull, json["country"])
        assertFalse(json.getValue("community").jsonPrimitive.boolean)
    }

    @Test
    fun cadastroTentaSalvarPerfilMesmoQuandoFalha() = runBlocking {
        val requests = mutableListOf<HttpRequest>()
        val transport = Transport { request ->
            requests += request
            when {
                request.url.endsWith("/account/registration/confirm") -> HttpResponse(
                    200,
                    """{"user":{"id":"u1","email":"a@example.com","role":"user"},"token":"tok","deviceToken":"dev"}""",
                )
                request.url.endsWith("/profile") ->
                    HttpResponse(500, """{"error":{"code":"INTERNAL_ERROR","message":"x"}}""")
                else -> HttpResponse(404, """{"error":{"code":"NOT_FOUND","message":"x"}}""")
            }
        }
        lateinit var app: Fluengo
        app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice }),
            MemoryKeyValue(),
            MemoryKeyValue(),
        )
        val acceptance = Acceptance(true, MarketingRequest(false, MARKETING_TEXT_VERSION))
        app.confirm("req", "a@example.com", "123456", "senha-segura-1", "BR", true, acceptance)
        val confirmed = requests.first { it.url.endsWith("/account/registration/confirm") }
        assertEquals(
            Json.parseToJsonElement("""{"adult":true,"marketing":{"granted":false,"textVersion":"2026-12-30"}}"""),
            Json.parseToJsonElement(confirmed.body!!).jsonObject["acceptance"],
        )
        assertEquals("u1", app.userId)
        assertEquals("tok", app.token)
        val put = requests.last()
        assertEquals("PUT", put.method)
        assertTrue(put.url.endsWith("/profile"))
        assertEquals("u1", put.headers["x-fluengo-expected-user"])
        val json = Json.parseToJsonElement(put.body!!).jsonObject
        assertEquals("BR", json.getValue("country").jsonPrimitive.content)
        assertTrue(json.getValue("community").jsonPrimitive.boolean)
    }

    @Test
    fun excluirContaApagaTudoDelaNoAparelho() = runBlocking {
        val store = MemoryKeyValue(
            mapOf(
                "account.id" to "u1",
                "account.email" to "a@example.com",
                "queue.u1.1" to "{}",
                "lesson.u1.l1" to "{}",
                "speech.u1.l1" to "texto",
                "stories.u1.en.h1" to "read",
                "stories.u2.en.h1" to "read",
                "queue.guest.1" to "{}",
                "language" to "pt-BR",
            ),
        )
        val vault = MemoryKeyValue(
            mapOf(
                "session.token" to "tok",
                "device.known" to "dev",
                "device.registration" to "reg",
            ),
        )
        var sent: HttpRequest? = null
        val transport = Transport { request ->
            sent = request
            HttpResponse(204, "")
        }
        lateinit var app: Fluengo
        app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice }),
            store,
            vault,
        )
        app.deleteAccount("segredo")
        assertNull(app.userId)
        assertNull(app.email)
        assertNull(app.token)
        assertNull(app.knownDevice)
        assertNull(app.device.registrationToken)
        val left = store.snapshot()
        assertFalse(left.containsKey("account.id"))
        assertFalse(left.containsKey("account.email"))
        assertFalse(left.containsKey("queue.u1.1"))
        assertFalse(left.containsKey("lesson.u1.l1"))
        assertFalse(left.containsKey("speech.u1.l1"))
        assertFalse(left.containsKey("stories.u1.en.h1"))
        assertEquals("read", left["stories.u2.en.h1"])
        assertEquals("{}", left["queue.guest.1"])
        assertEquals("pt-BR", left["language"])
        assertEquals("DELETE", sent?.method)
        assertTrue(sent?.url?.endsWith("/account") == true)
        assertEquals("Bearer tok", sent?.headers?.get("Authorization"))
        assertEquals("u1", sent?.headers?.get("x-fluengo-expected-user"))
        val json = Json.parseToJsonElement(sent?.body!!).jsonObject
        assertEquals("segredo", json.getValue("password").jsonPrimitive.content)
    }

    @Test
    fun recusaEmQualquerChamadaAssinadaVenceASessaoSemApagarAFila() = runBlocking {
        val store = MemoryKeyValue(mapOf("account.id" to "u1", "queue.u1.1" to "{}"))
        val vault = MemoryKeyValue(mapOf("session.token" to "velho"))
        lateinit var app: Fluengo
        val transport = Transport {
            HttpResponse(401, """{"error":{"code":"UNAUTHENTICATED","message":"x"}}""")
        }
        app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice }),
            store,
            vault,
        )
        // Sem assinatura, a recusa não fala desta sessão.
        assertTrue(runCatching { app.api.course("en") }.isFailure)
        assertFalse(app.expired)
        assertTrue(runCatching { app.api.profile() }.isFailure)
        assertTrue(app.expired)
        assertEquals("u1", app.userId)
        assertEquals("{}", store.get("queue.u1.1"))

        // Resposta atrasada da credencial antiga não derruba a sessão nova.
        val login = Transport {
            HttpResponse(200, """{"user":{"id":"u1","email":"a@example.com","role":"user"},"token":"novo"}""")
        }
        lateinit var again: Fluengo
        again = Fluengo(
            Api("https://api.test", login, { "pt-BR" }, { again.token }, { again.knownDevice }),
            store,
            vault,
        )
        again.login("a@example.com", "segredo-1")
        again.api.refused!!("velho")
        assertEquals("novo", again.token)
    }

    @Test
    fun sairDeTodosApagaSessaoEAparelhoConhecido() = runBlocking {
        val store = MemoryKeyValue(
            mapOf(
                "account.id" to "u1",
                "account.email" to "a@example.com",
                "queue.u1.1" to "{}",
            ),
        )
        val vault = MemoryKeyValue(mapOf("session.token" to "tok", "device.known" to "dev"))
        var sent: HttpRequest? = null
        val transport = Transport { request ->
            sent = request
            HttpResponse(204, "")
        }
        lateinit var app: Fluengo
        app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice }),
            store,
            vault,
        )
        app.logoutAll()
        assertNull(app.userId)
        assertNull(app.email)
        assertNull(app.token)
        assertNull(app.knownDevice)
        assertEquals("{}", store.get("queue.u1.1"))
        assertEquals("DELETE", sent?.method)
        assertTrue(sent?.url?.endsWith("/sessions") == true)
        assertEquals("Bearer tok", sent?.headers?.get("Authorization"))
        assertEquals("u1", sent?.headers?.get("x-fluengo-expected-user"))
    }
}
