// Mede a versão otimizada por fora, em outro processo: abertura a frio e rolagem da trilha.
plugins {
    alias(libs.plugins.android.test)
}

android {
    namespace = "app.fluengo.benchmark"
    // O Compose atual pede a revisão 37.1.
    compileSdk { version = release(37) { minorApiLevel = 1 } }
    targetProjectPath = ":app"
    experimentalProperties["android.experimental.self-instrumenting"] = true

    defaultConfig {
        minSdk = 28
        targetSdk = 36
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // O CI só tem emulador; os números servem para comparar versões.
        testInstrumentationRunnerArguments["androidx.benchmark.suppressErrors"] = "EMULATOR,LOW-BATTERY"
    }

    buildTypes {
        create("benchmark") {
            isDebuggable = true
            signingConfig = signingConfigs.getByName("debug")
            matchingFallbacks += "release"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

androidComponents {
    beforeVariants { it.enable = it.buildType == "benchmark" }
}

dependencies {
    implementation(libs.benchmark.macro)
    implementation(libs.test.junit)
    implementation(libs.test.runner)
    implementation(libs.test.uiautomator)
}
