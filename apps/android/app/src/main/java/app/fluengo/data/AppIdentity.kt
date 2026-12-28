// Ponto único do que identifica esta instalação para o servidor. Nada aqui vem do aparelho:
// sem IMEI, número de série, ANDROID_ID ou ID de publicidade.
package app.fluengo.data

data class AppIdentity(val version: String, val build: Int, val platform: String = "android")

class DeviceCredentials(private val vault: KeyValue) {
    /** Identificador de aparelho conhecido, que o login devolve. Não autentica nada. */
    var knownDevice: String?
        get() = vault.get("device.known")
        set(value) = vault.put("device.known", value)

    /** Token do registro do aparelho (`POST /device/registration`, ainda não chamado): este é o lugar dele. */
    var registrationToken: String?
        get() = vault.get("device.registration")
        set(value) = vault.put("device.registration", value)
}
