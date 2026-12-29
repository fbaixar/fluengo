package app.fluengo

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextClearance
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.data.FluiResponse
import app.fluengo.data.ShopEntry
import app.fluengo.data.ShopItem
import app.fluengo.data.ShopResponse
import app.fluengo.data.ShopUnlock
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.NestActions
import app.fluengo.ui.NestScreen
import app.fluengo.ui.NestUi
import app.fluengo.ui.ShopActions
import app.fluengo.ui.ShopScreen
import app.fluengo.ui.ShopUi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Ninho, loja e porta de conta em claro, escuro, 320 dp e texto grande, com captura. */
class NestScreensTest {
    @get:Rule
    val compose = createComposeRule()

    private val flui = FluiResponse(
        xp = 40,
        seeds = 15,
        stage = "filhote",
        name = "Luna",
        displayName = "Luna-Flui",
        affection = 8,
        reactions = listOf("piscadela"),
        owned = listOf("bone-caminhada", "lanterna-ninho"),
        food = mapOf("mirtilos" to 2),
        wearing = mapOf("chapeu" to "bone-caminhada"),
    )

    private val shop = ShopResponse(
        seeds = 15,
        items = listOf(
            ShopEntry(
                item = ShopItem(
                    id = "mirtilos",
                    category = "comida",
                    name = "Mirtilos",
                    description = "Frutinhas azuis.",
                    minStage = "filhote",
                    price = "lanche",
                ),
                owned = false,
                cost = 10,
            ),
            ShopEntry(
                item = ShopItem(
                    id = "bone-caminhada",
                    category = "chapeu",
                    name = "Boné de caminhada",
                    description = "Para a trilha.",
                    minStage = "filhote",
                    price = "comum",
                ),
                owned = true,
                cost = 40,
            ),
            ShopEntry(
                item = ShopItem(
                    id = "gorro-la",
                    category = "chapeu",
                    name = "Gorro de lã",
                    description = "Para o frio.",
                    minStage = "jovem",
                    price = "especial",
                    achievementId = "cinco-licoes",
                ),
                owned = false,
                cost = 100,
                blocked = "STAGE_REQUIRED",
            ),
            ShopEntry(
                item = ShopItem(
                    id = "chapeu-explorador",
                    category = "chapeu",
                    name = "Chapéu de explorador",
                    description = "Da floresta.",
                    minStage = "adulto",
                    price = "raro",
                ),
                owned = false,
                cost = 250,
                blocked = "INSUFFICIENT_SEEDS",
            ),
            ShopEntry(
                item = ShopItem(
                    id = "cachecol-listrado",
                    category = "pescoco",
                    name = "Cachecol listrado",
                    description = "Nas cores do Fluengo.",
                    minStage = "filhote",
                    price = "comum",
                ),
                owned = false,
                cost = 40,
            ),
            ShopEntry(
                item = ShopItem(
                    id = "oculos-leitura",
                    category = "oculos",
                    name = "Óculos de leitura",
                    description = "Prêmio.",
                    minStage = "filhote",
                    unlock = ShopUnlock(type = "unit", unitId = "en-pre-a1-u01"),
                ),
                owned = false,
                cost = null,
                blocked = "NOT_FOR_SALE",
            ),
            ShopEntry(
                item = ShopItem(
                    id = "lanterna-ninho",
                    category = "ninho",
                    name = "Lanterna",
                    description = "Luz suave.",
                    minStage = "filhote",
                    price = "comum",
                ),
                owned = true,
                cost = 40,
            ),
        ),
    )

    private val nestActions = NestActions(
        back = {},
        openShop = {},
        start = {},
        pat = {},
        feed = { _ -> },
        wear = { _, _ -> },
        rename = { _ -> },
    )

    private val shopActions = ShopActions(
        back = {},
        openNest = {},
        buy = {},
        feed = {},
        wear = { _, _ -> },
    )

    @Test
    fun ninhoMostraEstadoEEnviaAcoes() {
        val notice = text(R.string.nest_name_saved)
        var opened = false
        var patted = false
        var fed: String? = null
        val worn = mutableListOf<Pair<String, String?>>()
        var renamed: String? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                NestScreen(
                    flui,
                    shop,
                    NestUi(notice = notice),
                    NestActions(
                        back = {},
                        openShop = { opened = true },
                        start = {},
                        pat = { patted = true },
                        feed = { fed = it },
                        wear = { category, id -> worn += category to id },
                        rename = { renamed = it },
                    ),
                )
            }
        }
        compose.onNodeWithText("Luna-Flui").assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_meta, text(R.string.stage_filhote), 40)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_seeds, 15)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_affection, 8)).assertIsDisplayed()
        compose.onNodeWithText(notice).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_wearing)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("nest-wear-bone-caminhada").performScrollTo().assertIsDisplayed()

        compose.onNodeWithTag("nest-pat").performScrollTo().performClick()
        compose.runOnIdle { assertTrue(patted) }
        compose.onNodeWithTag("nest-shop").performScrollTo().performClick()
        compose.runOnIdle { assertTrue(opened) }
        compose.onNodeWithTag("nest-offer-mirtilos").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("mirtilos", fed) }
        compose.onNodeWithTag("nest-wear-bone-caminhada").performScrollTo().performClick()
        compose.onNodeWithTag("nest-wear-lanterna-ninho").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals(listOf("chapeu" to null, "ninho" to "lanterna-ninho"), worn)
        }
        compose.onNodeWithTag("nest-name").performScrollTo().performTextClearance()
        compose.onNodeWithTag("nest-name").performTextInput("Lia")
        compose.onNodeWithTag("nest-save-name").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("Lia", renamed) }
    }

    @Test
    fun ovoMostraDicaEComecaAEstudar() {
        var started = false
        val egg = flui.copy(stage = "ovo", xp = 0, name = null, displayName = "Meu-Flui")
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                NestScreen(
                    egg,
                    shop,
                    NestUi(),
                    NestActions(
                        back = {},
                        openShop = {},
                        start = { started = true },
                        pat = {},
                        feed = { _ -> },
                        wear = { _, _ -> },
                        rename = { _ -> },
                    ),
                )
            }
        }
        compose.onNodeWithText(text(R.string.nest_egg_title)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_egg_hint)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("nest-start").performScrollTo().performClick()
        compose.runOnIdle { assertTrue(started) }
    }

    @Test
    fun lojaMostraCategoriasPrecosPossesEBloqueios() {
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ShopScreen(flui, shop, ShopUi(), shopActions)
            }
        }
        compose.onNodeWithText(text(R.string.nest_shop_title)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_category_comida)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_category_chapeu)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_category_pescoco)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_category_oculos)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_in_basket, 2)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_price, 10)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_buy_price, 40)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_blocked_stage, text(R.string.stage_jovem)))
            .performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_blocked_seeds, 235)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_by_study)).performScrollTo().assertIsDisplayed()
        assertTrue(compose.onAllNodesWithText(text(R.string.nest_owned)).fetchSemanticsNodes().isNotEmpty())
        assertTrue(compose.onAllNodesWithText(text(R.string.nest_worn)).fetchSemanticsNodes().isNotEmpty())
        assertFalse(compose.onAllNodesWithText(text(R.string.nest_buy_price, 250)).fetchSemanticsNodes().isNotEmpty())
    }

    @Test
    fun lojaPedeConfirmacaoAntesDeComprar() {
        var bought: String? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ShopScreen(
                    flui,
                    shop,
                    ShopUi(),
                    ShopActions(
                        back = {},
                        openNest = {},
                        buy = { bought = it },
                        feed = {},
                        wear = { _, _ -> },
                    ),
                )
            }
        }
        compose.onNodeWithTag("shop-buy-cachecol-listrado").performScrollTo().performClick()
        compose.onNodeWithText(text(R.string.nest_buy_confirm_title, "Cachecol listrado")).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.nest_buy_confirm_text, 40, 15)).assertIsDisplayed()
        compose.runOnIdle { assertNull(bought) }
        compose.onNodeWithTag("shop-buy-cancel").performClick()
        compose.runOnIdle { assertNull(bought) }
        compose.onNodeWithTag("shop-buy-cachecol-listrado").performScrollTo().performClick()
        compose.onNodeWithTag("shop-buy-confirm").performClick()
        compose.runOnIdle { assertEquals("cachecol-listrado", bought) }
    }

    @Test
    fun lojaDesligaOBotaoEnquantoEnvia() {
        val notice = text(R.string.nest_buying)
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ShopScreen(
                    flui,
                    shop,
                    ShopUi(notice = notice, pending = setOf("buy:cachecol-listrado")),
                    shopActions,
                )
            }
        }
        compose.onNodeWithTag("shop-buy-cachecol-listrado").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("shop-status").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun ninhoDesligaOutrasAcoesEnquantoUmaCorre() {
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                NestScreen(flui, shop, NestUi(pending = setOf("feed:mirtilos")), nestActions)
            }
        }
        compose.onNodeWithTag("nest-pat").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("nest-name").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("nest-save-name").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("nest-offer-mirtilos").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("nest-wear-bone-caminhada").performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun lojaDesligaOutrasAcoesEnquantoUmaCorre() {
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ShopScreen(
                    flui,
                    shop,
                    ShopUi(pending = setOf("buy:cachecol-listrado")),
                    shopActions,
                )
            }
        }
        compose.onNodeWithTag("shop-offer-mirtilos").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("shop-buy-mirtilos").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("shop-buy-cachecol-listrado").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("shop-wear-bone-caminhada").performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun nomeDoFluiParaNoLimiteDoContrato() {
        var renamed: String? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                NestScreen(
                    flui,
                    shop,
                    NestUi(),
                    NestActions(
                        back = {},
                        openShop = {},
                        start = {},
                        pat = {},
                        feed = { _ -> },
                        wear = { _, _ -> },
                        rename = { renamed = it },
                    ),
                )
            }
        }
        compose.onNodeWithTag("nest-name").performScrollTo().performTextClearance()
        compose.onNodeWithTag("nest-name").performTextInput("a".repeat(70))
        compose.onNodeWithTag("nest-save-name").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("a".repeat(60), renamed) }
    }

    @Test
    fun lojaVesteEOfereceComida() {
        var fed: String? = null
        val worn = mutableListOf<Pair<String, String?>>()
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ShopScreen(
                    flui,
                    shop,
                    ShopUi(),
                    ShopActions(
                        back = {},
                        openNest = {},
                        buy = {},
                        feed = { fed = it },
                        wear = { category, id -> worn += category to id },
                    ),
                )
            }
        }
        compose.onNodeWithTag("shop-offer-mirtilos").performScrollTo().performClick()
        compose.onNodeWithTag("shop-wear-bone-caminhada").performScrollTo().performClick()
        compose.onNodeWithTag("shop-wear-lanterna-ninho").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals("mirtilos", fed)
            assertEquals(listOf("chapeu" to null, "ninho" to "lanterna-ninho"), worn)
        }
    }

    private val screens: List<Pair<String, @Composable () -> Unit>> = listOf(
        "ninho" to { NestScreen(flui, shop, NestUi(), nestActions) },
        "ovo" to {
            NestScreen(
                flui.copy(stage = "ovo", xp = 0, name = null, displayName = "Meu-Flui"),
                shop,
                NestUi(),
                nestActions,
            )
        },
        "loja" to { ShopScreen(flui, shop, ShopUi(), shopActions) },
        "loja-bloqueada" to {
            ShopScreen(
                flui,
                shop,
                ShopUi(notice = "Compra feita. Sementes: 15.", pending = setOf("buy:cachecol-listrado")),
                shopActions,
            )
        },
    )

    private fun capture(variant: String, override: DeviceConfigurationOverride) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            DeviceConfigurationOverride(override) {
                FluengoTheme(reducedMotion = true) {
                    key(index) { screens[index].second() }
                }
            }
        }
        for (i in screens.indices) {
            compose.runOnIdle { index = i }
            compose.shot("nest-$variant-${screens[i].first}")
        }
    }

    private val light = DeviceConfigurationOverride.DarkMode(false)

    @Test
    fun claro() = capture("claro", light)

    @Test
    fun escuro() = capture("escuro", DeviceConfigurationOverride.DarkMode(true))

    @Test
    fun largura320() = capture("320dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 640.dp)))

    @Test
    fun textoGrande() = capture("texto-grande", light then DeviceConfigurationOverride.FontScale(2f))
}
