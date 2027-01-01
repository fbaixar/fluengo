// Onde o aplicativo guarda: preferências comuns e, para segredos, cifradas pelo Keystore.
package app.fluengo.data

import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.GeneralSecurityException
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

interface KeyValue {
    fun get(key: String): String?
    fun put(key: String, value: String?)
    fun keys(prefix: String): List<String>

    /** Várias mudanças numa edição só (`null` apaga): entram todas ou nenhuma. */
    fun commit(changes: Map<String, String?>)
}

class MemoryKeyValue(initial: Map<String, String> = emptyMap()) : KeyValue {
    private val map = initial.toSortedMap()
    fun snapshot(): Map<String, String> = map.toMap()
    override fun get(key: String) = map[key]
    override fun put(key: String, value: String?) {
        if (value == null) map.remove(key) else map[key] = value
    }
    override fun commit(changes: Map<String, String?>) = changes.forEach { (key, value) -> put(key, value) }
    override fun keys(prefix: String) = map.keys.filter { it.startsWith(prefix) }
}

class PrefsKeyValue(private val prefs: SharedPreferences) : KeyValue {
    override fun get(key: String) = prefs.getString(key, null)
    override fun put(key: String, value: String?) {
        prefs.edit().apply { if (value == null) remove(key) else putString(key, value) }.apply()
    }

    /** Só volta com o arquivo no disco: o que vai à rede já está gravado. */
    override fun commit(changes: Map<String, String?>) {
        val editor = prefs.edit()
        changes.forEach { (key, value) -> if (value == null) editor.remove(key) else editor.putString(key, value) }
        check(editor.commit()) { "Não foi possível gravar no aparelho." }
    }
    override fun keys(prefix: String) = prefs.all.keys.filter { it.startsWith(prefix) }.sorted()
}

/**
 * Valores cifrados com AES-GCM; a chave nasce no Android Keystore e não sai dele. O nome da
 * entrada entra na cifra, para um valor não valer no lugar de outro.
 */
class KeystoreKeyValue(private val prefs: SharedPreferences, private val alias: String = "fluengo.vault") : KeyValue {
    private fun key(): SecretKey {
        val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (store.getKey(alias, null) as? SecretKey)?.let { return it }
        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        generator.init(
            KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return generator.generateKey()
    }

    override fun get(key: String): String? {
        val saved = prefs.getString(key, null) ?: return null
        return try {
            val bytes = Base64.decode(saved, Base64.NO_WRAP)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, bytes, 0, 12))
            cipher.updateAAD(key.toByteArray(Charsets.UTF_8))
            String(cipher.doFinal(bytes, 12, bytes.size - 12), Charsets.UTF_8)
        } catch (e: GeneralSecurityException) {
            // Chave trocada ou valor estragado: é como não ter entrado.
            null
        } catch (e: IllegalArgumentException) {
            null
        }
    }

    override fun put(key: String, value: String?) {
        if (value == null) {
            prefs.edit().remove(key).apply()
            return
        }
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, key())
        cipher.updateAAD(key.toByteArray(Charsets.UTF_8))
        val bytes = cipher.iv + cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        prefs.edit().putString(key, Base64.encodeToString(bytes, Base64.NO_WRAP)).apply()
    }

    override fun commit(changes: Map<String, String?>) = changes.forEach { (key, value) -> put(key, value) }

    override fun keys(prefix: String) = prefs.all.keys.filter { it.startsWith(prefix) }.sorted()
}
