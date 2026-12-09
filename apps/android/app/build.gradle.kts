plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.raystudio.hub"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.raystudio.hub"
        minSdk = 26
        targetSdk = 34
        versionCode = 300
        versionName = "3.0.0"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    androidResources { noCompress += listOf("html", "css", "js", "json", "svg", "png") }
}

dependencies {
    implementation("androidx.activity:activity:1.9.3")
}
