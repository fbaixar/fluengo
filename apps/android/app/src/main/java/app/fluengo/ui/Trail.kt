// A trilha pela floresta: um trecho por unidade, desenhado em Compose. A lista só compõe o que
// está na tela, então o movimento de fora dela para sozinho.
package app.fluengo.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawWithCache
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.fluengo.R
import app.fluengo.data.CourseDetail
import app.fluengo.data.CourseProgress
import app.fluengo.data.CourseUnit
import app.fluengo.data.LessonSummary
import kotlin.math.PI
import kotlin.math.sin
import kotlinx.coroutines.flow.collectLatest

/** Matiz, água e palmeiras de cada unidade, como as cenas do site. */
private data class Scene(val hue: Float, val water: Boolean = false, val palm: Boolean = false)

private val scenes = mapOf(
    "en-pre-a1-u01" to Scene(153f),
    "en-pre-a1-u02" to Scene(188f, water = true),
    "en-pre-a1-u03" to Scene(205f, water = true),
    "en-pre-a1-u04" to Scene(112f),
    "en-a1-u01" to Scene(84f),
    "en-a1-u02" to Scene(166f),
    "en-a1-u03" to Scene(27f),
    "en-a1-u04" to Scene(192f, water = true),
    "en-a1-u05" to Scene(197f, water = true),
    "en-a1-u06" to Scene(222f),
    "en-a1-u07" to Scene(40f),
    "en-a1-u08" to Scene(22f),
    "en-a1-u09" to Scene(275f),
    "en-a1-u10" to Scene(196f, water = true),
    "en-a2-u01" to Scene(98f),
    "en-a2-u02" to Scene(145f),
    "en-a2-u03" to Scene(265f),
    "en-a2-u04" to Scene(34f),
    "en-a2-u05" to Scene(310f),
    "en-a2-u06" to Scene(122f),
    "en-a2-u07" to Scene(345f),
    "en-a2-u08" to Scene(212f),
    "en-a2-u09" to Scene(182f, water = true),
    "en-a2-u10" to Scene(60f),
    "en-a2-u11" to Scene(130f),
    "en-a2-u12" to Scene(290f),
    "en-a2-u13" to Scene(78f),
    "en-a2-u14" to Scene(10f),
    "en-a2-u15" to Scene(230f, water = true),
    "es-co-pre-a1-u01" to Scene(140f, palm = true),
    "es-co-pre-a1-u02" to Scene(32f),
    "es-co-pre-a1-u03" to Scene(181f, palm = true),
    "es-co-pre-a1-u04" to Scene(212f),
    "es-co-a1-u01" to Scene(112f),
    "es-co-a1-u02" to Scene(188f, water = true, palm = true),
    "es-co-a1-u03" to Scene(57f),
    "es-co-a1-u04" to Scene(24f),
    "es-co-a1-u05" to Scene(166f),
    "es-co-a1-u06" to Scene(200f, water = true, palm = true),
    "es-co-a1-u07" to Scene(120f, water = true, palm = true),
    "es-co-a1-u08" to Scene(40f),
    "es-co-a1-u09" to Scene(320f),
    "es-co-a1-u10" to Scene(280f, water = true),
    "es-co-a2-u01" to Scene(165f, water = true),
    "es-co-a2-u02" to Scene(230f),
    "es-co-a2-u03" to Scene(20f),
    "es-co-a2-u04" to Scene(70f),
    "es-co-a2-u05" to Scene(105f),
    "es-co-a2-u06" to Scene(300f),
    "es-co-a2-u07" to Scene(250f, water = true),
    "es-co-a2-u08" to Scene(10f),
    "es-co-a2-u09" to Scene(150f, water = true, palm = true),
    "es-co-a2-u10" to Scene(195f, water = true, palm = true),
    "es-co-a2-u11" to Scene(35f),
    "es-co-a2-u12" to Scene(285f),
    "es-co-a2-u13" to Scene(330f, water = true, palm = true),
    "es-co-a2-u14" to Scene(85f),
    "es-co-a2-u15" to Scene(155f, water = true),
    "pt-BR-pre-a1-u01" to Scene(210f, water = true, palm = true),
    "pt-BR-pre-a1-u02" to Scene(30f, palm = true),
    "pt-BR-pre-a1-u03" to Scene(120f),
    "pt-BR-pre-a1-u04" to Scene(155f, water = true, palm = true),
    "pt-BR-a1-u01" to Scene(285f),
    "pt-BR-a1-u02" to Scene(350f),
    "pt-BR-a1-u03" to Scene(195f, water = true, palm = true),
    "pt-BR-a1-u04" to Scene(45f, water = true, palm = true),
    "pt-BR-a1-u05" to Scene(315f, water = true),
    "pt-BR-a1-u06" to Scene(130f, water = true, palm = true),
    "pt-BR-a1-u07" to Scene(205f, water = true, palm = true),
    "pt-BR-a1-u08" to Scene(330f),
    "pt-BR-a1-u09" to Scene(85f),
    "pt-BR-a1-u10" to Scene(185f, water = true, palm = true),
    "pt-BR-a2-u01" to Scene(145f, water = true, palm = true),
    "pt-BR-a2-u02" to Scene(35f, water = true, palm = true),
    "pt-BR-a2-u03" to Scene(275f, water = true, palm = true),
    "pt-BR-a2-u04" to Scene(110f, water = true),
    "pt-BR-a2-u05" to Scene(5f),
    "pt-BR-a2-u06" to Scene(90f),
    "pt-BR-a2-u07" to Scene(230f, water = true, palm = true),
    "pt-BR-a2-u08" to Scene(170f, water = true, palm = true),
    "pt-BR-a2-u09" to Scene(310f, palm = true),
    "pt-BR-a2-u10" to Scene(55f, water = true),
    "pt-BR-a2-u11" to Scene(200f, water = true, palm = true),
    "pt-BR-a2-u12" to Scene(335f),
    "pt-BR-a2-u13" to Scene(25f, water = true, palm = true),
    "pt-BR-a2-u14" to Scene(138f),
    "pt-BR-a2-u15" to Scene(265f, water = true),
)

/** Cena da unidade; o curso en-es reaproveita as cenas de en na mesma posição. */
private fun sceneOf(unitId: String): Scene {
    val id = if (unitId.startsWith("en-es-")) "en-" + unitId.removePrefix("en-es-") else unitId
    return scenes[id] ?: Scene(140f)
}

private sealed class TrailRow(val key: String) {
    class Head(val unit: CourseUnit) : TrailRow(unit.id)
    class Stone(val unit: CourseUnit, val lesson: LessonSummary, val number: Int) : TrailRow(lesson.id)
}

/** Posição horizontal da pedra, de -1 a 1: o caminho serpenteia. */
private fun sway(number: Int) = sin(number * PI / 2.5).toFloat()

@Composable
fun TrailScreen(
    detail: CourseDetail,
    progress: CourseProgress,
    onLesson: (String) -> Unit,
    onCourses: () -> Unit,
    onAccount: () -> Unit,
) {
    val rows = remember(detail) {
        var number = 0
        detail.units.flatMap { unit ->
            listOf(TrailRow.Head(unit)) + unit.lessons.map { TrailRow.Stone(unit, it, ++number) }
        }
    }
    val current = rows.filterIsInstance<TrailRow.Stone>().firstOrNull { it.lesson.id !in progress.completed }?.lesson?.id
    val start = (rows.indexOfFirst { it.key == current } - 2).coerceAtLeast(0)
    val list = rememberLazyListState(initialFirstVisibleItemIndex = start)
    val wind = ambient(list)
    // Sem fundo na tela toda: a janela já tem a mesma cor, e pintar duas vezes custa a cada quadro.
    Column(Modifier.fillMaxSize()) {
        TrailHeader(detail, progress, onCourses, onAccount)
        LazyColumn(
            Modifier.fillMaxSize().testTag("trail"),
            state = list,
            contentPadding = WindowInsets.navigationBars.asPaddingValues(),
        ) {
            items(rows, key = { it.key }, contentType = { it is TrailRow.Head }) { row ->
                when (row) {
                    is TrailRow.Head -> UnitHead(row.unit)
                    is TrailRow.Stone -> StoneRow(row, row.lesson.id in progress.completed, row.lesson.id == current, wind, onLesson)
                }
            }
        }
    }
}

@Composable
private fun TrailHeader(detail: CourseDetail, progress: CourseProgress, onCourses: () -> Unit, onAccount: () -> Unit) {
    val stage = stringResource(
        when (progress.stage) {
            "filhote" -> R.string.stage_filhote
            "jovem" -> R.string.stage_jovem
            "adulto" -> R.string.stage_adulto
            "guardiao" -> R.string.stage_guardiao
            else -> R.string.stage_ovo
        },
    )
    val paper = MaterialTheme.colorScheme.background
    Column(Modifier.fillMaxWidth().background(paper).statusBarsPadding().padding(horizontal = 12.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            LinkButton(detail.course.title, onCourses, Modifier.semantics { contentDescription = detail.course.title })
            Box(Modifier.weight(1f))
            LinkButton(stringResource(R.string.account), onAccount)
        }
        Title(stringResource(R.string.trail), Modifier.padding(horizontal = 8.dp))
        Text(
            stringResource(R.string.trail_summary, progress.petName ?: stringResource(R.string.guest_pet), stage, progress.xp),
            Modifier.padding(start = 8.dp, bottom = 8.dp).testTag("summary"),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

private fun sky(hue: Float, dark: Boolean) =
    if (dark) Color.hsl(hue, 0.45f, 0.17f) else Color.hsl(hue, 0.72f, 0.82f)

private fun leaf(hue: Float, dark: Boolean) =
    if (dark) Color.hsl((hue + 10f) % 360f, 0.40f, 0.30f) else Color.hsl((hue + 10f) % 360f, 0.48f, 0.38f)

/**
 * Fase do vento. A animação é cancelada enquanto a lista rola (ali cada quadro é da rolagem) e
 * continua de onde parou; com menos movimento, não começa.
 */
@Composable
private fun ambient(list: LazyListState): () -> Float {
    val wind = remember { Animatable(0f) }
    val still = LocalReducedMotion.current
    LaunchedEffect(still, list) {
        if (still) return@LaunchedEffect
        snapshotFlow { list.isScrollInProgress }.collectLatest { scrolling ->
            if (!scrolling) {
                wind.animateTo(
                    wind.value + (2 * PI).toFloat(),
                    infiniteRepeatable(tween(5000, easing = LinearEasing)),
                )
            }
        }
    }
    return remember(wind) { { wind.value } }
}

@Composable
private fun UnitHead(unit: CourseUnit) {
    val scene = sceneOf(unit.id)
    val dark = isSystemInDarkTheme()
    val level = if (unit.level == "pre-a1") "Pré-A1" else unit.level.uppercase()
    Column(Modifier.fillMaxWidth().background(sky(scene.hue, dark)).padding(16.dp)) {
        Column(
            Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(MaterialTheme.colorScheme.surface)
                .padding(16.dp)
                .semantics(mergeDescendants = true) { heading() },
        ) {
            Text(stringResource(R.string.unit_heading, level, unit.order), style = MaterialTheme.typography.labelMedium)
            Text(unit.title, style = MaterialTheme.typography.titleLarge)
            Text(unit.goal, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

/** As formas são montadas uma vez por tamanho; o vento só inclina. */
private class Tree(private val at: Offset, private val height: Float, private val palm: Boolean) {
    private val top = Offset(at.x, at.y - height)
    private val crown = if (palm) {
        emptyList()
    } else {
        (0..1).map { step ->
            val base = at.y - height * (0.25f + 0.28f * step)
            val half = height * (0.34f - 0.08f * step)
            Path().apply {
                moveTo(at.x - half, base)
                lineTo(at.x + half, base)
                lineTo(at.x, base - height * 0.46f)
                close()
            }
        }
    }

    fun DrawScope.draw(color: Color, lean: Float) = rotate(lean, pivot = at) {
        val trunk = Color(0xFF7A4B22)
        drawLine(trunk, at, Offset(at.x, at.y - height * if (palm) 0.9f else 0.35f), height * 0.08f, StrokeCap.Round)
        if (palm) {
            for ((dx, dy) in LEAVES) {
                drawLine(color, top, Offset(top.x + dx * height, top.y + dy * height), height * 0.12f, StrokeCap.Round)
            }
        }
        crown.forEach { drawPath(it, color) }
    }

    private companion object {
        val LEAVES = listOf(-0.45f to 0.12f, 0.45f to 0.12f, -0.3f to -0.14f, 0.3f to -0.14f)
    }
}

@Composable
private fun StoneRow(
    row: TrailRow.Stone,
    done: Boolean,
    current: Boolean,
    breeze: () -> Float,
    onLesson: (String) -> Unit,
) {
    val scene = sceneOf(row.unit.id)
    val dark = isSystemInDarkTheme()
    val number = row.number
    val label = stringResource(
        when {
            done -> R.string.lesson_done
            current -> R.string.lesson_current
            else -> R.string.lesson_open
        },
        number,
        row.lesson.title,
    )
    BoxWithConstraints(Modifier.fillMaxWidth().background(sky(scene.hue, dark))) {
        // A pedra alarga com o texto grande, para não quebrar o título no meio da palavra.
        val width = minOf(180.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.6f), maxWidth - 32.dp)
        val reach = (maxWidth - width - 20.dp).coerceAtLeast(0.dp) / 2
        // Duas camadas: o chão não é refeito quando as árvores balançam.
        Box(
            Modifier.matchParentSize().graphicsLayer().drawWithCache {
                val span = reach.toPx()
                fun x(n: Float) = size.width / 2 + span * sin(n * PI / 2.5).toFloat()
                val path = Path().apply {
                    moveTo(x(number - 0.5f), 0f)
                    quadraticTo(size.width / 2 + span * sway(number), size.height / 2, x(number + 0.5f), size.height)
                }
                val sand = Color(0xFFD9B27C).copy(alpha = if (dark) 0.55f else 1f)
                val stroke = Stroke(22.dp.toPx())
                onDrawBehind { drawPath(path, sand, style = stroke) }
            },
        )
        Box(
            Modifier.matchParentSize().graphicsLayer().drawWithCache {
                // Árvores do lado oposto ao da pedra, para nunca cobrir o texto.
                val side = if (sway(number) > 0) 0.10f else 0.90f
                val tall = Tree(Offset(size.width * side, size.height * 0.82f), size.height * 0.62f, scene.palm)
                val near = side + if (side < 0.5f) 0.09f else -0.09f
                val short = Tree(Offset(size.width * near, size.height * 0.97f), size.height * 0.38f, false)
                val color = leaf(scene.hue, dark)
                val water = Color.hsl(204f, 0.75f, if (dark) 0.34f else 0.62f)
                onDrawBehind {
                    val move = breeze()
                    val lean = sin(move + number) * 2.5f
                    with(tall) { draw(color, lean) }
                    with(short) { draw(color, -lean) }
                    if (scene.water) {
                        val left = size.width * (if (side < 0.5f) 0.02f else 0.74f) + sin(move) * 3.dp.toPx()
                        drawRoundRect(
                            water,
                            Offset(left, size.height * 0.12f),
                            Size(size.width * 0.22f, 10.dp.toPx()),
                            CornerRadius(8f, 8f),
                        )
                    }
                    if (dark) {
                        for (n in 0..3) {
                            val at = Offset(
                                size.width * ((n * 29 + number * 13) % 97) / 97f,
                                size.height * ((n * 41 + number * 7) % 89) / 89f + sin(move + n) * 5.dp.toPx(),
                            )
                            drawCircle(Brand.gold.copy(alpha = 0.45f + 0.35f * sin(move * 2 + n)), 2.dp.toPx(), at)
                        }
                    }
                }
            },
        )
        Column(
            Modifier
                .align(Alignment.Center)
                .offset(x = reach * sway(number))
                .width(width)
                .heightIn(min = 132.dp)
                .padding(vertical = 8.dp)
                .testTag("lesson-$number")
                .clickable { onLesson(row.lesson.id) }
                .clearAndSetSemantics {
                    contentDescription = label
                    role = Role.Button
                    onClick { onLesson(row.lesson.id); true }
                },
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Row(verticalAlignment = Alignment.Bottom) {
                val fill = when {
                    done -> Brand.gold
                    current -> Brand.blue
                    else -> MaterialTheme.colorScheme.surface
                }
                Box(
                    Modifier
                        .size(if (current) 76.dp else 64.dp)
                        .clip(CircleShape)
                        .background(fill)
                        .border(4.dp, if (current) Color.White else MaterialTheme.colorScheme.outline, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        if (done) "✓" else number.toString(),
                        style = MaterialTheme.typography.titleLarge,
                        color = when {
                            done -> Brand.navy
                            current -> Color.White
                            else -> MaterialTheme.colorScheme.onSurface
                        },
                    )
                }
                if (current) Flui(R.drawable.flui_acenando, 72.dp)
            }
            Text(
                row.lesson.title,
                Modifier
                    .padding(top = 6.dp)
                    .clip(RoundedCornerShape(8.dp))
                    .background(MaterialTheme.colorScheme.surface)
                    .padding(horizontal = 8.dp, vertical = 2.dp),
                style = MaterialTheme.typography.labelMedium,
                textAlign = TextAlign.Center,
            )
        }
    }
}
