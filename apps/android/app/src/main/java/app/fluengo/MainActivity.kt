package app.fluengo

import android.app.Application
import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import app.fluengo.data.Api
import app.fluengo.data.AppIdentity
import app.fluengo.data.Fluengo
import app.fluengo.data.KeyValue
import app.fluengo.data.KeystoreKeyValue
import app.fluengo.data.OkHttpTransport
import app.fluengo.data.PrefsKeyValue
import app.fluengo.ui.FluengoRoot
import app.fluengo.ui.FluengoTheme
import java.util.Locale

private const val PREFS = "fluengo"

/** Cópia para `attachBaseContext`, que roda antes de existir o resto do aplicativo. */
const val ITALIAN_UI_SCREENS = "italianUi.screens"
const val ENGLISH_SCREENS = "english.screens"

/** Onde está a API e onde se guarda o que é dela. */
data class Connection(val base: String, val store: KeyValue, val vault: KeyValue)

class FluengoApp : Application() {
    val identity = AppIdentity(BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE)

    /** O armazenamento sem recorte, para o que vale em qualquer servidor. */
    val store by lazy { PrefsKeyValue(getSharedPreferences(PREFS, MODE_PRIVATE)) }

    private var built: Fluengo? = null
    val fluengo: Fluengo get() = built ?: build().also { built = it }

    /** Depois de trocar o servidor. */
    fun rebuild() {
        built = null
        store.put(ITALIAN_UI_SCREENS, null)
        store.put(ENGLISH_SCREENS, null)
    }

    private fun build(): Fluengo {
        lateinit var app: Fluengo
        val connection =
            ServerSetup.connection(store, KeystoreKeyValue(getSharedPreferences("vault", MODE_PRIVATE)))
        val api = Api(
            connection.base,
            OkHttpTransport(),
            {
                app.language?.takeUnless {
                    (it == "it-IT" && !app.italianUiEnabled) || (it == "en-US" && !app.englishEnabled)
                } ?: "pt-BR"
            },
            { app.token },
            { app.knownDevice },
            { app.device.registrationToken },
        )
        app = Fluengo(api, connection.store, connection.vault, version = identity.version)
        return app
    }
}

class MainActivity : ComponentActivity() {
    /** As telas seguem o idioma escolhido no Fluengo; antes da escolha, o do aparelho. */
    override fun attachBaseContext(base: Context) {
        val preferences = base.getSharedPreferences(PREFS, MODE_PRIVATE)
        val language = preferences.getString("language", null)
        val englishAllowed = preferences.getString(ENGLISH_SCREENS, null) == "1"
        val selected = language ?: base.resources.configuration.locales[0].toLanguageTag()
        val italianAllowed = preferences.getString(ITALIAN_UI_SCREENS, null) == "1"
        val blocked = (selected.startsWith("it", true) && !italianAllowed) ||
            (selected.startsWith("en", true) && !englishAllowed)
        val safe = if (blocked) "pt-BR" else selected
        val config = Configuration(base.resources.configuration)
        config.setLocale(Locale.forLanguageTag(safe))
        super.attachBaseContext(base.createConfigurationContext(config))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = application as FluengoApp
        setContent { FluengoTheme { ServerSetup.Gate { extra -> FluengoRoot(app.fluengo, extra) } } }
    }
}
