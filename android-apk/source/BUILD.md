# Android wrapper build notes

This directory contains the small native WebView shell for the CARDIA web app.
The production app is already built and signed as `../CARDIA-HeartAtlas-v1.0.0.apk`.

## How it works

- The Vite build in `assets/www/` is shipped inside the APK.
- The activity loads:

  `https://appassets.androidplatform.net/assets/www/index.html`

- A `WebViewClient.shouldInterceptRequest()` override answers every request for
  that host from the APK's own `assets/` directory. This gives the page a secure
  HTTPS-like origin so ES modules and `fetch()` work without file:// CORS
  problems, while nothing is loaded from the network.
- External credit links open in the system browser.

## Rebuilding (manual, no Gradle)

Requirements: JDK 17, Android SDK Platform 34, Build-Tools 34.0.0.

```bash
# 1. Compile resources
$ANDROID_HOME/build-tools/34.0.0/aapt2 compile --dir res -o compiled_res.zip

# 2. Link the APK, including all web assets
$ANDROID_HOME/build-tools/34.0.0/aapt2 link -o app-unsigned.apk \
  -I $ANDROID_HOME/platforms/android-34/android.jar \
  --manifest AndroidManifest.xml -A assets \
  --min-sdk-version 24 --target-sdk-version 34 compiled_res.zip

# 3. Compile the activity and create classes.dex
javac -encoding UTF-8 -source 8 -target 8 -classpath \
  $ANDROID_HOME/platforms/android-34/android.jar -d classes \
  src/com/cardia/heartatlas/MainActivity.java
$ANDROID_HOME/build-tools/34.0.0/d8 --min-api 24 \
  --lib $ANDROID_HOME/platforms/android-34/android.jar \
  --output dex $(find classes -name '*.class')
# Add dex/classes.dex to app-unsigned.apk with any zip tool

# 4. Align and sign
$ANDROID_HOME/build-tools/34.0.0/zipalign -f -p 4 app-unsigned.apk app-aligned.apk
$ANDROID_HOME/build-tools/34.0.0/apksigner sign \
  --ks ../signing/cardia-release.keystore --ks-key-alias cardia \
  --out app-release.apk app-aligned.apk
```

Use the keystore and password in `../signing/` for updates. Keep that folder
private. The APK is signed with APK Signature Scheme v2/v3 and requires
Android 7.0 (API 24) or newer.

The web assets under `assets/www/` are generated from the parent project's
`dist/` folder; rebuild that first if the web app changes.
