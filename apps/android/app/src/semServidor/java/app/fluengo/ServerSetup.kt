// Fora da versão de teste o endereço é o da compilação e não há tela para trocar.
package app.fluengo

import androidx.compose.runtime.Composable
import app.fluengo.data.KeyValue

object ServerSetup {
    fun connection(store: KeyValue, vault: KeyValue) = Connection(BuildConfig.API_URL, store, vault)

    @Composable
    fun Gate(content: @Composable (accountExtra: @Composable () -> Unit) -> Unit) = content {}
}
