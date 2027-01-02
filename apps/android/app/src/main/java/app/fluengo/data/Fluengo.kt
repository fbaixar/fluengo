// Quem está usando, o que já foi feito e o que falta enviar. Sem tela e sem classes do Android.
package app.fluengo.data

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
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

/**
 * Lição aberta. `run` e `turn` dão o `eventId` de cada resposta: retomar do que está gravado
 * repete os mesmos identificadores. `at`: hora da última gravação, em milissegundos.
 */
@Serializable
data class SavedRun(val run: String, val turn: Int, val session: Session, val at: Long = 0)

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
    private val version: String = "0",
) {
    /** Última resposta do servidor, guardada: sem internet, o idioma escolhido não se perde. */
    private var english by mutableStateOf(store.get("english") == "1")
    var englishEnabled: Boolean
        get() = english
        set(value) {
            store.put("english", if (value) "1" else null)
            english = value
        }
    private var italianUi by mutableStateOf(store.get("italianUi") == "1")
    var italianUiEnabled: Boolean
        get() = italianUi
        set(value) {
            store.put("italianUi", if (value) "1" else null)
            italianUi = value
        }
    private var italian by mutableStateOf(store.get("italian") == "1")
    var italianEnabled: Boolean
        get() = italian
        set(value) {
            store.put("italian", if (value) "1" else null)
            italian = value
        }
    var localeChecked = false
    val device = DeviceCredentials(vault)
    private val sending = Mutex()
    private val registering = Mutex()

    /** Muda a cada entrada, saída e exclusão. Observado: a tela registra o aparelho de novo. */
    var turn by mutableIntStateOf(0)
        private set
    private var registered: Pair<Int, String>? = null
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

    // Lido do Keystore uma vez: decifrar custa caro na linha principal. Observado: a tela aberta
    // percebe quando a sessão vence.
    private var cached: Lazy<String?> by mutableStateOf(lazy { vault.get("session.token") })

    var token: String?
        get() = cached.value
        private set(value) {
            vault.put("session.token", value)
            cached = lazyOf(value)
        }

    init {
        api.refused = ::expire
    }

    val signedIn get() = token != null

    /** A sessão venceu: a conta continua dona do que fez, até entrar de novo ou sair. */
    val expired get() = userId != null && token == null

    val knownDevice get() = device.knownDevice

    /** De quem é o que for feito agora. */
    val owner get() = userId ?: GUEST

    fun now(): String = clock().toString()
    fun newRun() = newId()

    /** O mesmo passo da mesma execução tem sempre o mesmo identificador. */
    fun eventId(seed: String) = java.util.UUID.nameUUIDFromBytes(seed.toByteArray()).toString()

    // Lição em andamento. Quem chama diz de quem ela é: a conta pode mudar no meio.

    private fun sessionKey(who: String, lessonId: String) = "lesson.$who.$lessonId"
    private fun speechKey(who: String, lessonId: String) = "speech.$who.$lessonId"

    fun savedRun(who: String, lessonId: String): SavedRun? = store.get(sessionKey(who, lessonId))?.let {
        runCatching { wireJson.decodeFromString(SavedRun.serializer(), it) }.getOrNull()
    }

    /** Uma execução nova não herda a fala que esperava na anterior. */
    fun startRun(who: String, saved: SavedRun) = store.commit(
        mapOf(
            sessionKey(who, saved.session.lessonId) to encode(saved),
            speechKey(who, saved.session.lessonId) to null,
        ),
    )

    private fun encode(saved: SavedRun) =
        wireJson.encodeToString(SavedRun.serializer(), saved.copy(at = clock().toEpochMilli()))

    /** Fala já dita que ainda não foi corrigida. */
    fun heard(who: String, lessonId: String): String? = store.get(speechKey(who, lessonId))

    fun keepHeard(who: String, lessonId: String, transcript: String?) =
        store.put(speechKey(who, lessonId), transcript)

    /** Grava a chave em ordem de hora e de chegada. */
    private fun queued(who: String, event: SyncEvent): Pair<String, String> {
        val key = "queue.$who.%013d-%06d-%s".format(clock().toEpochMilli(), sequence++, event.eventId)
        return key to wireJson.encodeToString(Queued.serializer(), Queued(who == GUEST, event))
    }

    /**
     * Tudo o que um passo muda, numa gravação só: a resposta, a conclusão, o XP de visitante e o
     * andamento (ou o fim) da lição. Devolve o XP quando a lição termina sem conta.
     */
    fun record(who: String, courseId: String, next: SavedRun, version: String, answer: SyncEvent?): Int? {
        val lessonId = next.session.lessonId
        val changes = mutableMapOf<String, String?>(speechKey(who, lessonId) to null)
        answer?.let { changes += queued(who, it) }
        var xp: Int? = null
        if (next.session.queue.isEmpty()) {
            val occurredAt = now()
            changes += queued(
                who,
                SyncEvent.LessonCompleted(eventId("${next.run}/completed"), lessonId, version, occurredAt),
            )
            if (who == GUEST) {
                val day = Instant.parse(occurredAt).atZone(zone()).toLocalDate().toString()
                val done = history()
                xp = lessonXp(done, lessonId, day)
                changes["guest.history"] =
                    wireJson.encodeToString(historySerializer, done + GuestLesson(lessonId, courseId, day, xp))
            }
            changes[sessionKey(who, lessonId)] = null
        } else {
            changes[sessionKey(who, lessonId)] = encode(next)
        }
        store.commit(changes)
        return xp
    }

    // Fila de envio.

    private fun queue(who: String) = store.keys("queue.$who.").sorted().mapNotNull { key ->
        store.get(key)?.let { saved ->
            runCatching { key to wireJson.decodeFromString(Queued.serializer(), saved) }.getOrNull()
        }
    }

    fun pending() = queue(owner).size

    /** Respostas da revisão que ainda não subiram, guardadas em nome de quem respondeu. */
    fun reviewOutbox(who: String = owner) = ReviewOutbox(store, who)

    /** Histórias abertas e lidas, por dono. */
    fun storyMarks() = StoryMarks(store)

    /** `true` quando não sobrou nada desta conta para enviar. */
    suspend fun flush(): Boolean = sending.withLock {
        while (true) {
            val account = userId ?: return@withLock false
            if (!signedIn) return@withLock false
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
                return@withLock false
            }
            // Só apaga o que o servidor respondeu, exatamente na ordem enviada. Aplicado, repetido
            // ou recusado é definitivo; resposta estranha ou curta não perde a fila local.
            val confirmed = results.size == batch.size && results.indices.all { index ->
                val result = results[index]
                result.eventId == batch[index].second.event.eventId &&
                    (result.status == "applied" || result.status == "duplicate" || result.status == "rejected")
            }
            if (!confirmed) return@withLock false
            store.commit(batch.associate { (key, _) -> key to null })
        }
        @Suppress("UNREACHABLE_CODE") false
    }

    // Progresso.

    private val historySerializer = ListSerializer(GuestLesson.serializer())

    private fun history(): List<GuestLesson> = store.get("guest.history")?.let {
        runCatching { wireJson.decodeFromString(historySerializer, it) }.getOrNull()
    }.orEmpty()

    @kotlinx.serialization.Serializable
    private data class Streak(val streak: Int)

    suspend fun shareStreak(): Int {
        val identity = owner
        val today = clock().atZone(zone()).toLocalDate()
        // As lições do visitante Android ficam no aparelho até a criação da conta.
        val local = if (identity == GUEST) history().mapTo(mutableSetOf()) { it.day } else emptySet()
        var start = today
        while (start.minusDays(1).toString() in local) start = start.minusDays(1)
        val body = api.call(
            "GET", "/streak?day=$start&completed=1", signed = true,
            headers = api.installed() + ("x-fluengo-expected-user" to identity),
        )
        val count = api.read(Streak.serializer(), body).streak
        check(count > 0 && owner == identity)
        return count + (today.toEpochDay() - start.toEpochDay()).toInt()
    }

    suspend fun progress(courseId: String): CourseProgress {
        val account = userId
        if (expired) throw ApiException(ApiException.Kind.SERVER, "UNAUTHENTICATED")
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

    /**
     * Registra esta instalação uma vez por abertura e por troca de conta ou de idioma. Nunca atrapalha: sem
     * resposta, devolve `false` e a próxima chamada tenta de novo.
     */
    suspend fun register(): Boolean = registering.withLock {
        val asked = turn
        val locale = language ?: return@withLock false
        if (registered == asked to locale) return@withLock true
        val answer = try {
            api.registerDevice(DeviceRegistration("android", version, locale), token, device.registrationToken)
        } catch (e: ApiException) {
            return@withLock false
        }
        // Alguém entrou, saiu ou excluiu a conta no meio: esta resposta não vale mais.
        if (turn != asked) return@withLock false
        if (!safeHeader(answer.token)) return@withLock false
        device.registrationToken = answer.token
        registered = asked to locale
        true
    }

    // Conta.

    suspend fun login(email: String, password: String) = adopt(api.login(email, password))

    suspend fun requestCodeWithValidity(email: String): CodeRequested = api.requestCode(email)

    suspend fun requestCode(email: String) = requestCodeWithValidity(email).requestId

    suspend fun requestPasswordReset(email: String) = api.requestPasswordReset(email, knownDevice).requestId

    suspend fun confirmPasswordReset(requestId: String, email: String, code: String, password: String) =
        adopt(api.confirmPasswordReset(requestId, email, code, password, knownDevice))

    suspend fun confirm(
        requestId: String,
        email: String,
        code: String,
        password: String,
        country: String? = null,
        community: Boolean = false,
        acceptance: Acceptance? = null,
    ) {
        adopt(api.confirm(requestId, email, code, password, acceptance))
        // O perfil público nasce aqui; se falhar, a conta continua valendo e o Perfil oferece de novo.
        try {
            api.setProfile(owner, country, community)
        } catch (e: ApiException) {
            // A conta já está criada no aparelho; a configuração fica para a tela de Comunidade.
        }
    }

    suspend fun changePassword(currentPassword: String, newPassword: String) {
        api.changePassword(owner, currentPassword, newPassword)
        // O servidor apaga os aparelhos conhecidos desta conta.
        device.knownDevice = null
    }

    suspend fun logoutAll() {
        api.logoutAll(owner)
        forgetSession()
        device.knownDevice = null
    }

    suspend fun accountDevices(): List<AccountDevice> = api.accountDevices()

    suspend fun disconnectDevice(target: AccountDevice) {
        api.disconnectDevice(owner, target.id)
        if (target.current) forgetSession()
    }

    suspend fun exportAccount(): String = api.exportAccount(owner)

    /** Apaga a conta no servidor e, no aparelho, tudo o que estava guardado em nome dela. */
    suspend fun deleteAccount(password: String) {
        api.deleteAccount(owner, password)
        val account = userId
        token = null
        val changes = mutableMapOf<String, String?>("account.id" to null, "account.email" to null)
        if (account != null) {
            for (prefix in listOf("queue.$account.", "lesson.$account.", "speech.$account.", "stories.$account.")) {
                for (key in store.keys(prefix)) changes[key] = null
            }
        }
        store.commit(changes)
        device.knownDevice = null
        device.registrationToken = null
        turn++
    }

    private fun safeAccountId(value: String) = value != GUEST && value.matches(Regex("^[A-Za-z0-9_-]{1,128}$"))

    // Token opaco do servidor: base64url/UUID, nunca espaço, quebra de linha ou separador de caminho.
    private fun safeHeader(value: String) = value.length <= 4096 && value.matches(Regex("^[A-Za-z0-9_-]+$"))

    /** O que foi feito sem conta passa a ser desta, uma vez só e numa gravação só. */
    private fun adopt(response: SessionResponse) {
        val id = response.user.id
        val fresh = response.token
        val known = response.deviceToken
        // Confere tudo antes de mexer em conta, fila ou credenciais.
        if (!safeAccountId(id) || fresh == null || !safeHeader(fresh) || (known != null && !safeHeader(known))) {
            throw ApiException(ApiException.Kind.INVALID)
        }
        val changes = mutableMapOf<String, String?>("account.id" to id, "account.email" to response.user.email)
        if (userId == null) {
            // Respostas e conclusões sobem todas, cada uma com o seu eventId.
            for (key in store.keys("queue.$GUEST.")) {
                changes["queue.$id." + key.removePrefix("queue.$GUEST.")] = store.get(key)
                changes[key] = null
            }
            adoptRuns(id, changes)
            changes["guest.history"] = null
        }
        store.commit(changes)
        response.deviceToken?.let { device.knownDevice = it }
        // Se o processo morrer antes daqui, a conta fica como sessão vencida e pede a senha.
        token = fresh
        turn++
    }

    /** Andamento e fala de uma lição andam juntos: fica um dos dois lados, nunca uma mistura. */
    private fun adoptRuns(id: String, changes: MutableMap<String, String?>) {
        val prefix = "lesson.$GUEST."
        for (lessonId in store.keys(prefix).map { it.removePrefix(prefix) }) {
            val guest = savedRun(GUEST, lessonId)
            val mine = savedRun(id, lessonId)
            if (guest != null && (mine == null || ahead(guest, mine))) {
                changes[sessionKey(id, lessonId)] = store.get(sessionKey(GUEST, lessonId))
                changes[speechKey(id, lessonId)] = store.get(speechKey(GUEST, lessonId))
            }
            changes[sessionKey(GUEST, lessonId)] = null
        }
        for (key in store.keys("speech.$GUEST.")) changes[key] = null
    }

    /**
     * Na mesma versão, vale quem tem menos passos pela frente; no empate, o mais recente. Versões
     * diferentes não se comparam por passos: a mais recente é a que ainda pode ser retomada.
     */
    private fun ahead(a: SavedRun, b: SavedRun): Boolean {
        val left = a.session.queue.size
        val right = b.session.queue.size
        if (a.session.lessonVersion == b.session.lessonVersion && left != right) return left < right
        return a.at > b.at
    }

    /** Só a sessão que foi recusada; uma entrada nova no meio do caminho fica. */
    private fun expire(refused: String) {
        if (token == refused) token = null
    }

    private fun forgetSession() {
        token = null
        userId = null
        email = null
        turn++
    }

    /** Confere na abertura se a sessão guardada ainda vale. Sem rede, continua como está. */
    suspend fun validateSession() {
        val sent = token ?: return
        if (api.currentSession().user?.id != userId) expire(sent)
    }

    /** Sair é escolha da pessoa: o que não subiu continua guardado em nome dela. */
    suspend fun logout() {
        if (signedIn) {
            flush()
            try {
                api.logout()
            } catch (e: ApiException) {
                // O aparelho esquece a sessão mesmo sem resposta.
            }
        }
        forgetSession()
    }
}
