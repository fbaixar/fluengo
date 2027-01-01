// Perfil público, ranking da semana e selos.
package app.fluengo.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import app.fluengo.R
import app.fluengo.data.ApiException
import app.fluengo.data.Badge
import app.fluengo.data.Person
import app.fluengo.data.ProfileResponse
import app.fluengo.data.RankingEntry
import app.fluengo.data.RankingResponse
import app.fluengo.data.communityLanguage
import app.fluengo.data.countryName
import app.fluengo.data.flag
import app.fluengo.data.formatDateTime
import app.fluengo.data.profile
import app.fluengo.data.ranking
import app.fluengo.data.setProfile
import java.time.ZoneId
import kotlinx.coroutines.launch

internal val communityMenu = listOf(
    MenuEntry(R.string.community_title, R.string.menu_community, "community"),
    MenuEntry(R.string.community_ranking_title, R.string.menu_ranking, "ranking"),
)

internal fun NavGraphBuilder.communityRoutes(screens: Screens) {
    composable("community") { CommunityRoute(screens) }
    composable("ranking") { RankingRoute(screens) }
}

/** Tela que exige conta: explica e leva para entrar ou criar. */
@Composable
internal fun AccountGate(text: String, button: String, openAccount: () -> Unit, back: () -> Unit) {
    Page {
        LinkButton(stringResource(R.string.back), back)
        Title(stringResource(R.string.account), centered = true)
        Status(text)
        PrimaryButton(button, openAccount)
    }
}

@Composable
private fun CountryLine(country: String?, language: String) {
    val name = countryName(country, language)
    if (name.isEmpty()) {
        Text(stringResource(R.string.community_no_country), color = MaterialTheme.colorScheme.onSurfaceVariant)
        return
    }
    val emoji = flag(country)
    Row(verticalAlignment = Alignment.CenterVertically) {
        if (emoji.isNotEmpty()) Text(emoji, Modifier.clearAndSetSemantics {})
        Text(name, Modifier.padding(start = if (emoji.isEmpty()) 0.dp else 6.dp))
    }
}

@Composable
private fun badgeColors(kind: String): Pair<Color, Color> {
    val scheme = MaterialTheme.colorScheme
    return when (kind) {
        "gold" -> Brand.gold to Brand.navy
        "silver" -> Color(0xFFD9DEE7) to Brand.navy
        "bronze" -> Color(0xFFE8B98A) to Brand.navy
        "teacher" -> scheme.primaryContainer to scheme.onPrimaryContainer
        "helper" -> scheme.secondary to scheme.onSecondary
        "full-week" -> scheme.tertiary to scheme.onTertiary
        else -> scheme.surfaceVariant to scheme.onSurfaceVariant
    }
}

private fun badgeTitle(kind: String) = when (kind) {
    "gold" -> R.string.community_badge_gold
    "silver" -> R.string.community_badge_silver
    "bronze" -> R.string.community_badge_bronze
    "teacher" -> R.string.community_badge_teacher
    "helper" -> R.string.community_badge_helper
    "full-week" -> R.string.community_badge_full_week
    else -> R.string.community_badge_other
}

@Composable
private fun languageLabel(code: String): String = when (code) {
    "es" -> stringResource(R.string.community_language_es)
    "pt" -> stringResource(R.string.community_language_pt)
    "it" -> stringResource(R.string.community_language_it)
    else -> stringResource(R.string.community_language_en)
}

@Composable
private fun BadgeChip(badge: Badge, modifier: Modifier = Modifier) {
    val (background, foreground) = badgeColors(badge.kind)
    val title = stringResource(badgeTitle(badge.kind))
    val week = stringResource(R.string.community_badge_week, title, badge.weekNumber)
    val language = badge.language
    val text = if (language == null) week else stringResource(R.string.community_badge_language, week, languageLabel(language))
    Surface(
        shape = RoundedCornerShape(12.dp),
        color = background,
        contentColor = foreground,
        modifier = modifier,
    ) {
        Row(
            Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Glyph.star, null, Modifier.size(14.dp))
            Text(text, Modifier.padding(start = 4.dp), style = MaterialTheme.typography.labelMedium)
        }
    }
}

/** Linha de uma pessoa; `null` é quem saiu da comunidade ou apagou o que escreveu. */
@Composable
internal fun PersonRow(person: Person?, modifier: Modifier = Modifier) {
    val language = LocalConfiguration.current.locales[0].toLanguageTag()
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
        Surface(
            shape = CircleShape,
            color = MaterialTheme.colorScheme.primaryContainer,
            contentColor = MaterialTheme.colorScheme.onPrimaryContainer,
            modifier = Modifier.size(44.dp),
        ) {
            Box(Modifier.size(44.dp), contentAlignment = Alignment.Center) {
                if (person == null) {
                    Icon(Glyph.person, null, Modifier.size(22.dp))
                } else {
                    Text(
                        person.initial,
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.clearAndSetSemantics {},
                    )
                }
            }
        }
        Column(
            Modifier.padding(start = 12.dp).weight(1f),
            verticalArrangement = Arrangement.spacedBy(2.dp),
        ) {
            if (person == null) {
                Text(stringResource(R.string.community_someone), style = MaterialTheme.typography.titleMedium)
            } else {
                Text(person.fluiName ?: person.publicId, style = MaterialTheme.typography.titleMedium)
                if (person.fluiName != null) {
                    Text(
                        person.publicId,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                val country = countryName(person.country, language)
                if (country.isNotEmpty()) {
                    val emoji = flag(person.country)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        if (emoji.isNotEmpty()) Text(emoji, Modifier.clearAndSetSemantics {})
                        Text(
                            country,
                            Modifier.padding(start = if (emoji.isEmpty()) 0.dp else 4.dp),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                    }
                }
                person.badges.forEach { badge -> BadgeChip(badge, Modifier.padding(top = 2.dp)) }
            }
        }
    }
}

class CommunityActions(
    val back: () -> Unit,
    val save: (country: String?, community: Boolean) -> Unit,
    val ranking: () -> Unit,
)

@Composable
fun CommunityScreen(
    profile: ProfileResponse,
    busy: Boolean,
    notice: String?,
    error: String?,
    actions: CommunityActions,
) {
    val scheme = MaterialTheme.colorScheme
    val language = LocalConfiguration.current.locales[0].toLanguageTag()
    // Só o que mudou e ainda não foi salvo (vazio é "sem país"); sobrevive a ver o ranking e voltar.
    var countryDraft by rememberSaveable { mutableStateOf<String?>(null) }
    var participateDraft by rememberSaveable { mutableStateOf<Boolean?>(null) }
    LaunchedEffect(profile) {
        if (countryDraft == profile.country.orEmpty()) countryDraft = null
        if (participateDraft == profile.community) participateDraft = null
    }
    val country = if (countryDraft == null) profile.country else countryDraft?.ifEmpty { null }
    val participate = participateDraft ?: profile.community
    val changed = country != profile.country || participate != profile.community
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.community_title))
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = scheme.surface,
            shadowElevation = 2.dp,
            modifier = Modifier.fillMaxWidth().testTag("community-card"),
        ) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Surface(
                        shape = CircleShape,
                        color = scheme.primaryContainer,
                        contentColor = scheme.onPrimaryContainer,
                        modifier = Modifier.size(56.dp),
                    ) {
                        Box(Modifier.size(56.dp), contentAlignment = Alignment.Center) {
                            Text(
                                profile.initial,
                                style = MaterialTheme.typography.titleLarge,
                                modifier = Modifier.clearAndSetSemantics {},
                            )
                        }
                    }
                    Column(Modifier.padding(start = 12.dp).weight(1f)) {
                        Text(profile.fluiName ?: profile.publicId, style = MaterialTheme.typography.titleLarge)
                        if (profile.fluiName != null) {
                            Text(profile.publicId, style = MaterialTheme.typography.labelMedium, color = scheme.onSurfaceVariant)
                        }
                    }
                }
                CountryLine(profile.country, language)
                Text(stringResource(R.string.community_helped, profile.helped))
                Text(stringResource(R.string.community_next_help, profile.nextHelpXp))
                if (!profile.community) {
                    Text(stringResource(R.string.community_card_hidden), color = scheme.onSurfaceVariant)
                }
                Text(
                    stringResource(R.string.community_badges_title),
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.semantics { heading() },
                )
                if (profile.badges.isEmpty()) {
                    Text(stringResource(R.string.community_no_badges), color = scheme.onSurfaceVariant)
                } else {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        profile.badges.forEach { badge -> BadgeChip(badge) }
                    }
                }
            }
        }
        Text(
            stringResource(R.string.community_participation_title),
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.semantics { heading() },
        )
        Text(stringResource(R.string.community_join_explain), color = scheme.onSurfaceVariant)
        CheckRow(
            participate,
            { participateDraft = it },
            stringResource(R.string.community_participate),
            Modifier.testTag("community-participate"),
            enabled = !busy,
        )
        if (profile.community) {
            Text(stringResource(R.string.community_participating), color = scheme.onSurfaceVariant)
        }
        CountryPicker(country, language, { countryDraft = it.orEmpty() }, Modifier.fillMaxWidth(), enabled = !busy)
        notice?.let { Status(it) }
        error?.let { Status(it) }
        PrimaryButton(
            stringResource(R.string.community_save),
            { actions.save(country, participate) },
            enabled = !busy && changed,
        )
        LinkButton(stringResource(R.string.community_see_ranking), actions.ranking, Modifier.fillMaxWidth())
    }
}

@Composable
private fun CommunityRoute(screens: Screens) {
    val app = screens.app
    val reconnects = screens.reconnects()
    if (!app.signedIn) {
        val text = stringResource(if (app.userId == null) R.string.community_need_account else R.string.expired_text)
        AccountGate(text, stringResource(R.string.community_gate_button), { screens.open("account") }, screens.back)
        return
    }
    val load = loading("profile-${app.owner}", reconnects) { app.api.profile() }
    Loaded(load, back = screens.back) { initial ->
        var profile by remember(initial) { mutableStateOf(initial) }
        var busy by remember { mutableStateOf(false) }
        var notice by remember { mutableStateOf<String?>(null) }
        var error by remember { mutableStateOf<String?>(null) }
        val scope = rememberCoroutineScope()
        val offline = stringResource(R.string.offline_text)
        val serverError = stringResource(R.string.error_server)
        val savedText = stringResource(R.string.community_saved)
        fun save(country: String?, community: Boolean) {
            if (busy) return
            busy = true
            notice = null
            error = null
            scope.launch {
                try {
                    // Só vai o que mudou aqui: o site pode ter mudado o resto, inclusive a participação.
                    val fresh = app.api.profile()
                    profile = app.api.setProfile(
                        app.owner,
                        if (country == profile.country) fresh.country else country,
                        if (community == profile.community) fresh.community else community,
                    )
                    notice = savedText
                } catch (e: ApiException) {
                    error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                } finally {
                    busy = false
                }
            }
        }
        key(app.owner) {
            CommunityScreen(
                profile,
                busy,
                notice,
                error,
                CommunityActions(
                    back = screens.back,
                    save = { country, community -> save(country, community) },
                    ranking = { screens.open("ranking") },
                ),
            )
        }
    }
}

class RankingActions(
    val back: () -> Unit,
    val selectLanguage: (String) -> Unit,
    val selectWeek: (Boolean) -> Unit,
    val join: () -> Unit,
    val home: () -> Unit,
)

@Composable
private fun ChoiceTab(
    text: String,
    selected: Boolean,
    enabled: Boolean,
    tag: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(12.dp),
        color = if (selected) scheme.primary else scheme.surfaceVariant,
        contentColor = if (selected) scheme.onPrimary else scheme.onSurfaceVariant,
        modifier = modifier.heightIn(min = 48.dp).testTag(tag).semantics {
            role = Role.Tab
            this.selected = selected
        },
    ) {
        Box(
            Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 10.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
        }
    }
}

@Composable
private fun RankingRow(entry: RankingEntry) {
    val scheme = MaterialTheme.colorScheme
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (entry.me) scheme.primaryContainer else scheme.surface,
        contentColor = if (entry.me) scheme.onPrimaryContainer else scheme.onSurface,
        shadowElevation = if (entry.me) 0.dp else 1.dp,
        modifier = Modifier.fillMaxWidth().testTag("ranking-row-${entry.position}"),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.Top) {
            Text(
                stringResource(R.string.community_position, entry.position),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.widthIn(min = 32.dp),
            )
            PersonRow(entry.person, Modifier.padding(start = 8.dp).weight(1f))
            Column(Modifier.padding(start = 8.dp), horizontalAlignment = Alignment.End) {
                Text(stringResource(R.string.community_xp, entry.xp), style = MaterialTheme.typography.labelLarge)
                if (entry.me) Text(stringResource(R.string.community_you), style = MaterialTheme.typography.labelMedium)
            }
        }
    }
}

@Composable
fun RankingScreen(
    ranking: RankingResponse,
    language: String,
    last: Boolean,
    busy: Boolean,
    notice: String?,
    error: String?,
    actions: RankingActions,
    italianEnabled: Boolean = false,
) {
    val scheme = MaterialTheme.colorScheme
    val locale = LocalConfiguration.current.locales[0]
    val languageText = languageLabel(ranking.language)
    val languages = buildList {
        add("en" to R.string.community_language_en)
        add("es" to R.string.community_language_es)
        add("pt" to R.string.community_language_pt)
        if (italianEnabled) add("it" to R.string.community_language_it)
    }
    Page {
        LinkButton(stringResource(R.string.back), actions.back)
        Title(stringResource(R.string.community_ranking_title))
        Text(stringResource(R.string.community_ranking_hint), color = scheme.onSurfaceVariant)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            languages.forEach { (code, label) ->
                ChoiceTab(
                    text = stringResource(label),
                    selected = language == code,
                    enabled = !busy,
                    tag = "ranking-language-$code",
                    onClick = { actions.selectLanguage(code) },
                    modifier = Modifier.weight(1f),
                )
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            ChoiceTab(
                text = stringResource(R.string.community_week_current),
                selected = !last,
                enabled = !busy,
                tag = "ranking-week-current",
                onClick = { actions.selectWeek(false) },
                modifier = Modifier.weight(1f),
            )
            ChoiceTab(
                text = stringResource(R.string.community_week_last),
                selected = last,
                enabled = !busy,
                tag = "ranking-week-last",
                onClick = { actions.selectWeek(true) },
                modifier = Modifier.weight(1f),
            )
        }
        Text(
            stringResource(R.string.community_ranking_week, ranking.weekNumber, languageText),
            style = MaterialTheme.typography.titleMedium,
            modifier = Modifier.semantics { heading() },
        )
        if (!last) {
            val ends = formatDateTime(ranking.endsAt, ZoneId.systemDefault(), locale)
            Text(stringResource(R.string.community_week_ends, ends), color = scheme.onSurfaceVariant)
        }
        if (!ranking.participating) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = scheme.surfaceVariant,
                contentColor = scheme.onSurfaceVariant,
                modifier = Modifier.fillMaxWidth(),
            ) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        stringResource(R.string.community_join_title),
                        style = MaterialTheme.typography.titleMedium,
                        color = scheme.onSurface,
                    )
                    Text(stringResource(R.string.community_join_explain))
                    PrimaryButton(stringResource(R.string.community_join_button), actions.join, enabled = !busy)
                }
            }
        }
        notice?.let { Status(it) }
        error?.let { Status(it) }
        if (ranking.entries.isEmpty()) {
            Text(
                stringResource(if (last) R.string.community_empty_last else R.string.community_empty_current),
                color = scheme.onSurfaceVariant,
            )
            LinkButton(stringResource(R.string.community_go_study), actions.home, Modifier.fillMaxWidth())
        } else {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ranking.entries.forEach { entry -> RankingRow(entry) }
            }
        }
        val own = ranking.me
        if (own != null && ranking.entries.none { it.me }) {
            Text(
                stringResource(R.string.community_your_position),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.semantics { heading() },
            )
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = scheme.primaryContainer,
                contentColor = scheme.onPrimaryContainer,
                modifier = Modifier.fillMaxWidth().testTag("ranking-me"),
            ) {
                Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        stringResource(R.string.community_position, own.position),
                        style = MaterialTheme.typography.titleMedium,
                        modifier = Modifier.widthIn(min = 36.dp),
                    )
                    Column(Modifier.padding(start = 8.dp).weight(1f)) {
                        Text(stringResource(R.string.community_you), style = MaterialTheme.typography.titleMedium)
                        Text(stringResource(R.string.community_you_outside), style = MaterialTheme.typography.bodyMedium)
                    }
                    Text(
                        stringResource(R.string.community_xp, own.xp),
                        style = MaterialTheme.typography.labelLarge,
                        modifier = Modifier.padding(start = 8.dp),
                    )
                }
            }
        }
    }
}

@Composable
private fun RankingRoute(screens: Screens) {
    val app = screens.app
    val reconnects = screens.reconnects()
    if (!app.signedIn) {
        val text = stringResource(if (app.userId == null) R.string.community_need_account else R.string.expired_text)
        AccountGate(text, stringResource(R.string.community_gate_button), { screens.open("account") }, screens.back)
        return
    }
    var language by rememberSaveable {
        mutableStateOf(
            communityLanguage(app.courseId).let { if (it == "it" && !app.italianEnabled) "en" else it },
        )
    }
    var last by rememberSaveable { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var notice by remember { mutableStateOf<String?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val offline = stringResource(R.string.offline_text)
    val serverError = stringResource(R.string.error_server)
    val joinedText = stringResource(R.string.community_joined)
    val load = loading("ranking-${app.owner}-$language-$last", reconnects) {
        app.api.ranking(language, if (last) "last" else "current")
    }
    val retry = load.second
    Loaded(load, back = screens.back) { ranking ->
        fun join() {
            if (busy) return
            busy = true
            notice = null
            error = null
            scope.launch {
                try {
                    val own = app.api.profile()
                    app.api.setProfile(app.owner, own.country, true)
                    notice = joinedText
                    busy = false
                    retry()
                } catch (e: ApiException) {
                    busy = false
                    error = if (e.kind == ApiException.Kind.OFFLINE) offline else e.detail ?: serverError
                }
            }
        }
        RankingScreen(
            ranking,
            language,
            last,
            busy,
            notice,
            error,
            RankingActions(
                back = screens.back,
                selectLanguage = { language = it },
                selectWeek = { last = it },
                join = { join() },
                home = screens.home,
            ),
            italianEnabled = app.italianEnabled,
        )
    }
}
