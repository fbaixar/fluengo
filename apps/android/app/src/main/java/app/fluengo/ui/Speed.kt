// Escolha da velocidade do áudio; vale a partir do próximo toque em ouvir.
package app.fluengo.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import app.fluengo.R
import app.fluengo.device.SPEEDS
import app.fluengo.device.readSpeed
import app.fluengo.device.saveSpeed

private fun label(speed: Float) = speed.toString().removeSuffix(".0").replace('.', ',') + "x"

// Um botão só: a fileira de cinco opções sumia sob o rodapé em tela pequena ou fonte grande.
@Composable
fun SpeedPicker() {
    val context = LocalContext.current
    var speed by remember { mutableFloatStateOf(readSpeed(context)) }
    var open by remember { mutableStateOf(false) }
    Box {
        OutlinedButton(onClick = { open = true }, modifier = Modifier.heightIn(min = 48.dp)) {
            Text(stringResource(R.string.speed_label) + ": " + label(speed))
        }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            SPEEDS.forEach { value ->
                DropdownMenuItem(
                    text = { Text(label(value)) },
                    onClick = {
                        saveSpeed(context, value)
                        speed = value
                        open = false
                    },
                )
            }
        }
    }
}
