// Convite para criar conta, no lugar do que o visitante não alcança.
package app.fluengo.ui

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import app.fluengo.R

enum class InviteTo(@param:StringRes val title: Int, @param:StringRes val text: Int) {
    LESSON(R.string.invite_lesson_title, R.string.invite_lesson_text),
    STORY(R.string.invite_story_title, R.string.invite_story_text),
    CALL(R.string.invite_call_title, R.string.invite_call_text),
}

@Composable
fun InviteScreen(to: InviteTo, account: () -> Unit, back: () -> Unit) {
    Page(
        footer = {
            PrimaryButton(stringResource(R.string.invite_action), account, Modifier.testTag("invite-account"))
            LinkButton(stringResource(R.string.back), back, Modifier.fillMaxWidth())
        },
    ) {
        Title(stringResource(to.title))
        Speech(R.drawable.flui_acenando) { Text(stringResource(to.text)) }
    }
}
