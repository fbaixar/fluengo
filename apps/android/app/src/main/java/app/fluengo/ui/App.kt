// Liga as telas aos dados e ao aparelho: navegação, carregamento, rede, voz e microfone.
package app.fluengo.ui

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.only
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import app.fluengo.R
import kotlinx.coroutines.delay
import app.fluengo.data.LocaleResponse
import app.fluengo.ITALIAN_UI_SCREENS
import app.fluengo.ENGLISH_SCREENS
import app.fluengo.data.Acceptance
import app.fluengo.data.ApiException
import app.fluengo.data.Course
import app.fluengo.data.Fluengo
import app.fluengo.data.LessonResponse
import app.fluengo.data.LessonRun
import app.fluengo.data.LessonState
import app.fluengo.data.MARKETING_TEXT_VERSION
import app.fluengo.data.MarketingRequest
import app.fluengo.data.isItalianCourse
import app.fluengo.device.HearingFailure
import app.fluengo.device.Recognizer
import app.fluengo.device.Voice
import app.fluengo.device.isOnline
import app.fluengo.device.onlineFlow
import app.fluengo.domain.Answer
import app.fluengo.domain.Line
import app.fluengo.domain.WordTiming
import app.fluengo.domain.needsAccount
import app.fluengo.domain.parseDialogueTimings
import app.fluengo.domain.recordedTimingsName
import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

internal sealed interface Load<out T> {
    data object Waiting : Load<Nothing>
    data class Ready<T>(val value: T) : Load<T>
    data class Failed(val error: ApiException) : Load<Nothing>
}

/** Carrega ao entrar; se falhar, tenta de novo quando a rede volta ou no botão. */
@Composable
internal fun <T> loading(key: Any, reconnects: Int, block: suspend () -> T): Pair<Load<T>, () -> Unit> {
    var attempt by remember(key) { mutableIntStateOf(0) }
    var state by remember(key) { mutableStateOf<Load<T>>(Load.Waiting) }
    LaunchedEffect(key, attempt) {
        state = Load.Waiting
        state = try {
            Load.Ready(block())
        } catch (e: ApiException) {
            Load.Failed(e)
        }
    }
    LaunchedEffect(reconnects) { if (state is Load.Failed) attempt++ }
    val retry: () -> Unit = { attempt++ }
    return state to retry
}

@Composable
internal fun <T> Loaded(load: Pair<Load<T>, () -> Unit>, back: (() -> Unit)? = null, content: @Composable (T) -> Unit) {
    when (val state = load.first) {
        Load.Waiting -> Loading()
        is Load.Ready -> content(state.value)
        is Load.Failed -> {
            val offline = state.error.kind == ApiException.Kind.OFFLINE
            Problem(
                stringResource(if (offline) R.string.offline_title else R.string.error_title),
                if (offline) {
                    stringResource(R.string.offline_text)
                } else {
                    state.error.detail ?: stringResource(R.string.error_server)
                },
                load.second,
                back = back,
            )
        }
    }
}

/** A lição sobrevive à rotação e à troca de tema; o que foi feito já está guardado. */
class LessonModel(
    private val app: Fluengo,
    courseId: String,
    content: LessonResponse,
) : ViewModel() {
    var state by mutableStateOf<LessonState?>(null)
        private set
    var speech by mutableStateOf(SpeechUi())
    var sent by mutableStateOf(false)
        private set
    private val run = LessonRun(app, courseId, content) { next ->
        state = next
        if (next.finished) send()
    }

    val owner get() = run.owner

    init {
        state = run.state
    }

    private fun send() {
        viewModelScope.launch { sent = app.flush() }
    }

    fun seen(stepId: String) = run.seen(stepId)
    fun answer(answer: Answer) = run.answer(answer)
    fun skip() {
        speech = SpeechUi()
        run.skipSpeech()
    }

    fun proceed() {
        speech = SpeechUi()
        run.proceed()
    }

    fun check(transcript: String, failure: (ApiException) -> String) {
        if (speech.checking) return
        speech = SpeechUi(checking = true)
        viewModelScope.launch {
            speech = try {
                run.speak(transcript)
                SpeechUi()
            } catch (e: ApiException) {
                SpeechUi(message = failure(e))
            }
        }
    }
}

private suspend fun downloadTimings(url: String): String? = withContext(Dispatchers.IO) {
    runCatching {
        val connection = URL(url).openConnection() as HttpURLConnection
        try {
            connection.connectTimeout = 5_000
            connection.readTimeout = 5_000
            connection.instanceFollowRedirects = false
            if (connection.responseCode != HttpURLConnection.HTTP_OK) {
                null
            } else {
                connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            }
        } finally {
            connection.disconnect()
        }
    }.getOrNull()
}

/** Os tempos ficam ao lado dos áudios gravados; qualquer falta esconde o recurso. */
private suspend fun loadDialogueTimings(
    base: String,
    locale: String,
    lines: List<Line>,
): List<List<WordTiming>>? {
    val bodies = lines.map { line ->
        downloadTimings("$base/audio/$locale/${recordedTimingsName(line.target, line.speaker)}")
    }
    return parseDialogueTimings(lines, bodies)
}

@Composable
private fun LessonRoute(
    level: String?,
    app: Fluengo,
    voice: Voice,
    course: Course,
    content: LessonResponse,
    exit: () -> Unit,
    account: () -> Unit,
    signUp: () -> Unit,
    questions: () -> Unit,
) {
    val model = viewModel(key = content.version) { LessonModel(app, course.id, content) }
    var reporting by rememberSaveable { mutableStateOf(false) }
    var reportStep by rememberSaveable { mutableStateOf<String?>(null) }
    // Outra conta no aparelho: esta execução não grava mais nada, então volta para a trilha.
    LaunchedEffect(app.owner) { if (model.owner != app.owner) exit() }
    val context = LocalContext.current
    val recognizer = remember { Recognizer(context) }
    fun silence() {
        recognizer.stop()
        voice.stop()
        if (model.speech.listening) model.speech = SpeechUi()
    }
    DisposableEffect(Unit) { onDispose { silence() } }
    LifecycleEventEffect(Lifecycle.Event.ON_STOP) { silence() }

    val offlineText = stringResource(R.string.offline_text)
    val changed = stringResource(R.string.lesson_changed)
    val serverError = stringResource(R.string.error_server)
    fun explain(e: ApiException) = when {
        e.kind == ApiException.Kind.OFFLINE -> offlineText
        e.code == "LESSON_CHANGED" -> changed
        else -> e.detail ?: serverError
    }

    val language = stringResource(
        when (course.locale) {
            "en-US" -> R.string.language_en
            "es-CO" -> R.string.language_es_name
            "it-IT" -> R.string.language_it
            else -> R.string.language_pt_name
        },
    )
    val failures = mapOf(
        HearingFailure.NONE to stringResource(R.string.speak_none),
        HearingFailure.UNAVAILABLE to stringResource(R.string.speak_unavailable),
        HearingFailure.LANGUAGE to stringResource(R.string.speak_language, language),
        HearingFailure.DENIED to stringResource(R.string.speak_denied),
        HearingFailure.NETWORK to offlineText,
    )

    fun listen() {
        voice.stop()
        model.speech = SpeechUi(listening = true)
        recognizer.listen(
            course.locale,
            heard = { text ->
                model.speech = SpeechUi()
                model.check(text, ::explain)
            },
            failed = { model.speech = SpeechUi(message = failures.getValue(it)) },
        )
    }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) listen() else model.speech = SpeechUi(message = failures.getValue(HearingFailure.DENIED))
    }

    val state = model.state ?: return
    val lesson = content.lesson
    CompositionLocalProvider(LocalScene provides sceneFor(lesson.unitId)) {
    LessonScreen(
        course,
        lesson.title,
        lesson.goal,
        state,
        model.speech,
        Outcome(app.userId != null, model.sent, app.expired),
        LessonActions(
            shareStreak = app::shareStreak,
            exit = exit,
            seen = { stepId ->
                voice.stop()
                model.seen(stepId)
            },
            answer = model::answer,
            proceed = {
                voice.stop()
                model.proceed()
            },
            // O microfone só é pedido no toque.
            speakNow = {
                if (!recognizer.available()) {
                    model.speech = SpeechUi(message = failures.getValue(HearingFailure.UNAVAILABLE))
                } else if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
                    PackageManager.PERMISSION_GRANTED
                ) {
                    listen()
                } else {
                    permission.launch(Manifest.permission.RECORD_AUDIO)
                }
            },
            sendHeard = { state.heard?.let { model.check(it, ::explain) } },
            skipSpeech = {
                silence()
                model.skip()
            },
            listen = { text, done -> voice.speak(text, course.locale, done) },
            listenAs = { text, speaker, done -> voice.speak(text, course.locale, done, speaker = speaker) },
            timings = { lines -> loadDialogueTimings(app.api.base, course.locale, lines) },
            listenDialogue = { lines, onLine, onPosition, onDone ->
                voice.speakDialogue(lines, course.locale, onLine, onPosition, onDone)
            },
            stopAudio = { voice.stop() },
            say = { text, studied -> voice.speak(text, if (studied) course.locale else course.from, {}) },
            account = account,
            signUp = signUp,
            questions = questions,
            report = { stepId ->
                reportStep = stepId
                reporting = true
            },
        ),
        level = level,
    )
    if (reporting) {
        ErrorReportDialog(
            app = app,
            courseId = course.id,
            lessonId = lesson.id,
            lessonVersion = content.version,
            stepId = reportStep,
            onClose = { reporting = false },
        )
    }
    }
}

@Composable
private fun AccountRoute(
    app: Fluengo,
    extra: @Composable () -> Unit,
    back: () -> Unit,
    startCreating: Boolean = false,
) {
    // O pedido de código sobrevive à troca de tema ou rotação; senha e código, não.
    var request by rememberSaveable { mutableStateOf<String?>(null) }
    var requestDeadline by rememberSaveable { mutableStateOf<Long?>(null) }
    var resetRequest by rememberSaveable { mutableStateOf<String?>(null) }
    fun signed(requestId: String? = null, deadline: Long? = null) = AccountUi(
        email = app.email.takeIf { app.signedIn },
        requestId = requestId,
        requestDeadline = deadline,
        resetId = resetRequest,
        expired = app.expired,
        known = app.email,
    )
    var state by remember { mutableStateOf(signed(request, requestDeadline)) }
    val scope = rememberCoroutineScope()
    val offline = stringResource(R.string.offline_text)
    val serverError = stringResource(R.string.error_server)
    fun act(block: suspend () -> Unit) {
        if (state.busy) return
        state = state.copy(busy = true, error = null)
        scope.launch {
            state = try {
                block()
                state.copy(busy = false)
            } catch (e: ApiException) {
                val text = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                state.copy(busy = false, error = text)
            }
        }
    }
    AccountScreen(
        state,
        AccountActions(
            back = back,
            login = { email, password ->
                act {
                    app.login(email, password)
                    app.flush()
                    back()
                }
            },
            requestCode = { email ->
                act {
                    val requested = app.requestCodeWithValidity(email)
                    request = requested.requestId
                    requestDeadline = System.currentTimeMillis() + requested.expiresInSeconds * 1000L
                    state = state.copy(
                        requestId = request,
                        requestDeadline = requestDeadline,
                    )
                }
            },
            confirm = { email, code, password ->
                act {
                    app.confirm(state.requestId.orEmpty(), email, code, password)
                    app.flush()
                    back()
                }
            },
            restart = {
                request = null
                requestDeadline = null
                resetRequest = null
                state = signed()
            },
            logout = {
                act {
                    app.logout()
                    request = null
                    requestDeadline = null
                    resetRequest = null
                    state = signed()
                }
            },
            requestReset = { email ->
                act {
                    resetRequest = app.requestPasswordReset(email)
                    state = state.copy(resetId = resetRequest)
                }
            },
            confirmReset = { email, code, password ->
                act {
                    app.confirmPasswordReset(state.resetId.orEmpty(), email, code, password)
                    app.flush()
                    back()
                }
            },
            confirmWithProfile = { email, code, password, country, community, marketing ->
                act {
                    // O botão só libera com a caixa dos 18 anos marcada.
                    val acceptance = Acceptance(true, MarketingRequest(marketing, MARKETING_TEXT_VERSION))
                    app.confirm(state.requestId.orEmpty(), email, code, password, country, community, acceptance)
                    app.flush()
                    back()
                }
            },
        ),
        extra,
        startCreating = startCreating,
    )
}

@Composable
fun FluengoRoot(app: Fluengo, accountExtra: @Composable () -> Unit = {}) {
    val activity = LocalActivity.current as ComponentActivity
    val deviceLanguage = android.content.res.Resources.getSystem().configuration.locales[0].toLanguageTag()
    val deviceItalian = deviceLanguage.startsWith("it", true)
    val deviceEnglish = deviceLanguage.startsWith("en", true)
    // Aparelhos em inglês ou italiano aguardam a primeira resposta do servidor.
    var ready by remember(app) {
        mutableStateOf(
            app.localeChecked || ((app.englishEnabled || !deviceEnglish) && (app.italianUiEnabled || !deviceItalian)),
        )
    }
    // Muda só quando a resposta do servidor troca o idioma: a navegação recomeça na tela certa.
    var shown by rememberSaveable { mutableStateOf(app.language.orEmpty()) }
    LaunchedEffect(app) {
        if (app.localeChecked) return@LaunchedEffect
        launch {
            delay(3_000)
            ready = true
        }
        var result: LocaleResponse? = null
        while (result == null) {
            result = try {
                app.api.locale(deviceLanguage)
            } catch (e: ApiException) {
                // Sem resposta, vale o que já se sabia; tenta de novo.
                ready = true
                delay(30_000)
                null
            }
        }
        app.localeChecked = true
        app.italianUiEnabled = result.italianUiEnabled
        app.englishEnabled = result.englishEnabled
        app.italianEnabled = result.italianEnabled
        if (!result.italianEnabled && isItalianCourse(app.courseId)) app.courseId = null
        val preferences = activity.getSharedPreferences("fluengo", android.content.Context.MODE_PRIVATE)
        val allowedItalian = preferences.getString(ITALIAN_UI_SCREENS, null) == "1"
        preferences.edit().putString(ITALIAN_UI_SCREENS, if (result.italianUiEnabled) "1" else null).apply()
        val wasAllowed = preferences.getString(ENGLISH_SCREENS, null) == "1"
        preferences.edit().putString(ENGLISH_SCREENS, if (result.englishEnabled) "1" else null).apply()
        // Lido antes de apagar a escolha: a tela precisa ser recriada se a autorização mudar.
        val before = app.language
        val wasEnglish = before == "en-US"
        if (!result.italianUiEnabled && app.courseId?.endsWith("-it") == true) app.courseId = null
        if (before == "it-IT" && !result.italianUiEnabled) {
            app.language = null
            app.courseId = null
        } else if (result.italianUiEnabled && before == null && deviceItalian && result.locale == "it-IT") {
            app.language = "it-IT"
        } else if (!result.englishEnabled && wasEnglish) {
            app.language = null
            app.courseId = null
        } else if (result.englishEnabled && app.language == null && deviceEnglish && result.locale == "en-US") {
            app.language = "en-US"
        }
        if (app.language != before) shown = app.language.orEmpty()
        if (allowedItalian != result.italianUiEnabled && (before == "it-IT" || deviceItalian) ||
            wasAllowed != result.englishEnabled && (wasEnglish || app.language == "en-US" || deviceEnglish)) {
            activity.recreate()
        } else {
            ready = true
        }
    }
    if (!ready) return
    key(shown) { FluengoContent(app, accountExtra) }
}

@Composable
private fun FluengoContent(app: Fluengo, accountExtra: @Composable () -> Unit) {
    val context = LocalContext.current
    val activity = LocalActivity.current as ComponentActivity
    val navigation = rememberNavController()
    val scope = rememberCoroutineScope()
    var online by remember { mutableStateOf(context.isOnline()) }
    var reconnects by remember { mutableIntStateOf(0) }
    val voice = remember { Voice(context, app.api.base) }
    DisposableEffect(voice) { onDispose { voice.shutdown() } }
    LaunchedEffect(Unit) { context.onlineFlow().collect { online = it } }
    LaunchedEffect(online) {
        if (!online) return@LaunchedEffect
        reconnects++
        try {
            app.validateSession()
            app.flush()
        } catch (e: ApiException) {
            // Sem resposta, a sessão e a fila ficam como estão.
        }
    }
    LaunchedEffect(online, app.turn) { if (online) app.register() }
    val focus = LocalFocusManager.current

    fun home() {
        if (!navigation.popBackStack("trail", false)) navigation.navigate("trail")
    }
    val screens = Screens(
        app,
        voice,
        reconnects = { reconnects },
        open = { navigation.navigate(it) { launchSingleTop = true } },
        back = { navigation.popBackStack() },
        home = ::home,
    )

    val route = navigation.currentBackStackEntryAsState().value?.destination?.route
    // Sem rede a tela é coberta: a barra sai, para o teclado não chegar nela.
    val tab = online && isTab(route)

    // Calculado uma vez: mudar o início refaria a navegação.
    val start = remember {
        when {
            app.language == null -> "language"
            app.courseId == null -> "courses"
            else -> "trail"
        }
    }

    Box(Modifier.fillMaxSize()) {
        // Coberta pela tela sem internet, nada se mexe por baixo.
        CompositionLocalProvider(LocalReducedMotion provides (LocalReducedMotion.current || !online)) {
        Column(if (online) Modifier else Modifier.clearAndSetSemantics {}) {
        NavHost(
            navigation,
            startDestination = start,
            // A barra já ocupa o espaço de baixo da navegação do sistema; deitado, o lado continua livre.
            modifier = Modifier.weight(1f)
                .then(
                    if (tab) {
                        Modifier.consumeWindowInsets(WindowInsets.navigationBars.only(WindowInsetsSides.Bottom))
                    } else {
                        Modifier
                    },
                ),
        ) {
            composable("language") {
                LanguageScreen(app.englishEnabled, app.italianUiEnabled) { language ->
                    app.language = language
                    app.courseId = null
                    navigation.navigate("courses") { popUpTo(0) }
                    // As telas seguem a escolha, não o idioma do aparelho.
                    activity.recreate()
                }
            }
            composable("courses") {
                val load = loading("courses", reconnects) { app.api.courses(app.language ?: "pt-BR") }
                Loaded(load) { courses ->
                    CoursesScreen(
                        courses,
                        onChoose = {
                            app.courseId = it.id
                            navigation.navigate("trail") { popUpTo(0) }
                        },
                        onLanguage = { navigation.navigate("language") },
                    )
                }
            }
            composable("trail") {
                val courseId = app.courseId.orEmpty()
                val load = loading(courseId, reconnects) {
                    val detail = app.api.course(courseId)
                    app.flush()
                    val progress = try {
                        app.progress(courseId)
                    } catch (e: ApiException) {
                        if (e.code != "UNAUTHENTICATED") throw e
                        app.validateSession()
                        app.progress(courseId)
                    }
                    detail to progress
                }
                val failed = load.first as? Load.Failed
                if (failed?.error?.code == "UNAUTHENTICATED" && app.expired) {
                    // O que foi feito continua em nome da conta: entrar de novo envia; sair guarda.
                    Problem(
                        stringResource(R.string.expired_title),
                        stringResource(R.string.expired_text),
                        retry = { navigation.navigate("account") },
                        back = {
                            scope.launch {
                                app.logout()
                                load.second()
                            }
                        },
                        retryLabel = stringResource(R.string.sign_in),
                        backLabel = stringResource(R.string.sign_out),
                    )
                } else Loaded(load, back = { navigation.navigate("courses") }) { (detail, progress) ->
                    TrailScreen(
                        detail,
                        progress,
                        onLesson = { navigation.navigate("lesson/$it") { launchSingleTop = true } },
                        onCourses = { navigation.navigate("courses") },
                        onMenu = { navigation.navigate("menu") { launchSingleTop = true } },
                        guest = app.userId == null,
                    )
                }
            }
            composable("lesson/{id}") { entry ->
                val id = entry.arguments?.getString("id").orEmpty()
                val load = loading(id, reconnects) {
                    app.api.course(app.courseId.orEmpty()) to app.api.lesson(id)
                }
                Loaded(load, back = ::home) { (detail, content) ->
                    val lessons = detail.units.flatMap { unit -> unit.lessons.map { it.id } }
                    if (needsAccount(app.userId != null, lessons, id)) {
                        InviteScreen(InviteTo.LESSON, { navigation.navigate("account-create") }, ::home)
                    } else {
                        LessonRoute(
                            detail.units.find { it.id == content.lesson.unitId }?.level,
                            app,
                            voice,
                            detail.course,
                            content,
                            ::home,
                            account = { navigation.navigate("account") },
                            signUp = { navigation.navigate("account-create") },
                            questions = { navigation.navigate("questions/$id") { launchSingleTop = true } },
                        )
                    }
                }
            }
            features(screens)
            composable("account") { AccountRoute(app, accountExtra, { navigation.popBackStack() }) }
            composable("account-create") {
                AccountRoute(app, accountExtra, { navigation.popBackStack() }, startCreating = true)
            }
        }
        if (tab) {
            TabBar(route) { next ->
                if (next == route) {
                    // Já está nela: empilhar outra igual prenderia o Voltar.
                } else if (next == "trail") {
                    home()
                } else {
                    navigation.navigate(next) {
                        popUpTo("trail")
                        launchSingleTop = true
                    }
                }
            }
        }
        }
        }
        if (!online) {
            LaunchedEffect(Unit) { focus.clearFocus(force = true) }
            // Cobre a tela sem desmontá-la: a lição continua onde estava.
            BackHandler { activity.moveTaskToBack(true) }
            CompositionLocalProvider(LocalReducedMotion provides true) {
                Problem(
                    stringResource(R.string.offline_title),
                    stringResource(R.string.offline_text),
                    retry = { scope.launch { online = context.isOnline() } },
                )
            }
        }
    }
}
