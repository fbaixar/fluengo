package app.fluengo.benchmark

import android.os.SystemClock
import androidx.benchmark.macro.CompilationMode
import androidx.benchmark.macro.FrameTimingMetric
import androidx.benchmark.macro.MacrobenchmarkScope
import androidx.benchmark.macro.StartupMode
import androidx.benchmark.macro.StartupTimingMetric
import androidx.benchmark.macro.junit4.BaselineProfileRule
import androidx.benchmark.macro.junit4.MacrobenchmarkRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.uiautomator.By
import androidx.test.uiautomator.Direction
import androidx.test.uiautomator.StaleObjectException
import androidx.test.uiautomator.Until
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

private const val APP = "app.fluengo"
private const val TIMEOUT = 20_000L

/** Da primeira abertura até a trilha, do jeito que uma pessoa faz. */
private fun MacrobenchmarkScope.openTrail() {
    pressHome()
    startActivityAndWait()
    // A primeira abertura passa por idioma e curso; depois cai direto na trilha. Cada toque refaz a
    // tela, então procura de novo até chegar.
    val end = SystemClock.uptimeMillis() + TIMEOUT * 3
    while (SystemClock.uptimeMillis() < end) {
        if (device.wait(Until.hasObject(By.text("Trilha")), 1_000)) return
        for (choice in listOf("Falo português 🇧🇷", "Inglês")) {
            try {
                device.findObject(By.text(choice))?.click()
            } catch (e: StaleObjectException) {
                // A tela trocou entre achar e tocar.
            }
        }
    }
    val seen = device.findObjects(By.pkg(APP)).mapNotNull { it.text ?: it.contentDescription }
    error("A trilha não abriu. Na tela: $seen")
}

private fun MacrobenchmarkScope.scrollTrail() {
    val width = device.displayWidth
    val height = device.displayHeight
    repeat(3) {
        device.swipe(width / 2, height * 3 / 4, width / 2, height / 4, 20)
        device.waitForIdle()
    }
    device.findObject(By.scrollable(true))?.fling(Direction.UP)
    device.waitForIdle()
}

@RunWith(AndroidJUnit4::class)
class StartupBenchmark {
    @get:Rule
    val rule = MacrobenchmarkRule()

    private fun cold(mode: CompilationMode) = rule.measureRepeated(
        packageName = APP,
        metrics = listOf(StartupTimingMetric()),
        compilationMode = mode,
        startupMode = StartupMode.COLD,
        iterations = 5,
    ) {
        pressHome()
        startActivityAndWait()
    }

    @Test
    fun aberturaSemPerfil() = cold(CompilationMode.None())

    @Test
    fun aberturaComPerfil() = cold(CompilationMode.Partial())
}

@RunWith(AndroidJUnit4::class)
class ScrollBenchmark {
    @get:Rule
    val rule = MacrobenchmarkRule()

    @Test
    fun rolagemDaTrilha() = rule.measureRepeated(
        packageName = APP,
        metrics = listOf(FrameTimingMetric()),
        compilationMode = CompilationMode.Partial(),
        iterations = 3,
        setupBlock = { openTrail() },
    ) {
        scrollTrail()
    }
}

/**
 * Percorre o caminho principal. Atenção: o perfil gerado sobre a versão com R8 sai com nomes
 * ofuscados; para levá-lo a `app/src/main/baseline-prof.txt`, gere com o R8 desligado.
 */
@RunWith(AndroidJUnit4::class)
class BaselineProfileGenerator {
    @get:Rule
    val rule = BaselineProfileRule()

    @Test
    fun perfil() = rule.collect(packageName = APP, includeInStartupProfile = true) {
        openTrail()
        scrollTrail()
        device.findObject(By.descContains("Lição 1,"))?.click()
        device.wait(Until.hasObject(By.desc("Sair e retomar depois")), TIMEOUT)
    }
}
