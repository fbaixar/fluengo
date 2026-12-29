package app.fluengo

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.data.Api
import app.fluengo.data.Fluengo
import app.fluengo.data.HttpRequest
import app.fluengo.data.HttpResponse
import app.fluengo.data.MemoryKeyValue
import app.fluengo.data.QuestionsResponse
import app.fluengo.data.ReportReason
import app.fluengo.data.Transport
import app.fluengo.data.wireJson
import app.fluengo.device.ReminderSettings
import app.fluengo.ui.ErrorReportDialog
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.QuestionsActions
import app.fluengo.ui.QuestionsFlow
import app.fluengo.ui.QuestionsScreen
import app.fluengo.ui.QuestionsUi
import app.fluengo.ui.ReminderActions
import app.fluengo.ui.ReminderScreen
import app.fluengo.ui.ReminderUi
import java.io.IOException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

private class AskTransport : Transport {
    val requests = mutableListOf<HttpRequest>()
    var failAsk = true

    override suspend fun send(request: HttpRequest): HttpResponse {
        requests += request
        if (request.method == "GET" && request.url.endsWith("/questions")) {
            return HttpResponse(200, """{"questions":[],"more":false}""")
        }
        if (request.method == "POST" && request.url.endsWith("/questions")) {
            if (failAsk) throw IOException("sem rede")
            return HttpResponse(
                200,
                """{"id":"11111111-1111-4111-8111-111111111111","text":"Como se diz olá?","createdAt":"2026-12-29T12:00:00Z","author":null,"mine":true,"answers":[]}""",
            )
        }
        return HttpResponse(404, """{"error":{"code":"NOT_FOUND","message":"x"}}""")
    }
}

private class ReportTransport : Transport {
    val requests = mutableListOf<HttpRequest>()
    var fail = true

    override suspend fun send(request: HttpRequest): HttpResponse {
        requests += request
        if (fail) throw IOException("sem rede")
        return HttpResponse(204, "")
    }
}

/** Telas de dúvidas, aviso de erro e lembrete em claro, escuro, 360 dp e texto grande. */
class QuestionsReminderTest {
    @get:Rule
    val compose = createComposeRule()

    private val sample = wireJson.decodeFromString(
        QuestionsResponse.serializer(),
        """
        {
          "questions": [
            {
              "id": "q1",
              "text": "Qual é a diferença entre make e do?",
              "createdAt": "2026-12-29T12:00:00Z",
              "author": {"publicId":"FL-2ABC34","fluiName":"Luna-Flui","initial":"L","country":"BR","badges":[]},
              "mine": false,
              "answers": [
                {"id":"a1","text":"Make é para criar algo novo.","createdAt":"2026-12-29T12:05:00Z","author":{"publicId":"FL-2ABC35","fluiName":"Tico-Flui","initial":"T","country":"CO","badges":[]},"mine":false,"helped":true},
                {"id":"a2","text":"Do é para atividades em geral.","createdAt":"2026-12-29T12:06:00Z","author":{"publicId":"FL-2ABC36","fluiName":"Bia-Flui","initial":"B","country":"BR","badges":[]},"mine":true,"helped":false}
              ]
            },
            {
              "id": "q2",
              "text": "Quando uso o present perfect?",
              "createdAt": "2026-12-29T12:10:00Z",
              "author": {"publicId":"FL-2ABC37","fluiName":"Eu-Flui","initial":"E","country":"BR","badges":[]},
              "mine": true,
              "answers": [
                {"id":"a3","text":"Use quando o passado ainda importa agora.","createdAt":"2026-12-29T12:15:00Z","author":{"publicId":"FL-2ABC35","fluiName":"Tico-Flui","initial":"T","country":"CO","badges":[]},"mine":false,"helped":false}
              ]
            }
          ],
          "more": true
        }
        """.trimIndent(),
    )

    private fun quietQuestions() = QuestionsActions(
        back = {},
        account = {},
        onAskText = {},
        ask = {},
        toggleReply = {},
        onReplyText = {},
        reply = {},
        cancelReply = {},
        more = {},
        helped = {},
        delete = {},
        report = { _, _ -> },
    )

    private fun quietReminder() = ReminderActions(
        back = {},
        setEnabled = {},
        setHour = {},
        setMinute = {},
        openSettings = {},
    )

    private val screens: List<Pair<String, @Composable () -> Unit>> = listOf(
        "duvidas" to {
            QuestionsScreen(
                QuestionsUi(sample.questions, more = sample.more, askText = "Como pedir licença?"),
                quietQuestions(),
            )
        },
        "duvidas-vazia" to { QuestionsScreen(QuestionsUi(emptyList()), quietQuestions()) },
        "lembrete-desligado" to { ReminderScreen(ReminderUi(ReminderSettings()), quietReminder()) },
        "lembrete-ligado" to { ReminderScreen(ReminderUi(ReminderSettings(enabled = true, hour = 7, minute = 30)), quietReminder()) },
        "lembrete-negado" to { ReminderScreen(ReminderUi(ReminderSettings(), denied = true), quietReminder()) },
    )

    private fun capture(variant: String, override: DeviceConfigurationOverride) {
        var index by mutableIntStateOf(0)
        compose.setContent {
            DeviceConfigurationOverride(override) {
                FluengoTheme(reducedMotion = true) {
                    key(index) { screens[index].second() }
                }
            }
        }
        for (i in screens.indices) {
            compose.runOnIdle { index = i }
            compose.shot("$variant-${screens[i].first}")
        }
    }

    private val light = DeviceConfigurationOverride.DarkMode(false)

    @Test
    fun claro() = capture("claro", light)

    @Test
    fun escuro() = capture("escuro", DeviceConfigurationOverride.DarkMode(true))

    @Test
    fun largura360() = capture("360dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(360.dp, 640.dp)))

    @Test
    fun largura320() = capture("320dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 640.dp)))

    @Test
    fun textoGrande() = capture("texto-grande", light then DeviceConfigurationOverride.FontScale(2f))

    @Test
    fun duvidasAcoesChamamOsRetornos() {
        var helped: String? = null
        var deleted: String? = null
        var reported: Pair<String, ReportReason>? = null
        val actions = QuestionsActions(
            back = {},
            account = {},
            onAskText = {},
            ask = {},
            toggleReply = {},
            onReplyText = {},
            reply = {},
            cancelReply = {},
            more = {},
            helped = { helped = it },
            delete = { deleted = it },
            report = { postId, reason -> reported = postId to reason },
        )
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                QuestionsScreen(QuestionsUi(sample.questions, more = sample.more), actions)
            }
        }
        compose.onNodeWithTag("helped-a3").performScrollTo().performClick()
        compose.onNodeWithTag("delete-q2").performScrollTo().performClick()
        compose.onNodeWithTag("report-q1").performScrollTo().performClick()
        compose.onNodeWithTag("reason-q1-spam").performScrollTo().performClick()
        compose.onNodeWithTag("report-send-q1").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals("a3", helped)
            assertEquals("q2", deleted)
            assertEquals("q1" to ReportReason.SPAM, reported)
        }
    }

    @Test
    fun lembreteAjustaHorarioEPedeParaLigar() {
        var enabled: Boolean? = null
        var hour = 19
        var minute = 0
        val actions = ReminderActions(
            back = {},
            setEnabled = { enabled = it },
            setHour = { hour = it },
            setMinute = { minute = it },
            openSettings = {},
        )
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ReminderScreen(ReminderUi(ReminderSettings()), actions)
            }
        }
        compose.onNodeWithTag("reminder-toggle").performScrollTo().performClick()
        compose.onNodeWithText("+ 1 h").performScrollTo().performClick()
        compose.onNodeWithText("+ 5 min").performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals(true, enabled)
            assertEquals(20, hour)
            assertEquals(5, minute)
        }
    }

    @Test
    fun duvidasSemContaExplicamELevamParaConta() {
        val app = Fluengo(
            Api("https://api.test", AskTransport(), { "pt-BR" }, { null }, { null }),
            MemoryKeyValue(),
            MemoryKeyValue(),
        )
        var opened: String? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                QuestionsFlow(app, "en-pre-a1-u01", 0, open = { opened = it }, back = {})
            }
        }
        compose.onNodeWithTag("questions-account").performScrollTo().performClick()
        compose.runOnIdle { assertEquals("account", opened) }
    }

    @Test
    fun duvidasComSessaoVencidaLevamParaConta() {
        val transport = AskTransport()
        val app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { null }, { null }),
            MemoryKeyValue(mapOf("account.id" to "u1")),
            MemoryKeyValue(),
        )
        var opened: String? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                QuestionsFlow(app, "en-pre-a1-u01", 0, open = { opened = it }, back = {})
            }
        }
        compose.onNodeWithText(text(R.string.sign_in)).performScrollTo().performClick()
        compose.runOnIdle {
            assertEquals("account", opened)
            assertEquals(0, transport.requests.size)
        }
    }

    @Test
    fun perguntaGuardaTextoEUsaOMesmoIdAoTentarDeNovo() {
        val transport = AskTransport()
        val app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { "tok" }, { null }),
            MemoryKeyValue(mapOf("account.id" to "u1")),
            MemoryKeyValue(mapOf("session.token" to "tok")),
        )
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                QuestionsFlow(app, "en-pre-a1-u01", 0, {}, {})
            }
        }
        compose.waitUntil(5_000) {
            compose.onAllNodesWithTag("questions-ask").fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithTag("questions-ask").performTextInput("Como se diz olá?")
        compose.onNodeWithTag("questions-ask-send").performScrollTo().performClick()
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText(text(R.string.offline_text)).fetchSemanticsNodes().isNotEmpty()
        }
        transport.failAsk = false
        compose.onNodeWithTag("questions-ask-send").performScrollTo().performClick()
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText(text(R.string.questions_asked)).fetchSemanticsNodes().isNotEmpty()
        }
        val posts = transport.requests.filter { it.method == "POST" && it.url.endsWith("/questions") }
        assertEquals(2, posts.size)
        val first = Json.parseToJsonElement(posts[0].body!!).jsonObject
        val second = Json.parseToJsonElement(posts[1].body!!).jsonObject
        assertEquals(first.getValue("id").jsonPrimitive.content, second.getValue("id").jsonPrimitive.content)
        assertEquals("Como se diz olá?", second.getValue("text").jsonPrimitive.content)
        assertEquals("u1", posts[1].headers["x-fluengo-expected-user"])
    }

    @Test
    fun avisoDeErroGuardaObservacaoEUsaOMesmoIdAoTentarDeNovo() {
        val transport = ReportTransport()
        val app = Fluengo(
            Api("https://api.test", transport, { "pt-BR" }, { null }, { null }),
            MemoryKeyValue(),
            MemoryKeyValue(),
        )
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ErrorReportDialog(
                    app = app,
                    courseId = "en",
                    lessonId = "en-pre-a1-u01-l01",
                    lessonVersion = "a".repeat(64),
                    stepId = "s03",
                    onClose = {},
                )
            }
        }
        compose.onNodeWithTag("kind-translation").performClick()
        compose.onNodeWithTag("report-note").performScrollTo().performTextInput("O áudio não toca")
        compose.onNodeWithTag("report-send").performScrollTo().performClick()
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText(text(R.string.offline_text)).fetchSemanticsNodes().isNotEmpty()
        }
        transport.fail = false
        compose.onNodeWithTag("report-send").performScrollTo().performClick()
        compose.waitUntil(5_000) {
            compose.onAllNodesWithText(text(R.string.questions_error_sent)).fetchSemanticsNodes().isNotEmpty()
        }
        assertEquals(2, transport.requests.size)
        val first = Json.parseToJsonElement(transport.requests[0].body!!).jsonObject
        val second = Json.parseToJsonElement(transport.requests[1].body!!).jsonObject
        assertEquals(first.getValue("id").jsonPrimitive.content, second.getValue("id").jsonPrimitive.content)
        assertEquals("translation", second.getValue("kind").jsonPrimitive.content)
        assertEquals("s03", second.getValue("stepId").jsonPrimitive.content)
        assertEquals("O áudio não toca", second.getValue("note").jsonPrimitive.content)
    }
}
