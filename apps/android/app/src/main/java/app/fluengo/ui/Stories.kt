// Histórias: lista com estado de leitura, leitura com tradução ao toque, áudio, perguntas e fim.
package app.fluengo.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.ApiException
import app.fluengo.data.Course
import app.fluengo.data.Fluengo
import app.fluengo.data.Story
import app.fluengo.data.StoryAnswer
import app.fluengo.data.StoryCompletedRequest
import app.fluengo.data.StoryMarks
import app.fluengo.data.StoryQuestion
import app.fluengo.data.StoryResponse
import app.fluengo.data.StoryScene
import app.fluengo.data.StoryState
import app.fluengo.data.StorySummary
import app.fluengo.data.completeStory
import app.fluengo.data.stories
import app.fluengo.data.story
import app.fluengo.data.storyNeedsAccount
import kotlinx.coroutines.launch

internal val storiesMenu = listOf(
    MenuEntry(R.string.stories_title, R.string.stories_menu, "stories"),
)

@Composable
internal fun levelLabel(level: String): String =
    if (level == "pre-a1") stringResource(R.string.level_pre_a1) else level.uppercase()

@Composable
private fun languageName(locale: String): String = stringResource(
    when (locale) {
        "en-US" -> R.string.language_en
        "es-CO" -> R.string.language_es_name
        "it-IT" -> R.string.language_it
        else -> R.string.language_pt_name
    },
)

internal fun NavGraphBuilder.storiesRoutes(screens: Screens) {
    composable("stories") {
        val app = screens.app
        val courseId = app.courseId.orEmpty()
        val journal = remember(app) { app.storyMarks() }
        var revision by remember { mutableIntStateOf(0) }
        LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { revision++ }
        val load = loading("stories:$courseId:${app.owner}", screens.reconnects()) {
            app.api.course(courseId) to app.api.stories(courseId)
        }
        Loaded(load, back = screens.back) { (detail, stories) ->
            val marks = remember(stories, app.owner, courseId, revision) {
                stories.associate { it.id to journal.state(app.owner, courseId, it.id) }
            }
            StoriesScreen(
                course = detail.course,
                stories = stories,
                marks = marks,
                onOpen = { id ->
                    // Sem conta a história fica bloqueada: não marca como começada.
                    if (app.userId != null) journal.opened(app.owner, courseId, id)
                    screens.open("story/$id")
                },
                onBack = screens.back,
            )
        }
    }
    composable("story/{id}") { entry ->
        val app = screens.app
        if (app.userId == null) {
            InviteScreen(InviteTo.STORY, { screens.open("account") }, screens.back)
            return@composable
        }
        val id = entry.arguments?.getString("id").orEmpty()
        val courseId = app.courseId.orEmpty()
        val journal = remember(app) { app.storyMarks() }
        val load = loading("story:$id:$courseId:${app.owner}", screens.reconnects()) {
            val detail = app.api.course(courseId)
            detail.course to app.api.story(id)
        }
        Loaded(load, back = screens.back) { (course, content) ->
            if (content.story.course != course.id) {
                Problem(
                    stringResource(R.string.stories_not_found_title),
                    stringResource(R.string.stories_not_found_text),
                    load.second,
                    back = screens.back,
                )
            } else {
                StoryRoute(app, screens, course, content, journal)
            }
        }
    }
}

/** O que a tela desenha; o modelo abaixo guarda a cena, a resposta e o envio durante a rotação. */
data class StoryUi(
    val scene: Int = 0,
    val answer: StoryAnswer = StoryAnswer(),
    val delivery: StoryDelivery? = null,
    val xp: Int? = null,
    val signIn: Boolean = false,
)

enum class StoryDelivery { SENDING, SAVED, FAILED }

class StoryActions(
    val exit: () -> Unit,
    val next: () -> Unit,
    val retry: () -> Unit,
    val account: () -> Unit,
    val speak: (String, (Boolean) -> Unit) -> Unit,
    val stop: () -> Unit,
    val answer: (StoryAnswer) -> Unit = {},
    /** Como `speak`, dizendo qual personagem fala: cada um tem a própria voz gravada. */
    val speakAs: (String, String, (Boolean) -> Unit) -> Unit = { text, _, done -> speak(text, done) },
)

internal class StoryModel(private val app: Fluengo, private val content: StoryResponse) : ViewModel() {
    private val owner = app.owner
    var ui by mutableStateOf(StoryUi())
        private set
    private var request: StoryCompletedRequest? = null
    private var sending = false

    fun next() {
        if (ui.delivery != null || sending) return
        val scenes = content.story.scenes.size
        if (ui.scene + 1 < scenes) {
            ui = ui.copy(scene = ui.scene + 1, answer = StoryAnswer())
        } else {
            finish()
        }
    }

    fun updateAnswer(value: StoryAnswer) {
        if (ui.delivery == null) ui = ui.copy(answer = value)
    }

    private fun finish() {
        // Sem conta dá para ler; o XP e a conclusão enviada ficam para quem tem conta.
        if (app.userId == null) {
            ui = ui.copy(delivery = StoryDelivery.SAVED)
            return
        }
        request = StoryCompletedRequest(
            eventId = app.newRun(),
            course = content.story.course,
            storyId = content.story.id,
            occurredAt = app.now(),
        )
        send()
    }

    fun retry() {
        if (ui.delivery == StoryDelivery.FAILED) send()
    }

    /** Ao voltar da conta, reenvia a conclusão guardada se a sessão tinha vencido. */
    fun resume() {
        if (ui.delivery == StoryDelivery.FAILED && ui.signIn && app.signedIn) send()
    }

    private fun send() {
        val pending = request ?: return
        if (sending) return
        sending = true
        ui = ui.copy(delivery = StoryDelivery.SENDING, signIn = false)
        viewModelScope.launch {
            ui = try {
                val response = app.api.completeStory(owner, pending)
                ui.copy(delivery = StoryDelivery.SAVED, xp = response.xpAwarded)
            } catch (e: ApiException) {
                ui.copy(delivery = StoryDelivery.FAILED, signIn = storyNeedsAccount(e))
            }
            sending = false
        }
    }
}

@Composable
private fun StoryRoute(app: Fluengo, screens: Screens, course: Course, content: StoryResponse, journal: StoryMarks) {
    val story = content.story
    val model: StoryModel = viewModel(key = "story:${story.id}:${content.version}:${app.owner}") {
        StoryModel(app, content)
    }
    LaunchedEffect(story.id, app.owner) { journal.opened(app.owner, story.course, story.id) }
    LaunchedEffect(model.ui.delivery) {
        if (model.ui.delivery == StoryDelivery.SAVED) journal.read(app.owner, story.course, story.id)
    }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { model.resume() }
    val voice = screens.voice
    DisposableEffect(voice) { onDispose { voice.stop() } }
    StoryScreen(
        story = story,
        targetLocale = course.locale,
        ui = model.ui,
        signedIn = app.userId != null,
        actions = StoryActions(
            exit = {
                voice.stop()
                screens.back()
            },
            next = {
                voice.stop()
                model.next()
            },
            retry = model::retry,
            account = {
                voice.stop()
                screens.open("account")
            },
            speak = { text, done -> voice.speak(text, course.locale, done) },
            stop = { voice.stop() },
            answer = model::updateAnswer,
            speakAs = { text, speaker, done -> voice.speak(text, course.locale, done, speaker = speaker) },
        ),
    )
}

@Composable
fun StoriesScreen(
    course: Course,
    stories: List<StorySummary>,
    marks: Map<String, StoryState>,
    onOpen: (String) -> Unit,
    onBack: () -> Unit,
) {
    Page {
        LinkButton(stringResource(R.string.back), onBack)
        Title(stringResource(R.string.stories_title))
        Text(course.title, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (stories.isEmpty()) {
            Speech(R.drawable.flui_lendo) {
                Text(stringResource(R.string.stories_empty))
            }
        } else {
            stories.forEach { story ->
                StoryCard(story, marks[story.id] ?: StoryState.NEW) { onOpen(story.id) }
            }
        }
    }
}

@Composable
private fun StoryCard(story: StorySummary, state: StoryState, onClick: () -> Unit) {
    val level = levelLabel(story.level)
    val stateLabel = stringResource(
        when (state) {
            StoryState.NEW -> R.string.stories_state_new
            StoryState.READING -> R.string.stories_state_reading
            StoryState.READ -> R.string.stories_state_read
        },
    )
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth().testTag("story-${story.id}"),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Flui(R.drawable.flui_lendo, 64.dp)
            Column(
                Modifier.padding(start = 12.dp).weight(1f),
                verticalArrangement = Arrangement.spacedBy(2.dp),
            ) {
                Text(
                    stringResource(R.string.stories_meta, level, story.minutes),
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.primary,
                )
                Text(story.title.target, style = MaterialTheme.typography.titleMedium)
                Text(story.title.pt, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    story.summary,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Text(stateLabel, style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
fun StoryScreen(
    story: Story,
    targetLocale: String,
    ui: StoryUi,
    signedIn: Boolean,
    actions: StoryActions,
) {
    val delivery = ui.delivery
    if (delivery != null) {
        StoryDone(story, ui, delivery, signedIn, actions)
        return
    }
    val scene = story.scenes.getOrNull(ui.scene) ?: return
    key(ui.scene) {
        StorySceneView(story, scene, ui.scene, targetLocale, ui.answer, actions)
    }
}

@Composable
private fun StoryDone(
    story: Story,
    ui: StoryUi,
    delivery: StoryDelivery,
    signedIn: Boolean,
    actions: StoryActions,
) {
    val title = stringResource(
        when (delivery) {
            StoryDelivery.SENDING -> R.string.stories_delivery_sending
            StoryDelivery.SAVED -> R.string.stories_delivery_saved
            StoryDelivery.FAILED -> R.string.stories_delivery_failed
        },
    )
    val pose = if (delivery == StoryDelivery.SAVED) R.drawable.flui_comemorando else R.drawable.flui_pensando
    Page {
        Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            Flui(pose, 160.dp)
        }
        Title(title, centered = true)
        Text(
            story.title.pt,
            Modifier.fillMaxWidth(),
            textAlign = TextAlign.Center,
        )
        val xp = ui.xp
        if (delivery == StoryDelivery.SAVED && signedIn && xp != null) {
            Text(
                stringResource(R.string.xp_counter, xp),
                Modifier.fillMaxWidth(),
                textAlign = TextAlign.Center,
                style = MaterialTheme.typography.titleLarge,
            )
        }
        when {
            delivery == StoryDelivery.SENDING -> Status(stringResource(R.string.stories_saving))
            delivery == StoryDelivery.FAILED && ui.signIn ->
                Status(stringResource(R.string.stories_save_expired))
            delivery == StoryDelivery.FAILED -> Status(stringResource(R.string.stories_save_failed))
            !signedIn -> Status(stringResource(R.string.stories_guest_xp))
            else -> Status(stringResource(R.string.stories_saved_status))
        }
        if (delivery == StoryDelivery.FAILED) {
            if (ui.signIn) {
                PrimaryButton(stringResource(R.string.sign_in), actions.account)
            } else {
                PrimaryButton(stringResource(R.string.stories_retry_send), actions.retry)
            }
            LinkButton(
                stringResource(R.string.stories_back_to_stories),
                actions.exit,
                Modifier.fillMaxWidth(),
            )
        } else {
            PrimaryButton(stringResource(R.string.stories_back_to_stories), actions.exit)
            if (delivery == StoryDelivery.SAVED && !signedIn) {
                LinkButton(
                    stringResource(R.string.sign_up),
                    actions.account,
                    Modifier.fillMaxWidth(),
                )
            }
        }
    }
}

@Composable
private fun StorySceneView(
    story: Story,
    scene: StoryScene,
    sceneIndex: Int,
    targetLocale: String,
    initialAnswer: StoryAnswer,
    actions: StoryActions,
) {
    val total = story.scenes.size
    val question: StoryQuestion? = scene.question
    var open by remember { mutableStateOf(setOf<Int>()) }
    var showGlossary by remember { mutableStateOf(false) }
    var answer by remember { mutableStateOf(initialAnswer) }
    val resolved = question == null || answer.resolved
    var playing by remember { mutableStateOf<String?>(null) }
    var failed by remember { mutableStateOf<Pair<String, String>?>(null) }
    var run by remember { mutableIntStateOf(0) }
    val language = languageName(targetLocale)
    val progressLabel = stringResource(R.string.stories_scenes_read)
    // Em tela pequena o resultado nasce abaixo do que está à vista: a página vai até ele.
    val feedback = remember { BringIntoViewRequester() }
    LaunchedEffect(answer.asked, answer.misses, answer.resolved) {
        if (!answer.asked && answer.misses == 0 && !answer.resolved) return@LaunchedEffect
        withFrameNanos { }
        feedback.bringIntoView()
    }

    fun setAnswer(next: StoryAnswer) {
        answer = next
        actions.answer(next)
    }

    fun halt() {
        run += 1
        actions.stop()
    }

    fun stop() {
        halt()
        playing = null
        failed = null
    }

    /** Cada par é o texto e quem o diz. */
    fun play(key: String, texts: List<Pair<String, String>>) {
        halt()
        val mine = run
        playing = key
        failed = null
        fun say(index: Int) {
            if (mine != run) return
            if (index >= texts.size) {
                playing = null
                return
            }
            val (text, speaker) = texts[index]
            actions.speakAs(text, speaker) { ok ->
                if (mine == run) {
                    if (ok && index + 1 < texts.size) {
                        say(index + 1)
                    } else {
                        playing = null
                        if (!ok) failed = key to text
                    }
                }
            }
        }
        say(0)
    }

    DisposableEffect(Unit) {
        onDispose {
            run += 1
            actions.stop()
        }
    }

    Page(
        footer = {
            PrimaryButton(
                text = stringResource(
                    when {
                        !resolved -> R.string.check
                        sceneIndex + 1 < total -> R.string.continue_
                        else -> R.string.stories_finish
                    },
                ),
                onClick = {
                    if (question != null && !resolved) {
                        setAnswer(answer.check(question.answerId))
                    } else {
                        halt()
                        actions.next()
                    }
                },
            )
        },
    ) {
        LinkButton(stringResource(R.string.stories_exit), { halt(); actions.exit() })
        Text(
            story.title.target,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Title(stringResource(R.string.stories_scene_of, sceneIndex + 1, total))
        val progress = sceneIndex.toFloat() / total.coerceAtLeast(1)
        LinearProgressIndicator(
            progress = { progress },
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 10.dp)
                .semantics { contentDescription = progressLabel },
        )
        if (sceneIndex == 0) {
            Text(stringResource(R.string.stories_tip), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        val sceneKey = "scene"
        TextButton(
            onClick = {
                if (playing == sceneKey) stop()
                else play(sceneKey, scene.lines.map { (it.say ?: it.target) to it.speaker })
            },
            modifier = Modifier.testTag("story-scene-audio"),
        ) {
            Icon(if (playing == sceneKey) Glyph.close else Glyph.speaker, null, Modifier.size(20.dp))
            Text(
                stringResource(
                    if (playing == sceneKey) R.string.stories_stop_audio else R.string.stories_listen_scene,
                ),
                Modifier.padding(start = 8.dp),
            )
        }
        val sceneFailure = failed
        if (sceneFailure != null && sceneFailure.first == sceneKey) {
            Status(stringResource(R.string.voice_failed, language, sceneFailure.second))
        }
        SpeedPicker()

        scene.lines.forEachIndexed { index, line ->
            val speaker = if (line.speaker == "narration") {
                stringResource(R.string.stories_narration)
            } else {
                story.characters.firstOrNull { it.id == line.speaker }?.name ?: line.speaker
            }
            val lineOpen = index in open
            Surface(
                onClick = { open = if (lineOpen) open - index else open + index },
                shape = RoundedCornerShape(16.dp),
                color = if (line.speaker == "narration") {
                    MaterialTheme.colorScheme.surface
                } else {
                    MaterialTheme.colorScheme.surfaceVariant
                },
                modifier = Modifier.fillMaxWidth().testTag("story-line-$index"),
            ) {
                Column(
                    Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Text(
                        speaker,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.primary,
                    )
                    Text(line.target, style = MaterialTheme.typography.bodyLarge)
                    Text(
                        stringResource(
                            if (lineOpen) R.string.stories_hide_translation else R.string.stories_see_translation,
                        ),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (lineOpen) {
                        Text(line.pt, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
            val lineKey = "line-$index"
            val lineFailure = failed
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                TextButton(
                    onClick = {
                        if (playing == lineKey) stop()
                        else play(lineKey, listOf((line.say ?: line.target) to line.speaker))
                    },
                    modifier = Modifier.testTag("story-listen-$index"),
                ) {
                    Icon(Glyph.speaker, null, Modifier.size(20.dp))
                    Text(
                        stringResource(
                            if (playing == lineKey) R.string.stories_listening else R.string.stories_listen,
                        ),
                        Modifier.padding(start = 8.dp),
                    )
                }
            }
            if (lineFailure != null && lineFailure.first == lineKey) {
                Status(stringResource(R.string.voice_failed, language, lineFailure.second))
            }
            if (index != scene.lines.lastIndex) {
                Box(Modifier.heightIn(min = 4.dp))
            }
        }

        if (story.glossary.isNotEmpty()) {
            LinkButton(
                stringResource(if (showGlossary) R.string.stories_hide_glossary else R.string.stories_glossary),
                { showGlossary = !showGlossary },
            )
            if (showGlossary) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    story.glossary.forEach { pair ->
                        Column(
                            Modifier
                                .fillMaxWidth()
                                .background(MaterialTheme.colorScheme.surfaceVariant, RoundedCornerShape(12.dp))
                                .padding(10.dp),
                        ) {
                            Text(pair.target, style = MaterialTheme.typography.titleMedium)
                            Text(pair.pt, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }
        }

        if (question != null) {
            Text(
                question.prompt,
                Modifier.fillMaxWidth(),
                style = MaterialTheme.typography.titleMedium,
            )
            if (question.type == "listen") {
                val questionKey = "question"
                val questionText = question.target.orEmpty()
                TextButton(
                    onClick = {
                        if (playing == questionKey) stop()
                        else {
                            // A pergunta repete uma fala da cena: toca com a voz de quem falou.
                            val line = scene.lines.firstOrNull { it.target == question.target }
                            val said = if (line == null) questionText to "" else (line.say ?: line.target) to line.speaker
                            play(questionKey, listOf(said))
                        }
                    },
                    modifier = Modifier.testTag("story-question-audio"),
                ) {
                    Icon(Glyph.speaker, null, Modifier.size(20.dp))
                    Text(
                        stringResource(
                            if (playing == questionKey) R.string.stories_listening else R.string.stories_listen_phrase,
                        ),
                        Modifier.padding(start = 8.dp),
                    )
                }
                val questionFailure = failed
                if (questionFailure != null && questionFailure.first == questionKey) {
                    Status(stringResource(R.string.voice_failed, language, questionFailure.second))
                }
            }
            Column(
                Modifier.selectableGroup(),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                question.options.forEach { option ->
                    StoryOptionButton(
                        text = option.text,
                        selected = answer.chosen == option.id,
                        enabled = !resolved,
                        modifier = Modifier.testTag("story-option-${option.id}"),
                    ) {
                        setAnswer(answer.choose(option.id))
                    }
                }
            }
            if (answer.asked) {
                Status(stringResource(R.string.stories_choose_answer), Modifier.bringIntoViewRequester(feedback))
            }
            if (!resolved && answer.misses > 0 && !answer.asked) {
                Status(stringResource(R.string.stories_hint, question.hint), Modifier.bringIntoViewRequester(feedback))
            }
            if (resolved) {
                val colors = MaterialTheme.colorScheme
                val ok = answer.right
                val ink = if (ok) colors.onPrimaryContainer else colors.onErrorContainer
                Column(
                    Modifier
                        .bringIntoViewRequester(feedback)
                        .fillMaxWidth()
                        .background(
                            if (ok) colors.primaryContainer else colors.errorContainer,
                            RoundedCornerShape(16.dp),
                        )
                        .padding(12.dp)
                        .semantics { liveRegion = LiveRegionMode.Polite },
                    verticalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(if (ok) Glyph.check else Glyph.close, null, Modifier.size(20.dp), tint = ink)
                        Text(
                            stringResource(
                                if (ok) R.string.stories_verdict_right else R.string.stories_verdict_wrong,
                            ),
                            Modifier.padding(start = 8.dp),
                            style = MaterialTheme.typography.titleMedium,
                            color = ink,
                        )
                    }
                    if (!ok) {
                        val rightAnswer = question.options.firstOrNull { it.id == question.answerId }?.text.orEmpty()
                        Text(stringResource(R.string.stories_answer_is, rightAnswer), color = ink)
                    }
                    Text(question.explain, color = ink)
                }
            }
        }
    }
}

@Composable
private fun StoryOptionButton(
    text: String,
    selected: Boolean,
    enabled: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (selected) colors.primaryContainer else colors.surface,
        border = BorderStroke(2.dp, if (selected) colors.primary else colors.outline),
        modifier = modifier
            .fillMaxWidth()
            .selectable(selected = selected, enabled = enabled, role = Role.RadioButton, onClick = onClick),
    ) {
        Box(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).padding(12.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            Text(
                text,
                color = if (selected) colors.onPrimaryContainer else colors.onSurface,
                textAlign = TextAlign.Start,
            )
        }
    }
}
