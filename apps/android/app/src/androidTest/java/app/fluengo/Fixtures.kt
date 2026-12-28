package app.fluengo

import android.graphics.Bitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.ComposeContentTestRule
import androidx.compose.ui.test.onRoot
import androidx.test.platform.app.InstrumentationRegistry
import app.fluengo.data.CourseDetail
import app.fluengo.data.LessonResponse
import app.fluengo.data.wireJson
import java.io.File
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject

/** Os dados de exemplo são os mesmos casos de paridade do TypeScript. */
object Fixtures {
    private val wire by lazy {
        val text = InstrumentationRegistry.getInstrumentation().context.assets
            .open("cases.json").bufferedReader().use { it.readText() }
        Json.parseToJsonElement(text).jsonObject.getValue("wire").jsonObject
    }

    private fun <T> read(serializer: KSerializer<T>, key: String) =
        wireJson.decodeFromJsonElement(serializer, wire.getValue(key))

    val lesson get() = read(LessonResponse.serializer(), "lesson")
    val course get() = read(CourseDetail.serializer(), "course")
}

fun text(id: Int, vararg args: Any): String =
    InstrumentationRegistry.getInstrumentation().targetContext.getString(id, *args)

/** Captura para a pasta que o Gradle copia para `build/outputs` no fim dos testes. */
fun ComposeContentTestRule.shot(name: String) {
    waitForIdle()
    val folder = InstrumentationRegistry.getArguments().getString("additionalTestOutputDir") ?: return
    val image = onRoot().captureToImage().asAndroidBitmap()
    File(folder, "$name.png").outputStream().use { image.compress(Bitmap.CompressFormat.PNG, 100, it) }
}
