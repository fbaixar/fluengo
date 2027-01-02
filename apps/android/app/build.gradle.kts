plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.compose.compiler)
    alias(libs.plugins.serialization)
}

// O endereço da API entra na compilação e não fica no repositório. `10.0.2.2` é o computador
// visto de dentro do emulador; `.invalid` não resolve em lugar nenhum.
val apiUrl: String = providers.gradleProperty("fluengoApiUrl")
    .orElse(providers.environmentVariable("FLUENGO_API_URL"))
    .getOrElse("")
    .trim()
    .trimEnd('/')

fun quoted(value: String) = "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""

android {
    namespace = "app.fluengo"
    // O Compose atual pede a revisão 37.1.
    compileSdk { version = release(37) { minorApiLevel = 1 } }

    defaultConfig {
        applicationId = "app.fluengo"
        minSdk = 26
        targetSdk = 36
        // O Android só atualiza para um número igual ou maior. No CI é o número da execução.
        versionCode = providers.environmentVariable("FLUENGO_VERSION_CODE").orNull?.toInt() ?: 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        debug {
            buildConfigField("String", "API_URL", quoted(apiUrl.ifEmpty { "http://10.0.2.2:3000" }))
            manifestPlaceholders["cleartext"] = "true"
        }
        release {
            // Só HTTPS. Aqui a chave é a de depuração; na `main`, o CI troca a do APK de teste pela
            // fixa (ci/assinar.sh). Publicar na loja fica para outra parte.
            val url = apiUrl.ifEmpty { "https://api.invalid" }
            buildConfigField("String", "API_URL", quoted(url))
            manifestPlaceholders["cleartext"] = "false"
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.getByName("debug")
        }
        // Igual à de publicação, para quem vai testar no celular com o próprio servidor.
        // O Gradle recusa nome começando com "test".
        create("previa") {
            initWith(getByName("release"))
            matchingFallbacks += "release"
        }
        // Igual à de publicação, mas falando com a API local do CI. Só para medir.
        create("benchmark") {
            initWith(getByName("release"))
            matchingFallbacks += "release"
            buildConfigField("String", "API_URL", quoted(apiUrl.ifEmpty { "http://10.0.2.2:3000" }))
            manifestPlaceholders["cleartext"] = "true"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    // A tela que pede o endereço do servidor existe só em `previa` (src/previa); as outras versões
    // usam o endereço da compilação.
    for (type in listOf("debug", "release", "benchmark")) {
        sourceSets.getByName(type).kotlin.directories.add("src/semServidor/java")
    }
    // Os testes de tela usam os mesmos casos de paridade como dados de exemplo.
    sourceSets.getByName("androidTest").assets.directories.add("../parity")
    buildFeatures {
        compose = true
        buildConfig = true
    }
    androidResources {
        localeFilters += listOf("pt", "es", "en", "it")
    }
    packaging {
        resources.excludes += listOf("/META-INF/{AL2.0,LGPL2.1}", "DebugProbesKt.bin")
    }
    lint {
        abortOnError = true
        checkReleaseBuilds = false
    }
}

if (apiUrl.startsWith("http://")) {
    gradle.taskGraph.whenReady {
        require(allTasks.none { it.project == project && it.name.endsWith("Release") }) {
            "A versão de publicação só aceita endereço https."
        }
    }
}

dependencies {
    val composeBom = platform(libs.compose.bom)
    implementation(composeBom)
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.activity.compose)
    implementation(libs.navigation.compose)
    implementation(libs.lifecycle.runtime.compose)
    implementation(libs.lifecycle.viewmodel.compose)
    implementation(libs.core.ktx)
    implementation(libs.core.splashscreen)
    implementation(libs.profileinstaller)
    implementation(libs.coroutines.android)
    implementation(libs.serialization.json)
    implementation(libs.okhttp)

    testImplementation(libs.junit)

    androidTestImplementation(composeBom)
    androidTestImplementation(libs.compose.ui.test)
    androidTestImplementation(libs.test.runner)
    androidTestImplementation(libs.test.junit)
    androidTestImplementation(libs.test.core)
    debugImplementation(libs.compose.ui.test.manifest)
}
