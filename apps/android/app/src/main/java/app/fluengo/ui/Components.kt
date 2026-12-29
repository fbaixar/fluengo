package app.fluengo.ui

import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.annotation.DrawableRes
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.fluengo.R

/** Tela até as bordas; o conteúdo rola e o rodapé fica acima do teclado. */
@Composable
fun Page(
    modifier: Modifier = Modifier,
    header: @Composable () -> Unit = {},
    footer: (@Composable ColumnScope.() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Box(modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        LessonBackdrop(LocalScene.current)
        Column(
            Modifier.fillMaxSize()
            .windowInsetsPadding(WindowInsets.safeDrawing),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        header()
        Column(
            Modifier
                .weight(1f)
                .verticalScroll(rememberScrollState())
                .widthIn(max = 640.dp)
                .fillMaxWidth()
                .padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
            content = content,
        )
        if (footer != null) {
            Column(
                Modifier.widthIn(max = 640.dp).fillMaxWidth().padding(20.dp, 8.dp, 20.dp, 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(4.dp),
                content = footer,
            )
        }
    }
    }
}

@Composable
fun Title(text: String, modifier: Modifier = Modifier, centered: Boolean = false) {
    Text(
        text,
        modifier.fillMaxWidth().semantics { heading() },
        style = MaterialTheme.typography.headlineMedium,
        textAlign = if (centered) TextAlign.Center else TextAlign.Start,
    )
}

@Composable
fun PrimaryButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    Button(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(16.dp),
        modifier = modifier.fillMaxWidth().heightIn(min = 56.dp),
    ) {
        Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
    }
}

@Composable
fun LinkButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true) {
    TextButton(onClick = onClick, enabled = enabled, modifier = modifier.heightIn(min = 48.dp)) {
        Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
    }
}

/** Recado curto que o TalkBack anuncia quando aparece. */
@Composable
fun Status(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

/** O Flui respira de leve; parado quando o sistema pede menos movimento. */
@Composable
fun Flui(@DrawableRes pose: Int, size: Dp, modifier: Modifier = Modifier) {
    val phase = rememberAmbient()
    Image(
        painterResource(pose),
        contentDescription = null,
        modifier = modifier.size(size).graphicsLayer {
            val t = phase.floatValue
            val happy = pose == R.drawable.flui_comemorando
            translationY = if (happy) -kotlin.math.abs(kotlin.math.sin(t * 5f)) * 14.dp.toPx()
                else kotlin.math.sin(t * 2.5f) * 5.dp.toPx()
            rotationZ = kotlin.math.sin(t * if (happy) 5f else 2f) * if (happy) 9f else 3f
        },
    )
}

@Composable
fun Speech(@DrawableRes pose: Int, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Flui(pose, 96.dp)
        Column(
            Modifier
                .padding(start = 8.dp)
                .weight(1f)
                .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(16.dp))
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            content = content,
        )
    }
}

@Composable
fun Loading(modifier: Modifier = Modifier) {
    SceneScreen(hero = { Logo(); Flui(R.drawable.flui_pensando, 210.dp) }, modifier = modifier) {
        Title(stringResource(R.string.loading), centered = true)
    }
}

@Composable
fun Problem(
    title: String,
    text: String,
    retry: () -> Unit,
    modifier: Modifier = Modifier,
    back: (() -> Unit)? = null,
    retryLabel: String = stringResource(R.string.retry),
    backLabel: String = stringResource(R.string.back),
) {
    SceneScreen(
        modifier = modifier,
        scene = sceneFor("en-pre-a1-u03"),
        hero = { Flui(R.drawable.flui_pensando, 240.dp) },
    ) {
        Title(title, centered = true)
        Text(text, Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
        PrimaryButton(retryLabel, retry)
        if (back != null) LinkButton(backLabel, back, Modifier.fillMaxWidth())
    }
}

/** Vibração curta de acerto e erro; respeita a configuração do sistema. */
fun View.buzz(right: Boolean) {
    val effect = when {
        Build.VERSION.SDK_INT >= 30 && right -> HapticFeedbackConstants.CONFIRM
        Build.VERSION.SDK_INT >= 30 -> HapticFeedbackConstants.REJECT
        right -> HapticFeedbackConstants.VIRTUAL_KEY
        else -> HapticFeedbackConstants.LONG_PRESS
    }
    performHapticFeedback(effect)
}
