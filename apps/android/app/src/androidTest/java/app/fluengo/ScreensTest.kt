package app.fluengo

import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.then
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
import org.junit.Rule
import org.junit.Test

/** Cada tela em claro, escuro, 360 dp de largura e texto grande, com captura. */
class ScreensTest {
    @get:Rule
    val compose = createComposeRule()

    private val detail = Fixtures.course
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
        "trilha" to { TrailScreen(detail, CourseProgress(20, "filhote", emptySet(), null), {}, {}, {}) },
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
