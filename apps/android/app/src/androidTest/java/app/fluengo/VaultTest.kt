package app.fluengo

import android.content.Context
import androidx.test.platform.app.InstrumentationRegistry
import app.fluengo.data.KeystoreKeyValue
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

/** O Keystore de verdade: o que vai para o arquivo não é o token. */
class VaultTest {
    private val prefs = InstrumentationRegistry.getInstrumentation().targetContext
        .getSharedPreferences("vault-teste", Context.MODE_PRIVATE)

    @Test
    fun guardaCifradoEApaga() {
        KeystoreKeyValue(prefs).put("session.token", "segredo-de-teste")
        assertFalse(prefs.all.values.any { it.toString().contains("segredo-de-teste") })
        assertEquals("segredo-de-teste", KeystoreKeyValue(prefs).get("session.token"))

        KeystoreKeyValue(prefs).put("session.token", null)
        assertNull(KeystoreKeyValue(prefs).get("session.token"))
    }
}
