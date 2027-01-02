// A trilha pela floresta: céu com serra no começo, um trecho por unidade e a clareira no fim. A
// lista só compõe o que está na tela; cada peça é uma camada guardada, e a rolagem e o vento só
// mudam a posição dessas camadas.
package app.fluengo.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.FloatState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.NestedScrollConnection
import androidx.compose.ui.input.nestedscroll.NestedScrollSource
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.fluengo.R
import app.fluengo.data.CourseDetail
import app.fluengo.data.CourseProgress
import app.fluengo.data.CourseUnit
import app.fluengo.data.LessonSummary
import app.fluengo.domain.needsAccount
import kotlin.math.PI
import kotlin.math.sin
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private sealed class TrailRow(val key: String) {
    data object Sky : TrailRow("ceu")
    class Head(val unit: CourseUnit, val previous: CourseUnit?, val next: Int) : TrailRow(unit.id)
    class Stone(val unit: CourseUnit, val lesson: LessonSummary, val number: Int) : TrailRow(lesson.id)
    class End(val unit: CourseUnit?, val last: Int) : TrailRow("fim")
}

/** Posição horizontal do caminho, de -1 a 1: ele serpenteia. */
private fun sway(number: Float) = sin(number * PI / 2.5).toFloat()

private fun rows(detail: CourseDetail): List<TrailRow> {
    var number = 0
    var previous: CourseUnit? = null
    val middle = detail.units.flatMap { unit ->
        val head = TrailRow.Head(unit, previous, number + 1)
        previous = unit
        listOf<TrailRow>(head) + unit.lessons.map { TrailRow.Stone(unit, it, ++number) }
    }
    return listOf(TrailRow.Sky) + middle + TrailRow.End(previous, number)
}

@Composable
fun TrailScreen(
    detail: CourseDetail,
    progress: CourseProgress,
    onLesson: (String) -> Unit,
    onCourses: () -> Unit,
    onMenu: () -> Unit,
    guest: Boolean = false,
) {
    val rows = remember(detail) { rows(detail) }
    val lessonIds = remember(detail) { detail.units.flatMap { unit -> unit.lessons.map { it.id } } }
    val current = rows.filterIsInstance<TrailRow.Stone>().firstOrNull { it.lesson.id !in progress.completed }?.lesson?.id
    val at = rows.indexOfFirst { it.key == current }
    // Perto do começo, abre no céu; depois, duas linhas acima de onde se parou.
    val start = if (at <= 3) 0 else at - 2
    val list = rememberLazyListState(initialFirstVisibleItemIndex = start)
    val time = rememberAmbient { list.isScrollInProgress }
    val scrolled = remember { mutableFloatStateOf(0f) }
    val track = remember {
        object : NestedScrollConnection {
            override fun onPostScroll(consumed: Offset, available: Offset, source: NestedScrollSource): Offset {
                scrolled.floatValue -= consumed.y
                return Offset.Zero
            }
        }
    }
    var barHeight by remember { mutableIntStateOf(0) }
    val p = palette()
    val first = sceneFor(detail.units.firstOrNull()?.id)
    val last = sceneFor(detail.units.lastOrNull()?.id)
    val sharp = detail.units.firstOrNull { unit -> unit.lessons.any { it.id == current } }?.level != "pre-a1"

    Box(Modifier.fillMaxSize()) {
        // Chão por trás de tudo: a lista curta também enche a tela.
        Layer(Modifier.fillMaxSize(), p, last) { meadow(p, last) }
        LazyColumn(
            Modifier.fillMaxSize().nestedScroll(track).testTag("trail"),
            state = list,
            contentPadding = WindowInsets.navigationBars.asPaddingValues(),
        ) {
            items(rows, key = { it.key }, contentType = { it.javaClass }) { row ->
                when (row) {
                    TrailRow.Sky -> SkyRow(first, sharp, with(LocalDensity.current) { barHeight.toDp() }, list, time)
                    is TrailRow.Head -> UnitHead(
                        row,
                        completed = row.unit.lessons.isNotEmpty() && row.unit.lessons.all { it.id in progress.completed },
                        current = row.unit.lessons.any { it.id == current },
                    )
                    is TrailRow.Stone ->
                        StoneRow(
                            row,
                            row.lesson.id in progress.completed,
                            row.lesson.id == current,
                            guest && needsAccount(false, lessonIds, row.lesson.id),
                            time,
                            onLesson,
                        )
                    is TrailRow.End -> EndRow(row, time)
                }
            }
        }
        Foliage(first, scrolled)
        Critters(time)
        // O relógio do aparelho continua legível sobre a mata.
        Box(
            Modifier
                .fillMaxWidth()
                .height(WindowInsets.statusBars.asPaddingValues().calculateTopPadding() + 8.dp),
        ) {
            Layer(Modifier.fillMaxSize(), p) {
                drawRect(Brush.verticalGradient(0.6f to p.skyTop.copy(alpha = 0.92f), 1f to Color.Transparent))
            }
        }
        TrailHeader(detail, progress, onCourses, onMenu, Modifier.onSizeChanged { barHeight = it.height })
    }
}

@Composable
private fun TrailHeader(
    detail: CourseDetail,
    progress: CourseProgress,
    onCourses: () -> Unit,
    onMenu: () -> Unit,
    modifier: Modifier,
) {
    val stage = stringResource(
        when (progress.stage) {
            "filhote" -> R.string.stage_filhote
            "jovem" -> R.string.stage_jovem
            "adulto" -> R.string.stage_adulto
            "guardiao" -> R.string.stage_guardiao
            else -> R.string.stage_ovo
        },
    )
    val colors = MaterialTheme.colorScheme
    val menu = stringResource(R.string.menu)
    Box(modifier.fillMaxWidth().statusBarsPadding().padding(12.dp, 4.dp), contentAlignment = Alignment.TopCenter) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = colors.surface,
            shadowElevation = 8.dp,
            modifier = Modifier.widthIn(max = 640.dp).fillMaxWidth(),
        ) {
            Row(Modifier.padding(16.dp, 8.dp, 8.dp, 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        stringResource(R.string.trail),
                        Modifier.semantics { heading() },
                        style = MaterialTheme.typography.titleLarge,
                    )
                    Text(
                        stringResource(
                            R.string.trail_summary,
                            progress.petName ?: stringResource(R.string.guest_pet),
                            stage,
                            progress.xp,
                        ),
                        Modifier.testTag("summary"),
                        color = colors.onSurfaceVariant,
                        style = MaterialTheme.typography.labelMedium,
                    )
                }
                Surface(
                    onClick = onCourses,
                    shape = CircleShape,
                    color = colors.primaryContainer,
                    modifier = Modifier.semantics {
                        contentDescription = detail.course.title
                        role = Role.Button
                    },
                ) {
                    Row(
                        Modifier.heightIn(min = 48.dp).padding(start = 14.dp, end = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(detail.course.title, style = MaterialTheme.typography.labelLarge)
                        Icon(Glyph.down, null, Modifier.size(20.dp))
                    }
                }
                Surface(
                    onClick = onMenu,
                    shape = CircleShape,
                    color = colors.surfaceVariant,
                    modifier = Modifier.padding(start = 8.dp).semantics { role = Role.Button },
                ) {
                    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
                        Icon(Glyph.menu, menu, Modifier.size(24.dp))
                    }
                }
            }
        }
    }
}

/** O céu do começo: cada camada da paisagem fica para trás numa velocidade. */
@Composable
private fun SkyRow(scene: Scene, sharp: Boolean, bar: Dp, list: LazyListState, time: FloatState) {
    val p = palette()
    val still = LocalReducedMotion.current
    fun lag(factor: Float, height: Float) = when {
        still -> 0f
        list.firstVisibleItemIndex > 0 -> height * factor
        else -> list.firstVisibleItemScrollOffset * factor
    }
    Box(Modifier.fillMaxWidth().height(bar + 150.dp)) {
        val full = Modifier.matchParentSize()
        Layer(full, p, motion = { translationY = lag(0.6f, size.height) }) {
            drawRect(Brush.verticalGradient(listOf(p.skyTop, p.skyLow)))
            sunOrMoon(p, size.width * 0.80f, size.height - 100.dp.toPx(), 22.dp.toPx())
        }
        Layer(
            full,
            p,
            motion = {
                translationY = lag(0.5f, size.height)
                translationX = sin(time.floatValue / 8f) * 24.dp.toPx()
            },
        ) {
            cloud(p.cloud, size.width * 0.20f, size.height - 112.dp.toPx(), 48.dp.toPx())
            cloud(p.cloud, size.width * 0.58f, size.height - 84.dp.toPx(), 30.dp.toPx())
        }
        Layer(full, p, sharp, motion = { translationY = lag(0.38f, size.height) }) {
            range(p, size.height - 24.dp.toPx(), 96.dp.toPx(), sharp)
        }
        Layer(full, p, scene, motion = { translationY = lag(0.16f, size.height) }) {
            ridge(p, size.height - 20.dp.toPx(), 40.dp.toPx(), p.hill, p.leaf(scene.hue, 0), 2)
        }
        Layer(full, p, scene) {
            ridge(p, size.height + 4.dp.toPx(), 30.dp.toPx(), p.ground(scene.hue), p.leaf(scene.hue, 1), 6)
        }
    }
}

/** Relva, tufos e flores de um trecho; o sorteio é fixo para cada linha. */
private fun DrawScope.ground(p: Palette, scene: Scene, seed: Int, top: Float = 0f) {
    drawRect(p.ground(scene.hue), Offset(0f, top), Size(size.width, size.height - top))
    fun spot(n: Int, m: Int, span: Float) = span * (((seed + 3) * n + m) % 97) / 97f
    for (n in 0..2) {
        val x = spot(41 + n * 13, n * 29, size.width)
        val y = top + 30.dp.toPx() + spot(23 + n * 7, n * 11, (size.height - top - 60.dp.toPx()).coerceAtLeast(0f))
        drawOval(p.patch(scene.hue), Offset(x - 50.dp.toPx(), y - 16.dp.toPx()), Size(100.dp.toPx(), 32.dp.toPx()))
    }
    val blade = p.leaf(scene.hue, 0)
    for (n in 0..7) {
        val x = spot(17 + n * 19, n * 31, size.width)
        val y = top + spot(53 + n * 5, n * 17, size.height - top - 8.dp.toPx()) + 8.dp.toPx()
        if ((n + seed) % 4 == 0) {
            blossom(x, y, 2.5.dp.toPx(), if ((n + seed) % 8 == 0) Color(0xFFFF9DBB) else Color.White)
        } else {
            tuft(blade, x, y, 7.dp.toPx())
        }
    }
}

private fun DrawScope.meadow(p: Palette, scene: Scene) {
    ground(p, scene, 5)
    // A borda da lista pode cair em qualquer altura. As árvores ficam inteiras no
    // último item e somente a textura baixa do gramado continua abaixo do lago.
    for (n in 0..24) {
        val x = size.width * ((n * 37 + 11) % 97) / 97f
        val y = size.height * (0.5f + 0.02f * n)
        if (n % 5 == 0) mushroom(x, y, 13.dp.toPx())
        else blossom(x, y, (2 + n % 3).dp.toPx(), if (n % 2 == 0) Color.White else Color(0xFFFF9B93))
    }
}

@Composable
private fun UnitHead(row: TrailRow.Head, completed: Boolean, current: Boolean) {
    val unit = row.unit
    val p = palette()
    val scene = sceneFor(unit.id)
    val before = row.previous?.let { sceneFor(it.id) } ?: scene
    val level = if (unit.level == "pre-a1") stringResource(R.string.level_pre_a1) else unit.level.uppercase()
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val reach = reach(maxWidth)
        Layer(Modifier.matchParentSize(), p, scene, before, reach) {
            ground(p, before, row.next + 60)
            // A divisa entre os trechos ondula.
            val edge = Path().apply {
                moveTo(0f, 26.dp.toPx())
                quadraticTo(size.width * 0.25f, -6.dp.toPx(), size.width * 0.5f, 18.dp.toPx())
                quadraticTo(size.width * 0.75f, 42.dp.toPx(), size.width, 14.dp.toPx())
                lineTo(size.width, size.height)
                lineTo(0f, size.height)
                close()
            }
            drawPath(edge, p.ground(scene.hue))
            val x = size.width / 2 + reach.toPx() * sway(row.next - 0.5f)
            road(p, Path().apply { moveTo(x, 0f); lineTo(x, size.height) }, 24.dp.toPx(), dashes(this))
        }
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            shadowElevation = 6.dp,
            modifier = Modifier
                .align(Alignment.Center)
                .padding(16.dp, 30.dp, 16.dp, 14.dp)
                .widthIn(max = 560.dp)
                .fillMaxWidth(),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(
                    Modifier.weight(1f).padding(16.dp).semantics(mergeDescendants = true) { heading() },
                ) {
                    Text(
                        stringResource(R.string.unit_heading, level, unit.order),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(unit.title, style = MaterialTheme.typography.titleLarge)
                    Text(unit.goal, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                Column(Modifier.padding(end = 8.dp, bottom = 8.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Layer(Modifier.size(76.dp, 88.dp), p, scene) {
                        drawCircle(p.skyLow, size.width * 0.5f, Offset(size.width / 2, size.height / 2))
                        landmark(p, scene.landmark, size.width / 2, size.height * 0.82f, size.width * 0.82f)
                    }
                    UnitMarker(completed, current)
                }
            }
        }
    }
}

private fun dashes(scope: DrawScope) =
    with(scope) { PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 14.dp.toPx())) }

/** Largura de cada pedra com o título, que cresce com o texto grande. */
@Composable
private fun stoneWidth(max: Dp) = minOf(164.dp * LocalDensity.current.fontScale.coerceIn(1f, 1.6f), max - 32.dp)

/** Quanto o caminho se afasta do meio. */
@Composable
private fun reach(max: Dp) = ((max - stoneWidth(max)) / 2 - 20.dp).coerceAtLeast(0.dp)

private val STONE_CENTER = 62.dp

@Composable
private fun StoneRow(
    row: TrailRow.Stone,
    done: Boolean,
    current: Boolean,
    locked: Boolean,
    time: FloatState,
    onLesson: (String) -> Unit,
) {
    val p = palette()
    val scene = sceneFor(row.unit.id)
    val number = row.number
    val touch = remember { MutableInteractionSource() }
    val focused by touch.collectIsFocusedAsState()
    val label = stringResource(
        when {
            locked -> R.string.lesson_requires_account
            done -> R.string.lesson_done
            current -> R.string.lesson_current
            else -> R.string.lesson_open
        },
        number,
        row.lesson.title,
    )
    BoxWithConstraints(Modifier.fillMaxWidth()) {
        val width = stoneWidth(maxWidth)
        val reach = reach(maxWidth)
        val here = sway(number.toFloat())
        // As árvores grandes ficam do lado oposto ao da pedra.
        val side = if (here > 0) 0.07f else 0.93f
        Layer(Modifier.matchParentSize(), p, scene, number, reach) {
            ground(p, scene, number)
            val middle = size.width / 2
            val span = reach.toPx()
            val top = middle + span * sway(number - 0.5f)
            val stone = middle + span * here
            val bottom = middle + span * sway(number + 0.5f)
            val cy = STONE_CENTER.toPx()
            val path = Path().apply {
                moveTo(top, 0f)
                cubicTo(top, cy * 0.5f, stone, cy * 0.5f, stone, cy)
                cubicTo(stone, (cy + size.height) / 2, bottom, (cy + size.height) / 2, bottom, size.height)
            }
            road(p, path, 24.dp.toPx(), dashes(this))
            if (scene.water) {
                val x = size.width * (if (side < 0.5f) 0.14f else 0.86f)
                pond(p, x, size.height * 0.86f, 92.dp.toPx())
            }
            // Fundo: árvores menores e mais claras, para dar distância.
            tree(p, scene, number + 1, size.width * (1 - side), size.height * 0.42f, 54.dp.toPx(), 0)
            tree(p, scene, number + 2, size.width * (side + if (side < 0.5f) 0.10f else -0.10f), size.height * 0.36f, 48.dp.toPx(), 0)
            if (number % 3 == 0) mushroom(size.width * (1 - side), size.height * 0.90f, 16.dp.toPx())
        }
        Layer(
            Modifier.matchParentSize(),
            p,
            scene,
            number,
            motion = {
                transformOrigin = TransformOrigin(side, 0.9f)
                rotationZ = sin(time.floatValue * 1.1f + number) * 1.8f
            },
        ) {
            tree(p, scene, number, size.width * side, size.height * 0.80f, 118.dp.toPx(), 2)
            tree(p, scene, number + 1, size.width * (side + if (side < 0.5f) 0.11f else -0.11f), size.height * 0.95f, 62.dp.toPx(), 1)
        }
        Column(
            Modifier
                .align(Alignment.TopCenter)
                .offset(x = reach * here)
                .width(width)
                .heightIn(min = 164.dp)
                .padding(top = 14.dp, bottom = 10.dp)
                .testTag("lesson-$number")
                .clickable(touch, indication = null) { onLesson(row.lesson.id) }
                .clearAndSetSemantics {
                    contentDescription = label
                    role = Role.Button
                    onClick { onLesson(row.lesson.id); true }
                },
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Stepping(number, done, current, time)
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (current) Brand.blue else MaterialTheme.colorScheme.surface,
                contentColor = if (current) Color.White else MaterialTheme.colorScheme.onSurface,
                shadowElevation = 3.dp,
                border = if (focused) BorderStroke(3.dp, MaterialTheme.colorScheme.onSurface) else null,
                modifier = Modifier.padding(top = 4.dp),
            ) {
                Column(
                    Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Text(
                        row.lesson.title,
                        style = MaterialTheme.typography.labelMedium,
                        textAlign = TextAlign.Center,
                    )
                    if (locked) {
                        Text(
                            stringResource(R.string.account),
                            style = MaterialTheme.typography.labelSmall,
                            textAlign = TextAlign.Center,
                        )
                    }
                }
            }
        }
        if (current) {
            val beside = if (here > 0.15f) -1 else 1
            TouchableFlui(Modifier.align(Alignment.TopCenter).offset(x = reach * here + 82.dp * beside, y = 4.dp))
        }
    }
}

internal fun DrawScope.pond(p: Palette, x: Float, y: Float, width: Float) {
    val height = width * 0.34f
    drawOval(p.pathEdge, Offset(x - width * 0.53f, y - height * 0.56f), Size(width * 1.06f, height * 1.14f))
    drawOval(p.water, Offset(x - width / 2, y - height / 2), Size(width, height))
    drawLine(p.shine, Offset(x - width * 0.22f, y - height * 0.12f), Offset(x + width * 0.04f, y - height * 0.12f), height * 0.08f, StrokeCap.Round)
    drawLine(p.shine, Offset(x, y + height * 0.14f), Offset(x + width * 0.2f, y + height * 0.14f), height * 0.08f, StrokeCap.Round)
}

/** A pedra: dourada com folhas se concluída, azul e pulsando se é a atual, com musgo se falta. */
@Composable
private fun Stepping(number: Int, done: Boolean, current: Boolean, time: FloatState) {
    val p = palette()
    Box(Modifier.size(104.dp, 96.dp), contentAlignment = Alignment.TopCenter) {
        if (current) {
            Layer(
                Modifier.fillMaxSize(),
                motion = {
                    val beat = (time.floatValue * 0.8f) % 1f
                    scaleX = 1f + beat * 0.45f
                    scaleY = 1f + beat * 0.45f
                    alpha = 1f - beat
                },
            ) {
                drawOval(Color.White, Offset(12.dp.toPx(), 10.dp.toPx()), Size(80.dp.toPx(), 72.dp.toPx()), style = Stroke(4.dp.toPx()))
            }
        }
        Layer(Modifier.fillMaxSize(), p, done, current, number) { slab(p, done, current, number) }
        Box(Modifier.padding(top = 14.dp).size(64.dp, 56.dp), contentAlignment = Alignment.Center) {
            if (done) {
                Icon(Glyph.check, null, Modifier.size(38.dp), tint = Brand.navy)
            } else {
                Text(
                    number.toString(),
                    style = MaterialTheme.typography.headlineMedium,
                    color = when {
                        current -> Color.White
                        p.night -> Color.White
                        else -> Brand.navy
                    },
                )
            }
        }
    }
}

private fun DrawScope.slab(p: Palette, done: Boolean, current: Boolean, number: Int) {
    val top = when {
        done -> Brand.gold
        current -> Brand.blue
        p.night -> Color(0xFF47597C)
        else -> Color(0xFFE6ECF3)
    }
    val side = when {
        done -> Color(0xFFC28E00)
        current -> Color(0xFF02319F)
        p.night -> Color(0xFF26344F)
        else -> Color(0xFF93A3B8)
    }
    val face = Rect(Offset(14.dp.toPx(), 10.dp.toPx()), Size(76.dp.toPx(), 66.dp.toPx()))
    drawOval(p.shadow, Offset(face.left - 4.dp.toPx(), face.top + 24.dp.toPx()), Size(face.width + 8.dp.toPx(), face.height))
    drawOval(side, Offset(face.left, face.top + 12.dp.toPx()), face.size)
    drawRect(side, Offset(face.left, face.center.y), Size(face.width, 12.dp.toPx()))
    drawOval(top, face.topLeft, face.size)
    drawArc(
        Color.White.copy(alpha = 0.55f),
        200f,
        80f,
        false,
        face.topLeft + Offset(8.dp.toPx(), 7.dp.toPx()),
        Size(face.width - 16.dp.toPx(), face.height - 14.dp.toPx()),
        style = Stroke(4.dp.toPx(), cap = StrokeCap.Round),
    )
    if (current) drawOval(Color.White, face.topLeft, face.size, style = Stroke(4.dp.toPx()))
    fun leafAt(x: Float, y: Float, angle: Float, color: Color) = rotate(angle, Offset(x, y)) {
        drawOval(color, Offset(x - 5.dp.toPx(), y - 18.dp.toPx()), Size(10.dp.toPx(), 18.dp.toPx()))
    }
    if (done) {
        // Coroa de folhas dos dois lados.
        for (n in 0..2) {
            val y = face.center.y + (24 - n * 13).dp.toPx()
            val green = if (n % 2 == 0) Color(0xFF1E8A5F) else Color(0xFF45B97C)
            leafAt(face.left + (8 - n * 5).dp.toPx(), y, -70f + n * 22f, green)
            leafAt(face.right - (8 - n * 5).dp.toPx(), y, 70f - n * 22f, green)
        }
    } else if (!current) {
        // Musgo e um botão ainda fechado.
        val moss = if (p.night) Color(0xFF2E6B52) else Color(0xFF6DBB72)
        drawArc(moss, 20f, 110f, true, face.topLeft, face.size)
        drawOval(top, face.topLeft + Offset(4.dp.toPx(), 2.dp.toPx()), Size(face.width - 8.dp.toPx(), face.height - 12.dp.toPx()))
        val x = face.right - (if (number % 2 == 0) 4 else 70).dp.toPx()
        val y = face.top + 12.dp.toPx()
        leafAt(x, y + 6.dp.toPx(), -35f, moss)
        leafAt(x, y + 6.dp.toPx(), 35f, moss)
        drawOval(Color(0xFFFF9DBB), Offset(x - 5.dp.toPx(), y - 14.dp.toPx()), Size(10.dp.toPx(), 16.dp.toPx()))
    }
}

/** O Flui no ponto atual: respira, e pula e chama quando é tocado. */
@Composable
private fun TouchableFlui(modifier: Modifier) {
    val hop = remember { Animatable(0f) }
    var taps by remember { mutableIntStateOf(0) }
    var talking by remember { mutableStateOf(false) }
    val still = LocalReducedMotion.current
    val view = LocalView.current
    val scope = rememberCoroutineScope()
    val label = stringResource(R.string.flui_tap)
    val touch = remember { MutableInteractionSource() }
    val focused by touch.collectIsFocusedAsState()
    LaunchedEffect(taps) {
        if (taps == 0) return@LaunchedEffect
        talking = true
        delay(1800)
        talking = false
    }
    Box(modifier.size(84.dp, 96.dp)) {
        Layer(
            Modifier.fillMaxSize(),
            motion = {
                val t = hop.value
                alpha = sin(t * PI).toFloat()
                scaleX = 0.6f + t
                scaleY = 0.6f + t
            },
        ) {
            for (n in 0..6) {
                rotate(n * 51f) {
                    drawCircle(if (n % 2 == 0) Brand.gold else Brand.mint, 4.dp.toPx(), Offset(center.x, 6.dp.toPx()))
                }
            }
        }
        Flui(
            R.drawable.flui_acenando,
            84.dp,
            Modifier
                .testTag("flui-trail")
                .graphicsLayer {
                    val t = hop.value
                    translationY = -sin(t * PI).toFloat() * 30.dp.toPx()
                    rotationZ = sin(t * 2 * PI).toFloat() * 14f
                }
                .then(if (focused) Modifier.border(3.dp, MaterialTheme.colorScheme.onSurface, CircleShape) else Modifier)
                .clickable(touch, indication = null, onClickLabel = label) {
                    view.buzz(true)
                    taps++
                    if (!still) {
                        scope.launch {
                            hop.snapTo(0f)
                            hop.animateTo(1f, tween(700, easing = LinearEasing))
                            hop.snapTo(0f)
                        }
                    }
                }
                .semantics {
                    contentDescription = label
                    role = Role.Button
                },
        )
        if (talking) {
            Surface(
                shape = RoundedCornerShape(12.dp),
                color = MaterialTheme.colorScheme.surface,
                shadowElevation = 4.dp,
                modifier = Modifier.align(Alignment.BottomCenter).offset(y = 10.dp),
            ) {
                Text(
                    stringResource(R.string.flui_cheer),
                    Modifier.padding(horizontal = 8.dp, vertical = 4.dp).semantics { liveRegion = LiveRegionMode.Polite },
                    style = MaterialTheme.typography.labelMedium,
                )
            }
        }
    }
}

/** A clareira do fim: o caminho chega a um lago, com o marco da última unidade. */
@Composable
private fun EndRow(row: TrailRow.End, time: FloatState) {
    val p = palette()
    val scene = sceneFor(row.unit?.id)
    BoxWithConstraints(Modifier.fillMaxWidth().height(230.dp)) {
        val reach = reach(maxWidth)
        Layer(Modifier.matchParentSize(), p, scene, reach) {
            ground(p, scene, row.last + 1)
            val x = size.width / 2 + reach.toPx() * sway(row.last + 0.5f)
            val path = Path().apply {
                moveTo(x, 0f)
                cubicTo(x, size.height * 0.3f, size.width / 2, size.height * 0.25f, size.width / 2, size.height * 0.55f)
            }
            road(p, path, 24.dp.toPx(), dashes(this))
            pond(p, size.width / 2, size.height * 0.66f, 190.dp.toPx())
            landmark(p, scene.landmark, size.width * 0.20f, size.height * 0.56f, 92.dp.toPx())
        }
        Layer(
            Modifier.matchParentSize(),
            p,
            scene,
            motion = {
                transformOrigin = TransformOrigin(0.9f, 0.9f)
                rotationZ = sin(time.floatValue) * 1.2f
            },
        ) {
            tree(p, scene, 0, size.width * 0.90f, size.height * 0.78f, 140.dp.toPx(), 2)
            tree(p, scene, 1, size.width * 0.76f, size.height * 0.92f, 80.dp.toPx(), 1)
            tree(p, scene, 2, size.width * 0.07f, size.height * 0.96f, 96.dp.toPx(), 2)
        }
    }
}

/** Folhagem bem perto, nas bordas, que passa mais depressa que o caminho. */
@Composable
private fun BoxScope.Foliage(scene: Scene, scrolled: FloatState) {
    val p = palette()
    val still = LocalReducedMotion.current
    val tile = 420.dp
    BoxWithConstraints(Modifier.matchParentSize()) {
        val height = maxHeight + tile
        Layer(
            Modifier.fillMaxWidth().wrapContentHeight(Alignment.Top, unbounded = true).requiredHeight(height),
            p,
            scene,
            motion = { translationY = if (still) 0f else tiled(scrolled.floatValue, 1.3f, tile.toPx()) },
        ) {
            val step = tile.toPx()
            var y = step * 0.35f
            while (y < size.height) {
                clump(p, scene, -4.dp.toPx(), y, 1f)
                clump(p, scene, size.width + 4.dp.toPx(), y + step * 0.52f, -1f)
                y += step
            }
        }
    }
}

private fun DrawScope.clump(p: Palette, scene: Scene, x: Float, y: Float, side: Float) {
    val color = p.leaf(scene.hue, 2)
    val light = p.light(color)
    for ((n, angle) in listOf(35f, 62f, 90f, 118f, 148f).withIndex()) {
        val long = (if (n % 2 == 0) 30 else 22).dp.toPx()
        rotate(angle * side, Offset(x, y)) {
            drawOval(if (n % 2 == 0) color else light, Offset(x - 8.dp.toPx(), y - long), Size(16.dp.toPx(), long))
        }
    }
}

/** Vaga-lumes à noite; folhas e borboletas de dia. */
@Composable
private fun BoxScope.Critters(time: FloatState) {
    val p = palette()
    for (group in 0..1) {
        Layer(
            Modifier.matchParentSize(),
            p,
            group,
            motion = {
                val t = time.floatValue * (0.6f + group * 0.25f) + group * 3f
                translationX = sin(t) * 22.dp.toPx()
                translationY = sin(t * 1.7f) * 16.dp.toPx()
                if (p.night) alpha = 0.6f + 0.4f * sin(t * 2.3f)
                compositingStrategy = androidx.compose.ui.graphics.CompositingStrategy.ModulateAlpha
            },
        ) {
            for (n in 0..3) {
                val x = size.width * ((n * 29 + group * 43 + 7) % 97) / 97f
                val y = size.height * (0.22f + ((n * 41 + group * 19) % 67) / 100f)
                if (p.night) {
                    drawCircle(Brand.gold, 7.dp.toPx(), Offset(x, y), alpha = 0.20f)
                    drawCircle(Color(0xFFFFF3A0), 2.dp.toPx(), Offset(x, y))
                } else if (n == 0) {
                    butterfly(x, y, 8.dp.toPx(), if (group == 0) Color(0xFFF98037) else Color(0xFF7A6BF0))
                }
            }
        }
    }
}

private fun DrawScope.butterfly(x: Float, y: Float, s: Float, color: Color) {
    drawOval(color, Offset(x - s * 1.4f, y - s), Size(s * 1.3f, s * 1.1f))
    drawOval(color, Offset(x + s * 0.1f, y - s), Size(s * 1.3f, s * 1.1f))
    drawOval(color, Offset(x - s, y), Size(s * 0.9f, s * 0.8f))
    drawOval(color, Offset(x + s * 0.1f, y), Size(s * 0.9f, s * 0.8f))
    drawLine(Brand.navy, Offset(x, y - s * 0.8f), Offset(x, y + s * 0.8f), s * 0.22f, StrokeCap.Round)
}
