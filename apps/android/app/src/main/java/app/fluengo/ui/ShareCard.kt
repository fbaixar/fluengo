package app.fluengo.ui

import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.widget.Toast
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.core.content.FileProvider
import app.fluengo.R
import java.io.File
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@Composable
internal fun ShareCard(title: String, course: String, xp: Int?, accuracy: Int?, shareStreak: suspend () -> Int?) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val label = stringResource(R.string.card_share)
    val message = stringResource(R.string.card_learn_free) + " https://fluengo.org"
    LinkButton(label, {
        busy = true
        scope.launch {
            try {
                val streak = try {
                    kotlinx.coroutines.withTimeoutOrNull(3000L) { shareStreak() }
                } catch (e: CancellationException) {
                    throw e
                } catch (_: Exception) {
                    null
                }
                val file = withContext(Dispatchers.IO) { context.drawCard(title, course, xp, accuracy, streak) }
                val uri = FileProvider.getUriForFile(context, context.packageName + ".cards", file)
                val send = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    putExtra(Intent.EXTRA_STREAM, uri)
                    // Sem o ClipData, a tela de compartilhar nao recebe permissao para ler a imagem.
                    clipData = ClipData.newRawUri(null, uri)
                    putExtra(Intent.EXTRA_TEXT, message)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }
                context.startActivity(Intent.createChooser(send, label))
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                Toast.makeText(context, R.string.card_share_failed, Toast.LENGTH_SHORT).show()
            } finally {
                busy = false
            }
        }
    }, enabled = !busy)
}

private fun Context.drawCard(title: String, course: String, xp: Int?, accuracy: Int?, streak: Int?): File {
    val options = BitmapFactory.Options().apply { inMutable = true }
    val bitmap = checkNotNull(BitmapFactory.decodeResource(resources, R.drawable.cartao_conquista, options))
    val canvas = Canvas(bitmap)
    val night = Configuration().apply { uiMode = Configuration.UI_MODE_NIGHT_YES }
    createConfigurationContext(night).getDrawable(R.drawable.logo)!!.apply {
        setBounds(350, 82, 730, 209)
        draw(canvas)
    }
    val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    val gold = "#ffcf39"
    fun text(value: String, y: Int, size: Int, color: String = "#ffffff", x: Int = 540, heavy: Boolean = false, max: Int = 990) {
        paint.color = Color.parseColor(color)
        paint.typeface = Typeface.create(if (heavy) "sans-serif-black" else "sans-serif", Typeface.BOLD)
        paint.textSize = size.toFloat()
        val width = paint.measureText(value)
        if (width > max) paint.textSize *= max / width
        canvas.drawText(value, x.toFloat(), y.toFloat(), paint)
    }
    text(getString(R.string.done_title), 321, 112, gold, heavy = true)
    text(title, 411, 70)
    text(course, 483, 49, "#93deff")
    val stats = listOfNotNull(
        streak?.let { it.toString() to getString(if (it == 1) R.string.card_day else R.string.card_days) },
        xp?.let { it.toString() to "XP" },
        accuracy?.let { "$it%" to getString(R.string.card_accuracy) },
    )
    if (stats.isNotEmpty()) {
        paint.color = Color.parseColor("#102769")
        canvas.drawRoundRect(53f, 1310f, 1027f, 1513f, 46f, 46f, paint)
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = 3f
        paint.color = Color.parseColor("#3561b8")
        canvas.drawRoundRect(53f, 1310f, 1027f, 1513f, 46f, 46f, paint)
        paint.style = Paint.Style.FILL
        val width = 972 / stats.size
        stats.forEachIndexed { i, (value, label) ->
            val left = 54 + i * width
            if (i > 0) {
                paint.color = Color.parseColor("#4261a2")
                canvas.drawLine(left.toFloat(), 1357f, left.toFloat(), 1467f, paint)
            }
            text(value, 1420, 91, gold, left + width / 2, true, width - 34)
            text(label, 1480, 40, x = left + width / 2, max = width - 32)
        }
    }
    text(getString(R.string.card_learn_free), 1613, 65)
    paint.color = Color.parseColor("#1264ff")
    canvas.drawRoundRect(260f, 1652f, 820f, 1765f, 57f, 57f, paint)
    text("fluengo.org", 1730, 64, heavy = true)
    text(getString(R.string.card_get_app), 1839, 45, "#aedaff")
    val dir = File(cacheDir, "cards").apply { mkdirs() }
    val file = File.createTempFile("fluengo-", ".png", dir)
    file.outputStream().use { check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) }
    bitmap.recycle()
    return file
}
