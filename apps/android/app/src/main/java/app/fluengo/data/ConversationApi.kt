// Chamada com o Flui: o texto vai e volta, e nada fica guardado. Conversar pede conta; saber se o
// serviço está ligado, não.
package app.fluengo.data

import app.fluengo.domain.CallMessage
import app.fluengo.domain.CallNotice
import app.fluengo.domain.CallTurn
import kotlinx.serialization.Serializable

@Serializable
data class ConversationStatus(val enabled: Boolean, val maxTurns: Int, val maxSeconds: Int)

/** `callId` é sorteado a cada chamada: serve aos limites do servidor. */
@Serializable
data class ConversationRequest(val callId: String, val course: String, val messages: List<CallMessage>)

@Serializable
data class CallCorrection(val said: String, val better: String, val why: String)

@Serializable
data class CallWord(val word: String, val translation: String)

@Serializable
data class CallSummary(val corrections: List<CallCorrection>, val words: List<CallWord>)

fun callNotice(error: ApiException): CallNotice = when {
    error.kind == ApiException.Kind.OFFLINE -> CallNotice.OFFLINE
    error.code == "RATE_LIMITED" -> CallNotice.LIMIT
    else -> CallNotice.UNAVAILABLE
}

/** Servidor sem o serviço, ou com defeito, conta como desligado. Sem rede, lança. */
suspend fun Api.conversationStatus(): ConversationStatus =
    try {
        read(ConversationStatus.serializer(), call("GET", "/conversation/status"))
    } catch (e: ApiException) {
        if (e.kind == ApiException.Kind.OFFLINE) throw e
        ConversationStatus(enabled = false, maxTurns = 1, maxSeconds = 1)
    }

suspend fun Api.conversationTurn(request: ConversationRequest): CallTurn = read(
    CallTurn.serializer(),
    call("POST", "/conversation/turns", write(ConversationRequest.serializer(), request), signed = true),
)

suspend fun Api.conversationSummary(request: ConversationRequest): CallSummary = read(
    CallSummary.serializer(),
    call("POST", "/conversation/summary", write(ConversationRequest.serializer(), request), signed = true),
)
