package app.fluengo

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.data.ApiException
import app.fluengo.data.Course
import app.fluengo.data.GameWord
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.ReadyRounds
import app.fluengo.data.ReviewAnswerRequest
import app.fluengo.data.ReviewAnswerResponse
import app.fluengo.data.ReviewItem
import app.fluengo.data.ReviewOutbox
import app.fluengo.data.buildRounds
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.PairGameScreen
import app.fluengo.ui.PracticeAccountNeeded
import app.fluengo.ui.ReviewRun
import app.fluengo.ui.ReviewRunScreen
import app.fluengo.ui.ReviewScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Revisão do dia e jogo de pares: por toque, com leitor de tela e em cada variação de tela. */
class PracticeUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val course = Course("en", "Inglês", "pt-BR", "en-US", listOf("pre-a1"))
    private val fiveWords = listOf(
        GameWord("hello", "hello", "olá"),
        GameWord("bye", "bye", "tchau"),
        GameWord("thanks", "thanks", "obrigado"),
        GameWord("water", "water", "água"),
        GameWord("coffee", "coffee", "café"),
    )
    private val tenWords = listOf(
        GameWord("w1", "hello", "olá"),
        GameWord("w2", "bye", "tchau"),
        GameWord("w3", "thanks", "obrigado"),
        GameWord("w4", "water", "água"),
        GameWord("w5", "coffee", "café"),
        GameWord("w6", "bread", "pão"),
        GameWord("w7", "house", "casa"),
        GameWord("w8", "book", "livro"),
        GameWord("w9", "cat", "gato"),
        GameWord("w10", "dog", "cachorro"),
    )

    private fun reviewItems() = listOf(
        ReviewItem("i1", "v1", "hello", "olá", "2026-12-29"),
        ReviewItem("i2", "v2", "résumé", "currículo", "2026-12-29"),
        ReviewItem("i3", "v3", "water", "água", "2026-12-29"),
    )

    private fun press(id: Int, vararg args: Any) {
        compose.onNodeWithText(text(id, *args)).performClick()
    }

    private fun tapText(id: Int, vararg args: Any) {
        compose.onNodeWithText(text(id, *args)).performScrollTo().performClick()
    }

    private fun tapTag(tag: String) {
        compose.onNodeWithTag(tag).performScrollTo().performClick()
    }

    private fun waitFor(id: Int, vararg args: Any) {
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText(text(id, *args)).fetchSemanticsNodes().isNotEmpty()
        }
    }

    @Test
    fun revisaoInteiraAcertaAcentoErraEResume() {
        val requests = mutableListOf<ReviewAnswerRequest>()
        val listened = mutableListOf<String>()
        val targets = mapOf("i1" to "hello", "i2" to "résumé", "i3" to "water")
        val results = mapOf("i1" to "correct", "i2" to "accent", "i3" to "incorrect")
        var backCalls = 0
        var homeCalls = 0
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ReviewScreen(
                    course = course,
                    items = reviewItems(),
                    listen = { word, done ->
                        listened += word
                        done(true)
                    },
                    submit = { request ->
                        requests += request
                        ReviewAnswerResponse(
                            request.eventId,
                            results.getValue(request.itemId),
                            1,
                        )
                    },
                    back = { backCalls += 1 },
                    home = { homeCalls += 1 },
                    createEventId = { "event-${requests.size + 1}" },
                    now = { "2026-12-29T12:00:00Z" },
                )
            }
        }

        compose.onNodeWithText(text(R.string.practice_how_say, "olá")).assertIsDisplayed()
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextInput("hello")
        press(R.string.check)
        waitFor(R.string.practice_sent)
        compose.onNodeWithText(text(R.string.practice_right_title)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_right_text, "hello", "olá"))
            .performScrollTo()
            .assertIsDisplayed()
        tapText(R.string.practice_listen_word)
        assertEquals(listOf("hello"), listened)
        press(R.string.continue_)

        compose.onNodeWithText(text(R.string.practice_how_say, "currículo")).assertIsDisplayed()
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextInput("resume")
        press(R.string.check)
        waitFor(R.string.practice_sent)
        compose.onNodeWithText(text(R.string.practice_accent_title)).performScrollTo().assertIsDisplayed()
        press(R.string.continue_)

        compose.onNodeWithText(text(R.string.practice_how_say, "água")).assertIsDisplayed()
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextInput("watter")
        press(R.string.check)
        compose.onNodeWithText(text(R.string.practice_hint_title)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_try_again)).assertIsDisplayed()
        assertEquals(2, requests.size)
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextReplacement("wrong")
        press(R.string.practice_try_again)
        waitFor(R.string.practice_sent)
        compose.onNodeWithText(text(R.string.practice_wrong_title)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_wrong_text, "water", "water", "água"))
            .performScrollTo()
            .assertIsDisplayed()
        press(R.string.continue_)

        compose.onNodeWithText(text(R.string.practice_done_title)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_reviewed_many, 3)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_correct_count, 2)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_review_count, 1)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_xp_received, 3)).performScrollTo().assertIsDisplayed()
        assertEquals(3, requests.size)
        assertEquals(listOf("event-1", "event-2", "event-3"), requests.map { it.eventId })
        assertTrue(requests.all { it.occurredAt == "2026-12-29T12:00:00Z" })
        tapText(R.string.back_to_trail)
        assertEquals(1, homeCalls)
        assertEquals(0, backCalls)
    }

    @Test
    fun reenvioUsaOMesmoEventId() {
        val requests = mutableListOf<ReviewAnswerRequest>()
        var calls = 0
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ReviewScreen(
                    course = course,
                    items = listOf(reviewItems().first()),
                    listen = { _, done -> done(true) },
                    submit = { request ->
                        requests += request
                        calls += 1
                        if (calls == 1) throw ApiException(ApiException.Kind.OFFLINE)
                        ReviewAnswerResponse(request.eventId, "correct", 1)
                    },
                    back = {},
                    home = {},
                    createEventId = { "fixed-event" },
                    now = { "2026-12-29T12:00:00Z" },
                )
            }
        }
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextInput("hello")
        press(R.string.check)
        waitFor(R.string.practice_send_offline)
        assertEquals(1, requests.size)
        assertEquals("fixed-event", requests.single().eventId)
        tapText(R.string.practice_try_again)
        waitFor(R.string.practice_sent)
        assertEquals(2, requests.size)
        assertEquals(requests[0], requests[1])
        compose.onNodeWithText(text(R.string.practice_sent)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun revisaoVoltaDeOndeEstavaEContaARecusada() {
        var shown by mutableStateOf(true)
        lateinit var run: ReviewRun
        compose.setContent {
            val scope = rememberCoroutineScope()
            run = remember {
                ReviewRun(
                    items = reviewItems().take(2),
                    submit = { throw ApiException(ApiException.Kind.SERVER, "NOT_FOUND") },
                    scope = scope,
                )
            }
            FluengoTheme(reducedMotion = true) {
                if (shown) ReviewRunScreen(course, run, { _, done -> done(true) }, {}, {})
            }
        }
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextInput("hello")
        press(R.string.check)
        waitFor(R.string.practice_refused_now)
        press(R.string.continue_)
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextInput("resu")

        compose.runOnIdle { shown = false }
        compose.waitForIdle()
        compose.runOnIdle { shown = true }

        compose.onNodeWithText(text(R.string.practice_how_say, "currículo")).assertIsDisplayed()
        compose.onNodeWithTag("practice-answer").performScrollTo().performTextReplacement("resume")
        press(R.string.check)
        waitFor(R.string.practice_refused_now)
        press(R.string.continue_)
        compose.onNodeWithText(text(R.string.practice_correct_count, 2)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_refused_many, 2)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun jogoContinuaDeOndeEstavaDepoisDeGirar() {
        val restore = StateRestorationTester(compose)
        restore.setContent {
            FluengoTheme(reducedMotion = true) {
                PairGameScreen(course, fiveWords, null, null, {})
            }
        }
        tapTag("game-target-hello")
        tapTag("game-translation-hello")
        restore.emulateSavedInstanceStateRestore()
        compose.onNodeWithTag("game-target-hello").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("game-target-bye").performScrollTo().assertIsEnabled()
    }

    @Test
    fun filaVaziaMostraOQueAindaNaoSubiu() {
        val outbox = ReviewOutbox(MemoryKeyValue(), "u1")
        outbox.put(ReviewAnswerRequest("e1", "i9", "hello", "2026-12-29T12:00:00Z"))
        compose.setContent {
            val scope = rememberCoroutineScope()
            val run = remember {
                ReviewRun(emptyList(), { throw ApiException(ApiException.Kind.OFFLINE) }, scope, outbox)
            }
            FluengoTheme(reducedMotion = true) {
                ReviewRunScreen(course, run, { _, done -> done(true) }, {}, {})
            }
        }
        waitFor(R.string.practice_retry_send)
        compose.onNodeWithText(text(R.string.practice_pending_one)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun contaNecessariaExplicaELevaParaConta() {
        var accounts = 0
        var backs = 0
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                PracticeAccountNeeded(back = { backs += 1 }, onAccount = { accounts += 1 })
            }
        }
        compose.onNodeWithText(text(R.string.practice_review_account_title)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_review_account_text)).assertIsDisplayed()
        tapText(R.string.practice_account_action)
        assertEquals(1, accounts)
        tapText(R.string.back)
        assertEquals(1, backs)
    }

    @Test
    fun jogoLigaParesPorToqueComecaErraECompleta() {
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                PairGameScreen(
                    course = course,
                    words = fiveWords,
                    suggestedLesson = null,
                    onOpenLesson = null,
                    back = {},
                    seed = 7,
                )
            }
        }
        compose.onNodeWithText(text(R.string.practice_game_title)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_round_of, 1, 1)).assertIsDisplayed()

        tapTag("game-target-hello")
        tapTag("game-translation-bye")
        compose.onNodeWithText(text(R.string.practice_pair_wrong)).performScrollTo().assertIsDisplayed()
        compose.onNodeWithTag("game-target-hello").assertIsEnabled()

        tapTag("game-target-hello")
        tapTag("game-translation-hello")
        compose.onNodeWithText(text(R.string.practice_pair_right, "hello", "olá"))
            .performScrollTo()
            .assertIsDisplayed()
        compose.onNodeWithTag("game-target-hello").assertIsNotEnabled()
        compose.onNodeWithTag("game-translation-hello").assertIsNotEnabled()

        for ((index, id) in listOf("hello", "bye", "thanks", "water", "coffee").withIndex()) {
            if (index > 0) {
                tapTag("game-target-$id")
                tapTag("game-translation-$id")
            }
            val description = text(R.string.matched, index + 1)
            assertTrue(description.contains((index + 1).toString()))
            for (side in listOf("target", "translation")) {
                compose.onNodeWithTag("game-$side-$id")
                    .assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, description))
            }
        }
        compose.onNodeWithText(text(R.string.practice_game_complete)).performScrollTo().assertIsDisplayed()
        press(R.string.practice_play_again)
        compose.onNodeWithText(text(R.string.practice_game_title)).performScrollTo().assertIsDisplayed()
        assertTrue(compose.onAllNodesWithText(text(R.string.practice_game_complete)).fetchSemanticsNodes().isEmpty())
    }

    @Test
    fun jogoPassaPelaSegundaRodadaEDepoisReinicia() {
        val rounds = (buildRounds(tenWords, 11, course.locale) as ReadyRounds).rounds
        assertEquals(2, rounds.size)
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                PairGameScreen(
                    course = course,
                    words = tenWords,
                    suggestedLesson = null,
                    onOpenLesson = null,
                    back = {},
                    seed = 11,
                )
            }
        }
        compose.onNodeWithText(text(R.string.practice_round_of, 1, 2)).assertIsDisplayed()
        for (id in rounds[0].pairs.map { it.id }) {
            tapTag("game-target-$id")
            tapTag("game-translation-$id")
        }
        compose.onNodeWithText(text(R.string.practice_round_complete)).performScrollTo().assertIsDisplayed()
        press(R.string.practice_next_round)
        compose.onNodeWithText(text(R.string.practice_round_of, 2, 2)).performScrollTo().assertIsDisplayed()
        for (id in rounds[1].pairs.map { it.id }) {
            tapTag("game-target-$id")
            tapTag("game-translation-$id")
        }
        compose.onNodeWithText(text(R.string.practice_game_complete)).performScrollTo().assertIsDisplayed()
        press(R.string.practice_play_again)
        compose.onNodeWithText(text(R.string.practice_round_of, 1, 2)).performScrollTo().assertIsDisplayed()
    }

    @Test
    fun jogoExplicaQuandoFaltamPalavrasESugereLicao() {
        var opened = 0
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                PairGameScreen(
                    course = course,
                    words = fiveWords.take(3),
                    suggestedLesson = "Oi e tchau",
                    onOpenLesson = { opened += 1 },
                    back = {},
                )
            }
        }
        compose.onNodeWithText(text(R.string.practice_too_few_title)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_too_few_many, 3, 5))
            .performScrollTo()
            .assertIsDisplayed()
        compose.onNodeWithText(text(R.string.practice_suggested_lesson, "Oi e tchau"))
            .performScrollTo()
            .assertIsDisplayed()
        tapText(R.string.practice_go_lesson)
        assertEquals(1, opened)
    }

    private val screens: List<Pair<String, @Composable () -> Unit>> = listOf(
        "conta" to { PracticeAccountNeeded(back = {}, onAccount = {}) },
        "revisao" to {
            ReviewScreen(
                course = course,
                items = listOf(reviewItems().first()),
                listen = { _, done -> done(true) },
                submit = { ReviewAnswerResponse(it.eventId, "correct", 1) },
                back = {},
                home = {},
            )
        },
        "vazia" to {
            ReviewScreen(
                course = course,
                items = emptyList(),
                listen = { _, done -> done(true) },
                submit = { ReviewAnswerResponse(it.eventId, "correct", 1) },
                back = {},
                home = {},
            )
        },
        "jogo" to {
            PairGameScreen(
                course = course,
                words = fiveWords,
                suggestedLesson = null,
                onOpenLesson = null,
                back = {},
                seed = 7,
            )
        },
        "poucas" to {
            PairGameScreen(
                course = course,
                words = fiveWords.take(3),
                suggestedLesson = "Oi e tchau",
                onOpenLesson = {},
                back = {},
                seed = 7,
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
            compose.shot("$variant-${screens[i].first}")
        }
    }

    private val light = DeviceConfigurationOverride.DarkMode(false)

    @Test
    fun claro() = capture("praticar-claro", light)

    @Test
    fun escuro() = capture("praticar-escuro", DeviceConfigurationOverride.DarkMode(true))

    @Test
    fun largura320() = capture("praticar-320dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 640.dp)))

    @Test
    fun textoGrande() = capture("praticar-texto-grande", light then DeviceConfigurationOverride.FontScale(2f))
}
