// A floresta desenhada em vetor. Tudo aqui é desenhado uma vez numa camada guardada; o que se
// move muda só as propriedades da camada, sem redesenhar nem criar objetos a cada quadro.
package app.fluengo.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.GraphicsLayerScope
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer

/** Cores do cenário: dia no tema claro, noite no escuro. */
class Palette(val night: Boolean) {
    val skyTop = if (night) Color(0xFF050F2B) else Color(0xFF7CCBFF)
    val skyLow = if (night) Color(0xFF1C3B70) else Color(0xFFE4F8FF)
    val cloud = if (night) Color(0x333D64A8) else Color(0xEEFFFFFF)
    val peak = if (night) Color(0xFF16325F) else Color(0xFF8DBBE0)
    val snow = if (night) Color(0xFF6F8FC4) else Color(0xFFFFFFFF)
    val hill = if (night) Color(0xFF123F52) else Color(0xFF5FB7A0)
    val wood = if (night) Color(0xFF4B3326) else Color(0xFF8A5232)
    val path = if (night) Color(0xFF8B7A63) else Color(0xFFFFDA97)
    val pathEdge = if (night) Color(0xFF51432F) else Color(0xFFB77B48)
    val water = if (night) Color(0xFF1F5E8C) else Color(0xFF38BDE0)
    val shine = if (night) Color(0x667FB7E8) else Color(0xCCFFFFFF)
    val shadow = if (night) Color(0x66000000) else Color(0x33073B55)

    fun ground(hue: Float) = if (night) Color.hsl(hue, 0.36f, 0.19f) else Color.hsl(hue, 0.50f, 0.66f)

    fun patch(hue: Float) = if (night) Color.hsl(hue, 0.36f, 0.23f) else Color.hsl(hue, 0.50f, 0.60f)

    /** Folhagem; `depth` de 0 (longe, esmaecida) a 2 (perto, escura). */
    fun leaf(hue: Float, depth: Int): Color {
        val tone = (hue * 0.25f + 112f) % 360f
        return if (night) {
            Color.hsl(tone + 18f, 0.40f, 0.30f - 0.07f * depth)
        } else {
            Color.hsl(tone + 14f, 0.52f, 0.46f - 0.10f * depth)
        }
    }

    fun light(color: Color) = Color(
        red = color.red + (1f - color.red) * if (night) 0.10f else 0.22f,
        green = color.green + (1f - color.green) * if (night) 0.12f else 0.26f,
        blue = color.blue + (1f - color.blue) * 0.10f,
    )
}

@Composable
fun palette(): Palette {
    val night = isSystemInDarkTheme()
    return remember(night) { Palette(night) }
}

/** Camada guardada: desenha uma vez por tamanho e depois só se move pelo `motion`. */
@Composable
fun Layer(
    modifier: Modifier,
    vararg keys: Any?,
    motion: GraphicsLayerScope.() -> Unit = {},
    draw: DrawScope.() -> Unit,
) {
    // O bloco de desenho muda junto com as chaves; fora isso, fica o mesmo.
    val cached = remember(*keys) { draw }
    Box(modifier.graphicsLayer(motion).drawWithCache { onDrawBehind(cached) })
}

private fun Path.polygon(vararg points: Float): Path {
    moveTo(points[0], points[1])
    var i = 2
    while (i < points.size) {
        lineTo(points[i], points[i + 1])
        i += 2
    }
    close()
    return this
}

/** Pinheiro com o pé em (`x`, `y`) e altura `h`: três saias com o lado do sol mais claro. */
fun DrawScope.pine(p: Palette, x: Float, y: Float, h: Float, color: Color) {
    drawOval(p.shadow, Offset(x - h * 0.28f, y - h * 0.05f), Size(h * 0.56f, h * 0.11f))
    drawRect(p.wood, Offset(x - h * 0.045f, y - h * 0.22f), Size(h * 0.09f, h * 0.22f))
    val light = p.light(color)
    for (tier in 0..2) {
        val base = y - h * (0.14f + 0.24f * tier)
        val half = h * (0.34f - 0.075f * tier)
        val top = base - h * (0.42f - 0.03f * tier)
        val body = Path().apply {
            moveTo(x, top)
            quadraticTo(x + half * 0.35f, base - h * 0.14f, x + half, base)
            quadraticTo(x, base + h * 0.07f, x - half, base)
            quadraticTo(x - half * 0.35f, base - h * 0.14f, x, top)
            close()
        }
        drawPath(body, color)
        drawPath(
            Path().apply {
                moveTo(x, top)
                quadraticTo(x - half * 0.3f, base - h * 0.13f, x - half * 0.8f, base - h * 0.015f)
                quadraticTo(x - half * 0.25f, base - h * 0.01f, x, top)
                close()
            },
            light,
        )
    }
}

/** Árvore de copa redonda, em tufos. */
fun DrawScope.bush(p: Palette, x: Float, y: Float, h: Float, color: Color) {
    drawOval(p.shadow, Offset(x - h * 0.30f, y - h * 0.05f), Size(h * 0.60f, h * 0.11f))
    drawLine(p.wood, Offset(x, y - h * 0.02f), Offset(x, y - h * 0.45f), h * 0.10f, StrokeCap.Round)
    drawLine(p.wood, Offset(x, y - h * 0.28f), Offset(x + h * 0.13f, y - h * 0.45f), h * 0.05f, StrokeCap.Round)
    drawCircle(color, h * 0.23f, Offset(x - h * 0.19f, y - h * 0.52f))
    drawCircle(color, h * 0.23f, Offset(x + h * 0.19f, y - h * 0.52f))
    drawCircle(color, h * 0.29f, Offset(x, y - h * 0.69f))
    val light = p.light(color)
    drawCircle(light, h * 0.15f, Offset(x - h * 0.08f, y - h * 0.77f))
    drawCircle(light, h * 0.09f, Offset(x - h * 0.23f, y - h * 0.58f))
}

fun DrawScope.palm(p: Palette, x: Float, y: Float, h: Float, color: Color) {
    drawOval(p.shadow, Offset(x - h * 0.24f, y - h * 0.04f), Size(h * 0.48f, h * 0.09f))
    val top = Offset(x + h * 0.08f, y - h * 0.80f)
    drawPath(
        Path().apply {
            moveTo(x - h * 0.05f, y)
            quadraticTo(x + h * 0.08f, y - h * 0.40f, top.x - h * 0.02f, top.y)
            lineTo(top.x + h * 0.03f, top.y)
            quadraticTo(x + h * 0.14f, y - h * 0.40f, x + h * 0.05f, y)
            close()
        },
        p.wood,
    )
    val light = p.light(color)
    LEAVES.forEachIndexed { index, (dx, dy) ->
        drawPath(
            Path().apply {
                moveTo(top.x, top.y)
                quadraticTo(top.x + dx * h * 0.5f, top.y + (dy - 0.24f) * h, top.x + dx * h, top.y + dy * h)
                quadraticTo(top.x + dx * h * 0.45f, top.y + (dy - 0.08f) * h, top.x, top.y)
                close()
            },
            if (index % 2 == 0) color else light,
        )
    }
    drawCircle(p.wood, h * 0.045f, top)
}

private val LEAVES = listOf(-0.48f to 0.08f, 0.48f to 0.10f, -0.36f to -0.16f, 0.36f to -0.18f, 0.04f to -0.30f)

/** A árvore da cena: palmeira, pinheiro ou copa redonda, conforme o sorteio fixo. */
fun DrawScope.tree(p: Palette, scene: Scene, pick: Int, x: Float, y: Float, h: Float, depth: Int) {
    val color = p.leaf(scene.hue, depth)
    when {
        scene.palm && pick % 2 == 0 -> palm(p, x, y, h, color)
        pick % 3 == 1 -> bush(p, x, y, h, color)
        else -> pine(p, x, y, h, color)
    }
}

fun DrawScope.tuft(color: Color, x: Float, y: Float, s: Float) {
    drawLine(color, Offset(x, y), Offset(x - s * 0.6f, y - s), s * 0.22f, StrokeCap.Round)
    drawLine(color, Offset(x, y), Offset(x, y - s * 1.3f), s * 0.22f, StrokeCap.Round)
    drawLine(color, Offset(x, y), Offset(x + s * 0.6f, y - s), s * 0.22f, StrokeCap.Round)
}

fun DrawScope.blossom(x: Float, y: Float, r: Float, petal: Color) {
    drawCircle(petal, r, Offset(x - r, y))
    drawCircle(petal, r, Offset(x + r, y))
    drawCircle(petal, r, Offset(x, y - r))
    drawCircle(petal, r, Offset(x, y + r))
    drawCircle(Brand.gold, r * 0.7f, Offset(x, y))
}

fun DrawScope.mushroom(x: Float, y: Float, s: Float) {
    drawRoundRect(Color(0xFFFFF0D6), Offset(x - s * 0.18f, y - s * 0.55f), Size(s * 0.36f, s * 0.55f), CornerRadius(s * 0.15f))
    drawArc(Color(0xFFE65839), 180f, 180f, true, Offset(x - s * 0.55f, y - s), Size(s * 1.1f, s * 0.9f))
    drawCircle(Color.White, s * 0.09f, Offset(x - s * 0.22f, y - s * 0.78f))
    drawCircle(Color.White, s * 0.07f, Offset(x + s * 0.2f, y - s * 0.7f))
}

/** Nuvem com o meio em (`x`, `y`). */
fun DrawScope.cloud(color: Color, x: Float, y: Float, s: Float) {
    val path = Path().apply {
        addOval(androidx.compose.ui.geometry.Rect(Offset(x - s * 0.35f, y), s * 0.32f))
        addOval(androidx.compose.ui.geometry.Rect(Offset(x, y - s * 0.18f), s * 0.46f))
        addOval(androidx.compose.ui.geometry.Rect(Offset(x + s * 0.42f, y + s * 0.02f), s * 0.30f))
        addRect(androidx.compose.ui.geometry.Rect(x - s * 0.35f, y, x + s * 0.42f, y + s * 0.32f))
    }
    // Um caminho só: a cor transparente não marca as emendas.
    drawPath(path, color)
}

/** Sol de dia; lua e estrelas de noite. */
fun DrawScope.sunOrMoon(p: Palette, x: Float, y: Float, r: Float) {
    if (p.night) {
        for (n in 0 until 46) {
            val at = Offset(size.width * ((n * 61 + 7) % 101) / 101f, size.height * ((n * 37 + 11) % 97) / 150f)
            drawCircle(Color.White, r * (0.035f + 0.02f * (n % 3)), at, alpha = 0.35f + 0.2f * (n % 4))
        }
        drawCircle(Color(0x22CFE4FF), r * 1.7f, Offset(x, y))
        val moon = Path().apply {
            addOval(androidx.compose.ui.geometry.Rect(Offset(x, y), r))
        }
        val bite = Path().apply {
            addOval(androidx.compose.ui.geometry.Rect(Offset(x + r * 0.55f, y - r * 0.35f), r * 0.9f))
        }
        drawPath(Path.combine(androidx.compose.ui.graphics.PathOperation.Difference, moon, bite), Color(0xFFFFF4C2))
    } else {
        drawCircle(Color(0x44FFF2A8), r * 1.9f, Offset(x, y))
        drawCircle(Color(0x88FFF2A8), r * 1.4f, Offset(x, y))
        drawCircle(Color(0xFFFFE45C), r, Offset(x, y))
    }
}

/** Serra ao longe: picos com neve no A1, morros arredondados no Pré-A1. */
fun DrawScope.range(p: Palette, base: Float, height: Float, sharp: Boolean) {
    val w = size.width
    val path = Path().apply {
        moveTo(0f, base)
        lineTo(0f, base - height * 0.45f)
        if (sharp) {
            lineTo(w * 0.18f, base - height)
            lineTo(w * 0.34f, base - height * 0.42f)
            lineTo(w * 0.55f, base - height * 0.88f)
            lineTo(w * 0.72f, base - height * 0.40f)
            lineTo(w * 0.86f, base - height * 0.72f)
        } else {
            quadraticTo(w * 0.17f, base - height * 1.15f, w * 0.38f, base - height * 0.50f)
            quadraticTo(w * 0.60f, base - height * 1.05f, w * 0.78f, base - height * 0.45f)
            quadraticTo(w * 0.92f, base - height * 0.85f, w, base - height * 0.55f)
        }
        lineTo(w, base - height * 0.35f)
        lineTo(w, base)
        close()
    }
    drawPath(path, p.peak)
    if (sharp) {
        for ((at, tall) in listOf(0.18f to 1f, 0.55f to 0.88f)) {
            val tip = base - height * tall
            drawPath(
                Path().polygon(
                    w * at, tip,
                    w * at + height * 0.20f, tip + height * 0.22f,
                    w * at + height * 0.06f, tip + height * 0.17f,
                    w * at - height * 0.02f, tip + height * 0.25f,
                    w * at - height * 0.17f, tip + height * 0.19f,
                ),
                p.snow,
            )
        }
    }
}

/** Morro com uma fileira de pinheiros no alto. */
fun DrawScope.ridge(p: Palette, base: Float, rise: Float, color: Color, trees: Color, seed: Int) {
    val w = size.width
    val step = w / 11
    for (n in 0..11) {
        val x = n * step + ((n * 7 + seed) % 5) * step / 6
        val h = rise * (0.55f + ((n * 3 + seed) % 4) * 0.14f)
        val y = base - rise * 0.55f + ((n + seed) % 3) * rise * 0.12f
        drawPath(Path().polygon(x, y - h, x + h * 0.30f, y, x - h * 0.30f, y), trees)
        drawRect(trees, Offset(x - h * 0.3f, y - 1f), Size(h * 0.6f, rise * 0.5f))
    }
    drawPath(
        Path().apply {
            moveTo(0f, base - rise * 0.35f)
            quadraticTo(w * 0.25f, base - rise * 0.75f, w * 0.5f, base - rise * 0.35f)
            quadraticTo(w * 0.78f, base + rise * 0.05f, w, base - rise * 0.45f)
            lineTo(w, size.height)
            lineTo(0f, size.height)
            close()
        },
        color,
    )
}

/** Marco de cada unidade, com o pé no meio de uma área de lado `s`. */
fun DrawScope.landmark(p: Palette, kind: Landmark, x: Float, y: Float, s: Float) {
    val u = s / 100f
    fun at(dx: Float, dy: Float) = Offset(x + dx * u, y + dy * u)
    fun box(color: Color, dx: Float, dy: Float, w: Float, h: Float) = drawRect(color, at(dx, dy), Size(w * u, h * u))
    fun shape(color: Color, vararg points: Float) {
        val moved = FloatArray(points.size) { i -> if (i % 2 == 0) x + points[i] * u else y + points[i] * u }
        drawPath(Path().polygon(*moved), color)
    }
    drawOval(p.shadow, at(-42f, -6f), Size(84f * u, 14f * u))
    when (kind) {
        Landmark.GROVE -> {
            pine(p, x - 18 * u, y, 92 * u, p.leaf(150f, 1))
            pine(p, x + 22 * u, y + 2 * u, 62 * u, p.leaf(100f, 0))
            mushroom(x + 40 * u, y + 2 * u, 18 * u)
        }
        Landmark.BLOOM -> {
            for (n in -3..3) {
                rotate(n * 25f, at(0f, -26f)) {
                    drawOval(if (n % 2 == 0) Color(0xFF2B9C76) else Color(0xFF79C983), at(-11f, -82f), Size(22f * u, 60f * u))
                }
            }
            drawCircle(Color(0xFFFF8FB1), 22 * u, at(0f, -36f))
            drawCircle(Brand.gold, 11 * u, at(0f, -36f))
        }
        Landmark.HOUSE -> {
            box(Color(0xFFFFCE72), -32f, -50f, 64f, 50f)
            box(Color(0xFF8A3B35), 16f, -86f, 10f, 22f)
            shape(Color(0xFFD3554D), -44f, -48f, 0f, -88f, 44f, -48f)
            drawRoundRect(Color(0xFF145377), at(-9f, -30f), Size(18f * u, 30f * u), CornerRadius(9f * u))
            val glass = if (p.night) Color(0xFFFFE27A) else Color(0xFF7FD8F5)
            box(glass, -27f, -38f, 13f, 14f)
            box(glass, 14f, -38f, 13f, 14f)
        }
        Landmark.TOWER -> {
            shape(Color(0xFFFFF1CC), -22f, 0f, -14f, -76f, 14f, -76f, 22f, 0f)
            shape(Color(0xFFE65839), -19f, -28f, 19f, -28f, 17f, -46f, -17f, -46f)
            box(if (p.night) Color(0xFFFFE27A) else Color(0xFF145377), -10f, -90f, 20f, 14f)
            shape(Color(0xFFE65839), -18f, -90f, 0f, -108f, 18f, -90f)
            if (p.night) shape(Color(0x44FFE27A), 8f, -84f, 56f, -100f, 56f, -62f)
        }
        Landmark.MARKET -> {
            box(Color(0xFF965031), -34f, -62f, 6f, 62f)
            box(Color(0xFF965031), 28f, -62f, 6f, 62f)
            shape(Color(0xFFFFF5CB), -44f, -54f, -30f, -82f, 30f, -82f, 44f, -54f)
            shape(Color(0xFFEF5942), -10f, -82f, 10f, -82f, 14f, -54f, -14f, -54f)
            box(Color(0xFFFFD28A), -40f, -30f, 80f, 30f)
            for (n in -1..1) drawCircle(Color(0xFFFF8034), 9 * u, at(n * 22f, -33f))
        }
        Landmark.BOAT -> {
            drawOval(p.water, at(-55f, -18f), Size(110f * u, 24f * u))
            box(p.wood, -2f, -96f, 4f, 82f)
            shape(Color(0xFFFFF4CC), -4f, -92f, -38f, -28f, -4f, -28f)
            shape(Color(0xFFFF9D6B), 4f, -78f, 34f, -28f, 4f, -28f)
            shape(Color(0xFFD3554D), -44f, -22f, 44f, -22f, 30f, -6f, -28f, -6f)
        }
    }
}

/** Trecho de caminho: borda, terra e pedrinhas. */
fun DrawScope.road(p: Palette, path: Path, width: Float, dash: androidx.compose.ui.graphics.PathEffect) {
    drawPath(path, p.shadow, style = Stroke(width * 1.45f))
    drawPath(path, p.pathEdge, style = Stroke(width * 1.22f))
    drawPath(path, p.path, style = Stroke(width))
    drawPath(path, p.pathEdge, style = Stroke(width * 0.12f, cap = StrokeCap.Round, pathEffect = dash))
}
