package app.fluengo

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertDoesNotExist
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.data.Course
import app.fluengo.data.CourseDetail
import app.fluengo.data.CourseUnit
import app.fluengo.data.LessonSummary
import app.fluengo.data.PlacementOption
import app.fluengo.data.PlacementQuestion
import app.fluengo.data.Story
import app.fluengo.data.StoryCharacter
import app.fluengo.data.StoryGlossary
import app.fluengo.data.StoryLine
import app.fluengo.data.StoryOption
import app.fluengo.data.StoryQuestion
import app.fluengo.data.StoryScene
import app.fluengo.data.StoryState
import app.fluengo.data.StorySummary
import app.fluengo.data.StoryTitle
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.PlacementActions
import app.fluengo.ui.PlacementScreen
import app.fluengo.ui.PlacementUi
import app.fluengo.ui.PlacementView
import app.fluengo.ui.StoryActions
import app.fluengo.ui.StoryDelivery
import app.fluengo.ui.StoryScreen
import app.fluengo.ui.StoryUi
import app.fluengo.ui.StoriesScreen
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

/** Histórias e teste de nível em claro, escuro, 320 dp e texto grande, e por toque. */
class StoriesPlacementUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val course = Course("en", "Inglês", "pt-BR", "en-US", listOf("pre-a1", "a1"))
    private val lesson = LessonSummary("en-a1-u01-l01", 1, "Um café", "Pedir um café", 5, "ai-reviewed")
    private val detail = CourseDetail(
        course,
        listOf(CourseUnit("en-a1-u01", "en", "a1", 1, "No dia a dia", "Falar do dia a dia", listOf(lesson))),
    )
    private val summary = StorySummary(
        "en-story-one",
        "a1",
        "en-a1-u01",
        StoryTitle("Just a coffee", "Só um café"),
        "Ana entra numa cafeteria.",
        5,
        "ai-reviewed",
    )
    private val question = StoryQuestion(
        "s01",
        "choose",
        "O que ela pede?",
        listOf(StoryOption("a", "Um café"), StoryOption("b", "Uma conta")),
        "a",
        "Veja o pedido.",
        "Ela pede um café.",
    )
    private val story = Story(
        "en-story-one",
        "en",
        "a1",
        "en-a1-u01",
        StoryTitle("Just a coffee", "Só um café"),
        "Ana entra numa cafeteria.",
        5,
        "ai-reviewed",
        listOf(StoryCharacter("ana", "Ana", "Cliente")),
        listOf(StoryGlossary("coffee", "café")),
        listOf(
            StoryScene(
                "c01",
                listOf(
                    StoryLine("narration", "Morning.", "Manhã."),
                    StoryLine("ana", "A coffee, please.", "Um café, por favor.", "a coffee please"),
                ),
                question,
            ),
            StoryScene("c02", listOf(StoryLine("ana", "Thank you!", "Obrigada!")), null),
        ),
    )
    private val placementQuestion = PlacementQuestion(
        "en-p001",
        "O que você diz?",
        listOf(PlacementOption("a", "Good morning!"), PlacementOption("b", "Good night!")),
    )
    private val storyActions = StoryActions({}, {}, {}, {}, { _, _ -> }, {})
    private val placementActions = PlacementActions({}, {}, {}, {}, {}, {}, {})

    private val screens: List<Pair<String, @Composable () -> Unit>> = listOf(
        "historias-lista" to {
            StoriesScreen(course, listOf(summary), mapOf(summary.id to StoryState.READING), {}, {})
        },
        "historias-vazia" to { StoriesScreen(course, emptyList(), emptyMap(), {}, {}) },
        "historia-cena" to { StoryScreen(story, "en-US", StoryUi(scene = 0), true, storyActions) },
        "historia-cena-2" to { StoryScreen(story, "en-US", StoryUi(scene = 1), true, storyActions) },
        "historia-fim" to {
            StoryScreen(story, "en-US", StoryUi(delivery = StoryDelivery.SAVED, xp = 10), true, storyActions)
        },
        "historia-fim-visitante" to {
            StoryScreen(story, "en-US", StoryUi(delivery = StoryDelivery.SAVED), false, storyActions)
        },
        "historia-falha" to {
            StoryScreen(story, "en-US", StoryUi(delivery = StoryDelivery.FAILED), true, storyActions)
        },
        "teste-intro" to { PlacementScreen(detail, PlacementUi(), placementActions) },
        "teste-pergunta" to {
            PlacementScreen(
                detail,
                PlacementUi(view = PlacementView.Question("a1", 1, placementQuestion)),
                placementActions,
            )
        },
        "teste-resultado" to {
            PlacementScreen(
                detail,
                PlacementUi(view = PlacementView.Result("a1", "en-a1-u01-l01")),
                placementActions,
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
    fun claro() = capture("historias-claro", light)

    @Test
    fun escuro() = capture("historias-escuro", DeviceConfigurationOverride.DarkMode(true))

    @Test
    fun largura320() =
        capture("historias-320dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 640.dp)))

    @Test
    fun textoGrande() = capture("historias-texto-grande", light then DeviceConfigurationOverride.FontScale(2f))

    @Test
    fun abreTraducaoDaFrase() {
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                StoryScreen(story, "en-US", StoryUi(), true, storyActions)
            }
        }
        compose.onNodeWithText("Manhã.").assertDoesNotExist()
        compose.onNodeWithTag("story-line-0").performScrollTo().performClick()
        compose.onNodeWithText("Manhã.").assertIsDisplayed()
    }

    @Test
    fun respondePerguntaDaHistoria() {
        var next = 0
        val actions = StoryActions({}, { next++ }, {}, {}, { _, _ -> }, {})
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                StoryScreen(story, "en-US", StoryUi(), true, actions)
            }
        }
        compose.onNodeWithTag("story-option-a").performScrollTo().performClick()
        compose.onNodeWithText(text(R.string.check)).performClick()
        compose.onNodeWithText(text(R.string.stories_verdict_right)).assertIsDisplayed()
        compose.onNodeWithText(text(R.string.continue_)).performClick()
        compose.runOnIdle { assertEquals(1, next) }
    }

    @Test
    fun testeDeNivelEscolheNaoSeiEVaiParaALicao() {
        val ui = mutableStateOf(PlacementUi(view = PlacementView.Question("a1", 1, placementQuestion)))
        var chosen: String? = null
        var dontKnow = 0
        var picked: String? = null
        val actions = PlacementActions(
            start = {},
            choose = { chosen = it },
            confirm = {},
            dontKnow = { dontKnow++ },
            retry = {},
            skip = {},
            chooseLesson = { picked = it },
        )
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                PlacementScreen(detail, ui.value, actions)
            }
        }
        compose.onNodeWithTag("placement-option-a").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("a", chosen) }
        compose.onNodeWithTag("placement-dont-know").performScrollTo().performClick()
        compose.runOnIdle { assertEquals(1, dontKnow) }
        compose.runOnIdle {
            ui.value = PlacementUi(view = PlacementView.Result("a1", "en-a1-u01-l01"))
        }
        compose.onNodeWithText(text(R.string.placement_start_here)).performScrollTo().performClick()
        compose.runOnIdle { assertEquals("en-a1-u01-l01", picked) }
    }
}
