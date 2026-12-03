plugins {
    id("com.android.application")
}

// CI passes its run number so each build has a higher versionCode than the last
// (Play requires a strictly increasing versionCode per upload).
val buildNumber = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()

android {
    namespace = "com.mwakete.pos"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.mwakete.pos"
        minSdk = 24
        targetSdk = 34
        versionCode = buildNumber
        versionName = "1.0.$buildNumber"
    }

    // Release signing only when the owner's upload key is supplied (GitHub
    // secrets on CI). Never commit a keystore or its passwords. Note: once the
    // app is in Play, the fingerprint that matters for assetlinks.json is Play
    // App Signing's, not this upload key — see pos-twa/README.md.
    val ks = System.getenv("MWAKETE_POS_KEYSTORE")
    if (!ks.isNullOrBlank() && file(ks).exists()) {
        signingConfigs.create("release") {
            storeFile = file(ks)
            storePassword = System.getenv("MWAKETE_POS_KEYSTORE_PASSWORD")
            keyAlias = System.getenv("MWAKETE_POS_KEY_ALIAS")
            keyPassword = System.getenv("MWAKETE_POS_KEY_PASSWORD")
        }
        buildTypes.getByName("release").signingConfig = signingConfigs.getByName("release")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Google's TWA helper: provides LauncherActivity and the Custom Tabs /
    // Trusted Web Activity plumbing. No app code of our own is needed.
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.5.0")
}
