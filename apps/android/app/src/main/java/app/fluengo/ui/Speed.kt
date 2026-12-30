// Escolha da velocidade do áudio; vale a partir do próximo toque em ouvir.
package app.fluengo.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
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

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SpeedPicker() {
    val context = LocalContext.current
    var speed by remember { mutableFloatStateOf(readSpeed(context)) }
    Column(Modifier.fillMaxWidth()) {
        Text(stringResource(R.string.speed_label), style = MaterialTheme.typography.labelMedium)
        FlowRow(Modifier.selectableGroup(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SPEEDS.forEach { value ->
                FilterChip(
                    selected = value == speed,
                    onClick = {
                        saveSpeed(context, value)
                        speed = value
                    },
                    label = { Text(value.toString().removeSuffix(".0").replace('.', ',') + "x") },
                    modifier = Modifier.heightIn(min = 48.dp),
                )
            }
        }
    }
}
