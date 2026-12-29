// Ninho do Flui e loja: formatos, pedidos da API e contas que não dependem do Android.
package app.fluengo.data

import java.time.Instant
import java.util.UUID
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

@Serializable
data class ShopUnlock(
    val type: String,
    val unitId: String? = null,
    val milestoneId: String? = null,
    val course: String? = null,
)

@Serializable
data class ShopItem(
    val id: String,
    val category: String,
    val name: String,
    val description: String,
    val minStage: String,
    val course: String? = null,
    val price: String? = null,
    val achievementId: String? = null,
    val unlock: ShopUnlock? = null,
)

@Serializable
data class ShopEntry(
    val item: ShopItem,
    val owned: Boolean,
    val cost: Int? = null,
    val blocked: String? = null,
)

@Serializable
data class ShopResponse(val seeds: Int, val items: List<ShopEntry>)

@Serializable
data class BuyRequest(val eventId: String, val occurredAt: String, val itemId: String)

@Serializable
data class FeedRequest(val eventId: String, val occurredAt: String, val itemId: String)

@Serializable
data class WearRequest(
    val eventId: String,
    val occurredAt: String,
    val category: String,
    /** `null` tira o que estiver vestido. */
    val itemId: String?,
)

@Serializable
data class FluiNameRequest(val eventId: String, val occurredAt: String, val name: String)

private fun expected(owner: String) = mapOf("x-fluengo-expected-user" to owner)

suspend fun Api.shop(): ShopResponse =
    read(ShopResponse.serializer(), call("GET", "/shop", signed = true))

suspend fun Api.buy(owner: String, request: BuyRequest): FluiResponse = read(
    FluiResponse.serializer(),
    call(
        "POST",
        "/shop/purchases",
        body = write(BuyRequest.serializer(), request),
        signed = true,
        headers = expected(owner),
    ),
)

suspend fun Api.feed(owner: String, request: FeedRequest): FluiResponse = read(
    FluiResponse.serializer(),
    call(
        "POST",
        "/flui/feed",
        body = write(FeedRequest.serializer(), request),
        signed = true,
        headers = expected(owner),
    ),
)

suspend fun Api.wear(owner: String, request: WearRequest): FluiResponse = read(
    FluiResponse.serializer(),
    call(
        "PUT",
        "/flui/wear",
        // `wireJson` omite nulos, e aqui o nulo é o pedido de tirar.
        body = Json.encodeToString(WearRequest.serializer(), request),
        signed = true,
        headers = expected(owner),
    ),
)

suspend fun Api.fluiName(owner: String, request: FluiNameRequest): FluiResponse = read(
    FluiResponse.serializer(),
    call(
        "PUT",
        "/flui/name",
        body = write(FluiNameRequest.serializer(), request),
        signed = true,
        headers = expected(owner),
    ),
)

data class NestCommand(val eventId: String, val occurredAt: String)

/**
 * Um pedido por ação. O mesmo pedido repetido depois de uma falha sem resposta usa o mesmo
 * `eventId` e a mesma hora; sucesso ou recusa definitiva liberam o lugar.
 */
class PendingCommands(
    private val newId: () -> String = { UUID.randomUUID().toString() },
    private val now: () -> String = { Instant.now().toString() },
) {
    private data class Saved(val args: String, val command: NestCommand)

    private val slots = mutableMapOf<String, Saved>()

    fun command(slot: String, args: String): NestCommand {
        val saved = slots[slot]
        if (saved != null && saved.args == args) return saved.command
        val next = NestCommand(newId(), now())
        slots[slot] = Saved(args, next)
        return next
    }

    fun done(slot: String) {
        slots.remove(slot)
    }

    fun failed(slot: String, error: ApiException) {
        if (!keepsCommand(error)) slots.remove(slot)
    }

    fun has(slot: String): Boolean = slot in slots

    /** Para sobreviver à troca de tema e à rotação da tela. */
    fun save(): List<String> = slots.flatMap { (slot, saved) ->
        listOf(slot, saved.args, saved.command.eventId, saved.command.occurredAt)
    }

    fun restore(saved: List<String>) {
        slots.clear()
        var i = 0
        while (i + 3 < saved.size) {
            slots[saved[i]] = Saved(saved[i + 1], NestCommand(saved[i + 2], saved[i + 3]))
            i += 4
        }
    }
}

private val undecided = setOf("INTERNAL_ERROR", "RATE_LIMITED", "UNAUTHENTICATED", "ACCOUNT_CHANGED")

/** `true` quando o servidor pode ter aceito o pedido, ou quando a resposta se perdeu. */
fun keepsCommand(error: ApiException): Boolean =
    error.kind == ApiException.Kind.OFFLINE || error.code == null || error.code in undecided

@Serializable
private data class PendingBuy(val itemId: String, val eventId: String, val occurredAt: String)

/**
 * Compra pendente guardada por conta em `queue.<conta>.`, prefixo que sai junto com a conta.
 * Quem lê a fila desse prefixo ignora o valor, porque ele não é um evento da fila.
 */
class PendingPurchases(
    private val store: KeyValue,
    private val newId: () -> String = { UUID.randomUUID().toString() },
    private val now: () -> String = { Instant.now().toString() },
) {
    private fun key(owner: String, itemId: String) = "queue.$owner.nest.buy.$itemId"

    fun command(owner: String, itemId: String): NestCommand {
        val key = key(owner, itemId)
        val saved = store.get(key)?.let {
            runCatching { wireJson.decodeFromString(PendingBuy.serializer(), it) }.getOrNull()
        }
        if (saved != null && saved.itemId == itemId) return NestCommand(saved.eventId, saved.occurredAt)
        val next = NestCommand(newId(), now())
        val savedValue = wireJson.encodeToString(
            PendingBuy.serializer(),
            PendingBuy(itemId, next.eventId, next.occurredAt),
        )
        store.commit(mapOf(key to savedValue))
        return next
    }

    fun done(owner: String, itemId: String) {
        store.commit(mapOf(key(owner, itemId) to null))
    }

    fun failed(owner: String, itemId: String, error: ApiException) {
        if (!keepsCommand(error)) done(owner, itemId)
    }

    fun has(owner: String, itemId: String): Boolean = store.get(key(owner, itemId)) != null
}

const val FLUI_NAME_MAX = 60

/** Conta como o contrato: unidades UTF-16. */
fun limitFluiName(value: String): String = value.take(FLUI_NAME_MAX)

val categoryOrder = listOf("comida", "chapeu", "oculos", "pescoco", "asas", "ninho")

fun shopByCategory(shop: ShopResponse): List<Pair<String, List<ShopEntry>>> =
    categoryOrder.mapNotNull { category ->
        val entries = shop.items.filter { it.item.category == category }
        if (entries.isEmpty()) null else category to entries
    }

fun isOwned(entry: ShopEntry, flui: FluiResponse): Boolean =
    entry.item.category != "comida" && (entry.owned || entry.item.id in flui.owned)

fun isWorn(flui: FluiResponse, item: ShopItem): Boolean =
    item.category != "comida" && flui.wearing[item.category] == item.id

fun allCollected(flui: FluiResponse, shop: ShopResponse): Boolean =
    shop.items.isNotEmpty() && shop.items.all { it.item.category == "comida" || isOwned(it, flui) }

data class NestFood(val item: ShopItem, val count: Int)

data class NestWearable(val item: ShopItem, val worn: Boolean)

fun nestFoods(flui: FluiResponse, shop: ShopResponse): List<NestFood> =
    shop.items.mapNotNull { entry ->
        val count = flui.food[entry.item.id] ?: 0
        if (entry.item.category == "comida" && count > 0) NestFood(entry.item, count) else null
    }

fun nestWearables(flui: FluiResponse, shop: ShopResponse): List<NestWearable> =
    shop.items.mapNotNull { entry ->
        val item = entry.item
        if (item.category == "comida" || item.id !in flui.owned) {
            null
        } else {
            NestWearable(item, isWorn(flui, item))
        }
    }

fun nestWorn(flui: FluiResponse, shop: ShopResponse): List<ShopItem> =
    shop.items.map { it.item }.filter { isWorn(flui, it) }
