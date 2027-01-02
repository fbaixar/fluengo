// Teste de nível: começar, responder (ou "não sei") e ver a sugestão de começo.
package app.fluengo.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.ApiException
import app.fluengo.data.CourseDetail
import app.fluengo.data.Fluengo
import app.fluengo.data.PLACEMENT_MAX_QUESTIONS
import app.fluengo.data.PlacementAnswerRequest
import app.fluengo.data.PlacementFailure
import app.fluengo.data.PlacementQuestion
import app.fluengo.data.PlacementReply
import app.fluengo.data.PlacementStartResponse
import app.fluengo.data.answerPlacement
import app.fluengo.data.classifyPlacement
import app.fluengo.data.dontKnowPlacement
import app.fluengo.data.optionPlacement
import app.fluengo.data.startPlacement
import kotlinx.coroutines.launch

internal val placementMenu = listOf(
    MenuEntry(R.string.placement_title, R.string.placement_menu, "placement"),
)

sealed interface PlacementView {
    data object Intro : PlacementView
    data class Question(
        val attemptId: String,
        val number: Int,
        val question: PlacementQuestion,
    ) : PlacementView
    data class Result(val level: String, val suggestedLessonId: String) : PlacementView
}

data class PlacementUi(
    val view: PlacementView = PlacementView.Intro,
    val chosen: String? = null,
    val asked: Boolean = false,
    val busy: Boolean = false,
    val failure: PlacementFailure? = null,
    val pending: Boolean = false,
)

class PlacementActions(
    val start: () -> Unit,
    val choose: (String) -> Unit,
    val confirm: () -> Unit,
    val dontKnow: () -> Unit,
    val retry: () -> Unit,
    val skip: () -> Unit,
    val chooseLesson: (String) -> Unit,
)

internal class PlacementModel(private val app: Fluengo, private val courseId: String) : ViewModel() {
    var ui by mutableStateOf(PlacementUi())
        private set
    private var pending: PlacementAnswerRequest? = null
    private var sending = false

    fun start() {
        if (sending) return
        sending = true
        pending = null
        ui = ui.copy(busy = true, failure = null, chosen = null, asked = false, pending = false)
        viewModelScope.launch {
            ui = try {
                val first: PlacementStartResponse = app.api.startPlacement(app.owner, courseId)
                ui.copy(
                    view = PlacementView.Question(first.attemptId, first.number, first.question),
                    busy = false,
                )
            } catch (e: ApiException) {
                ui.copy(busy = false, failure = classifyPlacement(e, answering = false))
            }
            sending = false
        }
    }

    fun choose(optionId: String) {
        if (locked()) return
        ui = ui.copy(chosen = optionId, asked = false)
    }

    fun confirm() {
        if (locked()) return
        val view = ui.view as? PlacementView.Question ?: return
        val option = ui.chosen
        if (option == null) {
            ui = ui.copy(asked = true)
            return
        }
        deliver(optionPlacement(view.attemptId, view.question.questionId, option))
    }

    fun dontKnow() {
        if (locked()) return
        val view = ui.view as? PlacementView.Question ?: return
        deliver(dontKnowPlacement(view.attemptId, view.question.questionId))
    }

    fun retry() {
        if (sending) return
        val failure = ui.failure ?: return
        val request = pending
        if (failure == PlacementFailure.EXPIRED || failure == PlacementFailure.UNAVAILABLE || request == null) {
            start()
        } else {
            deliver(request)
        }
    }

    private fun locked() = ui.busy || ui.failure != null || sending

    private fun deliver(request: PlacementAnswerRequest) {
        if (sending) return
        sending = true
        pending = request
        ui = ui.copy(busy = true, failure = null, pending = true)
        viewModelScope.launch {
            ui = try {
                when (val reply = app.api.answerPlacement(app.owner, request)) {
                    is PlacementReply.Next -> ui.copy(
                        view = PlacementView.Question(request.attemptId, reply.number, reply.question),
                        chosen = null,
                        asked = false,
                        busy = false,
                        pending = false,
                    )
                    is PlacementReply.Result -> ui.copy(
                        view = PlacementView.Result(reply.level, reply.suggestedLessonId),
                        chosen = null,
                        asked = false,
                        busy = false,
                        pending = false,
                    )
                }
            } catch (e: ApiException) {
                ui.copy(busy = false, failure = classifyPlacement(e, answering = true), pending = true)
            }
            if (ui.failure == null) pending = null
            sending = false
        }
    }
}

internal fun NavGraphBuilder.placementRoutes(screens: Screens) {
    composable("placement") {
        val app = screens.app
        if (app.expired) {
            Problem(
                stringResource(R.string.expired_title),
                stringResource(R.string.expired_text),
                retry = { screens.open("account") },
                retryLabel = stringResource(R.string.sign_in),
                back = screens.back,
            )
        } else {
            val courseId = app.courseId.orEmpty()
            val load = loading("placement:$courseId:${app.owner}", screens.reconnects()) {
                app.api.course(courseId)
            }
            Loaded(load, back = screens.back) { detail ->
                val model: PlacementModel = viewModel(key = "placement:$courseId:${app.owner}") {
                    PlacementModel(app, courseId)
                }
                PlacementScreen(
                    detail = detail,
                    ui = model.ui,
                    actions = PlacementActions(
                        start = model::start,
                        choose = model::choose,
                        confirm = model::confirm,
                        dontKnow = model::dontKnow,
                        retry = model::retry,
                        skip = screens.home,
                        chooseLesson = { screens.open("lesson/$it") },
                    ),
                )
            }
        }
    }
}

@Composable
fun PlacementScreen(detail: CourseDetail, ui: PlacementUi, actions: PlacementActions) {
    when (val view = ui.view) {
        PlacementView.Intro -> PlacementIntro(ui, actions)
        is PlacementView.Question -> PlacementQuestionPage(view, ui, actions)
        is PlacementView.Result -> PlacementResultPage(detail, view, actions)
    }
}

@Composable
private fun placementFailureText(failure: PlacementFailure?): String? {
    if (failure == null) return null
    return stringResource(
        when (failure) {
            PlacementFailure.OFFLINE -> R.string.placement_offline
            PlacementFailure.LIMIT -> R.string.placement_limit
            PlacementFailure.EXPIRED -> R.string.placement_expired
            PlacementFailure.UNAVAILABLE -> R.string.placement_unavailable
            PlacementFailure.OTHER -> R.string.placement_other
        },
    )
}

@Composable
private fun PlacementIntro(ui: PlacementUi, actions: PlacementActions) {
    Page(
        footer = {
            val failure = ui.failure
            if (failure != PlacementFailure.UNAVAILABLE) {
                PrimaryButton(
                    text = stringResource(
                        if (failure != null) R.string.placement_try_again else R.string.placement_start,
                    ),
                    onClick = { if (failure != null) actions.retry() else actions.start() },
                    enabled = !ui.busy,
                )
            }
            LinkButton(
                stringResource(R.string.placement_skip_start),
                actions.skip,
                Modifier.fillMaxWidth(),
            )
        },
    ) {
        Title(stringResource(R.string.placement_title), centered = true)
        Speech(R.drawable.flui_pensando) {
            Text(stringResource(R.string.placement_intro, PLACEMENT_MAX_QUESTIONS))
        }
        placementFailureText(ui.failure)?.let { Status(it) }
        if (ui.busy) Status(stringResource(R.string.placement_preparing))
    }
}

@Composable
private fun PlacementQuestionPage(
    view: PlacementView.Question,
    ui: PlacementUi,
    actions: PlacementActions,
) {
    val locked = ui.busy || ui.failure != null
    Page(
        footer = {
            val failure = ui.failure
            if (failure != null && failure != PlacementFailure.UNAVAILABLE) {
                val retryLabel = when {
                    failure == PlacementFailure.EXPIRED -> R.string.placement_restart
                    ui.pending -> R.string.placement_resend
                    else -> R.string.placement_try_again
                }
                LinkButton(
                    stringResource(retryLabel),
                    actions.retry,
                    Modifier.fillMaxWidth(),
                    enabled = !ui.busy,
                )
            }
            PrimaryButton(
                stringResource(R.string.continue_),
                actions.confirm,
                enabled = !locked,
            )
        },
    ) {
        LinkButton(stringResource(R.string.placement_skip), actions.skip)
        Title(stringResource(R.string.placement_question_of, view.number, PLACEMENT_MAX_QUESTIONS))
        PlacementMeter(view.number, PLACEMENT_MAX_QUESTIONS)
        Text(
            view.question.prompt,
            Modifier.fillMaxWidth(),
            style = MaterialTheme.typography.titleMedium,
        )
        Column(
            Modifier.selectableGroup(),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            view.question.options.forEach { option ->
                PlacementOption(
                    text = option.text,
                    selected = ui.chosen == option.id,
                    enabled = !locked,
                    modifier = Modifier.testTag("placement-option-${option.id}"),
                ) {
                    actions.choose(option.id)
                }
            }
        }
        OutlinedButton(
            onClick = actions.dontKnow,
            enabled = !locked,
            shape = RoundedCornerShape(16.dp),
            modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp).testTag("placement-dont-know"),
        ) {
            Text(stringResource(R.string.placement_dont_know), textAlign = TextAlign.Center)
        }
        if (ui.asked) Status(stringResource(R.string.placement_choose))
        if (ui.busy) {
            Status(stringResource(if (ui.pending) R.string.placement_sending else R.string.placement_preparing))
        }
        placementFailureText(ui.failure)?.let { Status(it) }
    }
}

@Composable
private fun PlacementResultPage(
    detail: CourseDetail,
    view: PlacementView.Result,
    actions: PlacementActions,
) {
    var others by remember { mutableStateOf(false) }
    val suggested = detail.units.firstNotNullOfOrNull { unit ->
        unit.lessons.firstOrNull { it.id == view.suggestedLessonId }?.let { unit to it }
    }
    Page {
        Title(stringResource(R.string.placement_result_title), centered = true)
        val level = levelLabel(view.level)
        Speech(R.drawable.flui_comemorando) {
            Text(
                stringResource(R.string.placement_level, level),
                style = MaterialTheme.typography.titleLarge,
            )
        }
        if (suggested != null) {
            Text(
                "${suggested.first.title}: ${suggested.second.title}",
                Modifier.fillMaxWidth(),
                style = MaterialTheme.typography.titleMedium,
            )
        }
        Text(stringResource(R.string.placement_only_suggestion), Modifier.fillMaxWidth())
        PrimaryButton(
            stringResource(R.string.placement_start_here),
            { actions.chooseLesson(view.suggestedLessonId) },
        )
        LinkButton(
            stringResource(if (others) R.string.placement_hide_points else R.string.placement_other_points),
            { others = !others },
            Modifier.fillMaxWidth(),
        )
        if (others) {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                detail.units.forEach { unit ->
                    val unitLevel = levelLabel(unit.level)
                    unit.lessons.forEach { lesson ->
                        OutlinedButton(
                            onClick = { actions.chooseLesson(lesson.id) },
                            shape = RoundedCornerShape(16.dp),
                            modifier = Modifier.fillMaxWidth().heightIn(min = 56.dp),
                        ) {
                            Column(
                                Modifier.fillMaxWidth().padding(vertical = 4.dp),
                                horizontalAlignment = Alignment.Start,
                            ) {
                                Text(
                                    stringResource(R.string.placement_meta, unitLevel, unit.title),
                                    style = MaterialTheme.typography.labelMedium,
                                )
                                Text(lesson.title, style = MaterialTheme.typography.titleMedium)
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun PlacementOption(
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
            Modifier.fillMaxWidth().heightIn(min = 56.dp).padding(12.dp),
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
