import { ANDROID_VERSION_PROFILES, DEVICE_PROFILES } from '../data/recompCatalog';
import type { AndroidVersionId, TargetDeviceId } from '../types/recomp';

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBlob(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data;
    const crc = crc32(data);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, data);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);
    centralChunks.push(centralHeader);

    offset += localHeader.length + data.length;
  }

  const centralSize = centralChunks.reduce((sum, c) => sum + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const blobParts: BlobPart[] = [
    ...localChunks.map((u) => new Uint8Array(u)),
    ...centralChunks.map((u) => new Uint8Array(u)),
    new Uint8Array(eocd),
  ];
  return new Blob(blobParts, { type: 'application/zip' });
}

export async function exportNativeAndroidProjectZip(
  deviceId: TargetDeviceId,
  androidVersion: AndroidVersionId
): Promise<void> {
  const enc = new TextEncoder();
  const device = DEVICE_PROFILES[deviceId];
  const osProfile = ANDROID_VERSION_PROFILES[androidVersion];
  const targetSdk = Math.min(36, Math.max(35, osProfile.apiLevel));

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "MHRsBreak"
include(":app")
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.9.1" apply false
    id("org.jetbrains.kotlin.android") version "2.1.10" apply false
}
`;

  const gradleProps = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  const gradleWrapperProps = `distributionBase=GRADLE_USER_HOME
distributionPath=wrapper/dists
distributionUrl=https\\://services.gradle.org/distributions/gradle-8.11.1-bin.zip
networkTimeout=10000
validateDistributionUrl=true
zipStoreBase=GRADLE_USER_HOME
zipStorePath=wrapper/dists
`;

  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.bry.mhrsbreak"
    compileSdk = ${targetSdk}
    ndkVersion = "28.2.13676358"

    defaultConfig {
        applicationId = "com.bry.mhrsbreak"
        minSdk = 34
        targetSdk = ${targetSdk}
        versionCode = 1
        versionName = "1.0.0"

        ndk {
            abiFilters += listOf("arm64-v8a")
        }
        externalNativeBuild {
            cmake {
                arguments += listOf("-DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON")
                cppFlags += listOf("-std=c++20", "-O3")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    externalNativeBuild {
        cmake {
            path = file("src/main/cpp/CMakeLists.txt")
            version = "3.22.1"
        }
    }
    packaging {
        jniLibs {
            useLegacyPackaging = false
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.webkit:webkit:1.13.0")
}
`;

  const proguardRules = `-keepclassmembers class com.bry.mhrsbreak.MainActivity {
    public native *;
}
`;

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />
    <uses-feature android:name="android.hardware.vulkan.version" android:version="0x403000" android:required="false" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:enableOnBackInvokedCallback="true"
        android:theme="@style/Theme.MHRsBreak">
        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboardHidden"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">MHRsBreak</string>
    <string name="app_author">Bry</string>
</resources>
`;

  const themesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="mhrsbreak_sky_bg">#EAF3FC</color>
    <style name="Theme.MHRsBreak" parent="Theme.AppCompat.Light.NoActionBar">
        <item name="android:windowBackground">@color/mhrsbreak_sky_bg</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>
</resources>
`;

  const mainActivityKt = `package com.bry.mhrsbreak

import android.annotation.SuppressLint
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

/**
 * MHRsBreak Native Android Entry Point
 * Author: Bry
 * Target: Android 14–17 (API 34–37), Snapdragon 8 Gen 2 / Adreno 740
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        filePathCallback?.onReceiveValue(uris.toTypedArray())
        filePathCallback = null
    }

    companion object {
        init {
            System.loadLibrary("mhrsbreak_abi")
        }
    }

    external fun getNativeAbiSummary(): String

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(0xFFEAF3FC.toInt())
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                allowFileAccess = false
                cacheMode = WebSettings.LOAD_DEFAULT
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    params: FileChooserParams?
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback
                    filePickerLauncher.launch(arrayOf("*/*"))
                    return true
                }
            }
        }

        ViewCompat.setOnApplyWindowInsetsListener(webView) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/index.html")

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    finish()
                }
            }
        })
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }
}
`;

  const cmakeLists = `cmake_minimum_required(VERSION 3.22.1)
project("mhrsbreak_abi")

add_library(mhrsbreak_abi SHARED mhrsbreak_abi.cpp)

target_link_options(mhrsbreak_abi PRIVATE
    "-Wl,-z,max-page-size=16384"
    "-Wl,-z,separate-loadable-segments"
)

find_library(log-lib log)
target_link_libraries(mhrsbreak_abi \${log-lib})
`;

  const nativeCpp = `#include <jni.h>
#include <string>
#include <unistd.h>

extern "C" JNIEXPORT jstring JNICALL
Java_com_bry_mhrsbreak_MainActivity_getNativeAbiSummary(JNIEnv* env, jobject /* this */) {
    long pageSize = sysconf(_SC_PAGESIZE);
    std::string summary = "MHRsBreak Native ABI (By Bry) | PageSize=" + std::to_string(pageSize) +
                          " | Target=${device.name} (${osProfile.label})";
    return env->NewStringUTF(summary.c_str());
}
`;

  const readme = `# MHRsBreak — Native Android Project (By Bry)

Pre-configured for:
- Target Device: ${device.name} (${device.soc} · ${device.gpu})
- Target OS: Android 14–17 (minSdk 34, compileSdk/targetSdk ${targetSdk})
- 16 KB ELF Page Size Alignment (-Wl,-z,max-page-size=16384)
- Edge-to-Edge WindowInsets + Predictive Back (Android 15–17)
- WebViewAssetLoader offline asset serving + Native SAF multi-file picker bridge

## Build APK in Android Studio
1. Run \`npm run build\` in the MHRsBreak web repo and copy the contents of \`dist/\` into \`app/src/main/assets/\`.
2. Open this folder in Android Studio (Meerkat / Narwhal or newer) with NDK \`28.2.13676358\`.
3. Click **Build > Build Bundle(s) / APK(s) > Build APK(s)** or run \`gradle assembleDebug\`.
`;

  const entries: ZipEntry[] = [
    { name: 'MHRsBreak-Android/settings.gradle.kts', data: enc.encode(settingsGradle) },
    { name: 'MHRsBreak-Android/build.gradle.kts', data: enc.encode(rootBuildGradle) },
    { name: 'MHRsBreak-Android/gradle.properties', data: enc.encode(gradleProps) },
    {
      name: 'MHRsBreak-Android/gradle/wrapper/gradle-wrapper.properties',
      data: enc.encode(gradleWrapperProps),
    },
    { name: 'MHRsBreak-Android/README.md', data: enc.encode(readme) },
    { name: 'MHRsBreak-Android/app/build.gradle.kts', data: enc.encode(appBuildGradle) },
    { name: 'MHRsBreak-Android/app/proguard-rules.pro', data: enc.encode(proguardRules) },
    { name: 'MHRsBreak-Android/app/src/main/AndroidManifest.xml', data: enc.encode(manifestXml) },
    { name: 'MHRsBreak-Android/app/src/main/res/values/strings.xml', data: enc.encode(stringsXml) },
    { name: 'MHRsBreak-Android/app/src/main/res/values/themes.xml', data: enc.encode(themesXml) },
    {
      name: 'MHRsBreak-Android/app/src/main/java/com/bry/mhrsbreak/MainActivity.kt',
      data: enc.encode(mainActivityKt),
    },
    { name: 'MHRsBreak-Android/app/src/main/cpp/CMakeLists.txt', data: enc.encode(cmakeLists) },
    { name: 'MHRsBreak-Android/app/src/main/cpp/mhrsbreak_abi.cpp', data: enc.encode(nativeCpp) },
  ];

  try {
    const iconResp = await fetch('/pwa-512x512.png');
    if (iconResp.ok) {
      const iconBytes = new Uint8Array(await iconResp.arrayBuffer());
      entries.push(
        {
          name: 'MHRsBreak-Android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png',
          data: iconBytes,
        },
        {
          name: 'MHRsBreak-Android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png',
          data: iconBytes,
        }
      );
    }
  } catch {
    // Icon fetch skipped if unavailable offline
  }

  const blob = buildZipBlob(entries);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'MHRsBreak-Android.zip';
  a.click();
  URL.revokeObjectURL(url);
}
