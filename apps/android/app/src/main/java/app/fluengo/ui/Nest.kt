// Ninho do Flui e loja.
package app.fluengo.ui

import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.ApiException
import app.fluengo.data.BuyRequest
import app.fluengo.data.FeedRequest
import app.fluengo.data.FluiNameRequest
import app.fluengo.data.FluiResponse
import app.fluengo.data.PendingCommands
import app.fluengo.data.PendingPurchases
import app.fluengo.data.PrefsKeyValue
import app.fluengo.data.ShopEntry
import app.fluengo.data.ShopResponse
import app.fluengo.data.WearRequest
import app.fluengo.data.allCollected
import app.fluengo.data.buy
import app.fluengo.data.feed
import app.fluengo.data.fluiName
import app.fluengo.data.isOwned
import app.fluengo.data.isWorn
import app.fluengo.data.keepsCommand
import app.fluengo.data.limitFluiName
import app.fluengo.data.nestFoods
import app.fluengo.data.nestWearables
import app.fluengo.data.nestWorn
import app.fluengo.data.shop
import app.fluengo.data.shopByCategory
import app.fluengo.data.wear
import kotlinx.coroutines.launch

internal val nestMenu = listOf(
    MenuEntry(R.string.nest_title, R.string.nest_menu, "nest"),
    MenuEntry(R.string.nest_shop_title, R.string.nest_shop_menu, "shop"),
)

internal fun NavGraphBuilder.nestRoutes(screens: Screens) {
    composable("nest") { NestRoute(screens) }
    composable("shop") { ShopRoute(screens) }
}

data class NestUi(val notice: String = "", val pending: Set<String> = emptySet())

class NestActions(
    val back: () -> Unit,
    val openShop: () -> Unit,
    val start: () -> Unit,
    val pat: () -> Unit,
    val feed: (String) -> Unit,
    val wear: (String, String?) -> Unit,
    val rename: (String) -> Unit,
)

data class ShopUi(val notice: String = "", val pending: Set<String> = emptySet())

class ShopActions(
    val back: () -> Unit,
    val openNest: () -> Unit,
    val buy: (String) -> Unit,
    val feed: (String) -> Unit,
    val wear: (String, String?) -> Unit,
)

private fun stageRes(stage: String) = when (stage) {
    "filhote" -> R.string.stage_filhote
    "jovem" -> R.string.stage_jovem
    "adulto" -> R.string.stage_adulto
    "guardiao" -> R.string.stage_guardiao
    else -> R.string.stage_ovo
}

private fun stagePose(stage: String) = when (stage) {
    "filhote" -> R.drawable.flui_acenando
    "jovem" -> R.drawable.flui_lendo
    "adulto", "guardiao" -> R.drawable.flui_comemorando
    else -> R.drawable.flui_pensando
}

private fun categoryRes(category: String) = when (category) {
    "chapeu" -> R.string.nest_category_chapeu
    "oculos" -> R.string.nest_category_oculos
    "pescoco" -> R.string.nest_category_pescoco
    "asas" -> R.string.nest_category_asas
    "ninho" -> R.string.nest_category_ninho
    else -> R.string.nest_category_comida
}

private fun commandSaver() = listSaver<PendingCommands, String>(
    save = { it.save() },
    restore = { saved -> PendingCommands().also { commands -> commands.restore(saved) } },
)

@Composable
private fun AccountGate(screens: Screens) {
    Page {
        LinkButton(stringResource(R.string.back), screens.back)
        Title(stringResource(R.string.nest_account_title))
        Speech(R.drawable.flui_acenando) {
            Text(stringResource(R.string.nest_account_text))
        }
        PrimaryButton(stringResource(R.string.sign_in), { screens.open("account") })
    }
}

@Composable
private fun NestRoute(screens: Screens) {
    val app = screens.app
    if (app.userId == null || app.expired) {
        AccountGate(screens)
        return
    }
    val load = loading("nest:${app.owner}:${app.language}", screens.reconnects()) {
        app.api.flui() to app.api.shop()
    }
    Loaded(load, back = screens.back) { data ->
        NestLoaded(screens, data)
    }
}

@Composable
private fun ShopRoute(screens: Screens) {
    val app = screens.app
    if (app.userId == null || app.expired) {
        AccountGate(screens)
        return
    }
    val load = loading("shop:${app.owner}:${app.language}", screens.reconnects()) {
        app.api.flui() to app.api.shop()
    }
    Loaded(load, back = screens.back) { data ->
        ShopLoaded(screens, data)
    }
}

@Composable
private fun NestLoaded(screens: Screens, initial: Pair<FluiResponse, ShopResponse>) {
    val app = screens.app
    var flui by remember(initial) { mutableStateOf(initial.first) }
    val shop = initial.second
    var pending by remember(initial) { mutableStateOf(emptySet<String>()) }
    var notice by remember(initial) { mutableStateOf("") }
    val commands = rememberSaveable(app.owner, saver = commandSaver()) { PendingCommands() }
    val scope = rememberCoroutineScope()
    val resources = LocalResources.current

    fun message(error: ApiException, fallback: Int): String =
        if (error.kind == ApiException.Kind.OFFLINE) {
            resources.getString(R.string.offline_text)
        } else {
            error.detail ?: resources.getString(fallback)
        }

    suspend fun refreshFlui() {
        try {
            flui = app.api.flui()
        } catch (e: ApiException) {
            // O estado anterior continua na tela até a pessoa tentar de novo.
        }
    }

    fun runAction(key: String, block: suspend () -> Unit) {
        if (pending.isNotEmpty()) return
        pending = setOf(key)
        scope.launch {
            try {
                block()
            } finally {
                pending = emptySet()
            }
        }
    }

    fun pat() {
        if (pending.isNotEmpty()) return
        notice = if (flui.stage == "ovo") {
            resources.getString(R.string.nest_pat_egg)
        } else {
            resources.getString(R.string.nest_pat_done, flui.displayName)
        }
    }

    fun feedItem(itemId: String) = runAction("feed:$itemId") {
        val slot = "feed:$itemId"
        val command = commands.command(slot, itemId)
        notice = resources.getString(R.string.nest_working)
        try {
            val updated = app.api.feed(app.owner, FeedRequest(command.eventId, command.occurredAt, itemId))
            commands.done(slot)
            flui = updated
            notice = resources.getString(R.string.nest_affection, updated.affection)
        } catch (e: ApiException) {
            commands.failed(slot, e)
            notice = message(e, R.string.nest_feed_error)
            if (keepsCommand(e) && e.kind != ApiException.Kind.OFFLINE) refreshFlui()
        }
    }

    fun wearItem(category: String, itemId: String?) = runAction("wear:$category") {
        val slot = "wear:$category"
        val command = commands.command(slot, "$category:${itemId.orEmpty()}")
        notice = resources.getString(R.string.nest_working)
        try {
            val updated = app.api.wear(
                app.owner,
                WearRequest(command.eventId, command.occurredAt, category, itemId),
            )
            commands.done(slot)
            flui = updated
            notice = resources.getString(if (itemId == null) R.string.nest_item_removed else R.string.nest_item_worn)
        } catch (e: ApiException) {
            commands.failed(slot, e)
            notice = message(e, R.string.nest_wear_error)
            if (keepsCommand(e) && e.kind != ApiException.Kind.OFFLINE) refreshFlui()
        }
    }

    fun renameFlui(name: String) = runAction("name") {
        val slot = "name"
        val command = commands.command(slot, name)
        notice = resources.getString(R.string.nest_saving)
        try {
            val updated = app.api.fluiName(
                app.owner,
                FluiNameRequest(command.eventId, command.occurredAt, name),
            )
            commands.done(slot)
            flui = updated
            notice = resources.getString(R.string.nest_name_saved)
        } catch (e: ApiException) {
            commands.failed(slot, e)
            notice = when {
                e.kind == ApiException.Kind.OFFLINE -> resources.getString(R.string.offline_text)
                e.code == "NAME_REFUSED" -> e.detail ?: resources.getString(R.string.nest_name_refused)
                else -> e.detail ?: resources.getString(R.string.nest_name_error)
            }
            if (keepsCommand(e) && e.kind != ApiException.Kind.OFFLINE) refreshFlui()
        }
    }

    NestScreen(
        flui,
        shop,
        NestUi(notice, pending),
        NestActions(
            back = screens.back,
            openShop = { screens.open("shop") },
            start = screens.home,
            pat = { pat() },
            feed = { feedItem(it) },
            wear = { category, itemId -> wearItem(category, itemId) },
            rename = { renameFlui(it) },
        ),
    )
}

@Composable
private fun ShopLoaded(screens: Screens, initial: Pair<FluiResponse, ShopResponse>) {
    val app = screens.app
    var flui by remember(initial) { mutableStateOf(initial.first) }
    var shop by remember(initial) { mutableStateOf(initial.second) }
    var pending by remember(initial) { mutableStateOf(emptySet<String>()) }
    var notice by remember(initial) { mutableStateOf("") }
    val commands = rememberSaveable(app.owner, saver = commandSaver()) { PendingCommands() }
    val context = LocalContext.current
    val purchases = remember(context) {
        PendingPurchases(PrefsKeyValue(context.getSharedPreferences("fluengo", Context.MODE_PRIVATE)))
    }
    val scope = rememberCoroutineScope()
    val resources = LocalResources.current

    fun message(error: ApiException, fallback: Int): String =
        if (error.kind == ApiException.Kind.OFFLINE) {
            resources.getString(R.string.offline_text)
        } else {
            error.detail ?: resources.getString(fallback)
        }

    suspend fun refreshFlui() {
        try {
            flui = app.api.flui()
        } catch (e: ApiException) {
            // O estado anterior continua na tela até a pessoa tentar de novo.
        }
    }

    suspend fun refreshShop() {
        try {
            shop = app.api.shop()
        } catch (e: ApiException) {
            // O catálogo anterior continua na tela até a pessoa tentar de novo.
        }
    }

    fun runAction(key: String, block: suspend () -> Unit) {
        if (pending.isNotEmpty()) return
        pending = setOf(key)
        scope.launch {
            try {
                block()
            } finally {
                pending = emptySet()
            }
        }
    }

    fun buyItem(itemId: String) = runAction("buy:$itemId") {
        val command = purchases.command(app.owner, itemId)
        notice = resources.getString(R.string.nest_buying)
        try {
            val updated = app.api.buy(
                app.owner,
                BuyRequest(command.eventId, command.occurredAt, itemId),
            )
            purchases.done(app.owner, itemId)
            flui = updated
            try {
                shop = app.api.shop()
            } catch (e: ApiException) {
                shop = shop.copy(seeds = updated.seeds)
            }
            notice = resources.getString(R.string.nest_bought, updated.seeds)
        } catch (e: ApiException) {
            purchases.failed(app.owner, itemId, e)
            notice = message(e, R.string.nest_buy_error)
            if (keepsCommand(e) && e.kind != ApiException.Kind.OFFLINE) {
                refreshFlui()
                refreshShop()
            }
        }
    }

    fun feedItem(itemId: String) = runAction("feed:$itemId") {
        val slot = "feed:$itemId"
        val command = commands.command(slot, itemId)
        notice = resources.getString(R.string.nest_working)
        try {
            val updated = app.api.feed(app.owner, FeedRequest(command.eventId, command.occurredAt, itemId))
            commands.done(slot)
            flui = updated
            notice = resources.getString(R.string.nest_affection, updated.affection)
        } catch (e: ApiException) {
            commands.failed(slot, e)
            notice = message(e, R.string.nest_feed_error)
            if (keepsCommand(e) && e.kind != ApiException.Kind.OFFLINE) refreshFlui()
        }
    }

    fun wearItem(category: String, itemId: String?) = runAction("wear:$category") {
        val slot = "wear:$category"
        val command = commands.command(slot, "$category:${itemId.orEmpty()}")
        notice = resources.getString(R.string.nest_working)
        try {
            val updated = app.api.wear(
                app.owner,
                WearRequest(command.eventId, command.occurredAt, category, itemId),
            )
            commands.done(slot)
            flui = updated
            notice = resources.getString(if (itemId == null) R.string.nest_item_removed else R.string.nest_item_worn)
        } catch (e: ApiException) {
            commands.failed(slot, e)
            notice = message(e, R.string.nest_wear_error)
            if (keepsCommand(e) && e.kind != ApiException.Kind.OFFLINE) refreshFlui()
        }
    }

    ShopScreen(
        flui,
        shop,
        ShopUi(notice, pending),
        ShopActions(
            back = screens.back,
            openNest = { screens.open("nest") },
            buy = { buyItem(it) },
            feed = { feedItem(it) },
            wear = { category, itemId -> wearItem(category, itemId) },
        ),
    )
}

@Composable
private fun Label(text: String, modifier: Modifier = Modifier) {
    Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surfaceVariant, modifier = modifier) {
        Text(
            text,
            Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.labelMedium,
        )
    }
}

@Composable
fun NestScreen(flui: FluiResponse, shop: ShopResponse, ui: NestUi, actions: NestActions) {
    val foods = nestFoods(flui, shop)
    val wearables = nestWearables(flui, shop)
    val worn = nestWorn(flui, shop)
    var draft by rememberSaveable(flui.name) { mutableStateOf(flui.name.orEmpty()) }
    val busy = ui.pending.isNotEmpty()
    val egg = flui.stage == "ovo"
    val heading = if (egg) stringResource(R.string.nest_egg_title) else flui.displayName
    val stage = stringResource(stageRes(flui.stage))
    Page(modifier = Modifier.testTag("nest")) {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(heading)
        Surface(
            onClick = actions.pat,
            enabled = !busy,
            shape = RoundedCornerShape(28.dp),
            color = MaterialTheme.colorScheme.surface,
            shadowElevation = 2.dp,
            modifier = Modifier.fillMaxWidth().testTag("nest-pat"),
        ) {
            Column(
                Modifier.fillMaxWidth().padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Flui(stagePose(flui.stage), 180.dp)
                Text(stringResource(R.string.nest_pat), style = MaterialTheme.typography.labelLarge)
            }
        }
        if (ui.notice.isNotEmpty()) Status(ui.notice, Modifier.testTag("nest-status"))
        Text(stringResource(R.string.nest_meta, stage, flui.xp), style = MaterialTheme.typography.titleMedium)
        Text(stringResource(R.string.nest_seeds, flui.seeds), style = MaterialTheme.typography.bodyLarge)
        Text(stringResource(R.string.nest_affection, flui.affection), style = MaterialTheme.typography.bodyLarge)
        if (worn.isNotEmpty()) {
            Text(
                stringResource(R.string.nest_wearing),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.semantics { heading() },
            )
            for (item in worn) Label(item.name)
        }
        PrimaryButton(stringResource(R.string.nest_shop), actions.openShop, Modifier.testTag("nest-shop"))
        if (egg) {
            Status(stringResource(R.string.nest_egg_hint))
            PrimaryButton(stringResource(R.string.nest_start), actions.start, Modifier.testTag("nest-start"))
        } else {
            OutlinedTextField(
                value = draft,
                onValueChange = { draft = limitFluiName(it) },
                label = { Text(stringResource(R.string.nest_name_label)) },
                singleLine = true,
                enabled = !busy,
                modifier = Modifier.fillMaxWidth().testTag("nest-name"),
            )
            PrimaryButton(
                stringResource(R.string.nest_save_name),
                { actions.rename(draft) },
                Modifier.testTag("nest-save-name"),
                enabled = draft.isNotBlank() && !busy,
            )
        }
        if (foods.isNotEmpty()) {
            Text(
                stringResource(R.string.nest_food),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.semantics { heading() },
            )
            for (food in foods) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth().testTag("nest-food-" + food.item.id),
                ) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            stringResource(R.string.nest_food_count, food.item.name, food.count),
                            style = MaterialTheme.typography.bodyLarge,
                        )
                        LinkButton(
                            stringResource(R.string.nest_offer),
                            { actions.feed(food.item.id) },
                            Modifier.testTag("nest-offer-" + food.item.id),
                            enabled = !busy,
                        )
                    }
                }
            }
        }
        if (wearables.isNotEmpty()) {
            Text(
                stringResource(R.string.nest_items),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.semantics { heading() },
            )
            for (wearable in wearables) {
                val item = wearable.item
                val label = when {
                    wearable.worn -> stringResource(R.string.nest_unwear)
                    item.category == "ninho" -> stringResource(R.string.nest_decorate)
                    else -> stringResource(R.string.nest_wear)
                }
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    modifier = Modifier.fillMaxWidth().testTag("nest-item-" + item.id),
                ) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(item.name, style = MaterialTheme.typography.bodyLarge)
                        if (wearable.worn) Label(stringResource(R.string.nest_worn))
                        LinkButton(
                            label,
                            { actions.wear(item.category, if (wearable.worn) null else item.id) },
                            Modifier.testTag("nest-wear-" + item.id),
                            enabled = !busy,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun blockedText(entry: ShopEntry, seeds: Int): String {
    val stage = stringResource(stageRes(entry.item.minStage))
    return when (entry.blocked) {
        "INSUFFICIENT_SEEDS" -> stringResource(R.string.nest_blocked_seeds, maxOf(0, (entry.cost ?: 0) - seeds))
        "STAGE_REQUIRED" -> stringResource(R.string.nest_blocked_stage, stage)
        "ACHIEVEMENT_REQUIRED" -> stringResource(R.string.nest_blocked_achievement)
        else -> stringResource(R.string.nest_blocked_other)
    }
}

@Composable
private fun BuyButton(label: String, enabled: Boolean, tag: String, onClick: () -> Unit) {
    PrimaryButton(label, onClick, Modifier.testTag(tag), enabled = enabled)
}

@Composable
private fun ShopCard(
    entry: ShopEntry,
    flui: FluiResponse,
    ui: ShopUi,
    actions: ShopActions,
    onBuy: () -> Unit,
) {
    val item = entry.item
    val owned = isOwned(entry, flui)
    val worn = isWorn(flui, item)
    val foodCount = flui.food[item.id] ?: 0
    val cost = entry.cost
    val busy = ui.pending.isNotEmpty()
    val buyPending = "buy:${item.id}" in ui.pending
    val blocked = entry.blocked != null && cost != null && (item.category == "comida" || !owned)
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth().testTag("shop-item-" + item.id),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(item.name, style = MaterialTheme.typography.titleMedium)
            Text(
                item.description,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodyMedium,
            )
            if (item.category == "comida" && foodCount > 0) Label(stringResource(R.string.nest_in_basket, foodCount))
            if (owned) Label(stringResource(R.string.nest_owned))
            if (worn) Label(stringResource(R.string.nest_worn))
            if (cost != null) {
                Text(stringResource(R.string.nest_price, cost), style = MaterialTheme.typography.bodyMedium)
            } else if (item.unlock != null) {
                Text(
                    stringResource(R.string.nest_by_study),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyMedium,
                )
            }
            if (blocked) {
                Text(
                    blockedText(entry, flui.seeds),
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.testTag("shop-blocked-" + item.id),
                )
            }
            if (item.category == "comida") {
                if (foodCount > 0) {
                    LinkButton(
                        stringResource(R.string.nest_offer),
                        { actions.feed(item.id) },
                        Modifier.testTag("shop-offer-" + item.id),
                        enabled = !busy,
                    )
                }
                if (cost != null && !blocked) {
                    BuyButton(
                        label = if (buyPending) stringResource(R.string.nest_buying) else stringResource(R.string.nest_buy_more, cost),
                        enabled = !busy,
                        tag = "shop-buy-" + item.id,
                        onClick = onBuy,
                    )
                }
            } else if (owned) {
                val label = when {
                    worn -> stringResource(R.string.nest_unwear)
                    item.category == "ninho" -> stringResource(R.string.nest_decorate)
                    else -> stringResource(R.string.nest_wear)
                }
                LinkButton(
                    label,
                    { actions.wear(item.category, if (worn) null else item.id) },
                    Modifier.testTag("shop-wear-" + item.id),
                    enabled = !busy,
                )
            } else if (cost != null && !blocked) {
                BuyButton(
                    label = if (buyPending) stringResource(R.string.nest_buying) else stringResource(R.string.nest_buy_price, cost),
                    enabled = !busy,
                    tag = "shop-buy-" + item.id,
                    onClick = onBuy,
                )
            }
        }
    }
}

@Composable
fun ShopScreen(flui: FluiResponse, shop: ShopResponse, ui: ShopUi, actions: ShopActions) {
    var confirm by rememberSaveable { mutableStateOf<String?>(null) }
    val busy = ui.pending.isNotEmpty()
    val stage = stringResource(stageRes(flui.stage))
    val worn = nestWorn(flui, shop)
    val categories = shopByCategory(shop)
    val defaultNotice = if (allCollected(flui, shop)) {
        stringResource(R.string.nest_collection_complete)
    } else {
        stringResource(R.string.nest_pick_item)
    }
    val confirmEntry = confirm?.let { id -> shop.items.firstOrNull { it.item.id == id } }
    Page(modifier = Modifier.testTag("shop")) {
        LinkButton(stringResource(R.string.back), actions.back)
        LinkButton(stringResource(R.string.nest_go_nest), actions.openNest)
        Title(stringResource(R.string.nest_shop_title))
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            shadowElevation = 2.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                Modifier.fillMaxWidth().padding(16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Flui(stagePose(flui.stage), 140.dp)
                Text(stringResource(R.string.nest_meta, stage, flui.xp), style = MaterialTheme.typography.titleMedium)
                Text(stringResource(R.string.nest_seeds, flui.seeds), style = MaterialTheme.typography.bodyLarge)
                Text(stringResource(R.string.nest_affection, flui.affection), style = MaterialTheme.typography.bodyLarge)
                if (worn.isNotEmpty()) {
                    Text(stringResource(R.string.nest_wearing), style = MaterialTheme.typography.titleMedium)
                    for (item in worn) Label(item.name)
                }
            }
        }
        Status(ui.notice.ifEmpty { defaultNotice }, Modifier.testTag("shop-status"))
        if (categories.isEmpty()) Status(stringResource(R.string.nest_shop_empty))
        for ((category, entries) in categories) {
            Text(
                stringResource(categoryRes(category)),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.semantics { heading() },
            )
            for (entry in entries) {
                ShopCard(entry, flui, ui, actions) { confirm = entry.item.id }
            }
        }
    }
    if (confirmEntry != null) {
        val item = confirmEntry.item
        val cost = confirmEntry.cost ?: 0
        AlertDialog(
            onDismissRequest = { confirm = null },
            title = { Text(stringResource(R.string.nest_buy_confirm_title, item.name)) },
            text = { Text(stringResource(R.string.nest_buy_confirm_text, cost, flui.seeds)) },
            confirmButton = {
                Button(
                    onClick = {
                        confirm = null
                        actions.buy(item.id)
                    },
                    enabled = !busy,
                    modifier = Modifier.heightIn(min = 48.dp).testTag("shop-buy-confirm"),
                ) {
                    Text(stringResource(R.string.nest_buy_confirm))
                }
            },
            dismissButton = {
                LinkButton(stringResource(R.string.nest_cancel), { confirm = null }, Modifier.testTag("shop-buy-cancel"))
            },
        )
    }
}
