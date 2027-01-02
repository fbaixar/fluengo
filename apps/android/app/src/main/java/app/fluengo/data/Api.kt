// Cliente da API. Sem `Origin` e sem cookie: a sessão vai só no cabeçalho Bearer.
package app.fluengo.data

import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okhttp3.Call
import okhttp3.Callback
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response

data class HttpRequest(
    val method: String,
    val url: String,
    val headers: Map<String, String>,
    val body: String? = null,
) {
    /** Sem corpo, cabeçalhos nem caminho: token e dados pessoais não aparecem em registros. */
    override fun toString(): String {
        val origin = runCatching {
            val uri = java.net.URI(url)
            val host = uri.host
            if (host == null) {
                null
            } else {
                val port = if (uri.port >= 0) ":${uri.port}" else ""
                "${uri.scheme}://$host$port"
            }
        }.getOrNull()
        return if (origin == null) "HttpRequest(method=$method)" else "HttpRequest(method=$method, url=$origin)"
    }
}

data class HttpResponse(val code: Int, val body: String) {
    /** O corpo pode conter dados da conta; só o tamanho aparece. */
    override fun toString(): String = "HttpResponse(code=$code, body=<${body.length} chars>)"
}

fun interface Transport {
    /** Lança [IOException] quando não há resposta. */
    suspend fun send(request: HttpRequest): HttpResponse
}

class OkHttpTransport : Transport {
    private val client = OkHttpClient.Builder()
        .callTimeout(15, TimeUnit.SECONDS)
        // O token não segue para outro endereço.
        .followRedirects(false)
        .followSslRedirects(false)
        .build()

    override suspend fun send(request: HttpRequest): HttpResponse = suspendCancellableCoroutine { done ->
        val builder = Request.Builder().url(request.url)
        request.headers.forEach { (name, value) -> builder.header(name, value) }
        val body = request.body?.toRequestBody("application/json".toMediaType())
        val empty = if (request.method == "POST" || request.method == "PUT") "".toRequestBody() else null
        val call = client.newCall(builder.method(request.method, body ?: empty).build())
        done.invokeOnCancellation { call.cancel() }
        call.enqueue(object : Callback {
            override fun onFailure(call: Call, e: IOException) = done.resumeWithException(e)

            override fun onResponse(call: Call, response: Response) {
                try {
                    response.use { done.resume(HttpResponse(it.code, it.body.string())) }
                } catch (e: IOException) {
                    done.resumeWithException(e)
                }
            }
        })
    }
}

class ApiException(
    val kind: Kind,
    val code: String? = null,
    /** Mensagem da API, já no idioma pedido. */
    val detail: String? = null,
) : Exception(code ?: kind.name) {
    enum class Kind { OFFLINE, SERVER, INVALID }
}

val wireJson = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
}

@Serializable
data class LocaleResponse(
    val locale: String? = null,
    val englishEnabled: Boolean = false,
    val italianEnabled: Boolean = false,
    val italianUiEnabled: Boolean = false,
)

class Api(
    /** Endereço do site; os áudios gravados ficam nele, fora de `/api`. */
    val base: String,
    private val transport: Transport,
    private val language: () -> String,
    private val token: () -> String?,
    private val device: () -> String?,
    /** Token do registro desta instalação; liga a sessão ao aparelho. */
    private val installation: () -> String? = { null },
) {
    /** Avisa qual credencial o servidor recusou numa chamada assinada. */
    var refused: ((String) -> Unit)? = null

    // `call`, `read`, `write` e `segment` servem às rotas de cada parte (`data/*Api.kt`).
    internal suspend fun call(
        method: String,
        path: String,
        body: String? = null,
        signed: Boolean = false,
        headers: Map<String, String> = emptyMap(),
    ): String {
        val bearer = if (signed) token() else null
        val all = buildMap {
            put("Accept-Language", language())
            put("Accept", "application/json")
            bearer?.let { put("Authorization", "Bearer $it") }
            putAll(headers)
        }
        val response = try {
            transport.send(HttpRequest(method, base + path, all, body))
        } catch (e: IOException) {
            throw ApiException(ApiException.Kind.OFFLINE)
        } catch (e: IllegalArgumentException) {
            // Endereço mal escrito na compilação.
            throw ApiException(ApiException.Kind.SERVER)
        }
        if (response.code !in 200..299) {
            val error = runCatching { wireJson.decodeFromString(ApiError.serializer(), response.body).error }.getOrNull()
            if (bearer != null && error?.code == "UNAUTHENTICATED") refused?.invoke(bearer)
            throw ApiException(ApiException.Kind.SERVER, error?.code, error?.message)
        }
        return response.body
    }

    internal fun <T> read(serializer: KSerializer<T>, body: String): T =
        try {
            wireJson.decodeFromString(serializer, body)
        } catch (e: IllegalArgumentException) {
            throw ApiException(ApiException.Kind.INVALID)
        }

    internal fun <T> write(serializer: KSerializer<T>, value: T) = wireJson.encodeToString(serializer, value)

    internal fun segment(value: String) = java.net.URLEncoder.encode(value, "UTF-8")

    private fun known() = device()?.let { mapOf("x-fluengo-device" to it) }.orEmpty()

    internal fun installed() = installationHeaders(installation())

    suspend fun locale(deviceLanguage: String): LocaleResponse =
        read(LocaleResponse.serializer(), call("GET", "/locale", headers = mapOf("Accept-Language" to deviceLanguage)))

    suspend fun courses(from: String) =
        read(CoursesResponse.serializer(), call("GET", "/courses?from=${segment(from)}")).courses

    suspend fun course(id: String) = read(CourseDetail.serializer(), call("GET", "/courses/${segment(id)}"))

    suspend fun lesson(id: String) = read(LessonResponse.serializer(), call("GET", "/lessons/${segment(id)}"))

    suspend fun speech(request: SpeechRequest) = read(
        SpeechResponse.serializer(),
        call("POST", "/grade/speech", write(SpeechRequest.serializer(), request)),
    ).result

    suspend fun login(email: String, password: String) = read(
        SessionResponse.serializer(),
        call("POST", "/session", write(LoginRequest.serializer(), LoginRequest(email, password, "android")), headers = known() + installed()),
    )

    suspend fun requestCode(email: String) = read(
        CodeRequested.serializer(),
        call("POST", "/account/registration", write(CodeRequest.serializer(), CodeRequest(email)), headers = known()),
    )

    suspend fun confirm(requestId: String, email: String, code: String, password: String, acceptance: Acceptance? = null) = read(
        SessionResponse.serializer(),
        call(
            "POST",
            "/account/registration/confirm",
            write(ConfirmRequest.serializer(), ConfirmRequest(requestId, email, code, password, "android", acceptance)),
            headers = known() + installed(),
        ),
    )

    suspend fun currentSession() = read(CurrentSession.serializer(), call("GET", "/session", signed = true, headers = installed()))

    suspend fun logout() {
        call("DELETE", "/session", signed = true)
    }

    suspend fun progress(course: String) = read(
        ProgressResponse.serializer(),
        call("GET", "/progress?course=${segment(course)}", signed = true),
    )

    suspend fun flui() = read(FluiResponse.serializer(), call("GET", "/flui", signed = true))

    suspend fun sync(owner: String, request: SyncRequest) = read(
        SyncResponse.serializer(),
        call(
            "POST",
            "/progress/sync",
            write(SyncRequest.serializer(), request),
            signed = true,
            headers = mapOf("x-fluengo-expected-user" to owner),
        ),
    ).results
}
