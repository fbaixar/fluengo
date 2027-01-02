// Conta e perfil: meta semanal, senha, aparelhos, exportação e exclusão.
package app.fluengo.data

import java.time.DateTimeException
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlinx.serialization.Serializable

@Serializable
data class ChangePasswordRequest(val currentPassword: String, val newPassword: String)

@Serializable
data class DeleteAccountRequest(val password: String)

@Serializable
data class ResetRequest(val email: String)

@Serializable
data class ResetConfirm(
    val requestId: String,
    val email: String,
    val code: String,
    val password: String,
    val client: String,
)

@Serializable
data class GoalRequest(val course: String, val days: Int)

@Serializable
data class ProgressSummary(
    val xp: Int,
    val seeds: Int,
    val studyDays: Int,
    val daysThisWeek: Int,
    val stage: String,
    val courses: List<ProgressResponse>,
)

@Serializable
data class AccountDevice(
    val id: String,
    val platform: String,
    val appVersion: String,
    val locale: String,
    val firstSeenAt: String,
    val lastSeenAt: String,
    val current: Boolean = false,
)

@Serializable
data class AccountDevicesResponse(val devices: List<AccountDevice>)

internal fun expectedUser(owner: String) = mapOf("x-fluengo-expected-user" to owner)

private fun deviceHeaders(device: String?) = device?.let { mapOf("x-fluengo-device" to it) }.orEmpty()

suspend fun Api.requestPasswordReset(email: String, device: String?) = read(
    CodeRequested.serializer(),
    call(
        "POST",
        "/account/password-reset",
        write(ResetRequest.serializer(), ResetRequest(email)),
        headers = deviceHeaders(device),
    ),
)

suspend fun Api.confirmPasswordReset(
    requestId: String,
    email: String,
    code: String,
    password: String,
    device: String?,
) = read(
    SessionResponse.serializer(),
    call(
        "POST",
        "/account/password-reset/confirm",
        write(ResetConfirm.serializer(), ResetConfirm(requestId, email, code, password, "android")),
        headers = deviceHeaders(device) + installed(),
    ),
)

suspend fun Api.changePassword(owner: String, currentPassword: String, newPassword: String) {
    call(
        "PUT",
        "/account/password",
        write(ChangePasswordRequest.serializer(), ChangePasswordRequest(currentPassword, newPassword)),
        signed = true,
        headers = expectedUser(owner),
    )
}

suspend fun Api.logoutAll(owner: String) {
    call("DELETE", "/sessions", signed = true, headers = expectedUser(owner))
}

suspend fun Api.marketing(owner: String) = read(
    MarketingChoice.serializer(),
    call("GET", "/account/marketing", signed = true, headers = expectedUser(owner)),
).granted

suspend fun Api.setMarketing(owner: String, granted: Boolean) = read(
    MarketingChoice.serializer(),
    call(
        "PUT",
        "/account/marketing",
        write(MarketingRequest.serializer(), MarketingRequest(granted, MARKETING_TEXT_VERSION)),
        signed = true,
        headers = expectedUser(owner),
    ),
).granted

suspend fun Api.accountDevices() = read(
    AccountDevicesResponse.serializer(),
    call("GET", "/account/devices", signed = true, headers = installed()),
).devices

suspend fun Api.disconnectDevice(owner: String, deviceId: String) {
    call(
        "DELETE",
        "/account/devices/${segment(deviceId)}",
        signed = true,
        headers = expectedUser(owner),
    )
}

suspend fun Api.exportAccount(owner: String): String {
    val body = call("GET", "/account/export", signed = true, headers = expectedUser(owner))
    try {
        wireJson.parseToJsonElement(body)
    } catch (e: IllegalArgumentException) {
        throw ApiException(ApiException.Kind.INVALID)
    }
    return body
}

suspend fun Api.deleteAccount(owner: String, password: String) {
    call(
        "DELETE",
        "/account",
        write(DeleteAccountRequest.serializer(), DeleteAccountRequest(password)),
        signed = true,
        headers = expectedUser(owner),
    )
}

suspend fun Api.progressSummary() = read(
    ProgressSummary.serializer(),
    call("GET", "/progress/summary", signed = true),
)

suspend fun Api.setWeeklyGoal(owner: String, course: String, days: Int) {
    call(
        "PUT",
        "/progress/weekly-goal",
        write(GoalRequest.serializer(), GoalRequest(course, days)),
        signed = true,
        headers = expectedUser(owner),
    )
}

/** Data e hora locais para a lista de aparelhos e o fim da semana. */
fun formatDateTime(iso: String, zone: ZoneId, locale: Locale): String = try {
    val local = OffsetDateTime.parse(iso).atZoneSameInstant(zone)
    DateTimeFormatter.ofPattern(if (locale.language == "en") "MM/dd/yyyy HH:mm" else "dd/MM/yyyy HH:mm", locale).format(local)
} catch (e: DateTimeException) {
    iso
}

fun exportFileName(date: LocalDate, locale: Locale = Locale.forLanguageTag("pt-BR")): String =
    "fluengo-${if (locale.language == "it") "dati" else if (locale.language == "en") "data" else "dados"}-$date.json"
