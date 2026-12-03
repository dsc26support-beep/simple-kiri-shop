// Mwakete POS — Trusted Web Activity (TWA) wrapper for mwakete.com/pos/.
// A thin Android shell that opens the live POS PWA full-screen (no browser bar)
// once the Digital Asset Links handshake verifies. Built in GitHub Actions
// (.github/workflows/pos-twa.yml); versions mirror the SMS app (android/).
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
    plugins {
        id("com.android.application") version "8.5.2"
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
rootProject.name = "mwakete-pos-twa"
include(":app")
