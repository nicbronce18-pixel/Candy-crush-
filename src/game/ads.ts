// Google AdMob Interstitial Video Ad Manager
// - Supports native Android Google Mobile Ads SDK via WebView JS Bridge (window.AndroidAdMob)
//   or Capacitor AdMob plugin when packaged for Android.
// - Supports full-screen Google IMA HTML5 Interstitial Video test playback in web development.
// - Strictly Interstitial Video Ads ONLY (no banner ads, no rewarded ads, never during active gameplay).

export interface GoogleImaNamespace {
  AdDisplayContainer: new (
    containerElement: HTMLElement,
    videoElement?: HTMLVideoElement
  ) => {
    initialize: () => void;
    destroy?: () => void;
  };
  AdsLoader: new (adDisplayContainer: unknown) => {
    addEventListener: (type: string, listener: (e: unknown) => void, capture?: boolean) => void;
    requestAds: (adsRequest: unknown) => void;
    contentComplete: () => void;
    destroy?: () => void;
  };
  AdsRequest: new () => {
    adTagUrl: string;
    linearAdSlotWidth: number;
    linearAdSlotHeight: number;
    nonLinearAdSlotWidth: number;
    nonLinearAdSlotHeight: number;
    setAdWillAutoPlay?: (autoPlay: boolean) => void;
    setAdWillPlayMuted?: (muted: boolean) => void;
  };
  AdsRenderingSettings: new () => {
    restoreCustomPlaybackStateOnAdBreakComplete: boolean;
    enablePreloading?: boolean;
  };
  AdsManagerLoadedEvent: {
    Type: {
      ADS_MANAGER_LOADED: string;
    };
  };
  AdErrorEvent: {
    Type: {
      AD_ERROR: string;
    };
  };
  AdEvent: {
    Type: {
      LOADED: string;
      STARTED: string;
      COMPLETE: string;
      ALL_ADS_COMPLETED: string;
      SKIPPED: string;
    };
  };
  ViewMode: {
    NORMAL: string;
    FULLSCREEN: string;
  };
  settings?: {
    setDisableCustomPlaybackForIOS10Plus?: (disabled: boolean) => void;
  };
}

interface AndroidAdMobBridge {
  initialize?: (appId: string) => void;
  preloadInterstitial?: (adUnitId: string) => void;
  isInterstitialReady?: () => boolean;
  showInterstitial?: (placement: string) => boolean;
}

declare global {
  interface Window {
    AndroidAdMob?: AndroidAdMobBridge;
    __onAndroidInterstitialClosed?: () => void;
    __onAndroidInterstitialFailed?: () => void;
    google?: {
      ima?: GoogleImaNamespace;
    };
  }
}

export type InterstitialPlacement =
  | 'after-level-win'
  | 'after-level-loss'
  | 'between-levels';

export interface AdMobInterstitialConfig {
  appId: string;
  productionInterstitialUnitId: string;
  activeAdUnitId: string;
  isValidInterstitialConfig: boolean;
  validationMessage: string;
}

// Production AdMob App ID & Interstitial Ad Unit ID
const DEFAULT_ADMOB_APP_ID = 'ca-app-pub-6289088671754250~7500343654';
const DEFAULT_PROD_INTERSTITIAL_UNIT_ID = 'ca-app-pub-6289088671754250/8588909093';

// Google Ad Manager Linear Video Tag for web preview playback
const GOOGLE_WEB_INTERSTITIAL_VIDEO_TAG =
  'https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&correlator=';

const APP_ID = String(import.meta.env.VITE_ADMOB_APP_ID || DEFAULT_ADMOB_APP_ID).trim();
const PROD_UNIT_ID = String(
  import.meta.env.VITE_ADMOB_INTERSTITIAL_AD_UNIT_ID || DEFAULT_PROD_INTERSTITIAL_UNIT_ID
)
  .trim()
  .replace(/^(ca-app-pub-\d{16})~(\d{10})$/, '$1/$2');
const CUSTOM_WEB_VAST_TAG = String(import.meta.env.VITE_IMA_INTERSTITIAL_TAG_URL || '').trim();

const APP_ID_PATTERN = /^ca-app-pub-\d{16}~\d{10}$/;
const AD_UNIT_PATTERN = /^ca-app-pub-\d{16}\/\d{10}$/;

export function verifyInterstitialAdConfig(): AdMobInterstitialConfig {
  const appIdValid = APP_ID_PATTERN.test(APP_ID);
  const unitIdValid = AD_UNIT_PATTERN.test(PROD_UNIT_ID);
  const appPub = appIdValid ? APP_ID.split('~')[0] : '';
  const unitPub = unitIdValid ? PROD_UNIT_ID.split('/')[0] : '';
  const publisherMatches = Boolean(appPub && unitPub && appPub === unitPub);

  const isValid = appIdValid && unitIdValid && publisherMatches;

  let validationMessage = 'Verified production AdMob Interstitial Video configuration.';
  if (!appIdValid) {
    validationMessage = 'Invalid AdMob App ID format.';
  } else if (!unitIdValid) {
    validationMessage = 'Invalid AdMob Interstitial Ad Unit ID format.';
  } else if (!publisherMatches) {
    validationMessage = 'Ad Unit publisher ID does not match AdMob App ID.';
  }

  return {
    appId: APP_ID,
    productionInterstitialUnitId: PROD_UNIT_ID,
    activeAdUnitId: PROD_UNIT_ID,
    isValidInterstitialConfig: isValid,
    validationMessage,
  };
}

let initialized = false;
let gameplayActive = false;
let completedLevelsCount = 0;
let levelsPlayedCount = 0;
let adShownAtCurrentLevelEnd = false;
let lastInterstitialShownAt = 0;
const MIN_BETWEEN_LEVELS_GAP_MS = 25_000;
let preloadedWebTagUrl: string | null = null;
let imaSdkPromise: Promise<GoogleImaNamespace | null> | null = null;

/**
 * Hard safety lock: ensures ads NEVER interrupt active gameplay.
 */
export function setGameplayActive(active: boolean): void {
  gameplayActive = active;
  if (active) {
    adShownAtCurrentLevelEnd = false;
  }
}

export function isGameplayActive(): boolean {
  return gameplayActive;
}

/**
 * Builds a fresh cache-busted Google VAST video tag URL for web preview playback.
 */
function buildFreshWebVastUrl(): string {
  const base = CUSTOM_WEB_VAST_TAG.startsWith('http')
    ? CUSTOM_WEB_VAST_TAG
    : GOOGLE_WEB_INTERSTITIAL_VIDEO_TAG;
  const correlator = `${Date.now()}${Math.floor(Math.random() * 100000)}`;
  if (base.endsWith('correlator=')) return `${base}${correlator}`;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}correlator=${correlator}`;
}

/**
 * Loads Google IMA HTML5 SDK once (used for full-screen interstitial video playback on web).
 */
export function loadGoogleImaSdk(): Promise<GoogleImaNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.google?.ima) return Promise.resolve(window.google.ima);
  if (imaSdkPromise) return imaSdkPromise;

  imaSdkPromise = new Promise<GoogleImaNamespace | null>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-admob-web="ima"]');
    if (existing) {
      const poll = window.setInterval(() => {
        if (window.google?.ima) {
          window.clearInterval(poll);
          resolve(window.google.ima);
        }
      }, 60);
      window.setTimeout(() => {
        window.clearInterval(poll);
        resolve(window.google?.ima ?? null);
      }, 4500);
      return;
    }

    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://imasdk.googleapis.com/js/sdkloader/ima3.js';
    script.dataset.admobWeb = 'ima';

    const timeout = window.setTimeout(() => resolve(window.google?.ima ?? null), 4500);
    script.onload = () => {
      window.clearTimeout(timeout);
      window.google?.ima?.settings?.setDisableCustomPlaybackForIOS10Plus?.(true);
      resolve(window.google?.ima ?? null);
    };
    script.onerror = () => {
      window.clearTimeout(timeout);
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return imaSdkPromise;
}

/**
 * Preloads the next interstitial video ad in advance (native Android SDK + web IMA SDK).
 */
export function preloadNextInterstitialAd(): void {
  if (typeof window === 'undefined') return;
  const cfg = verifyInterstitialAdConfig();
  if (!cfg.isValidInterstitialConfig) return;

  if (window.AndroidAdMob?.preloadInterstitial) {
    try {
      window.AndroidAdMob.preloadInterstitial(cfg.activeAdUnitId);
    } catch {
      // If unavailable, continue gameplay normally
    }
    return;
  }

  // Web environment: preload Google IMA SDK & stage the next VAST tag ahead of time
  preloadedWebTagUrl = buildFreshWebVastUrl();
  void loadGoogleImaSdk();
}

export function consumePreloadedWebVastUrl(): string {
  const url = preloadedWebTagUrl || buildFreshWebVastUrl();
  preloadedWebTagUrl = null;
  return url;
}

/**
 * Initializes Google AdMob Interstitial Video Ads on app launch and preloads the first ad.
 */
export function initInterstitialAds(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const cfg = verifyInterstitialAdConfig();
  if (!cfg.isValidInterstitialConfig) return;

  if (window.AndroidAdMob?.initialize) {
    try {
      window.AndroidAdMob.initialize(cfg.appId);
    } catch {
      // Continue normally if native bridge throws
    }
  }

  preloadNextInterstitialAd();
}

/**
 * Automatic interstitial video scheduling:
 * - Never during active gameplay
 * - Automatically after winning every 2nd completed level (2, 4, 6, ...)
 * - Automatically after losing a level
 * - Automatically between levels (when transitioning to the next level and no ad just ran)
 */
export function shouldShowInterstitialForEvent(placement: InterstitialPlacement): boolean {
  if (gameplayActive) return false;
  const cfg = verifyInterstitialAdConfig();
  if (!cfg.isValidInterstitialConfig) return false;

  const now = Date.now();

  if (placement === 'after-level-win') {
    completedLevelsCount += 1;
    levelsPlayedCount += 1;
    // Automatically show after every 2 completed levels
    if (completedLevelsCount % 2 === 0) {
      adShownAtCurrentLevelEnd = true;
      lastInterstitialShownAt = now;
      return true;
    }
    return false;
  }

  if (placement === 'after-level-loss') {
    levelsPlayedCount += 1;
    adShownAtCurrentLevelEnd = true;
    lastInterstitialShownAt = now;
    return true;
  }

  if (placement === 'between-levels') {
    // Prevent back-to-back duplicate if an ad just played on win/loss
    if (adShownAtCurrentLevelEnd) {
      adShownAtCurrentLevelEnd = false;
      return false;
    }
    if (levelsPlayedCount > 0 && now - lastInterstitialShownAt >= MIN_BETWEEN_LEVELS_GAP_MS) {
      lastInterstitialShownAt = now;
      return true;
    }
    return false;
  }

  return false;
}

/**
 * Attempts to display a preloaded native Android AdMob Interstitial Video Ad.
 * Resolves to 'shown' if native Android handled it, or 'use-web' if running in browser.
 * If native Android reports the ad is unavailable, resolves to 'unavailable' so gameplay continues immediately.
 */
export function tryShowNativeAndroidInterstitial(
  placement: InterstitialPlacement
): Promise<'shown' | 'unavailable' | 'use-web'> {
  if (typeof window === 'undefined' || !window.AndroidAdMob?.showInterstitial) {
    return Promise.resolve('use-web');
  }
  if (gameplayActive) {
    return Promise.resolve('unavailable');
  }

  const bridge = window.AndroidAdMob;
  if (bridge.isInterstitialReady && !bridge.isInterstitialReady()) {
    preloadNextInterstitialAd();
    return Promise.resolve('unavailable');
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: 'shown' | 'unavailable') => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      window.__onAndroidInterstitialClosed = undefined;
      window.__onAndroidInterstitialFailed = undefined;
      preloadNextInterstitialAd();
      resolve(result);
    };

    const safetyTimer = window.setTimeout(() => finish('unavailable'), 60_000);
    window.__onAndroidInterstitialClosed = () => finish('shown');
    window.__onAndroidInterstitialFailed = () => finish('unavailable');

    try {
      const started = bridge.showInterstitial!(placement);
      if (!started) {
        finish('unavailable');
      }
    } catch {
      finish('unavailable');
    }
  });
}
