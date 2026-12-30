package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.Transport
import java.io.IOException
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Registro da instalação: quando acontece, o que leva e o que nunca estraga. */
class DeviceRegistrationTest {
    private val requests = mutableListOf<HttpRequest>()
    private val vault = MemoryKeyValue()
    private var answer: suspend () -> HttpResponse = { registered("dev_1") }

    private fun registered(token: String) =
        HttpResponse(200, """{"deviceId":"d1","token":"$token","visit":"v1"}""")

    private fun app(language: String? = "es-CO"): Fluengo {
        lateinit var app: Fluengo
        val transport = Transport { request ->
            requests += request
            when ("${request.method} ${request.url.removePrefix("https://api.test")}") {
                "POST /device/registration" -> answer()
                "POST /session" -> HttpResponse(
                    200,
                    """{"user":{"id":"u1","email":"ana@example.com","role":"user"},"token":"tok","deviceToken":"known"}""",
                )
                "GET /session" -> HttpResponse(200, """{"user":{"id":"u1","email":"ana@example.com","role":"user"}}""")
                else -> HttpResponse(204, "")
            }
        }
        val api = Api(
            "https://api.test",
            transport,
            { "es-CO" },
            { app.token },
            { app.knownDevice },
            { app.device.registrationToken },
        )
        app = Fluengo(api, MemoryKeyValue(), vault, version = "1.2.3")
        app.language = language
        return app
    }

    private fun registrations() = requests.filter { it.url.endsWith("/device/registration") }

    @Test
    fun registraUmaVezPorAberturaEGuardaOTokenNoCofre() = runBlocking {
        val app = app()
        assertTrue(app.register())
        assertTrue(app.register())
        val sent = registrations().single()
        assertEquals("""{"client":"android","appVersion":"1.2.3","locale":"es-CO"}""", sent.body)
        assertFalse(sent.headers.containsKey("Authorization"))
        assertFalse(sent.headers.containsKey("x-fluengo-installation"))
        assertEquals("dev_1", vault.get("device.registration"))

        // Aberto de novo, é o mesmo aparelho.
        assertTrue(app().register())
        assertEquals("dev_1", registrations().last().headers["x-fluengo-installation"])
    }

    @Test
    fun antesDeEscolherOIdiomaNaoRegistra() = runBlocking {
        assertFalse(app(language = null).register())
        assertTrue(requests.isEmpty())
    }

    @Test
    fun trocarOIdiomaRegistraDeNovo() = runBlocking {
        val app = app()
        app.register()
        app.language = "pt-BR"
        assertTrue(app.register())
        assertEquals(2, registrations().size)
        assertTrue(registrations().last().body!!.contains("pt-BR"))
    }

    @Test
    fun entrarLevaOAparelhoERegistraDeNovoComASessao() = runBlocking {
        val app = app()
        app.register()
        app.login("ana@example.com", "senha-segura-1")
        val login = requests.last { it.url.endsWith("/session") }
        assertEquals("dev_1", login.headers["x-fluengo-installation"])
        assertTrue(app.register())
        assertEquals(2, registrations().size)
        assertEquals("Bearer tok", registrations().last().headers["Authorization"])
        assertEquals("dev_1", registrations().last().headers["x-fluengo-installation"])

        app.logout()
        assertTrue(app.register())
        assertEquals(3, registrations().size)
        assertFalse(registrations().last().headers.containsKey("Authorization"))
    }

    @Test
    fun semRedeOuComErroNadaMudaEAProximaTenta() = runBlocking {
        val app = app()
        app.login("ana@example.com", "senha-segura-1")
        answer = { throw IOException("sem rede") }
        assertFalse(app.register())
        // Uma recusa do registro não tira ninguém da conta.
        answer = { HttpResponse(401, """{"error":{"code":"UNAUTHENTICATED","message":"x"}}""") }
        assertFalse(app.register())
        answer = { HttpResponse(200, """{"deviceId":"d1","visit":"v1"}""") }
        assertFalse(app.register())
        assertTrue(app.signedIn)
        assertNull(vault.get("device.registration"))
        answer = { registered("dev_2") }
        assertTrue(app.register())
        assertEquals("dev_2", vault.get("device.registration"))
    }

    @Test
    fun respostaAtrasadaDeOutraContaEDescartada() = runBlocking {
        val app = app()
        app.login("ana@example.com", "senha-segura-1")
        answer = {
            // A conta é excluída com o pedido no ar: o token antigo não pode voltar.
            app.deleteAccount("senha-segura-1")
            registered("dev_velho")
        }
        assertFalse(app.register())
        assertNull(vault.get("device.registration"))
        answer = { registered("dev_novo") }
        assertTrue(app.register())
        assertEquals("dev_novo", vault.get("device.registration"))
    }
}
