package app.fluengo.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.VectorConverter
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.detectDragGesturesAfterLongPress
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.zIndex
import kotlinx.coroutines.launch

/** A caixa guarda o lugar de origem. A peça só segue o dedo após pressão prolongada.
 * Antes disso, o gesto pode rolar a página e o toque vai para o botão nativo. */
@Composable
fun Piece(
    id: Int,
    places: MutableMap<Int, Rect>,
    enabled: Boolean = true,
    drop: (Offset) -> Unit,
    content: @Composable () -> Unit,
) {
    var drag by remember(id) { mutableStateOf(Offset.Zero) }
    val dragging by remember(id) { derivedStateOf { drag != Offset.Zero } }
    val move = remember(id) { Animatable(Offset.Zero, Offset.VectorConverter) }
    val scope = rememberCoroutineScope()
    val onDrop by rememberUpdatedState(drop)
    val still = LocalReducedMotion.current
    val first = remember(id) { booleanArrayOf(true) }
    // Origem da caixa (sem corte da rolagem) e posição do dedo dentro dela: a peça cai onde o
    // dedo solta, não onde ficou o centro dela.
    val origin = remember(id) { arrayOf(Offset.Zero) }
    val finger = remember(id) { arrayOf(Offset.Zero) }
    Box(
        Modifier.zIndex(if (dragging) 2f else 0f)
            .onGloballyPositioned {
                val now = it.boundsInRoot()
                origin[0] = it.positionInRoot()
                val old = places.put(id, now)
                if (first[0] && old != null && !still && old.center != now.center) {
                    scope.launch {
                        move.snapTo(old.center - now.center)
                        move.animateTo(Offset.Zero, tween(260))
                    }
                }
                first[0] = false
            }
            .pointerInput(id, enabled) {
                if (!enabled) return@pointerInput
                detectDragGesturesAfterLongPress(
                    onDragStart = { finger[0] = it },
                    onDragCancel = { drag = Offset.Zero },
                    onDragEnd = {
                        onDrop(origin[0] + finger[0])
                        drag = Offset.Zero
                    },
                ) { change, amount ->
                    change.consume()
                    drag += amount
                    finger[0] = change.position
                }
            },
    ) {
        Box(Modifier.graphicsLayer {
            val shift = drag + if (still) Offset.Zero else move.value
            translationX = shift.x
            translationY = shift.y
            scaleX = if (still || drag == Offset.Zero) 1f else 1.08f
            scaleY = scaleX
        }) { content() }
    }
}
