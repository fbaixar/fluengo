package app.fluengo.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

internal fun countedXp(total: Int, fraction: Float): Int {
    val left = 1.0 - fraction.coerceIn(0f, 1f)
    return (total * (1 - left * left)).toInt()
}

@Composable
internal fun AnswerMark(right: Boolean, ink: Color, diameter: Dp = 24.dp) {
    val reduced = LocalReducedMotion.current
    val trace = remember(right, reduced) { Animatable(if (reduced) 1f else 0f) }
    LaunchedEffect(trace) {
        if (!reduced) trace.animateTo(1f, tween(460))
    }
    Canvas(Modifier.size(diameter)) {
        val d = size.minDimension
        val t = trace.value
        fun stroke(a: Offset, b: Offset, part: Float) {
            if (part > 0f) drawLine(ink, a, a + (b - a) * part.coerceAtMost(1f), d * .11f, StrokeCap.Round)
        }
        if (right) {
            val bend = Offset(d * .38f, d * .76f)
            stroke(Offset(d * .13f, d * .50f), bend, t * 3)
            stroke(bend, Offset(d * .88f, d * .22f), (t * 3 - 1) / 2)
        } else {
            stroke(Offset(d * .2f, d * .2f), Offset(d * .8f, d * .8f), t * 2)
            stroke(Offset(d * .8f, d * .2f), Offset(d * .2f, d * .8f), t * 2 - 1)
        }
    }
}

@Composable
internal fun CompletionBadge(playing: Boolean, elapsedMs: () -> Float) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        for (i in -1..1) {
            if (i == 0) {
                Box(Modifier.size(48.dp).background(Brand.mint, CircleShape), contentAlignment = Alignment.Center) {
                    if (playing) AnswerMark(true, Brand.navy, 32.dp)
                    else Icon(Glyph.check, null, Modifier.size(32.dp), tint = Brand.navy)
                }
            } else {
                Icon(
                    Glyph.star, null,
                    Modifier.size(40.dp).graphicsLayer {
                        val t = if (playing) ((elapsedMs() - 210) / 650).coerceIn(0f, 1f) else 1f
                        val scale = t + 2.4f * t * (1 - t)
                        scaleX = scale
                        scaleY = scale
                        rotationZ = i * 45 * (1 - t)
                        translationY = 12.dp.toPx() * (1 - t)
                    },
                    tint = Brand.gold,
                )
            }
        }
    }
}

@Composable
internal fun PlacementMeter(number: Int, maximum: Int) {
    // O título já informa o passo real e que o teste pode terminar antes do limite.
    val target = number.toFloat() / maximum
    val fill = if (LocalReducedMotion.current) null else animateFloatAsState(target, tween(500), label = "etapa")
    val colors = MaterialTheme.colorScheme
    Canvas(Modifier.fillMaxWidth().height(10.dp)) {
        val step = size.width / maximum
        val width = step * .9f
        val radius = CornerRadius(3.dp.toPx())
        val reached = (fill?.value ?: target) * maximum
        repeat(maximum) { index ->
            val start = Offset(index * step, 0f)
            drawRoundRect(colors.surfaceVariant, start, Size(width, size.height), radius)
            val part = (reached - index).coerceIn(0f, 1f)
            if (part > 0f) drawRoundRect(colors.primary, start, Size(width * part, size.height), radius)
        }
    }
}

@Composable
internal fun UnitMarker(completed: Boolean, current: Boolean) {
    val pop = current && !LocalReducedMotion.current
    val phase = remember(pop) { Animatable(if (pop) 0f else 1f) }
    LaunchedEffect(phase) {
        if (pop) phase.animateTo(1f, tween(500, easing = LinearEasing))
    }
    val colors = MaterialTheme.colorScheme
    val color = when {
        current -> Brand.gold
        completed -> Brand.blue
        else -> colors.surfaceVariant
    }
    Box(
        Modifier.clearAndSetSemantics {}.graphicsLayer {
            val t = phase.value
            val lift = 4 * t * (1 - t)
            translationY = -8.dp.toPx() * lift
            scaleX = 1 + .12f * lift
            scaleY = scaleX
        }.size(44.dp).background(color, CircleShape),
        contentAlignment = Alignment.Center,
    ) {
        when {
            current -> Icon(Glyph.star, null, tint = Brand.navy)
            completed -> Icon(Glyph.check, null, tint = Color.White)
            else -> Icon(Glyph.book, null, tint = colors.onSurfaceVariant)
        }
    }
}
