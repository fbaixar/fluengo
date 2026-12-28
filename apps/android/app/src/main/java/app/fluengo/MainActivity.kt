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
import app.fluengo.data.KeystoreKeyValue
import app.fluengo.data.OkHttpTransport
import app.fluengo.data.PrefsKeyValue
import app.fluengo.ui.FluengoRoot
import app.fluengo.ui.FluengoTheme
import java.util.Locale

private const val PREFS = "fluengo"

class FluengoApp : Application() {
    val identity = AppIdentity(BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE)

    val fluengo: Fluengo by lazy {
        lateinit var app: Fluengo
        val api = Api(
            BuildConfig.API_URL,
            OkHttpTransport(),
            { app.language ?: "pt-BR" },
            { app.token },
            { app.knownDevice },
        )
        app = Fluengo(
            api,
            PrefsKeyValue(getSharedPreferences(PREFS, MODE_PRIVATE)),
            KeystoreKeyValue(getSharedPreferences("vault", MODE_PRIVATE)),
        )
        app
    }
}

class MainActivity : ComponentActivity() {
    /** As telas seguem o idioma escolhido no Fluengo; antes da escolha, o do aparelho. */
    override fun attachBaseContext(base: Context) {
        val language = base.getSharedPreferences(PREFS, MODE_PRIVATE).getString("language", null)
        if (language == null) return super.attachBaseContext(base)
        val config = Configuration(base.resources.configuration)
        config.setLocale(Locale.forLanguageTag(language))
        super.attachBaseContext(base.createConfigurationContext(config))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val app = (application as FluengoApp).fluengo
        setContent { FluengoTheme { FluengoRoot(app) } }
    }
}
