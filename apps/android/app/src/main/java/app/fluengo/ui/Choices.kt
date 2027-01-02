// Escolha do idioma de quem fala e do curso.
package app.fluengo.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import app.fluengo.R
import app.fluengo.data.Course

@Composable
fun Logo() {
    Box(Modifier.fillMaxWidth().padding(vertical = 8.dp), contentAlignment = Alignment.Center) {
        Image(painterResource(R.drawable.logo), stringResource(R.string.app_name), Modifier.width(180.dp))
    }
}

@Composable
private fun Choice(text: String, onClick: () -> Unit) {
    OutlinedButton(onClick, Modifier.fillMaxWidth().heightIn(min = 64.dp), shape = RoundedCornerShape(16.dp)) {
        Text(text, style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center)
    }
}

@Composable
fun LanguageScreen(englishEnabled: Boolean = false, italianUiEnabled: Boolean = false, onChoose: (String) -> Unit) {
    SceneScreen(hero = { Logo(); Flui(R.drawable.flui_acenando, 222.dp) }) {
        Title(stringResource(R.string.language_title), centered = true)
        Choice(stringResource(R.string.language_pt)) { onChoose("pt-BR") }
        Choice(stringResource(R.string.language_es)) { onChoose("es-CO") }
        if (italianUiEnabled) Choice("🇮🇹 Italiano") { onChoose("it-IT") }
        if (englishEnabled) Choice(stringResource(R.string.language_en)) { onChoose("en-US") }
        Text(stringResource(R.string.language_hint), Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
    }
}

@Composable
fun CoursesScreen(courses: List<Course>, onChoose: (Course) -> Unit, onLanguage: () -> Unit) {
    SceneScreen(
        hero = { Logo(); Flui(R.drawable.flui_lendo, 222.dp) },
        scene = sceneFor("es-co-a1-u06"),
    ) {
        Title(stringResource(R.string.courses_title), centered = true)
        courses.forEach { course -> Choice(course.title) { onChoose(course) } }
        LinkButton(stringResource(R.string.change_language), onLanguage, Modifier.fillMaxWidth())
    }
}
