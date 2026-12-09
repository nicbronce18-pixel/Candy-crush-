package com.sugarcrush.ads

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.Gravity
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.FrameLayout
import com.unity3d.ads.IUnityAdsInitializationListener
import com.unity3d.ads.IUnityAdsLoadListener
import com.unity3d.ads.IUnityAdsShowListener
import com.unity3d.ads.UnityAds
import com.unity3d.ads.UnityAdsShowOptions
import com.unity3d.mediation.LevelPlay
import com.unity3d.mediation.LevelPlayAdError
import com.unity3d.mediation.LevelPlayAdInfo
import com.unity3d.mediation.LevelPlayConfiguration
import com.unity3d.mediation.LevelPlayError
import com.unity3d.mediation.LevelPlayInitListener
import com.unity3d.mediation.LevelPlayInitRequest
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAd
import com.unity3d.mediation.interstitial.LevelPlayInterstitialAdListener
import com.unity3d.services.banners.BannerErrorInfo
import com.unity3d.services.banners.BannerView
import com.unity3d.services.banners.UnityBannerSize

/**
 * Native Android Unity LevelPlay + Unity Ads SDK Manager (Interstitial + Rewarded + Banner).
 *
 * - Unity LevelPlay App Key: 2a627f68d
 * - Unity LevelPlay Interstitial Ad Unit ID: 7k599c9gnjq86ljs
 * - Unity Ads Game ID: 800498788
 * - Rewarded Placement ID: BP_Rewarded_Android
 * - Banner Placement ID: Banner_Android
 */
class UnityAdsManager(
    private val activity: Activity,
    private val webView: WebView,
    private val rootContainer: FrameLayout? = null
) {
    companion object {
        private const val TAG = "SugarCrushUnityAds"
        private const val AUTO_RETRY_DELAY_MS = 12_000L

        const val LEVELPLAY_APP_KEY = "2a627f68d"
        const val LEVELPLAY_INTERSTITIAL_AD_UNIT_ID = "7k599c9gnjq86ljs"
        const val UNITY_GAME_ID = "800498788"
        const val DEFAULT_INTERSTITIAL_PLACEMENT = "Interstitial_Android"
        const val DEFAULT_REWARDED_PLACEMENT = "BP_Rewarded_Android"
        const val DEFAULT_BANNER_PLACEMENT = "Banner_Android"
        const val TEST_MODE = false
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var isLevelPlayInitialized = false
    private var isLevelPlayInitializing = false
    private var levelPlayInterstitialAd: LevelPlayInterstitialAd? = null
    private var activeLevelPlayInterstitialUnitId = LEVELPLAY_INTERSTITIAL_AD_UNIT_ID

    private var isInitialized = false
    private var isInitializing = false

    private var isLoadingInterstitial = false
    private var isInterstitialLoaded = false
    private var activeInterstitialPlacement = DEFAULT_INTERSTITIAL_PLACEMENT

    private var isLoadingRewarded = false
    private var isRewardedLoaded = false
    private var activeRewardedPlacement = DEFAULT_REWARDED_PLACEMENT

    private var bannerView: BannerView? = null
    private var pendingBannerPlacement: String? = null

    fun initializeLevelPlaySdk(appKey: String = LEVELPLAY_APP_KEY) {
        activity.runOnUiThread {
            if (isLevelPlayInitialized) {
                loadLevelPlayInterstitial(activeLevelPlayInterstitialUnitId)
                return@runOnUiThread
            }
            if (isLevelPlayInitializing) return@runOnUiThread
            isLevelPlayInitializing = true

            val resolvedKey = appKey.takeIf { it.isNotBlank() } ?: LEVELPLAY_APP_KEY
            val initRequest = LevelPlayInitRequest.Builder(resolvedKey).build()
            LevelPlay.init(
                activity.applicationContext,
                initRequest,
                object : LevelPlayInitListener {
                    override fun onInitSuccess(configuration: LevelPlayConfiguration) {
                        isLevelPlayInitializing = false
                        isLevelPlayInitialized = true
                        Log.d(TAG, "Unity LevelPlay initialized LIVE (App Key: $resolvedKey)")
                        loadLevelPlayInterstitial(activeLevelPlayInterstitialUnitId)
                    }

                    override fun onInitFailed(error: LevelPlayError) {
                        isLevelPlayInitializing = false
                        isLevelPlayInitialized = false
                        Log.w(TAG, "Unity LevelPlay init failed: ${error.errorMessage}. Retrying...")
                        mainHandler.postDelayed({
                            initializeLevelPlaySdk(resolvedKey)
                        }, AUTO_RETRY_DELAY_MS)
                    }
                }
            )
        }
    }

    private fun loadLevelPlayInterstitial(adUnitId: String = LEVELPLAY_INTERSTITIAL_AD_UNIT_ID) {
        val resolvedUnitId = adUnitId.takeIf { it.isNotBlank() } ?: LEVELPLAY_INTERSTITIAL_AD_UNIT_ID
        activeLevelPlayInterstitialUnitId = resolvedUnitId

        activity.runOnUiThread {
            if (!isLevelPlayInitialized) {
                initializeLevelPlaySdk(LEVELPLAY_APP_KEY)
                return@runOnUiThread
            }

            if (levelPlayInterstitialAd == null) {
                val ad = LevelPlayInterstitialAd(resolvedUnitId)
                ad.setListener(object : LevelPlayInterstitialAdListener {
                    override fun onAdLoaded(adInfo: LevelPlayAdInfo) {
                        Log.d(TAG, "LevelPlay Interstitial loaded: $resolvedUnitId")
                    }

                    override fun onAdLoadFailed(error: LevelPlayAdError) {
                        Log.w(TAG, "LevelPlay Interstitial load failed ($resolvedUnitId): ${error.errorMessage}")
                        mainHandler.postDelayed({
                            levelPlayInterstitialAd?.loadAd()
                        }, AUTO_RETRY_DELAY_MS)
                    }

                    override fun onAdDisplayed(adInfo: LevelPlayAdInfo) {
                        Log.d(TAG, "LevelPlay Interstitial displayed: $resolvedUnitId")
                    }

                    override fun onAdDisplayFailed(error: LevelPlayAdError, adInfo: LevelPlayAdInfo) {
                        Log.w(TAG, "LevelPlay Interstitial display failed: ${error.errorMessage}")
                        levelPlayInterstitialAd?.loadAd()
                        notifyWeb("__onUnityInterstitialFailed")
                    }

                    override fun onAdClicked(adInfo: LevelPlayAdInfo) {}

                    override fun onAdClosed(adInfo: LevelPlayAdInfo) {
                        Log.d(TAG, "LevelPlay Interstitial closed: $resolvedUnitId")
                        levelPlayInterstitialAd?.loadAd()
                        notifyWeb("__onUnityInterstitialClosed")
                    }

                    override fun onAdInfoChanged(adInfo: LevelPlayAdInfo) {}
                })
                levelPlayInterstitialAd = ad
            }

            if (levelPlayInterstitialAd?.isAdReady != true) {
                levelPlayInterstitialAd?.loadAd()
            }
        }
    }

    fun initializeSdk(gameId: String = UNITY_GAME_ID, testMode: Boolean = TEST_MODE) {
        initializeLevelPlaySdk(LEVELPLAY_APP_KEY)
        activity.runOnUiThread {
            if (isInitialized) {
                preloadInterstitial(activeLevelPlayInterstitialUnitId)
                preloadRewarded(activeRewardedPlacement)
                pendingBannerPlacement?.let { showBanner(it) }
                return@runOnUiThread
            }
            if (isInitializing) return@runOnUiThread
            isInitializing = true

            val resolvedGameId = gameId.takeIf { it.isNotBlank() } ?: UNITY_GAME_ID
            UnityAds.setDebugMode(testMode)
            UnityAds.initialize(
                activity.applicationContext,
                resolvedGameId,
                testMode,
                object : IUnityAdsInitializationListener {
                    override fun onInitializationComplete() {
                        isInitializing = false
                        isInitialized = true
                        Log.d(TAG, "Unity Ads initialized LIVE (Game ID: $resolvedGameId, testMode=$testMode)")
                        preloadDirectUnityInterstitial(activeInterstitialPlacement)
                        preloadRewarded(activeRewardedPlacement)
                        pendingBannerPlacement?.let { showBanner(it) }
                    }

                    override fun onInitializationFailed(
                        error: UnityAds.UnityAdsInitializationError?,
                        message: String?
                    ) {
                        isInitializing = false
                        isInitialized = false
                        Log.w(TAG, "Unity Ads init failed: [$error] $message. Retrying...")
                        mainHandler.postDelayed({
                            initializeSdk(resolvedGameId, testMode)
                        }, AUTO_RETRY_DELAY_MS)
                    }
                }
            )
        }
    }

    private fun preloadDirectUnityInterstitial(placementId: String) {
        val targetPlacement =
            placementId.takeIf { it.isNotBlank() } ?: DEFAULT_INTERSTITIAL_PLACEMENT
        activeInterstitialPlacement = targetPlacement

        activity.runOnUiThread {
            if (!isInitialized) return@runOnUiThread
            if (isLoadingInterstitial || isInterstitialLoaded) return@runOnUiThread
            isLoadingInterstitial = true

            UnityAds.load(
                targetPlacement,
                object : IUnityAdsLoadListener {
                    override fun onUnityAdsAdLoaded(loadedPlacementId: String?) {
                        isLoadingInterstitial = false
                        isInterstitialLoaded = true
                        Log.d(TAG, "Unity Ads direct interstitial preloaded: $loadedPlacementId")
                    }

                    override fun onUnityAdsFailedToLoad(
                        failedPlacementId: String?,
                        error: UnityAds.UnityAdsLoadError?,
                        message: String?
                    ) {
                        isLoadingInterstitial = false
                        isInterstitialLoaded = false
                        Log.w(TAG, "Unity Ads direct interstitial load failed ($failedPlacementId): [$error] $message")
                        mainHandler.postDelayed({
                            preloadDirectUnityInterstitial(targetPlacement)
                        }, AUTO_RETRY_DELAY_MS)
                    }
                }
            )
        }
    }

    @JavascriptInterface
    fun initializeLevelPlay(appKey: String) {
        initializeLevelPlaySdk(appKey)
    }

    @JavascriptInterface
    fun initialize(gameId: String, testMode: Boolean) {
        initializeSdk(gameId, testMode)
    }

    @JavascriptInterface
    fun preloadInterstitial(adUnitId: String) {
        loadLevelPlayInterstitial(adUnitId.ifBlank { LEVELPLAY_INTERSTITIAL_AD_UNIT_ID })
        preloadDirectUnityInterstitial(DEFAULT_INTERSTITIAL_PLACEMENT)
    }

    @JavascriptInterface
    fun isInterstitialReady(adUnitId: String?): Boolean {
        val levelPlayReady = levelPlayInterstitialAd?.isAdReady == true
        val directReady = isInitialized && isInterstitialLoaded
        return levelPlayReady || directReady
    }

    @JavascriptInterface
    fun showInterstitial(adUnitId: String): Boolean {
        // 1. Primary: Unity LevelPlay Interstitial Ad Unit (7k599c9gnjq86ljs)
        val lpAd = levelPlayInterstitialAd
        if (lpAd != null && lpAd.isAdReady) {
            activity.runOnUiThread {
                lpAd.showAd(activity)
            }
            return true
        }

        // 2. Fallback: Direct Unity Ads Interstitial (Interstitial_Android)
        if (isInitialized && isInterstitialLoaded) {
            isInterstitialLoaded = false
            val targetPlacement = activeInterstitialPlacement
            activity.runOnUiThread {
                UnityAds.show(
                    activity,
                    targetPlacement,
                    UnityAdsShowOptions(),
                    object : IUnityAdsShowListener {
                        override fun onUnityAdsShowFailure(
                            shownPlacementId: String?,
                            error: UnityAds.UnityAdsShowError?,
                            message: String?
                        ) {
                            Log.w(TAG, "Unity Ads interstitial show failed ($shownPlacementId): [$error] $message")
                            preloadInterstitial(adUnitId)
                            notifyWeb("__onUnityInterstitialFailed")
                        }

                        override fun onUnityAdsShowStart(shownPlacementId: String?) {}
                        override fun onUnityAdsShowClick(shownPlacementId: String?) {}

                        override fun onUnityAdsShowComplete(
                            shownPlacementId: String?,
                            state: UnityAds.UnityAdsShowCompletionState?
                        ) {
                            preloadInterstitial(adUnitId)
                            notifyWeb("__onUnityInterstitialClosed")
                        }
                    }
                )
            }
            return true
        }

        preloadInterstitial(adUnitId)
        notifyWeb("__onUnityInterstitialFailed")
        return false
    }

    @JavascriptInterface
    fun preloadRewarded(placementId: String) {
        val targetPlacement =
            placementId.takeIf { it.isNotBlank() } ?: DEFAULT_REWARDED_PLACEMENT
        activeRewardedPlacement = targetPlacement

        activity.runOnUiThread {
            if (!isInitialized) {
                initializeSdk(UNITY_GAME_ID, TEST_MODE)
                return@runOnUiThread
            }
            if (isLoadingRewarded || isRewardedLoaded) return@runOnUiThread
            isLoadingRewarded = true

            UnityAds.load(
                targetPlacement,
                object : IUnityAdsLoadListener {
                    override fun onUnityAdsAdLoaded(loadedPlacementId: String?) {
                        isLoadingRewarded = false
                        isRewardedLoaded = true
                        Log.d(TAG, "Unity Ads rewarded preloaded: $loadedPlacementId")
                    }

                    override fun onUnityAdsFailedToLoad(
                        failedPlacementId: String?,
                        error: UnityAds.UnityAdsLoadError?,
                        message: String?
                    ) {
                        isLoadingRewarded = false
                        isRewardedLoaded = false
                        Log.w(TAG, "Unity Ads rewarded load failed ($failedPlacementId): [$error] $message")
                        mainHandler.postDelayed({
                            preloadRewarded(targetPlacement)
                        }, AUTO_RETRY_DELAY_MS)
                    }
                }
            )
        }
    }

    @JavascriptInterface
    fun isRewardedReady(placementId: String?): Boolean {
        return isInitialized && isRewardedLoaded
    }

    @JavascriptInterface
    fun showRewarded(placementId: String): Boolean {
        val targetPlacement =
            placementId.takeIf { it.isNotBlank() } ?: activeRewardedPlacement
        if (!isInitialized || !isRewardedLoaded) {
            preloadRewarded(targetPlacement)
            notifyWeb("__onUnityRewardedFailed")
            return false
        }

        isRewardedLoaded = false
        activity.runOnUiThread {
            UnityAds.show(
                activity,
                targetPlacement,
                UnityAdsShowOptions(),
                object : IUnityAdsShowListener {
                    override fun onUnityAdsShowFailure(
                        shownPlacementId: String?,
                        error: UnityAds.UnityAdsShowError?,
                        message: String?
                    ) {
                        Log.w(TAG, "Unity Ads rewarded show failed ($shownPlacementId): [$error] $message")
                        preloadRewarded(targetPlacement)
                        notifyWeb("__onUnityRewardedFailed")
                    }

                    override fun onUnityAdsShowStart(shownPlacementId: String?) {}
                    override fun onUnityAdsShowClick(shownPlacementId: String?) {}

                    override fun onUnityAdsShowComplete(
                        shownPlacementId: String?,
                        state: UnityAds.UnityAdsShowCompletionState?
                    ) {
                        preloadRewarded(targetPlacement)
                        if (state == UnityAds.UnityAdsShowCompletionState.COMPLETED) {
                            notifyWeb("__onUnityRewardedCompleted")
                        } else {
                            notifyWeb("__onUnityRewardedFailed")
                        }
                    }
                }
            )
        }
        return true
    }

    @JavascriptInterface
    fun showBanner(placementId: String) {
        val container = rootContainer ?: return
        val targetPlacement =
            placementId.takeIf { it.isNotBlank() } ?: DEFAULT_BANNER_PLACEMENT
        activity.runOnUiThread {
            if (!isInitialized) {
                pendingBannerPlacement = targetPlacement
                return@runOnUiThread
            }
            pendingBannerPlacement = null
            if (bannerView == null) {
                val banner = BannerView(activity, targetPlacement, UnityBannerSize(320, 50))
                banner.listener = object : BannerView.IListener {
                    override fun onBannerLoaded(bannerAdView: BannerView?) {
                        Log.d(TAG, "Unity Banner loaded: $targetPlacement")
                    }
                    override fun onBannerShown(bannerAdView: BannerView?) {}
                    override fun onBannerClick(bannerAdView: BannerView?) {}
                    override fun onBannerFailedToLoad(
                        bannerAdView: BannerView?,
                        errorInfo: BannerErrorInfo?
                    ) {
                        Log.w(TAG, "Unity Banner failed: ${errorInfo?.errorMessage}")
                    }
                    override fun onBannerLeftApplication(bannerAdView: BannerView?) {}
                }
                val lp = FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                )
                container.addView(banner, lp)
                bannerView = banner
            }
            bannerView?.visibility = android.view.View.VISIBLE
            bannerView?.load()
        }
    }

    @JavascriptInterface
    fun hideBanner() {
        activity.runOnUiThread {
            pendingBannerPlacement = null
            bannerView?.visibility = android.view.View.GONE
        }
    }

    fun destroy() {
        activity.runOnUiThread {
            bannerView?.destroy()
            bannerView = null
        }
    }

    private fun notifyWeb(callbackName: String) {
        activity.runOnUiThread {
            webView.evaluateJavascript("window.$callbackName && window.$callbackName();", null)
        }
    }
}
