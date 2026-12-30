package app.fluengo

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.DarkMode
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.FontScale
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.then
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import app.fluengo.data.AccountDevice
import app.fluengo.data.Badge
import app.fluengo.data.Person
import app.fluengo.data.ProfileResponse
import app.fluengo.data.ProgressResponse
import app.fluengo.data.ProgressSummary
import app.fluengo.data.RankingEntry
import app.fluengo.data.RankingPlace
import app.fluengo.data.RankingResponse
import app.fluengo.ui.AccountActions
import app.fluengo.ui.AccountScreen
import app.fluengo.ui.AccountUi
import app.fluengo.ui.ChangePasswordActions
import app.fluengo.ui.ChangePasswordScreen
import app.fluengo.ui.CommunityActions
import app.fluengo.ui.CommunityScreen
import app.fluengo.ui.DeleteAccountActions
import app.fluengo.ui.DeleteAccountScreen
import app.fluengo.ui.DevicesActions
import app.fluengo.ui.DevicesScreen
import app.fluengo.ui.ExportActions
import app.fluengo.ui.ExportScreen
import app.fluengo.ui.FluengoTheme
import app.fluengo.ui.ProfileActions
import app.fluengo.ui.ProfileScreen
import app.fluengo.ui.RankingActions
import app.fluengo.ui.RankingScreen
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test

/** Telas de perfil, comunidade, ranking e conta em claro, escuro, 320 dp e texto grande. */
class ProfileCommunityUiTest {
    @get:Rule
    val compose = createComposeRule()

    private val gold = Badge("gold", "en", "2026-12-21", 52)
    private val teacher = Badge("teacher", "es", "2026-12-14", 51)
    private val fullWeek = Badge("full-week", null, "2026-12-07", 50)
    private val person = Person("FL-ABC234", "Luna-Flui", "L", "BR", listOf(gold, teacher))
    private val other = Person("FL-XYZ789", null, "F", "CO", emptyList())
    private val profile = ProfileResponse(
        publicId = "FL-ABC234",
        fluiName = "Luna-Flui",
        initial = "L",
        country = "BR",
        badges = listOf(gold, teacher, fullWeek),
        community = false,
        helped = 4,
        nextHelpXp = 12,
    )
    private val courseProgress = ProgressResponse(
        course = "en",
        level = "pre-a1",
        xp = 40,
        studyDays = 3,
        weeklyGoal = 3,
        daysThisWeek = 2,
        completedLessonIds = emptyList(),
        nextAchievements = emptyList(),
    )
    private val summary = ProgressSummary(
        xp = 40,
        seeds = 1,
        studyDays = 3,
        daysThisWeek = 2,
        stage = "filhote",
        courses = listOf(courseProgress, courseProgress.copy(course = "es-CO", weeklyGoal = 5, daysThisWeek = 6)),
    )
    private val androidDevice = AccountDevice(
        id = "d1",
        platform = "android",
        appVersion = "0.1.0",
        locale = "pt-BR",
        firstSeenAt = "2026-12-01T10:00:00Z",
        lastSeenAt = "2026-12-29T18:00:00Z",
        current = true,
    )
    private val webDevice = AccountDevice(
        id = "d2",
        platform = "web",
        appVersion = "1.0.0",
        locale = "es-CO",
        firstSeenAt = "2026-12-02T10:00:00Z",
        lastSeenAt = "2026-12-28T18:00:00Z",
        current = false,
    )
    private val ranking = RankingResponse(
        language = "en",
        week = "2026-12-21",
        weekNumber = 52,
        endsAt = "2026-12-28T00:00:00-03:00",
        entries = listOf(
            RankingEntry(1, 400, person, me = true),
            RankingEntry(2, 250, other, me = false),
        ),
        me = RankingPlace(1, 400),
        participating = true,
    )
    private val rankingInvite = ranking.copy(
        entries = listOf(RankingEntry(1, 400, other, me = false)),
        me = null,
        participating = false,
    )
    private val rankingOutside = ranking.copy(
        entries = listOf(RankingEntry(1, 400, other, me = false)),
        me = RankingPlace(57, 40),
    )

    private val profileActions = ProfileActions({}, { _, _ -> }, {}, {}, {}, {}, {})
    private val communityActions = CommunityActions({}, { _, _ -> }, {})
    private val rankingActions = RankingActions({}, {}, {}, {}, {})
    private val devicesActions = DevicesActions({}, { _ -> })

    private val screens: List<Pair<String, @Composable () -> Unit>> = listOf(
        "perfil" to { ProfileScreen(summary, false, null, null, profileActions) },
        "perfil-salvo" to {
            ProfileScreen(summary, false, text(R.string.profile_goal_saved), null, profileActions)
        },
        "senha" to { ChangePasswordScreen(false, null, null, ChangePasswordActions({}, { _, _ -> })) },
        "aparelhos" to {
            DevicesScreen(listOf(androidDevice, webDevice), false, null, null, devicesActions)
        },
        "aparelhos-vazio" to {
            DevicesScreen(emptyList(), false, null, null, devicesActions)
        },
        "exportar" to { ExportScreen(false, null, null, ExportActions({}, {})) },
        "excluir" to { DeleteAccountScreen(false, false, null, DeleteAccountActions({}, { _ -> }, {})) },
        "conta-excluida" to { DeleteAccountScreen(true, false, null, DeleteAccountActions({}, { _ -> }, {})) },
        "comunidade" to { CommunityScreen(profile, false, null, null, communityActions) },
        "comunidade-participa" to {
            CommunityScreen(profile.copy(community = true), false, null, null, communityActions)
        },
        "ranking" to { RankingScreen(ranking, "en", false, false, null, null, rankingActions) },
        "ranking-convite" to { RankingScreen(rankingInvite, "en", false, false, null, null, rankingActions) },
        "ranking-fora" to { RankingScreen(rankingOutside, "en", true, false, null, null, rankingActions) },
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
    fun largura320() = capture("320dp", light then DeviceConfigurationOverride.ForcedSize(DpSize(320.dp, 640.dp)))

    @Test
    fun textoGrande() = capture("texto-grande", light then DeviceConfigurationOverride.FontScale(2f))

    @Test
    fun salvaMetaDoCursoEscolhido() {
        val saved = mutableListOf<Pair<String, Int>>()
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ProfileScreen(
                    summary,
                    false,
                    null,
                    null,
                    ProfileActions({}, { course, days -> saved += course to days }, {}, {}, {}, {}, {}),
                )
            }
        }
        compose.onNodeWithTag("goal-save-en").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("goal-en-5").performScrollTo().performClick()
        compose.onNodeWithTag("goal-save-en").performScrollTo().assertIsEnabled().performClick()
        assertEquals(listOf("en" to 5), saved)
    }

    @Test
    fun escolhasNaoSalvasSobrevivemASairEVoltar() {
        val restore = StateRestorationTester(compose)
        restore.setContent {
            FluengoTheme(reducedMotion = true) {
                CommunityScreen(profile, false, null, null, communityActions)
            }
        }
        compose.onNodeWithTag("community-participate").performScrollTo().performClick()
        restore.emulateSavedInstanceStateRestore()
        compose.onNodeWithTag("community-participate").performScrollTo().assertIsOn()
        compose.onNodeWithText(text(R.string.community_save)).performScrollTo().assertIsEnabled()
    }

    @Test
    fun metaNaoSalvaSobreviveASairEVoltar() {
        val restore = StateRestorationTester(compose)
        restore.setContent {
            FluengoTheme(reducedMotion = true) {
                ProfileScreen(
                    summary,
                    false,
                    null,
                    null,
                    ProfileActions({}, { _, _ -> }, {}, {}, {}, {}, {}),
                )
            }
        }
        compose.onNodeWithTag("goal-en-5").performScrollTo().performClick()
        restore.emulateSavedInstanceStateRestore()
        compose.onNodeWithTag("goal-save-en").performScrollTo().assertIsEnabled()
    }

    @Test
    fun duranteOEnvioNadaMuda() {
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                CommunityScreen(profile, true, null, null, communityActions)
            }
        }
        compose.onNodeWithTag("community-participate").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("country-picker").performScrollTo().assertIsNotEnabled()
    }

    @Test
    fun comunidadeMostraCartaoEAceitaParticipacao() {
        var country: String? = "mudou"
        var community: Boolean? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                CommunityScreen(
                    profile,
                    false,
                    null,
                    null,
                    CommunityActions({}, { chosen, joins -> country = chosen; community = joins }, {}),
                )
            }
        }
        compose.onNodeWithTag("community-card").assertIsDisplayed()
        compose.onNodeWithText("Luna-Flui").assertIsDisplayed()
        compose.onNodeWithText("FL-ABC234").assertIsDisplayed()
        compose.onNodeWithTag("community-participate").performScrollTo().performClick()
        compose.onNodeWithText(text(R.string.community_save)).performScrollTo().performClick()
        assertEquals("BR", country)
        assertEquals(true, community)
    }

    @Test
    fun rankingTrocaIdiomaSemanaEPedeParticipar() {
        var language = ""
        var last = false
        var joined = 0
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                RankingScreen(
                    rankingInvite,
                    "en",
                    false,
                    false,
                    null,
                    null,
                    RankingActions({}, { language = it }, { last = it }, { joined++ }, {}),
                )
            }
        }
        compose.onNodeWithTag("ranking-language-es").performScrollTo().performClick()
        compose.onNodeWithTag("ranking-week-last").performScrollTo().performClick()
        assertEquals("es", language)
        assertTrue(last)
        compose.onNodeWithText(text(R.string.community_join_button)).performScrollTo().performClick()
        assertEquals(1, joined)
    }

    @Test
    fun trocarSenhaSoComSenhaNovaValida() {
        var tried: Pair<String, String>? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ChangePasswordScreen(false, null, null, ChangePasswordActions({}, { current, next -> tried = current to next }))
            }
        }
        compose.onNodeWithTag("change-password-submit").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("current-password").performScrollTo().performTextInput("antiga-123")
        compose.onNodeWithTag("new-password").performScrollTo().performTextInput("nova-senha-1")
        compose.onNodeWithTag("change-password-submit").performScrollTo().assertIsEnabled().performClick()
        assertEquals("antiga-123" to "nova-senha-1", tried)
    }

    @Test
    fun aparelhoPedeConfirmacaoAntesDeDesconectar() {
        var disconnected: AccountDevice? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                DevicesScreen(
                    listOf(androidDevice, webDevice),
                    false,
                    null,
                    null,
                    DevicesActions({}, { disconnected = it }),
                )
            }
        }
        compose.onNodeWithTag("ask-disconnect-d1").performScrollTo().performClick()
        compose.onNodeWithText(text(R.string.profile_disconnect_this)).assertIsDisplayed()
        compose.onNodeWithTag("confirm-disconnect-d1").performScrollTo().performClick()
        assertEquals(androidDevice, disconnected)
    }

    @Test
    fun exportarChamaAAcao() {
        var exported = 0
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                ExportScreen(false, null, null, ExportActions({}, { exported++ }))
            }
        }
        compose.onNodeWithTag("export-action").performScrollTo().performClick()
        assertEquals(1, exported)
    }

    @Test
    fun excluirContaExigeSenhaEConfirmacao() {
        var password: String? = null
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                DeleteAccountScreen(false, false, null, DeleteAccountActions({}, { password = it }, {}))
            }
        }
        compose.onNodeWithTag("delete-submit").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("delete-password").performScrollTo().performTextInput("segredo-1")
        compose.onNodeWithTag("delete-confirm").performScrollTo().performClick()
        compose.onNodeWithTag("delete-submit").performScrollTo().assertIsEnabled().performClick()
        assertEquals("segredo-1", password)
    }

    @Test
    fun recuperarSenhaPedeCodigoEConfirma() {
        var resetEmail: String? = null
        var confirmed: Triple<String, String, String>? = null
        var ui by mutableStateOf(AccountUi())
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                AccountScreen(
                    ui,
                    AccountActions(
                        back = {},
                        login = { _, _ -> },
                        requestCode = { _ -> },
                        confirm = { _, _, _ -> },
                        restart = { ui = AccountUi() },
                        logout = {},
                        requestReset = { email ->
                            resetEmail = email
                            ui = AccountUi(resetId = "r1")
                        },
                        confirmReset = { email, code, password -> confirmed = Triple(email, code, password) },
                    ),
                )
            }
        }
        compose.onNodeWithText(text(R.string.profile_forgot_password)).performScrollTo().performClick()
        compose.onNodeWithTag("email").performScrollTo().performTextInput("ana@example.com")
        compose.onNodeWithText(text(R.string.profile_reset_send)).performScrollTo().performClick()
        assertEquals("ana@example.com", resetEmail)
        compose.onNodeWithTag("reset-code").performScrollTo().performTextInput("123456")
        compose.onNodeWithTag("reset-password").performScrollTo().performTextInput("nova-senha-1")
        compose.onNodeWithText(text(R.string.profile_reset_confirm)).performScrollTo().performClick()
        assertEquals(Triple("ana@example.com", "123456", "nova-senha-1"), confirmed)
    }

    @Test
    fun cadastroPerguntaPaisEParticipacao() {
        var saved: List<Any?>? = null
        var ui by mutableStateOf(AccountUi(requestId = "req"))
        compose.setContent {
            FluengoTheme(reducedMotion = true) {
                AccountScreen(
                    ui,
                    AccountActions(
                        back = {},
                        login = { _, _ -> },
                        requestCode = { _ -> },
                        confirm = { _, _, _ -> },
                        restart = {},
                        logout = {},
                        confirmWithProfile = { _, _, _, country, community, marketing ->
                            saved = listOf(country, community, marketing)
                        },
                    ),
                )
            }
        }
        compose.onNodeWithText(text(R.string.sign_up)).performScrollTo().performClick()
        compose.onNodeWithTag("country-picker").performScrollTo().performClick()
        compose.onNodeWithTag("country-BR").performScrollTo().performClick()
        compose.onNodeWithTag("signup-participate").performScrollTo().performClick()
        compose.onNodeWithTag("code").performScrollTo().performTextInput("123456")
        compose.onNodeWithTag("password").performScrollTo().performTextInput("senha-segura-1")
        compose.onNodeWithTag("confirm-signup").performScrollTo().assertIsNotEnabled()
        compose.onNodeWithTag("signup-adult").performScrollTo().performClick()
        compose.onNodeWithTag("signup-marketing").performScrollTo().performClick()
        compose.onNodeWithTag("confirm-signup").performScrollTo().assertIsEnabled().performClick()
        assertEquals(listOf("BR", true, true), saved)
        // Outro e-mail: nada do que foi marcado para o anterior continua.
        compose.runOnIdle { ui = AccountUi() }
        compose.waitForIdle()
        compose.runOnIdle { ui = AccountUi(requestId = "outro") }
        compose.onNodeWithTag("signup-adult").performScrollTo().assertIsOff()
        compose.onNodeWithTag("signup-marketing").performScrollTo().assertIsOff()
        compose.onNodeWithTag("signup-participate").performScrollTo().assertIsOff()
    }
}
