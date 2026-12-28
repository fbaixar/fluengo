package app.fluengo

import android.view.ViewConfiguration
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.then
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.swipe
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.test.assertIsDisplayed
import androidx.test.platform.app.InstrumentationRegistry
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.data.CourseProgress
import app.fluengo.data.LessonState
import app.fluengo.domain.Feedback
import app.fluengo.domain.Step
import app.fluengo.ui.AccountActions
import app.fluengo.ui.AccountScreen
import app.fluengo.ui.AccountUi
import app.fluengo.ui.CoursesScreen
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.LanguageScreen
import app.fluengo.ui.LessonActions
import app.fluengo.ui.LessonScreen
import app.fluengo.ui.Outcome
import app.fluengo.ui.Problem
import app.fluengo.ui.SpeechUi
import app.fluengo.ui.TrailScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Cada tela em claro, escuro, 360 dp de largura e texto grande, com captura. */
class ScreensTest {
    @get:Rule
    val compose = createComposeRule()

    private val detail = Fixtures.course
    private val journey = detail.copy(units = listOf(
        "Boas-vindas" to listOf("Cumprimentos", "Meu nome", "Até logo"),
        "Em casa" to listOf("A sala", "Minha família", "Nossa cozinha"),
        "Na cidade" to listOf("Onde fica?", "Na praça", "A estação"),
    ).mapIndexed { i, (title, lessons) ->
        val unit = detail.units.first()
        val id = "en-pre-a1-u0${i + 1}"
        unit.copy(id = id, order = i + 1, title = title, lessons = lessons.mapIndexed { j, name ->
            unit.lessons.first().copy(id = "$id-l0${j + 1}", order = j + 1, title = name)
        })
    })
    private val progress = CourseProgress(20, "filhote", setOf(journey.units.first().lessons.first().id), null)
    private val lesson = Fixtures.lesson.lesson
    private val course = detail.course

    private val actions = LessonActions({}, {}, {}, {}, {}, {}, {}, { _, done -> done(true) }, {})

    private fun state(
        index: Int?,
        feedback: Feedback? = null,
        xp: Int? = null,
    ): LessonState {
        val step: Step? = index?.let { lesson.steps[it] }
        return LessonState(
            step = step,
            feedback = if (step != null && feedback != null) step to feedback else null,
            done = index ?: lesson.steps.size,
            total = lesson.steps.size,
            reviewing = false,
            finished = index == null,
            xp = xp,
            heard = null,
            screen = index ?: lesson.steps.size,
        )
    }

    @Composable
    private fun Lesson(state: LessonState) {
        LessonScreen(course, lesson.title, lesson.goal, state, SpeechUi(), Outcome(false, false), actions)
    }

    private val screens: List<Pair<String, @Composable () -> Unit>> = listOf(
        "idioma" to { LanguageScreen {} },
        "cursos" to { CoursesScreen(listOf(course), {}, {}) },
        "trilha" to { TrailScreen(journey, progress, {}, {}, {}) },
        "trilha-curta" to { TrailScreen(detail, CourseProgress(20, "filhote", emptySet(), null), {}, {}, {}) },
        "licao-ensino" to { Lesson(state(0)) },
        "licao-conversa" to { Lesson(state(2)) },
        "licao-escolha" to { Lesson(state(3)) },
        "licao-ordem" to { Lesson(state(5)) },
        "licao-escrita" to { Lesson(state(6)) },
        "licao-pares" to { Lesson(state(7)) },
        "licao-fala" to { Lesson(state(8)) },
        "licao-pista" to { Lesson(state(3, Feedback.HINT)) },
        "resultado" to { Lesson(state(null, xp = 20)) },
        "conta" to { AccountScreen(AccountUi(), AccountActions({}, { _, _ -> }, {}, { _, _, _ -> }, {}, {})) },
        "sem-internet" to {
            Problem(text(R.string.offline_title), text(R.string.offline_text), {})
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

    @Test
    fun arrastaEConfirmaPorToque() {
        var index by mutableIntStateOf(5)
        compose.setContent { FluengoTheme(reducedMotion = true) { Lesson(state(index)) } }
        fun drag(from: String, to: String) {
            val start = compose.onNodeWithText(from).fetchSemanticsNode().boundsInRoot.center
            val end = compose.onNodeWithTag(to).fetchSemanticsNode().boundsInRoot.center
            compose.onNodeWithText(from).performTouchInput {
                down(center)
                advanceEventTime(ViewConfiguration.getLongPressTimeout().toLong() + 100)
                moveTo(center + (end - start))
                up()
            }
        }
        drag("I", "sentence")
        compose.onNodeWithTag("built-2").assertIsDisplayed().performClick()
        compose.onNodeWithTag("bank-2").assertIsDisplayed()
        compose.runOnIdle { index = 7 }
        drag("hello", "pair-pt-0")
        compose.onNodeWithTag("linked-0").assertIsDisplayed()
    }

    @Test
    fun soltaOndeODedoEsta() {
        compose.setContent { FluengoTheme(reducedMotion = true) { Lesson(state(7)) } }
        val from = compose.onNodeWithTag("pair-0").fetchSemanticsNode().boundsInRoot
        // A tradução certa é a última da coluna, com outra logo acima.
        val to = compose.onNodeWithTag("pair-pt-0").fetchSemanticsNode().boundsInRoot
        compose.onNodeWithTag("pair-0").performTouchInput {
            val start = Offset(centerX, height - 4.dp.toPx())
            down(start)
            advanceEventTime(ViewConfiguration.getLongPressTimeout().toLong() + 100)
            moveTo(start + Offset(to.center.x - from.center.x, to.top + 4.dp.toPx() - (from.top + start.y)))
            up()
        }
        compose.onNodeWithTag("linked-0").assertIsDisplayed()
    }

    @Test
    fun rolaAPaginaAPartirDeUmaPeca() {
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(360.dp, 320.dp))) {
                FluengoTheme(reducedMotion = true) { Lesson(state(7)) }
            }
        }
        val piece = compose.onNodeWithTag("pair-pt-0").performScrollTo()
        val other = compose.onNodeWithTag("pair-0")
        val before = other.fetchSemanticsNode().positionInRoot.y
        piece.performTouchInput { swipe(center, center.copy(y = center.y + height), 200) }
        assertTrue(other.fetchSemanticsNode().positionInRoot.y > before)
    }

    @Test
    fun passeio() {
        if (InstrumentationRegistry.getArguments().getString("fluengoVideo") != "true") return
        val shell = InstrumentationRegistry.getInstrumentation().uiAutomation
        var index by mutableIntStateOf(-1)
        // Em alguns AVDs o launcher demora a iniciar. Só responde ao aviso do
        // próprio launcher, nunca a um erro do aplicativo em teste.
        fun waitForWindow() {
            compose.waitUntil(20_000) {
                val root = shell.rootInActiveWindow ?: return@waitUntil false
                if (root.findAccessibilityNodeInfosByText("Pixel Launcher").isNotEmpty()) {
                    root.findAccessibilityNodeInfosByText("Wait").firstOrNull { it.isClickable }
                        ?.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK)
                    false
                } else root.packageName == InstrumentationRegistry.getInstrumentation().targetContext.packageName
            }
        }
        compose.mainClock.autoAdvance = false
        compose.setContent {
            FluengoTheme(reducedMotion = false) {
                if (index < 0) TrailScreen(journey, progress, { index = 5 }, {}, {})
                else Lesson(state(index.takeIf { it < 9 }, xp = 20))
            }
        }
        compose.mainClock.advanceTimeBy(96)
        waitForWindow()
        // Amostra a janela do app no AVD, sem incluir janelas do sistema. Cada
        // quadro representa quatro pulsos do relógio Compose (64 ms).
        var frame = 0
        fun pause(ms: Int) {
            repeat((ms + 32) / 64) {
                waitForWindow()
                compose.mainClock.advanceTimeBy(64)
                compose.shot("filme-" + (frame++).toString().padStart(4, '0'))
            }
        }
        try {
            pause(1800)
            compose.onNodeWithTag("flui-trail").performClick()
            pause(1000)
            compose.onNodeWithTag("trail").performTouchInput { swipeUp(durationMillis = 800) }
            pause(900)
            compose.shot("percurso")
            compose.runOnIdle { index = 5 }
            pause(1100)
            for (word in listOf("I", "am", "Ana")) {
                compose.onNodeWithText(word).performClick()
                pause(550)
            }
            compose.runOnIdle { index = 7 }
            pause(900)
            for (word in listOf("hello", "olá")) {
                compose.onNodeWithText(word).performClick()
                pause(600)
            }
            compose.runOnIdle { index = 9 }
            pause(2600)
            waitForWindow()
            compose.onNodeWithText(text(R.string.done_title)).assertIsDisplayed()
        } finally {
            compose.mainClock.autoAdvance = true
        }
    }

    private val light = DeviceConfigurationOverride.DarkMode(false)

    @Test
    fun textoSemCorPropriaSegueOTema() {
        var content = Color.Unspecified
        var expected = Color.Unspecified
        compose.setContent {
            DeviceConfigurationOverride(DeviceConfigurationOverride.DarkMode(true)) {
                FluengoTheme(reducedMotion = true) {
                    content = LocalContentColor.current
                    expected = MaterialTheme.colorScheme.onBackground
                }
            }
        }
        compose.runOnIdle { assertEquals(expected, content) }
    }

    @Test
    fun claro() = capture("claro", light)

    @Test
    fun escuro() = capture("escuro", DeviceConfigurationOverride.DarkMode(true))

    @Test
    fun largura360() = capture("360dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(360.dp, 640.dp)))

    @Test
    fun textoGrande() = capture("texto-grande", light then DeviceConfigurationOverride.FontScale(2f))
}
