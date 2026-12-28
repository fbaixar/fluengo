// Relógio das animações de ambiente. O valor só é lido dentro de camadas (`graphicsLayer`): andar
// o tempo não recompõe, não mede e não redesenha.
package app.fluengo.ui

import androidx.compose.animation.core.withInfiniteAnimationFrameNanos
import androidx.compose.runtime.Composable
import androidx.compose.runtime.FloatState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalWindowInfo
import kotlinx.coroutines.flow.collectLatest

/**
 * Segundos de vida da tela. Para sem foco, durante a rolagem (`scrolling`), com menos movimento e,
 * pelo relógio de quadros do Android, fora da tela.
 */
@Composable
fun rememberAmbient(scrolling: () -> Boolean = { false }): FloatState {
    val time = remember { mutableFloatStateOf(0f) }
    val reduced = LocalReducedMotion.current
    val focused = LocalWindowInfo.current.isWindowFocused
    val busy by rememberUpdatedState(scrolling)
    LaunchedEffect(reduced, focused) {
        snapshotFlow { animates(reduced, focused, busy()) }.collectLatest { run ->
            if (!run) return@collectLatest
            var last = 0L
            val tick: (Long) -> Unit = { now ->
                if (last != 0L) time.floatValue += (now - last) / 1e9f
                last = now
            }
            while (true) withInfiniteAnimationFrameNanos(tick)
        }
    }
    return time
}
