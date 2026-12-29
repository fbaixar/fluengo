package app.fluengo

import app.fluengo.data.Api
import app.fluengo.data.ApiException
import app.fluengo.data.BuyRequest
import app.fluengo.data.FeedRequest
import app.fluengo.data.FluiNameRequest
import app.fluengo.data.FluiResponse
import app.fluengo.data.Fluengo
import app.fluengo.data.FLUI_NAME_MAX
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.NestCommand
import app.fluengo.data.PendingCommands
import app.fluengo.data.PendingPurchases
import app.fluengo.data.ShopResponse
import app.fluengo.data.Transport
import app.fluengo.data.WearRequest
import app.fluengo.data.allCollected
import app.fluengo.data.buy
import app.fluengo.data.feed
import app.fluengo.data.fluiName
import app.fluengo.data.isOwned
import app.fluengo.data.keepsCommand
import app.fluengo.data.limitFluiName
import app.fluengo.data.nestFoods
import app.fluengo.data.nestWearables
import app.fluengo.data.nestWorn
import app.fluengo.data.shop
import app.fluengo.data.shopByCategory
import app.fluengo.data.wear
import app.fluengo.data.wireJson
import kotlinx.coroutines.runBlocking
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

private val fluiJson = """
    {
      "xp": 40, "seeds": 15, "stage": "filhote", "name": "Luna", "displayName": "Luna-Flui",
      "affection": 8, "reactions": ["piscadela"],
      "owned": ["bone-caminhada", "lanterna-ninho"],
      "food": {"mirtilos": 2},
      "wearing": {"chapeu": "bone-caminhada"}
    }
""".trimIndent()

private val shopJson = """
    {
      "seeds": 15,
      "items": [
        {
          "item": {"id": "mirtilos", "category": "comida", "name": "Mirtilos", "description": "Frutinhas.", "course": "en", "minStage": "filhote", "price": "lanche"},
          "cost": 10, "owned": false, "blocked": null
        },
        {
          "item": {"id": "bone-caminhada", "category": "chapeu", "name": "Bone de caminhada", "description": "Para a trilha.", "minStage": "filhote", "price": "comum"},
          "cost": 40, "owned": true, "blocked": null
        },
        {
          "item": {"id": "chapeu-explorador", "category": "chapeu", "name": "Chapeu de explorador", "description": "Da floresta.", "minStage": "adulto", "price": "raro", "achievementId": "trinta-dias"},
          "cost": 250, "owned": false, "blocked": "INSUFFICIENT_SEEDS"
        },
        {
          "item": {"id": "oculos-leitura", "category": "oculos", "name": "Oculos de leitura", "description": "Premio.", "course": "en", "minStage": "filhote", "unlock": {"type": "unit", "unitId": "en-pre-a1-u01"}},
          "cost": null, "owned": false, "blocked": "NOT_FOR_SALE"
        },
        {
          "item": {"id": "lanterna-ninho", "category": "ninho", "name": "Lanterna", "description": "Luz suave.", "minStage": "filhote", "price": "comum"},
          "cost": 40, "owned": true, "blocked": null
        }
      ]
    }
""".trimIndent()

private class Recorder : Transport {
    val requests = mutableListOf<HttpRequest>()
    var responder: (HttpRequest) -> HttpResponse = {
        HttpResponse(404, """{"error":{"code":"NOT_FOUND","message":"x"}}""")
    }

    override suspend fun send(request: HttpRequest): HttpResponse {
        requests += request
        return responder(request)
    }
}

class NestApiTest {
    private fun api(transport: Transport) =
        Api("https://api.test", transport, { "pt-BR" }, { "tok" }, { "dev" })

    private fun json(request: HttpRequest) = Json.parseToJsonElement(request.body!!).jsonObject

    private fun assertWrite(request: HttpRequest, method: String, path: String, owner: String) {
        assertEquals(method, request.method)
        assertEquals("https://api.test$path", request.url)
        assertEquals("Bearer tok", request.headers["Authorization"])
        assertEquals(owner, request.headers["x-fluengo-expected-user"])
    }

    @Test
    fun leALojaPeloGet() = runBlocking {
        val transport = Recorder().apply { responder = { HttpResponse(200, shopJson) } }
        val shop = api(transport).shop()
        val request = transport.requests.single()
        assertEquals("GET", request.method)
        assertEquals("https://api.test/shop", request.url)
        assertEquals("Bearer tok", request.headers["Authorization"])
        assertFalse(request.headers.containsKey("x-fluengo-expected-user"))
        assertEquals(15, shop.seeds)
        assertEquals(5, shop.items.size)
        assertEquals("mirtilos", shop.items[0].item.id)
        assertEquals("INSUFFICIENT_SEEDS", shop.items[2].blocked)
        assertEquals("unit", shop.items[3].item.unlock?.type)
        assertEquals("en-pre-a1-u01", shop.items[3].item.unlock?.unitId)
    }

    @Test
    fun escritasLevaremDonoECabecalho() = runBlocking {
        val transport = Recorder().apply { responder = { HttpResponse(200, fluiJson) } }
        val client = api(transport)
        val bought = client.buy("u1", BuyRequest("id-1", "2026-01-02T03:04:05Z", "mirtilos"))
        client.feed("u2", FeedRequest("id-2", "2026-01-02T03:04:06Z", "mirtilos"))
        client.wear("u3", WearRequest("id-3", "2026-01-02T03:04:07Z", "chapeu", null))
        val named = client.fluiName("u4", FluiNameRequest("id-4", "2026-01-02T03:04:08Z", "Luna"))

        assertEquals(4, transport.requests.size)
        assertWrite(transport.requests[0], "POST", "/shop/purchases", "u1")
        assertWrite(transport.requests[1], "POST", "/flui/feed", "u2")
        assertWrite(transport.requests[2], "PUT", "/flui/wear", "u3")
        assertWrite(transport.requests[3], "PUT", "/flui/name", "u4")

        val buyBody = json(transport.requests[0])
        assertEquals("id-1", buyBody.getValue("eventId").jsonPrimitive.content)
        assertEquals("2026-01-02T03:04:05Z", buyBody.getValue("occurredAt").jsonPrimitive.content)
        assertEquals("mirtilos", buyBody.getValue("itemId").jsonPrimitive.content)
        val feedBody = json(transport.requests[1])
        assertEquals("mirtilos", feedBody.getValue("itemId").jsonPrimitive.content)
        val wearBody = json(transport.requests[2])
        assertEquals("chapeu", wearBody.getValue("category").jsonPrimitive.content)
        assertTrue(wearBody.getValue("itemId") is JsonNull)
        val nameBody = json(transport.requests[3])
        assertEquals("Luna", nameBody.getValue("name").jsonPrimitive.content)

        assertEquals("Luna-Flui", bought.displayName)
        assertEquals("Luna-Flui", named.displayName)
    }

    @Test
    fun pedidoRepetidoReusaOIdEAHora() {
        var id = 0
        var tick = 0
        val commands = PendingCommands(
            newId = { "id-${++id}" },
            now = { "2026-01-01T00:00:0${++tick}Z" },
        )
        val first = commands.command("buy:a", "a")
        assertEquals(NestCommand("id-1", "2026-01-01T00:00:01Z"), first)
        assertEquals(first, commands.command("buy:a", "a"))
        val changed = commands.command("buy:a", "b")
        assertNotEquals(first.eventId, changed.eventId)
        assertTrue(commands.has("buy:a"))
        val restored = PendingCommands(newId = { "outro" }, now = { "outra" })
            .also { it.restore(commands.save()) }
        assertEquals(changed, restored.command("buy:a", "b"))
        commands.done("buy:a")
        assertFalse(commands.has("buy:a"))
        assertNotEquals(changed.eventId, commands.command("buy:a", "b").eventId)
    }

    @Test
    fun falhaIncertaMantemPedidoERecusaDefinitivaLibera() {
        val commands = PendingCommands(newId = { "id" }, now = { "now" })
        val started = commands.command("feed:x", "x")
        commands.failed("feed:x", ApiException(ApiException.Kind.OFFLINE))
        assertTrue(commands.has("feed:x"))
        assertEquals(started, commands.command("feed:x", "x"))
        commands.failed("feed:x", ApiException(ApiException.Kind.SERVER, "NOT_OWNED", "sem item"))
        assertFalse(commands.has("feed:x"))

        assertTrue(keepsCommand(ApiException(ApiException.Kind.SERVER, "INTERNAL_ERROR")))
        assertTrue(keepsCommand(ApiException(ApiException.Kind.SERVER, "RATE_LIMITED")))
        assertTrue(keepsCommand(ApiException(ApiException.Kind.SERVER, "UNAUTHENTICATED")))
        assertTrue(keepsCommand(ApiException(ApiException.Kind.SERVER, "ACCOUNT_CHANGED")))
        assertTrue(keepsCommand(ApiException(ApiException.Kind.INVALID)))
        assertFalse(keepsCommand(ApiException(ApiException.Kind.SERVER, "INSUFFICIENT_SEEDS")))
        assertFalse(keepsCommand(ApiException(ApiException.Kind.SERVER, "NAME_REFUSED")))
    }

    @Test
    fun contasDoNinhoEDaLoja() {
        val flui = wireJson.decodeFromString(FluiResponse.serializer(), fluiJson)
        val shop = wireJson.decodeFromString(ShopResponse.serializer(), shopJson)

        assertEquals(
            listOf("comida", "chapeu", "oculos", "ninho"),
            shopByCategory(shop).map { it.first },
        )
        val foods = nestFoods(flui, shop)
        assertEquals(listOf("mirtilos"), foods.map { it.item.id })
        assertEquals(2, foods.single().count)

        val wearables = nestWearables(flui, shop)
        assertEquals(listOf("bone-caminhada", "lanterna-ninho"), wearables.map { it.item.id })
        assertTrue(wearables[0].worn)
        assertFalse(wearables[1].worn)
        assertEquals(listOf("bone-caminhada"), nestWorn(flui, shop).map { it.id })

        assertTrue(isOwned(shop.items[1], flui))
        assertFalse(isOwned(shop.items[0], flui))
        assertFalse(allCollected(flui, shop))
        val mine = shop.copy(
            items = shop.items.filter {
                it.item.category == "comida" || it.item.id == "bone-caminhada" || it.item.id == "lanterna-ninho"
            },
        )
        assertTrue(allCollected(flui, mine))
    }

    @Test
    fun compraPendenteFicaGuardadaNoAparelhoEReusaOMesmoPedido() {
        val store = MemoryKeyValue()
        var id = 0
        var tick = 0
        fun purchases() = PendingPurchases(
            store,
            newId = { "id-${++id}" },
            now = { "2026-01-01T00:00:0${++tick}Z" },
        )
        val first = purchases().command("u1", "mirtilos")
        assertEquals(NestCommand("id-1", "2026-01-01T00:00:01Z"), first)
        assertEquals(listOf("queue.u1.nest.buy.mirtilos"), store.keys("queue.u1."))

        // Outra instância, como depois de fechar e abrir o app, lê o mesmo pedido guardado.
        val reopened = purchases()
        assertEquals(first, reopened.command("u1", "mirtilos"))
        assertTrue(reopened.has("u1", "mirtilos"))
        // Outra conta e outro item não herdam o pedido.
        assertNotEquals(first, reopened.command("u2", "mirtilos"))
        assertNotEquals(first, reopened.command("u1", "outro"))
    }

    @Test
    fun compraPendenteSoSaiComRespostaDefinitiva() {
        val store = MemoryKeyValue()
        var id = 0
        val purchases = PendingPurchases(
            store,
            newId = { "id-${++id}" },
            now = { "2026-01-01T00:00:00Z" },
        )
        val command = purchases.command("u1", "mirtilos")
        purchases.failed("u1", "mirtilos", ApiException(ApiException.Kind.OFFLINE))
        assertTrue(purchases.has("u1", "mirtilos"))
        assertEquals(command, purchases.command("u1", "mirtilos"))
        purchases.failed("u1", "mirtilos", ApiException(ApiException.Kind.INVALID))
        assertTrue(purchases.has("u1", "mirtilos"))
        purchases.failed("u1", "mirtilos", ApiException(ApiException.Kind.SERVER, "INTERNAL_ERROR"))
        assertTrue(purchases.has("u1", "mirtilos"))

        purchases.failed("u1", "mirtilos", ApiException(ApiException.Kind.SERVER, "INSUFFICIENT_SEEDS"))
        assertFalse(purchases.has("u1", "mirtilos"))
        assertTrue(store.keys("queue.u1.").isEmpty())
        val next = purchases.command("u1", "mirtilos")
        assertNotEquals(command, next)
        purchases.done("u1", "mirtilos")
        assertFalse(purchases.has("u1", "mirtilos"))
        assertTrue(store.keys("queue.u1.").isEmpty())
    }

    @Test
    fun compraPendenteNaoAtrapalhaAFilaESaiComAConta() = runBlocking {
        val store = MemoryKeyValue(mapOf("account.id" to "u1"))
        val vault = MemoryKeyValue(mapOf("session.token" to "tok"))
        val purchases = PendingPurchases(store, newId = { "id-1" }, now = { "2026-01-01T00:00:00Z" })
        purchases.command("u1", "mirtilos")
        val transport = Recorder().apply { responder = { HttpResponse(204, "") } }
        lateinit var app: Fluengo
        app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { app.token }, { app.knownDevice }),
            store,
            vault,
        )
        assertEquals(0, app.pending())
        app.deleteAccount("segredo")
        assertFalse(purchases.has("u1", "mirtilos"))
        assertTrue(store.keys("queue.u1.").isEmpty())
    }

    @Test
    fun nomeParaNoLimiteDoContratoContandoUnidadesUtf16() {
        assertEquals(60, FLUI_NAME_MAX)
        assertEquals("a".repeat(60), limitFluiName("a".repeat(61)))
        assertEquals("Luna", limitFluiName("Luna"))
        val emoji = "\uD83D\uDE00"
        assertEquals(2, emoji.length)
        assertEquals(emoji.repeat(30), limitFluiName(emoji.repeat(31)))
    }
}
