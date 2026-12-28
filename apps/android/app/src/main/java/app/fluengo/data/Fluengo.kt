// Quem está usando, o que já foi feito e o que falta enviar. Sem tela e sem classes do Android.
package app.fluengo.data

import app.fluengo.domain.GuestLesson
import app.fluengo.domain.Session
import app.fluengo.domain.lessonXp
import app.fluengo.domain.stageFor
import java.time.Instant
import java.time.ZoneId
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.serialization.Serializable
import kotlinx.serialization.builtins.ListSerializer

/** `guest`: feito antes da conta; sobe marcado, para o servidor juntar sem sobrepor. */
@Serializable
private data class Queued(val guest: Boolean, val event: SyncEvent)

data class CourseProgress(
    val xp: Int,
    val stage: String,
    val completed: Set<String>,
    /** Nome do filhote, só com conta. */
    val petName: String?,
)

private const val GUEST = "guest"
private const val BATCH = 200

class Fluengo(
    val api: Api,
    private val store: KeyValue,
    private val vault: KeyValue,
    private val clock: () -> Instant = Instant::now,
    private val zone: () -> ZoneId = ZoneId::systemDefault,
    private val newId: () -> String = { java.util.UUID.randomUUID().toString() },
) {
    val device = DeviceCredentials(vault)
    private val sending = Mutex()
    private var sequence = 0

    var language: String?
        get() = store.get("language")
        set(value) = store.put("language", value)

    var courseId: String?
        get() = store.get("course")
        set(value) = store.put("course", value)

    var userId: String?
        get() = store.get("account.id")
        private set(value) = store.put("account.id", value)

    var email: String?
        get() = store.get("account.email")
        private set(value) = store.put("account.email", value)

    var token: String?
        get() = vault.get("session.token")
        private set(value) = vault.put("session.token", value)

    val knownDevice get() = device.knownDevice

    private val owner get() = userId ?: GUEST

    fun now(): String = clock().toString()
    fun eventId() = newId()

    // Lição em andamento, de quem estuda.

    private fun sessionKey(lessonId: String, who: String = owner) = "lesson.$who.$lessonId"

    fun savedSession(lessonId: String): Session? = store.get(sessionKey(lessonId))?.let {
        runCatching { wireJson.decodeFromString(Session.serializer(), it) }.getOrNull()
    }

    fun saveSession(session: Session) =
        store.put(sessionKey(session.lessonId), wireJson.encodeToString(Session.serializer(), session))

    fun clearSession(lessonId: String) = store.put(sessionKey(lessonId), null)

    /** Fala já dita que ainda não foi corrigida. */
    fun heard(lessonId: String): String? = store.get("speech.$owner.$lessonId")

    fun keepHeard(lessonId: String, transcript: String?) = store.put("speech.$owner.$lessonId", transcript)

    // Fila de envio.

    /** Grava antes de qualquer envio; a chave ordena por hora e ordem de chegada. */
    fun enqueue(event: SyncEvent) {
        val key = "queue.$owner.%013d-%06d-%s".format(clock().toEpochMilli(), sequence++, event.eventId)
        store.put(key, wireJson.encodeToString(Queued.serializer(), Queued(owner == GUEST, event)))
    }

    private fun queue(who: String) = store.keys("queue.$who.").sorted().mapNotNull { key ->
        store.get(key)?.let { saved ->
            runCatching { key to wireJson.decodeFromString(Queued.serializer(), saved) }.getOrNull()
        }
    }

    fun pending() = queue(owner).size

    /** `true` quando não sobrou nada desta conta para enviar. */
    suspend fun flush(): Boolean = sending.withLock {
        while (true) {
            val account = userId ?: return@withLock false
            if (token == null) return@withLock false
            val waiting = queue(account)
            if (waiting.isEmpty()) return@withLock true
            val guest = waiting.first().second.guest
            val batch = waiting.takeWhile { it.second.guest == guest }.take(BATCH)
            val request = SyncRequest(
                guest = if (guest) true else null,
                timeZone = zone().id,
                events = batch.map { it.second.event },
            )
            val results = try {
                api.sync(account, request)
            } catch (e: ApiException) {
                // A fila fica: o mesmo eventId vai de novo, e o servidor não conta duas vezes.
                if (e.code == "UNAUTHENTICATED") forgetSession()
                return@withLock false
            }
            if (results.isEmpty()) return@withLock false
            // Na ordem do pedido; aplicado, repetido ou recusado, a resposta é definitiva.
            batch.zip(results).forEach { (item, _) -> store.put(item.first, null) }
        }
        @Suppress("UNREACHABLE_CODE") false
    }

    // Progresso.

    private val historySerializer = ListSerializer(GuestLesson.serializer())

    private fun history(): List<GuestLesson> = store.get("guest.history")?.let {
        runCatching { wireJson.decodeFromString(historySerializer, it) }.getOrNull()
    }.orEmpty()

    /** XP de quem estuda sem conta; com conta, `null`: quem calcula é o servidor. */
    fun completeLesson(courseId: String, lessonId: String, version: String): Int? {
        val occurredAt = now()
        enqueue(SyncEvent.LessonCompleted(eventId(), lessonId, version, occurredAt))
        if (userId != null) return null
        val day = Instant.parse(occurredAt).atZone(zone()).toLocalDate().toString()
        val done = history()
        val xp = lessonXp(done, lessonId, day)
        store.put("guest.history", wireJson.encodeToString(historySerializer, done + GuestLesson(lessonId, courseId, day, xp)))
        return xp
    }

    suspend fun progress(courseId: String): CourseProgress {
        val account = userId
        if (account == null) {
            val done = history()
            val own = done.filter { it.courseId == courseId }
            return CourseProgress(
                xp = own.sumOf { it.xp },
                stage = stageFor(done.sumOf { it.xp }, done.isNotEmpty()),
                completed = own.map { it.lessonId }.toSet(),
                petName = null,
            )
        }
        // O que ainda está na fila já aparece feito na trilha.
        val waiting = queue(account).mapNotNull { (it.second.event as? SyncEvent.LessonCompleted)?.lessonId }
        val server = api.progress(courseId)
        val flui = api.flui()
        return CourseProgress(server.xp, flui.stage, server.completedLessonIds.toSet() + waiting, flui.displayName)
    }

    // Conta.

    suspend fun login(email: String, password: String) = adopt(api.login(email, password))

    suspend fun requestCode(email: String) = api.requestCode(email).requestId

    suspend fun confirm(requestId: String, email: String, code: String, password: String) =
        adopt(api.confirm(requestId, email, code, password))

    /** O que foi feito sem conta passa a ser desta, uma vez só. */
    private fun adopt(response: SessionResponse) {
        val id = response.user.id
        val wasGuest = userId == null
        token = response.token ?: throw ApiException(ApiException.Kind.INVALID)
        response.deviceToken?.let { device.knownDevice = it }
        userId = id
        email = response.user.email
        if (!wasGuest) return
        for (key in store.keys("queue.$GUEST.")) {
            store.put("queue.$id." + key.removePrefix("queue.$GUEST."), store.get(key))
            store.put(key, null)
        }
        for (prefix in listOf("lesson", "speech")) {
            for (key in store.keys("$prefix.$GUEST.")) {
                val mine = "$prefix.$id." + key.removePrefix("$prefix.$GUEST.")
                if (store.get(mine) == null) store.put(mine, store.get(key))
                store.put(key, null)
            }
        }
        store.put("guest.history", null)
    }

    private fun forgetSession() {
        token = null
        userId = null
        email = null
    }

    /** Confere na abertura se a sessão guardada ainda vale. Sem rede, continua como está. */
    suspend fun validateSession() {
        if (token == null) {
            if (userId != null) forgetSession()
            return
        }
        if (api.currentSession().user?.id != userId) forgetSession()
    }

    suspend fun logout() {
        flush()
        try {
            api.logout()
        } catch (e: ApiException) {
            // O aparelho esquece a sessão mesmo sem resposta.
        }
        forgetSession()
    }
}
