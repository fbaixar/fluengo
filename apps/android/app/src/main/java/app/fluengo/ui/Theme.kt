// Cores e fonte da marca, claro e escuro conforme o sistema, e a opção de reduzir movimento.
@file:OptIn(androidx.compose.ui.text.ExperimentalTextApi::class)

package app.fluengo.ui

import android.provider.Settings
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import app.fluengo.R

object Brand {
    val navy = Color(0xFF001443)
    val blue = Color(0xFF064EF5)
    val mint = Color(0xFF0CF3CF)
    val gold = Color(0xFFFFD400)
}

private val light = lightColorScheme(
    primary = Brand.blue,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDDE8FF),
    onPrimaryContainer = Brand.navy,
    secondary = Brand.mint,
    onSecondary = Brand.navy,
    tertiary = Brand.gold,
    onTertiary = Brand.navy,
    background = Color.White,
    onBackground = Brand.navy,
    surface = Color.White,
    onSurface = Brand.navy,
    surfaceVariant = Color(0xFFF1F7FF),
    onSurfaceVariant = Color(0xFF465976),
    outline = Color(0xFF697E99),
    outlineVariant = Color(0xFFCBD9EF),
    error = Color(0xFFA2231D),
    errorContainer = Color(0xFFFFE9E7),
    onErrorContainer = Color(0xFF5C0E0A),
)

private val dark = darkColorScheme(
    primary = Brand.mint,
    onPrimary = Brand.navy,
    primaryContainer = Color(0xFF17406B),
    onPrimaryContainer = Color.White,
    secondary = Brand.mint,
    onSecondary = Brand.navy,
    tertiary = Brand.gold,
    onTertiary = Brand.navy,
    background = Color(0xFF071939),
    onBackground = Color.White,
    surface = Color(0xFF071939),
    onSurface = Color.White,
    surfaceVariant = Color(0xFF122C53),
    onSurfaceVariant = Color(0xFFBDD1EE),
    outline = Color(0xFF8EAACF),
    outlineVariant = Color(0xFF385178),
    error = Color(0xFFFFB4AB),
    errorContainer = Color(0xFF5A1F2A),
    onErrorContainer = Color(0xFFFFDAD6),
)

private fun nunito(weight: Int) = Font(
    R.font.nunito,
    weight = FontWeight(weight),
    variationSettings = FontVariation.Settings(FontVariation.weight(weight)),
)

private val family = FontFamily(nunito(400), nunito(700))

private fun style(size: Int, height: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = family, fontSize = size.sp, lineHeight = height.sp, fontWeight = weight)

private val typography = Typography(
    headlineLarge = style(32, 40, FontWeight.Bold),
    headlineMedium = style(28, 36, FontWeight.Bold),
    titleLarge = style(22, 28, FontWeight.Bold),
    titleMedium = style(18, 24, FontWeight.Bold),
    bodyLarge = style(16, 24),
    bodyMedium = style(14, 20),
    labelLarge = style(16, 22, FontWeight.Bold),
    labelMedium = style(13, 18, FontWeight.Bold),
)

val LocalReducedMotion = compositionLocalOf { false }

@Composable
fun FluengoTheme(
    reducedMotion: Boolean? = null,
    content: @Composable () -> Unit,
) {
    val scale = androidx.compose.runtime.rememberCoroutineScope().coroutineContext[androidx.compose.ui.MotionDurationScale]
    val still = (reducedMotion ?: (scale?.scaleFactor == 0f)) ||
        !androidx.compose.ui.platform.LocalWindowInfo.current.isWindowFocused
    MaterialTheme(colorScheme = if (isSystemInDarkTheme()) dark else light, typography = typography) {
        // Sem isto o texto fica preto no escuro: as telas pintam o fundo sem `Surface`.
        CompositionLocalProvider(
            LocalReducedMotion provides still,
            LocalContentColor provides MaterialTheme.colorScheme.onBackground,
            content = content,
        )
    }
}
