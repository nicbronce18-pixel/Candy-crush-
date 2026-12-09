package com.sugarcrush.ads

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback

/**
 * Native Android Google Mobile Ads SDK (play-services-ads) Interstitial Video Ad Manager.
 *
 * Gradle dependency (android/app/build.gradle.kts):
 *   implementation("com.google.android.gms:play-services-ads:23.6.0")
 *
 * Attach to your WebView in MainActivity.onCreate():
 *   val adManager = InterstitialAdManager(this, webView)
 *   webView.addJavascriptInterface(adManager, "AndroidAdMob")
 *   adManager.initializeSdk()
 */
class InterstitialAdManager(
    private val activity: Activity,
    private val webView: WebView
) {
    companion object {
        private const val TAG = "SugarCrushAdMob"
        private const val AUTO_RETRY_DELAY_MS = 15_000L

        // Production AdMob App ID & Interstitial Ad Unit ID
        const val ADMOB_APP_ID = "ca-app-pub-6289088671754250~7500343654"
        const val PROD_INTERSTITIAL_AD_UNIT_ID = "ca-app-pub-6289088671754250/8588909093"
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var interstitialAd: InterstitialAd? = null
    private var isLoading = false

    private fun resolveAdUnitId(requestedUnitId: String?): String {
        val candidate = (requestedUnitId?.takeIf { it.isNotBlank() } ?: PROD_INTERSTITIAL_AD_UNIT_ID)
            .replace(Regex("^(ca-app-pub-\\d{16})~(\\d{10})$"), "$1/$2")
        val validFormat = Regex("^ca-app-pub-\\d{16}/\\d{10}$").matches(candidate)
        return if (validFormat) candidate else PROD_INTERSTITIAL_AD_UNIT_ID
    }

    fun initializeSdk() {
        activity.runOnUiThread {
            MobileAds.initialize(activity) {
                Log.d(TAG, "Google Mobile Ads SDK initialized. Auto-preloading production interstitial video ad.")
                preloadInterstitial(PROD_INTERSTITIAL_AD_UNIT_ID)
            }
        }
    }

    @JavascriptInterface
    fun initialize(appId: String) {
        initializeSdk()
    }

    @JavascriptInterface
    fun preloadInterstitial(adUnitId: String) {
        activity.runOnUiThread {
            if (isLoading || interstitialAd != null) return@runOnUiThread
            isLoading = true

            val resolvedUnitId = resolveAdUnitId(adUnitId)
            val adRequest = AdRequest.Builder().build()

            InterstitialAd.load(
                activity,
                resolvedUnitId,
                adRequest,
                object : InterstitialAdLoadCallback() {
                    override fun onAdLoaded(ad: InterstitialAd) {
                        isLoading = false
                        interstitialAd = ad
                        Log.d(TAG, "Interstitial video ad auto-preloaded ($resolvedUnitId)")
                    }

                    override fun onAdFailedToLoad(loadAdError: LoadAdError) {
                        isLoading = false
                        interstitialAd = null
                        Log.w(TAG, "Interstitial failed to load: ${loadAdError.message}. Retrying automatically...")
                        mainHandler.postDelayed({
                            preloadInterstitial(resolvedUnitId)
                        }, AUTO_RETRY_DELAY_MS)
                    }
                }
            )
        }
    }

    @JavascriptInterface
    fun isInterstitialReady(): Boolean {
        return interstitialAd != null
    }

    @JavascriptInterface
    fun showInterstitial(placement: String): Boolean {
        val adToShow = interstitialAd
        if (adToShow == null) {
            // Ad unavailable -> continue gameplay immediately & preload next ad
            preloadInterstitial(resolveAdUnitId(null))
            notifyWeb("__onAndroidInterstitialFailed")
            return false
        }

        activity.runOnUiThread {
            adToShow.fullScreenContentCallback = object : FullScreenContentCallback() {
                override fun onAdDismissedFullScreenContent() {
                    interstitialAd = null
                    preloadInterstitial(resolveAdUnitId(null))
                    notifyWeb("__onAndroidInterstitialClosed")
                }

                override fun onAdFailedToShowFullScreenContent(adError: AdError) {
                    interstitialAd = null
                    preloadInterstitial(resolveAdUnitId(null))
                    notifyWeb("__onAndroidInterstitialFailed")
                }
            }
            adToShow.show(activity)
        }
        return true
    }

    private fun notifyWeb(callbackName: String) {
        activity.runOnUiThread {
            webView.evaluateJavascript("window.$callbackName && window.$callbackName();", null)
        }
    }
}
