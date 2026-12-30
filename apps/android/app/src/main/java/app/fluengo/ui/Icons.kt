// Ícones próprios em vetor, desenhados numa grade de 24, no lugar de emoji e sinais de texto.
package app.fluengo.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.unit.dp

private fun icon(name: String, fill: String? = null, line: String? = null): ImageVector {
    val builder = ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f)
    if (fill != null) builder.addPath(addPathNodes(fill), fill = SolidColor(Color.Black))
    if (line != null) {
        builder.addPath(
            addPathNodes(line),
            stroke = SolidColor(Color.Black),
            strokeLineWidth = 2.4f,
            strokeLineCap = StrokeCap.Round,
            strokeLineJoin = StrokeJoin.Round,
        )
    }
    return builder.build()
}

object Glyph {
    val menu by lazy { icon("menu", line = "M4 7H20M4 12H20M4 17H20") }
    val trail by lazy {
        icon(
            "trail",
            line = "M7 7a2 2 0 1 1-4 0a2 2 0 1 1 4 0zM7 7h10a3 3 0 0 1 0 6H7a3 3 0 0 0 0 6h10" +
                "M21 19a2 2 0 1 1-4 0a2 2 0 1 1 4 0z",
        )
    }
    val nest by lazy { icon("nest", line = "M2 13h20c-1 5-5 8-10 8S3 18 2 13zM8 13c0-6 2-9 4-9s4 3 4 9") }
    val trophy by lazy {
        icon(
            "trophy",
            line = "M8 3h8v4a4 4 0 0 1-8 0V3zM8 4H5v2a3 3 0 0 0 3 3M16 4h3v2a3 3 0 0 1-3 3M12 13v5M8 19h8",
        )
    }
    val book by lazy { icon("book", line = "M12 6Q7 3 2 5v14q5-2 10 1q5-3 10-1V5q-5-2-10 1v14") }
    val close by lazy { icon("close", line = "M6 6L18 18M18 6L6 18") }
    val check by lazy { icon("check", line = "M4.5 12.5L10 18L19.5 6.5") }
    val speaker by lazy {
        icon("speaker", fill = "M3 9h4l6-5v16l-6-5H3z", line = "M16.5 8.5Q19 12 16.5 15.5M19 5.5Q24 12 19 18.5")
    }
    val mic by lazy {
        icon(
            "mic",
            fill = "M12 2a3.5 3.5 0 0 1 3.5 3.5v6a3.5 3.5 0 0 1-7 0v-6A3.5 3.5 0 0 1 12 2z",
            line = "M5 11Q5 18 12 18Q19 18 19 11M12 18.5V22M8.5 22h7",
        )
    }
    val person by lazy {
        icon("person", fill = "M12 3a4.5 4.5 0 1 1 0 9a4.5 4.5 0 1 1 0-9zM3.5 21q1-7.5 8.5-7.5t8.5 7.5z")
    }
    val down by lazy { icon("down", line = "M6 9.5L12 15.5L18 9.5") }
    val leaf by lazy {
        icon("leaf", fill = "M20 4C9 4 4 9 4 15q0 2 1 4C8 13 11 11 15 9C11 12 8 16 7 20q1 .5 3 .5C18 20 21 12 20 4z")
    }
    val star by lazy {
        icon("star", fill = "M12 2l2.9 6.2l6.6.8l-4.9 4.6l1.3 6.6L12 16.9l-5.9 3.3l1.3-6.6L2.5 9l6.6-.8z")
    }
    val bulb by lazy {
        icon("bulb", fill = "M12 2a7 7 0 0 1 4 12.7V17H8v-2.3A7 7 0 0 1 12 2zM8.5 18.5h7V20h-7zM10 21h4v1.5h-4z")
    }
}
