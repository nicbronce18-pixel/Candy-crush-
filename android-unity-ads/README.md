# Android Unity LevelPlay & Unity Ads Setup (Sugar Crush 3D)

Configured for **Live Production Unity Ads**:
- **Unity LevelPlay App Key**: `2a627f68d`
- **LevelPlay Interstitial Ad Unit ID**: `7k599c9gnjq86ljs`
- **Unity Ads Game ID**: `800498788`
- **Rewarded Placement**: `BP_Rewarded_Android`
- **Banner Placement**: `Banner_Android`
- **Test Mode**: `false` (live ads)

## Step-by-Step Setup in Android Studio

1. **Build the web game** in this project root:
   ```bash
   npm run build
   ```
   Copy everything inside `dist/` (including `index.html` and `assets/`) directly into your Android Studio project at:
   `app/src/main/assets/`

2. **Add dependencies** in `app/build.gradle.kts` (see `build.gradle.kts.snippet`):
   ```kotlin
   dependencies {
       implementation("com.unity3d.ads-mediation:mediation-sdk:9.8.0")
       implementation("com.unity3d.ads-mediation:unityads-adapter:5.16.0")
       implementation("com.unity3d.ads:unity-ads:4.12.5")
       implementation("com.google.android.gms:play-services-appset:16.1.0")
       implementation("com.google.android.gms:play-services-ads-identifier:18.3.0")
       implementation("com.google.android.gms:play-services-basement:18.1.0")
       implementation("androidx.webkit:webkit:1.12.1")
   }
   ```
   Make sure `google()` and `mavenCentral()` are enabled in `settings.gradle.kts`.

3. **Add permissions** to `app/src/main/AndroidManifest.xml` (see `AndroidManifest.snippet.xml`):
   ```xml
   <uses-permission android:name="android.permission.INTERNET" />
   <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
   <uses-permission android:name="com.google.android.gms.permission.AD_ID" />
   ```
   Ensure `MainActivity` is set as your launcher activity.

4. **Copy the Kotlin files** into `app/src/main/java/com/sugarcrush/ads/`:
   - `MainActivity.kt` (serves your bundled game cleanly via `WebViewAssetLoader` + initializes Unity LevelPlay & Unity Ads)
   - `UnityAdsManager.kt` (handles App Key `2a627f68d`, Game ID `800498788`, `Interstitial_Android`, `BP_Rewarded_Android`, and `Banner_Android`)

5. **Add release ProGuard/R8 rules** from `proguard-rules.pro.snippet` into `app/proguard-rules.pro`.

6. **Verify Unity LevelPlay Dashboard & Run**:
   - In the Unity LevelPlay Dashboard for App Key `2a627f68d` (Game ID `800498788`), verify Android ad units/placements `Interstitial_Android`, `BP_Rewarded_Android`, and `Banner_Android` are active and Test Mode Override is off for live ads.
   - Build & run the APK on a real Android device.
