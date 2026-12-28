// Endereço de um servidor escolhido no aparelho. Só a versão de teste usa isto; na de publicação o
// R8 não encontra quem chame e deixa de fora.
package app.fluengo.data

import java.io.IOException
import java.net.URI
import java.security.MessageDigest
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** Só `https`, sem usuário, pergunta ou âncora. Devolve sem a barra do fim, ou `null`. */
fun parseServer(text: String): String? {
    val trimmed = text.trim().trimEnd('/')
    val uri = runCatching { URI(trimmed) }.getOrNull() ?: return null
    if (!uri.scheme.equals("https", ignoreCase = true) || uri.host == null) return null
    if (uri.userInfo != null || uri.query != null || uri.fragment != null) return null
    return "https://" + trimmed.substringAfter("://")
}

/** É um Fluengo que responde? */
suspend fun serverAnswers(transport: Transport, base: String): Boolean = try {
    val response = transport.send(HttpRequest("GET", "$base/health", mapOf("Accept" to "application/json")))
    response.code == 200 &&
        wireJson.parseToJsonElement(response.body).jsonObject["status"]?.jsonPrimitive?.content == "ok"
} catch (e: IOException) {
    false
} catch (e: IllegalArgumentException) {
    false
}

/** Cada servidor guarda o que é seu separado: conta, token, fila e lições não se misturam. */
fun serverScope(base: String): String {
    val hash = MessageDigest.getInstance("SHA-256").digest(base.toByteArray())
    return "srv." + hash.take(8).joinToString("") { "%02x".format(it) } + "."
}

/** `shared`: chaves que valem para qualquer servidor. */
class ScopedKeyValue(
    private val inner: KeyValue,
    private val scope: String,
    private val shared: Set<String> = emptySet(),
) : KeyValue {
    private fun full(key: String) = if (key in shared) key else scope + key

    override fun get(key: String) = inner.get(full(key))
    override fun put(key: String, value: String?) = inner.put(full(key), value)
    override fun commit(changes: Map<String, String?>) = inner.commit(changes.mapKeys { full(it.key) })
    override fun keys(prefix: String) = inner.keys(scope + prefix).map { it.removePrefix(scope) }
}
