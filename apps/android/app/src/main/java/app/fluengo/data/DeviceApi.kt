// Registro desta instalação no servidor (`docs/dispositivos.md`).
package app.fluengo.data

import kotlinx.serialization.Serializable

@Serializable
data class DeviceRegistration(val client: String, val appVersion: String, val locale: String)

@Serializable
data class DeviceRegistered(val token: String)

internal fun installationHeaders(token: String?) = token?.let { mapOf("x-fluengo-installation" to it) }.orEmpty()

/** A sessão vai à mão: uma recusa aqui é do aparelho e não pode tirar ninguém da conta. */
suspend fun Api.registerDevice(request: DeviceRegistration, session: String?, installation: String?): DeviceRegistered =
    read(
        DeviceRegistered.serializer(),
        call(
            "POST",
            "/device/registration",
            write(DeviceRegistration.serializer(), request),
            headers = installationHeaders(installation) +
                session?.let { mapOf("Authorization" to "Bearer $it") }.orEmpty(),
        ),
    )
