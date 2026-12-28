// Os cenários fora da trilha: a clareira das telas de entrada e o fundo leve da lição.
package app.fluengo.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.unit.dp
import kotlin.math.sin

val LocalScene = androidx.compose.runtime.compositionLocalOf { sceneFor("en-pre-a1-u01") }

/** Árvores das bordas de uma clareira, com o chão em `ground` (fração da altura). */
private fun DrawScope.edges(p: Palette, scene: Scene, ground: Float, big: Float, depth: Int, shift: Int) {
    val w = size.width
    for ((n, x) in listOf(0.02f, 0.14f, 0.87f, 0.99f).withIndex()) {
        val inner = n == 1 || n == 2
        val h = big * if (inner) 0.66f else 1f
        tree(p, scene, n + shift, w * x, size.height * ground + (if (inner) 0f else big * 0.08f), h, depth)
    }
}

/**
 * Clareira que ocupa a tela: céu, serra, mata em camadas e chão. As camadas balançam de leve e não
 * se redesenham.
 */
@Composable
fun BoxScope.Clearing(scene: Scene = sceneFor("en-pre-a1-u01"), horizon: Float = 0.40f) {
    val p = palette()
    val time = rememberAmbient()
    val full = Modifier.matchParentSize()
    Layer(full, p, horizon) {
        drawRect(Brush.verticalGradient(listOf(p.skyTop, p.skyLow), endY = size.height * horizon))
        drawRect(p.skyLow, Offset(0f, size.height * horizon), Size(size.width, size.height * (1 - horizon)))
        sunOrMoon(p, size.width * 0.82f, size.height * 0.11f, 24.dp.toPx())
    }
    Layer(full, p, motion = { translationX = sin(time.floatValue / 9f) * 26.dp.toPx() }) {
        cloud(p.cloud, size.width * 0.18f, size.height * 0.09f, 56.dp.toPx())
        cloud(p.cloud, size.width * 0.66f, size.height * 0.19f, 40.dp.toPx())
    }
    Layer(full, p, scene, horizon) {
        range(p, size.height * horizon, size.height * 0.17f, sharp = false)
        ridge(p, size.height * (horizon + 0.01f), 60.dp.toPx(), p.hill, p.leaf(scene.hue, 0), 3)
    }
    Layer(full, p, scene, horizon) {
        ridge(p, size.height * (horizon + 0.07f), 46.dp.toPx(), p.ground(scene.hue), p.leaf(scene.hue, 1), 8)
    }
    Layer(
        full,
        p,
        scene,
        horizon,
        motion = {
            transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, horizon + 0.1f)
            rotationZ = sin(time.floatValue * 0.9f) * 0.35f
        },
    ) {
        edges(p, scene, horizon + 0.07f, 150.dp.toPx(), 2, 0)
    }
    Layer(full, p, scene) {
        pond(p, size.width * 0.48f, size.height * 0.94f, 178.dp.toPx())
        edges(p, scene, 0.96f, 132.dp.toPx(), 2, 3)
        landmark(p, scene.landmark, size.width * 0.72f, size.height * 0.95f, 76.dp.toPx())
        mushroom(size.width * 0.22f, size.height * 0.97f, 21.dp.toPx())
    }
    // Vaga-lumes à noite, borboletas de dia.
    Layer(
        full,
        p,
        motion = {
            translationX = sin(time.floatValue * 0.7f) * 18.dp.toPx()
            translationY = sin(time.floatValue * 1.3f) * 12.dp.toPx()
        },
    ) {
        for (n in 0..5) {
            val x = size.width * ((n * 31 + 9) % 89) / 89f
            val y = size.height * (horizon * 0.55f + ((n * 17) % 41) / 160f)
            if (p.night) {
                drawCircle(Brand.gold, 6.dp.toPx(), Offset(x, y), alpha = 0.18f)
                drawCircle(Brand.gold, 2.dp.toPx(), Offset(x, y))
            } else if (n < 3) {
                blossom(x, y, 3.dp.toPx(), androidx.compose.ui.graphics.Color.White)
            }
        }
    }
}

/**
 * Tela de entrada, conta e avisos: a clareira em cima, com `hero` (logotipo e Flui), e o conteúdo
 * num cartão sobre a clareira. Com texto grande, tudo rola junto.
 */
@Composable
fun SceneScreen(
    hero: @Composable ColumnScope.() -> Unit,
    modifier: Modifier = Modifier,
    scene: Scene = sceneFor("en-pre-a1-u01"),
    heroShare: Float = 0.44f,
    overlay: @Composable BoxScope.() -> Unit = {},
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(modifier.fillMaxSize()) {
        Clearing(scene, horizon = heroShare - 0.07f)
        BoxWithConstraints(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
            val top = maxOf(200.dp, maxHeight * heroShare)
            Column(
                Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Column(
                    Modifier.fillMaxWidth().heightIn(min = top).padding(top = 8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
                    content = hero,
                )
                Surface(
                    shape = RoundedCornerShape(28.dp),
                    color = MaterialTheme.colorScheme.surface,
                    shadowElevation = 12.dp,
                    modifier = Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                    Column(
                        Modifier.padding(20.dp),
                        verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(12.dp),
                        content = content,
                    )
                }
            }
        }
        overlay()
    }
}

/** Fundo da lição: só o pé da tela tem mata, clara o bastante para não disputar com o texto. */
@Composable
fun BoxScope.LessonBackdrop(scene: Scene) {
    val p = palette()
    val time = rememberAmbient()
    val foot = Modifier.align(Alignment.BottomCenter).fillMaxWidth().height(260.dp)
    val alpha = if (p.night) 0.55f else 0.42f
    Layer(Modifier.matchParentSize(), p, scene) {
        drawRect(
            Brush.verticalGradient(
                0f to p.ground(scene.hue).copy(alpha = if (p.night) 0.45f else 0.28f),
                0.35f to androidx.compose.ui.graphics.Color.Transparent,
            ),
        )
    }
    Layer(foot, p, scene, motion = { this.alpha = alpha }) {
        ridge(p, size.height * 0.62f, 56.dp.toPx(), p.ground(scene.hue), p.leaf(scene.hue, 0), 5)
        ridge(p, size.height * 0.86f, 40.dp.toPx(), p.patch(scene.hue), p.leaf(scene.hue, 1), 9)
    }
    Layer(
        foot,
        p,
        scene,
        motion = {
            transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 1f)
            rotationZ = sin(time.floatValue * 0.8f) * 0.4f
            this.alpha = 0.6f
        },
    ) {
        landmark(p, scene.landmark, size.width - 46.dp.toPx(), size.height * 0.66f, 84.dp.toPx())
        tree(p, scene, 0, 22.dp.toPx(), size.height * 0.80f, 110.dp.toPx(), 1)
        tree(p, scene, 1, 70.dp.toPx(), size.height * 0.88f, 66.dp.toPx(), 2)
        if (scene.water) {
            drawOval(p.water, Offset(size.width * 0.30f, size.height * 0.88f), Size(size.width * 0.42f, 26.dp.toPx()))
        }
    }
}
