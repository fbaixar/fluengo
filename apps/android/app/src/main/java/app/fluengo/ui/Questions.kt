// Dúvidas da lição e aviso de erro. Abrem de dentro da lição.
package app.fluengo.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.AnswerPost
import app.fluengo.data.ApiException
import app.fluengo.data.ErrorKind
import app.fluengo.data.ErrorReportRequest
import app.fluengo.data.Fluengo
import app.fluengo.data.POST_MAX_LENGTH
import app.fluengo.data.QuestionPost
import app.fluengo.data.QuestionsResponse
import app.fluengo.data.ReplyDraft
import app.fluengo.data.ReplyDrafts
import app.fluengo.data.ReportReason
import app.fluengo.data.askQuestion
import app.fluengo.data.canSendPost
import app.fluengo.data.deletePost
import app.fluengo.data.errorReportContent
import app.fluengo.data.errorReportId
import app.fluengo.data.markHelped
import app.fluengo.data.questions
import app.fluengo.data.replyToQuestion
import app.fluengo.data.reportError
import app.fluengo.data.reportPost
import java.util.UUID
import kotlinx.coroutines.launch

private val ReplyDraftsSaver = listSaver<ReplyDrafts, String>(
    save = { drafts ->
        listOf(drafts.open.orEmpty()) + drafts.drafts.flatMap { (questionId, draft) ->
            listOf(questionId, draft.text, draft.id.orEmpty())
        }
    },
    restore = { saved ->
        val open = saved.firstOrNull()?.takeIf { it.isNotEmpty() }
        val drafts = saved.drop(1).chunked(3)
            .filter { it.size == 3 }
            .associate { it[0] to ReplyDraft(it[1], it[2].takeIf { id -> id.isNotEmpty() }) }
        ReplyDrafts(open, drafts)
    },
)

data class QuestionsUi(
    val questions: List<QuestionPost>,
    val more: Boolean = false,
    val busy: Boolean = false,
    val loadingMore: Boolean = false,
    val error: String? = null,
    val notice: String? = null,
    val accountNeeded: Boolean = false,
    val askText: String = "",
    val replyTo: String? = null,
    val replyText: String = "",
)

class QuestionsActions(
    val back: () -> Unit,
    val account: () -> Unit,
    val onAskText: (String) -> Unit,
    val ask: () -> Unit,
    val toggleReply: (String) -> Unit,
    val onReplyText: (String) -> Unit,
    val reply: () -> Unit,
    val cancelReply: () -> Unit,
    val more: () -> Unit,
    val helped: (String) -> Unit,
    val delete: (String) -> Unit,
    val report: (String, ReportReason) -> Unit,
)

@Composable
fun QuestionsScreen(ui: QuestionsUi, actions: QuestionsActions) {
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.questions_title))
        Text(
            stringResource(R.string.questions_intro),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (ui.accountNeeded) {
            Status(stringResource(R.string.questions_expired))
            LinkButton(stringResource(R.string.questions_sign_in), actions.account)
        }
        ui.notice?.let { Status(it) }
        ui.error?.let { Status(it) }
        OutlinedTextField(
            value = ui.askText,
            onValueChange = { actions.onAskText(it.take(POST_MAX_LENGTH)) },
            label = { Text(stringResource(R.string.questions_ask_label)) },
            minLines = 3,
            maxLines = 6,
            enabled = !ui.busy,
            modifier = Modifier.fillMaxWidth().testTag("questions-ask"),
        )
        Text(
            stringResource(R.string.questions_min_length),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        PrimaryButton(
            stringResource(R.string.questions_ask_button),
            actions.ask,
            modifier = Modifier.testTag("questions-ask-send"),
            enabled = !ui.busy && canSendPost(ui.askText),
        )
        if (ui.questions.isEmpty()) {
            Status(stringResource(R.string.questions_empty))
        }
        ui.questions.forEach { question -> QuestionCard(question, ui, actions) }
        if (ui.more) {
            if (ui.loadingMore) Status(stringResource(R.string.questions_loading_more))
            LinkButton(
                stringResource(R.string.questions_more),
                actions.more,
                Modifier.fillMaxWidth().testTag("questions-more"),
                enabled = !ui.loadingMore,
            )
        }
    }
}

@Composable
private fun QuestionCard(question: QuestionPost, ui: QuestionsUi, actions: QuestionsActions) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        tonalElevation = 1.dp,
        shadowElevation = 2.dp,
        modifier = Modifier.fillMaxWidth().testTag("question-" + question.id),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            PersonRow(question.author, Modifier.fillMaxWidth())
            Text(question.text, style = MaterialTheme.typography.bodyLarge)
            if (question.mine) {
                LinkButton(
                    stringResource(R.string.questions_delete),
                    { actions.delete(question.id) },
                    Modifier.testTag("delete-" + question.id),
                    enabled = !ui.busy,
                )
            } else {
                ReportControl(question.id, ui.busy, actions.report)
            }
            question.answers.forEach { answer -> AnswerCard(question, answer, ui, actions) }
            if (ui.replyTo == question.id) {
                OutlinedTextField(
                    value = ui.replyText,
                    onValueChange = { actions.onReplyText(it.take(POST_MAX_LENGTH)) },
                    label = { Text(stringResource(R.string.questions_reply_label)) },
                    minLines = 2,
                    maxLines = 5,
                    enabled = !ui.busy,
                    modifier = Modifier.fillMaxWidth().testTag("questions-reply"),
                )
                Text(
                    stringResource(R.string.questions_min_length),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                PrimaryButton(
                    stringResource(R.string.questions_reply_send),
                    actions.reply,
                    modifier = Modifier.testTag("questions-reply-send"),
                    enabled = !ui.busy && canSendPost(ui.replyText),
                )
                LinkButton(
                    stringResource(R.string.questions_cancel),
                    actions.cancelReply,
                    Modifier.testTag("questions-reply-cancel"),
                    enabled = !ui.busy,
                )
            } else {
                LinkButton(
                    stringResource(R.string.questions_reply),
                    { actions.toggleReply(question.id) },
                    Modifier.testTag("reply-" + question.id),
                    enabled = !ui.busy,
                )
            }
        }
    }
}

@Composable
private fun AnswerCard(question: QuestionPost, answer: AnswerPost, ui: QuestionsUi, actions: QuestionsActions) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.surfaceVariant,
        modifier = Modifier.fillMaxWidth().testTag("answer-" + answer.id),
    ) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            PersonRow(answer.author, Modifier.fillMaxWidth())
            Text(answer.text)
            if (answer.helped) {
                Row(
                    modifier = Modifier.heightIn(min = 48.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Icon(
                        Glyph.check,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary,
                        modifier = Modifier.size(20.dp),
                    )
                    Text(
                        stringResource(R.string.questions_helped_done),
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            } else if (question.mine && !answer.mine) {
                LinkButton(
                    stringResource(R.string.questions_helped),
                    { actions.helped(answer.id) },
                    Modifier.testTag("helped-" + answer.id),
                    enabled = !ui.busy,
                )
            }
            if (answer.mine) {
                LinkButton(
                    stringResource(R.string.questions_delete),
                    { actions.delete(answer.id) },
                    Modifier.testTag("delete-" + answer.id),
                    enabled = !ui.busy,
                )
            } else {
                ReportControl(answer.id, ui.busy, actions.report)
            }
        }
    }
}

@Composable
private fun ReportControl(postId: String, busy: Boolean, onReport: (String, ReportReason) -> Unit) {
    var open by rememberSaveable(postId) { mutableStateOf(false) }
    var reasonWire by rememberSaveable(postId) { mutableStateOf<String?>(null) }
    val reason = ReportReason.entries.firstOrNull { it.wire == reasonWire }
    if (!open) {
        LinkButton(
            stringResource(R.string.questions_report),
            {
                open = true
                reasonWire = null
            },
            Modifier.testTag("report-" + postId),
            enabled = !busy,
        )
        return
    }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.questions_report_title), style = MaterialTheme.typography.titleMedium)
        ReportReason.entries.forEach { option ->
            ChoiceRow(
                label = stringResource(reportReasonLabel(option)),
                selected = reason == option,
                onClick = { reasonWire = option.wire },
                enabled = !busy,
                modifier = Modifier.testTag("reason-" + postId + "-" + option.wire),
            )
        }
        PrimaryButton(
            stringResource(R.string.questions_report_send),
            {
                val chosen = reason
                if (chosen != null) {
                    onReport(postId, chosen)
                    open = false
                    reasonWire = null
                }
            },
            modifier = Modifier.testTag("report-send-" + postId),
            enabled = !busy && reason != null,
        )
        LinkButton(
            stringResource(R.string.questions_cancel),
            {
                open = false
                reasonWire = null
            },
            Modifier.testTag("report-cancel-" + postId),
        )
    }
}

@Composable
private fun ChoiceRow(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val colors = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (selected) colors.primaryContainer else colors.surface,
        border = BorderStroke(2.dp, if (selected) colors.primary else colors.outline),
        modifier = modifier.fillMaxWidth().selectable(
            selected = selected,
            enabled = enabled,
            role = Role.RadioButton,
            onClick = onClick,
        ),
    ) {
        Box(
            Modifier.heightIn(min = 48.dp).padding(horizontal = 14.dp, vertical = 12.dp),
            contentAlignment = Alignment.CenterStart,
        ) {
            Text(
                label,
                color = if (selected) colors.onPrimaryContainer else colors.onSurface,
                style = MaterialTheme.typography.bodyLarge,
            )
        }
    }
}

private fun reportReasonLabel(reason: ReportReason): Int = when (reason) {
    ReportReason.OFFENSIVE -> R.string.questions_reason_offensive
    ReportReason.PERSONAL_DATA -> R.string.questions_reason_personal_data
    ReportReason.SPAM -> R.string.questions_reason_spam
    ReportReason.WRONG -> R.string.questions_reason_wrong
    ReportReason.OTHER -> R.string.questions_reason_other
}

private fun errorKindLabel(kind: ErrorKind): Int = when (kind) {
    ErrorKind.ANSWER -> R.string.questions_error_kind_answer
    ErrorKind.TRANSLATION -> R.string.questions_error_kind_translation
    ErrorKind.AUDIO -> R.string.questions_error_kind_audio
    ErrorKind.TEXT -> R.string.questions_error_kind_text
    ErrorKind.OTHER -> R.string.questions_error_kind_other
}

@Composable
private fun QuestionsNeedAccount(back: () -> Unit, account: () -> Unit) {
    Page {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.questions_need_account_title))
        Speech(R.drawable.flui_pensando) { Text(stringResource(R.string.questions_need_account_text)) }
        PrimaryButton(
            stringResource(R.string.questions_sign_in),
            account,
            modifier = Modifier.testTag("questions-account"),
        )
    }
}

@Composable
fun QuestionsFlow(
    app: Fluengo,
    lessonId: String,
    reconnects: Int,
    open: (String) -> Unit,
    back: () -> Unit,
) {
    // O rascunho é de quem escreveu: outra conta no aparelho começa em branco.
    key(app.owner, lessonId) { OwnQuestions(app, lessonId, reconnects, open, back) }
}

@Composable
private fun OwnQuestions(
    app: Fluengo,
    lessonId: String,
    reconnects: Int,
    open: (String) -> Unit,
    back: () -> Unit,
) {
    var askText by rememberSaveable(lessonId) { mutableStateOf("") }
    var askId by rememberSaveable(lessonId) { mutableStateOf<String?>(null) }
    var drafts by rememberSaveable(lessonId, stateSaver = ReplyDraftsSaver) { mutableStateOf(ReplyDrafts()) }
    if (app.userId == null) {
        QuestionsNeedAccount(back) { open("account") }
        return
    }
    // O que foi escrito fica guardado acima e volta depois de entrar.
    if (app.expired) {
        AccountExpired(back = back, signIn = { open("account") })
        return
    }
    val load = loading("questions:$lessonId", reconnects) { app.api.questions(lessonId) }
    Loaded(load, back = back) { first ->
        QuestionsLoaded(
            app = app,
            lessonId = lessonId,
            first = first,
            open = open,
            back = back,
            askText = askText,
            // Texto novo é outro pedido: o id antigo pode já ter chegado ao servidor.
            onAskText = {
                askText = it
                askId = null
            },
            askId = askId,
            onAskId = { askId = it },
            replyTo = drafts.open,
            onReplyTo = { drafts = if (it == null) drafts.close() else drafts.show(it) },
            replyText = drafts.textFor(),
            onReplyText = { drafts = drafts.edit(it) },
            replyId = drafts.idFor(),
            onReplyId = { drafts = drafts.withId(it) },
        )
    }
}

@Composable
private fun QuestionsLoaded(
    app: Fluengo,
    lessonId: String,
    first: QuestionsResponse,
    open: (String) -> Unit,
    back: () -> Unit,
    askText: String,
    onAskText: (String) -> Unit,
    askId: String?,
    onAskId: (String?) -> Unit,
    replyTo: String?,
    onReplyTo: (String?) -> Unit,
    replyText: String,
    onReplyText: (String) -> Unit,
    replyId: String?,
    onReplyId: (String?) -> Unit,
) {
    var questions by remember(first) { mutableStateOf(first.questions) }
    var more by remember(first) { mutableStateOf(first.more) }
    var busy by remember { mutableStateOf(false) }
    var loadingMore by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    var accountNeeded by remember { mutableStateOf(false) }
    var deleting by rememberSaveable { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val offline = stringResource(R.string.offline_text)
    val serverError = stringResource(R.string.error_server)
    val expired = stringResource(R.string.questions_expired)
    val community = stringResource(R.string.questions_community_required)
    val asked = stringResource(R.string.questions_asked)
    val replied = stringResource(R.string.questions_replied)
    val deleted = stringResource(R.string.questions_deleted)
    val reported = stringResource(R.string.questions_report_done)

    fun handle(e: ApiException) {
        if (e.code == "COMMUNITY_REQUIRED") {
            notice = community
            error = null
            open("community")
            return
        }
        if (e.code == "UNAUTHENTICATED") accountNeeded = true
        error = when {
            e.kind == ApiException.Kind.OFFLINE -> offline
            e.code == "UNAUTHENTICATED" -> expired
            else -> e.detail ?: serverError
        }
    }

    fun submitAsk() {
        val text = askText.trim()
        if (busy || !canSendPost(text)) return
        val id = askId ?: UUID.randomUUID().toString().also { onAskId(it) }
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                val created = app.api.askQuestion(lessonId, id, text, app.owner)
                questions = listOf(created) + questions
                onAskText("")
                onAskId(null)
                notice = asked
            } catch (e: ApiException) {
                handle(e)
            } finally {
                busy = false
            }
        }
    }

    fun toggleReply(questionId: String) {
        if (replyTo == questionId) {
            onReplyText("")
            onReplyTo(null)
        } else {
            onReplyTo(questionId)
        }
    }

    fun submitReply() {
        val target = replyTo ?: return
        val text = replyText.trim()
        if (busy || !canSendPost(text)) return
        val id = replyId ?: UUID.randomUUID().toString().also { onReplyId(it) }
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                val created = app.api.replyToQuestion(target, id, text, app.owner)
                questions = questions.map { question ->
                    if (question.id == target) question.copy(answers = question.answers + created) else question
                }
                onReplyText("")
                onReplyTo(null)
                notice = replied
            } catch (e: ApiException) {
                handle(e)
            } finally {
                busy = false
            }
        }
    }

    fun markHelped(answerId: String) {
        if (busy) return
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                val updated = app.api.markHelped(answerId, app.owner)
                questions = questions.map { question ->
                    question.copy(answers = question.answers.map { if (it.id == updated.id) updated else it })
                }
            } catch (e: ApiException) {
                handle(e)
            } finally {
                busy = false
            }
        }
    }

    fun removePost(postId: String) {
        if (busy) return
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                app.api.deletePost(postId, app.owner)
                questions = questions.mapNotNull { question ->
                    when {
                        question.id == postId -> null
                        question.answers.any { it.id == postId } ->
                            question.copy(answers = question.answers.filterNot { it.id == postId })
                        else -> question
                    }
                }
                if (replyTo == postId) {
                    onReplyText("")
                    onReplyTo(null)
                }
                notice = deleted
            } catch (e: ApiException) {
                handle(e)
            } finally {
                busy = false
            }
        }
    }

    fun sendReport(postId: String, reason: ReportReason) {
        if (busy) return
        busy = true
        error = null
        notice = null
        scope.launch {
            try {
                app.api.reportPost(postId, reason, app.owner)
                notice = reported
            } catch (e: ApiException) {
                handle(e)
            } finally {
                busy = false
            }
        }
    }

    fun loadMore() {
        if (busy || loadingMore || !more) return
        val before = questions.lastOrNull()?.id ?: return
        loadingMore = true
        error = null
        scope.launch {
            try {
                val next = app.api.questions(lessonId, before)
                val known = questions.map { it.id }.toSet()
                questions = questions + next.questions.filter { it.id !in known }
                more = next.more
            } catch (e: ApiException) {
                handle(e)
            } finally {
                loadingMore = false
            }
        }
    }

    QuestionsScreen(
        QuestionsUi(
            questions = questions,
            more = more,
            busy = busy,
            loadingMore = loadingMore,
            error = error,
            notice = notice,
            accountNeeded = accountNeeded,
            askText = askText,
            replyTo = replyTo,
            replyText = replyText,
        ),
        QuestionsActions(
            back = back,
            account = { open("account") },
            onAskText = onAskText,
            ask = { submitAsk() },
            toggleReply = { toggleReply(it) },
            onReplyText = onReplyText,
            reply = { submitReply() },
            cancelReply = {
                onReplyText("")
                onReplyTo(null)
            },
            more = { loadMore() },
            helped = { markHelped(it) },
            delete = { deleting = it },
            report = { postId, reason -> sendReport(postId, reason) },
        ),
    )
    deleting?.let { postId ->
        AlertDialog(
            onDismissRequest = { deleting = null },
            title = { Text(stringResource(R.string.questions_delete_title)) },
            text = { Text(stringResource(R.string.questions_delete_text)) },
            confirmButton = {
                LinkButton(
                    stringResource(R.string.questions_delete),
                    {
                        deleting = null
                        removePost(postId)
                    },
                    Modifier.testTag("delete-confirm"),
                )
            },
            dismissButton = { LinkButton(stringResource(R.string.questions_cancel), { deleting = null }) },
        )
    }
}

@Composable
fun ErrorReportDialog(
    app: Fluengo,
    courseId: String,
    lessonId: String,
    lessonVersion: String,
    stepId: String?,
    onClose: () -> Unit,
) {
    var kindWire by rememberSaveable { mutableStateOf<String?>(null) }
    var note by rememberSaveable { mutableStateOf("") }
    var reportId by rememberSaveable { mutableStateOf<String?>(null) }
    var reportContent by rememberSaveable { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var sent by rememberSaveable { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val offline = stringResource(R.string.offline_text)
    val serverError = stringResource(R.string.error_server)
    val kind = ErrorKind.entries.firstOrNull { it.wire == kindWire }

    fun send() {
        val chosen = kind ?: return
        if (busy) return
        val requestNote = note.trim().takeIf { it.isNotEmpty() }
        val content = errorReportContent(chosen.wire, requestNote)
        val (id, kept) = errorReportId(reportId, reportContent, content) { UUID.randomUUID().toString() }
        reportId = id
        reportContent = kept
        busy = true
        error = null
        scope.launch {
            try {
                app.api.reportError(
                    ErrorReportRequest(
                        id = id,
                        course = courseId,
                        lessonId = lessonId,
                        lessonVersion = lessonVersion,
                        kind = chosen.wire,
                        stepId = stepId,
                        note = requestNote,
                    ),
                )
                sent = true
            } catch (e: ApiException) {
                error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
            } finally {
                busy = false
            }
        }
    }

    Dialog(onDismissRequest = { if (!busy) onClose() }) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            tonalElevation = 4.dp,
            modifier = Modifier.widthIn(max = 480.dp).fillMaxWidth(),
        ) {
            Column(
                Modifier.verticalScroll(rememberScrollState()).padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Title(stringResource(R.string.questions_error_button))
                if (sent) {
                    Status(stringResource(R.string.questions_error_sent))
                    PrimaryButton(
                        stringResource(R.string.questions_error_close),
                        onClose,
                        modifier = Modifier.testTag("report-close"),
                    )
                } else {
                    Text(stringResource(R.string.questions_error_title), style = MaterialTheme.typography.titleMedium)
                    ErrorKind.entries.forEach { option ->
                        ChoiceRow(
                            label = stringResource(errorKindLabel(option)),
                            selected = kind == option,
                            onClick = { kindWire = option.wire },
                            enabled = !busy,
                            modifier = Modifier.testTag("kind-" + option.wire),
                        )
                    }
                    OutlinedTextField(
                        value = note,
                        onValueChange = { note = it.take(500) },
                        label = { Text(stringResource(R.string.questions_error_note)) },
                        minLines = 2,
                        maxLines = 4,
                        enabled = !busy,
                        modifier = Modifier.fillMaxWidth().testTag("report-note"),
                    )
                    error?.let { Status(it) }
                    PrimaryButton(
                        stringResource(R.string.questions_error_send),
                        { send() },
                        modifier = Modifier.testTag("report-send"),
                        enabled = !busy && kind != null,
                    )
                    LinkButton(
                        stringResource(R.string.questions_error_close),
                        onClose,
                        Modifier.fillMaxWidth(),
                        enabled = !busy,
                    )
                }
            }
        }
    }
}

internal fun NavGraphBuilder.questionsRoutes(screens: Screens) {
    composable("questions/{lessonId}") { entry ->
        val lessonId = entry.arguments?.getString("lessonId").orEmpty()
        QuestionsFlow(screens.app, lessonId, screens.reconnects(), screens.open, screens.back)
    }
}
