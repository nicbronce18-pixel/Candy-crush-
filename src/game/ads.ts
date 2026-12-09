// Unity Ads & Unity LevelPlay Manager (Unity Only)
// - Unity LevelPlay App Key: 2a627f68d
// - Unity LevelPlay Interstitial Ad Unit ID: 7k599c9gnjq86ljs
// - Production Unity Ads Game ID: 800498788
// - Rewarded Placement: BP_Rewarded_Android
// - Banner Placement: Banner_Android
// - Connects to native Android Unity LevelPlay + Unity Ads SDK via window.UnityAdsBridge.

interface UnityAdsNativeBridge {
  initializeLevelPlay?: (appKey: string) => void;
  initialize?: (gameId: string, testMode: boolean) => void;
  preloadInterstitial?: (adUnitId: string) => void;
  isInterstitialReady?: (adUnitId?: string) => boolean;
  showInterstitial?: (adUnitId: string) => boolean;
  preloadRewarded?: (placementId: string) => void;
  isRewardedReady?: (placementId?: string) => boolean;
  showRewarded?: (placementId: string) => boolean;
  showBanner?: (placementId: string) => void;
  hideBanner?: () => void;
}

declare global {
  interface Window {
    UnityAdsBridge?: UnityAdsNativeBridge;
    __onUnityInterstitialClosed?: () => void;
    __onUnityInterstitialFailed?: () => void;
    __onUnityRewardedCompleted?: () => void;
    __onUnityRewardedFailed?: () => void;
  }
}

export type InterstitialPlacement =
  | 'after-level-win'
  | 'after-level-loss'
  | 'between-levels';

export interface UnityAdsConfig {
  levelPlayAppKey: string;
  levelPlayInterstitialAdUnitId: string;
  gameId: string;
  interstitialPlacementId: string;
  rewardedPlacementId: string;
  bannerPlacementId: string;
  testMode: boolean;
  isValid: boolean;
  validationMessage: string;
}

// Unity LevelPlay & Unity Ads Production Configuration
export const DEFAULT_UNITY_LEVELPLAY_APP_KEY = '2a627f68d';
export const DEFAULT_LEVELPLAY_INTERSTITIAL_AD_UNIT_ID = '7k599c9gnjq86ljs';
export const DEFAULT_UNITY_ADS_GAME_ID = '800498788';
export const DEFAULT_UNITY_INTERSTITIAL_PLACEMENT = '7k599c9gnjq86ljs';
export const DEFAULT_UNITY_REWARDED_PLACEMENT = 'BP_Rewarded_Android';
export const DEFAULT_UNITY_BANNER_PLACEMENT = 'Banner_Android';

export const UNITY_LEVELPLAY_APP_KEY = String(
  import.meta.env.VITE_UNITY_LEVELPLAY_APP_KEY || DEFAULT_UNITY_LEVELPLAY_APP_KEY
).trim();
export const LEVELPLAY_INTERSTITIAL_AD_UNIT_ID = String(
  import.meta.env.VITE_UNITY_LEVELPLAY_INTERSTITIAL_AD_UNIT_ID ||
    DEFAULT_LEVELPLAY_INTERSTITIAL_AD_UNIT_ID
).trim();
export const UNITY_ADS_GAME_ID = String(
  import.meta.env.VITE_UNITY_ADS_GAME_ID || DEFAULT_UNITY_ADS_GAME_ID
).trim();
export const UNITY_ADS_INTERSTITIAL_PLACEMENT = String(
  import.meta.env.VITE_UNITY_ADS_INTERSTITIAL_PLACEMENT_ID ||
    LEVELPLAY_INTERSTITIAL_AD_UNIT_ID ||
    DEFAULT_UNITY_INTERSTITIAL_PLACEMENT
).trim();
export const UNITY_ADS_REWARDED_PLACEMENT = String(
  import.meta.env.VITE_UNITY_ADS_REWARDED_PLACEMENT_ID || DEFAULT_UNITY_REWARDED_PLACEMENT
).trim();
export const UNITY_ADS_BANNER_PLACEMENT = String(
  import.meta.env.VITE_UNITY_ADS_BANNER_PLACEMENT_ID || DEFAULT_UNITY_BANNER_PLACEMENT
).trim();
const UNITY_ADS_TEST_MODE =
  String(import.meta.env.VITE_UNITY_ADS_TEST_MODE || 'false').trim().toLowerCase() === 'true';

const UNITY_APP_KEY_PATTERN = /^[a-f0-9]{8,16}$/i;
const UNITY_GAME_ID_PATTERN = /^\d{5,12}$/;

export function verifyUnityAdsConfig(): UnityAdsConfig {
  const appKeyValid = UNITY_APP_KEY_PATTERN.test(UNITY_LEVELPLAY_APP_KEY);
  const gameIdValid = UNITY_GAME_ID_PATTERN.test(UNITY_ADS_GAME_ID);
  const placementValid =
    UNITY_ADS_INTERSTITIAL_PLACEMENT.length > 0 && UNITY_ADS_REWARDED_PLACEMENT.length > 0;
  const isValid = appKeyValid && gameIdValid && placementValid;

  return {
    levelPlayAppKey: UNITY_LEVELPLAY_APP_KEY,
    levelPlayInterstitialAdUnitId: LEVELPLAY_INTERSTITIAL_AD_UNIT_ID,
    gameId: UNITY_ADS_GAME_ID,
    interstitialPlacementId: UNITY_ADS_INTERSTITIAL_PLACEMENT,
    rewardedPlacementId: UNITY_ADS_REWARDED_PLACEMENT,
    bannerPlacementId: UNITY_ADS_BANNER_PLACEMENT,
    testMode: UNITY_ADS_TEST_MODE,
    isValid,
    validationMessage: isValid
      ? `Verified Unity LevelPlay (${UNITY_LEVELPLAY_APP_KEY} / ${LEVELPLAY_INTERSTITIAL_AD_UNIT_ID}) & Unity Ads (${UNITY_ADS_GAME_ID}).`
      : 'Invalid Unity LevelPlay App Key, Game ID, or Placement ID.',
  };
}

let initialized = false;
let gameplayActive = false;
let completedLevelsCount = 0;
let levelsPlayedCount = 0;
let adShownAtCurrentLevelEnd = false;
let lastInterstitialShownAt = 0;
const MIN_BETWEEN_LEVELS_GAP_MS = 25_000;

/**
 * Hard safety lock: ensures Unity Ads NEVER interrupt active gameplay.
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

export function isNativeUnityAdsAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.UnityAdsBridge);
}

/**
 * Preloads the next Unity Ads Interstitial & Rewarded video ads in advance.
 */
export function preloadNextUnityAds(): void {
  if (typeof window === 'undefined') return;
  const cfg = verifyUnityAdsConfig();
  if (!cfg.isValid) return;

  if (window.UnityAdsBridge?.preloadInterstitial) {
    try {
      window.UnityAdsBridge.preloadInterstitial(cfg.interstitialPlacementId);
    } catch {
      // Continue gameplay normally if native bridge is unavailable
    }
  }

  if (window.UnityAdsBridge?.preloadRewarded) {
    try {
      window.UnityAdsBridge.preloadRewarded(cfg.rewardedPlacementId);
    } catch {
      // Continue gameplay normally if native bridge is unavailable
    }
  }
}

/**
 * Initializes Unity LevelPlay (App Key: 2a627f68d) & Unity Ads (Game ID: 800498788) on app launch
 * and preloads Interstitial + Rewarded ads.
 */
export function initUnityAds(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const cfg = verifyUnityAdsConfig();
  if (!cfg.isValid) return;

  if (window.UnityAdsBridge?.initializeLevelPlay) {
    try {
      window.UnityAdsBridge.initializeLevelPlay(cfg.levelPlayAppKey);
    } catch {
      // Continue normally if native bridge throws
    }
  }

  if (window.UnityAdsBridge?.initialize) {
    try {
      window.UnityAdsBridge.initialize(cfg.gameId, cfg.testMode);
    } catch {
      // Continue normally if native bridge throws
    }
  }

  preloadNextUnityAds();
}

/**
 * Shows or hides the native Unity Ads Banner (Banner_Android) when running on Android.
 */
export function setUnityBannerVisible(visible: boolean): void {
  if (typeof window === 'undefined' || !window.UnityAdsBridge) return;
  const cfg = verifyUnityAdsConfig();
  if (!cfg.isValid) return;

  try {
    if (visible) {
      window.UnityAdsBridge.showBanner?.(cfg.bannerPlacementId);
    } else {
      window.UnityAdsBridge.hideBanner?.();
    }
  } catch {
    // Ignore if banner bridge unavailable
  }
}

/**
 * Automatic Unity Ads interstitial scheduling:
 * - Never during active gameplay
 * - Automatically after winning every 2nd completed level (2, 4, 6, ...)
 * - Automatically after losing a level
 * - Automatically between levels (when transitioning to the next level and no ad just ran)
 */
export function shouldShowUnityInterstitialForEvent(
  placement: InterstitialPlacement
): boolean {
  if (gameplayActive) return false;
  const cfg = verifyUnityAdsConfig();
  if (!cfg.isValid) return false;

  const now = Date.now();

  if (placement === 'after-level-win') {
    completedLevelsCount += 1;
    levelsPlayedCount += 1;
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
 * Displays a preloaded native Unity Ads Interstitial Video Ad (Game ID: 800498788, Interstitial_Android).
 */
export function showUnityInterstitial(): Promise<'shown' | 'unavailable'> {
  if (typeof window === 'undefined' || gameplayActive) {
    return Promise.resolve('unavailable');
  }

  const bridge = window.UnityAdsBridge;
  if (!bridge?.showInterstitial) {
    return Promise.resolve('unavailable');
  }

  const cfg = verifyUnityAdsConfig();
  if (!cfg.isValid) {
    return Promise.resolve('unavailable');
  }

  if (bridge.isInterstitialReady && !bridge.isInterstitialReady(cfg.interstitialPlacementId)) {
    preloadNextUnityAds();
    return Promise.resolve('unavailable');
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: 'shown' | 'unavailable') => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      window.__onUnityInterstitialClosed = undefined;
      window.__onUnityInterstitialFailed = undefined;
      preloadNextUnityAds();
      resolve(result);
    };

    const safetyTimer = window.setTimeout(() => finish('unavailable'), 60_000);
    window.__onUnityInterstitialClosed = () => finish('shown');
    window.__onUnityInterstitialFailed = () => finish('unavailable');

    try {
      const started = bridge.showInterstitial!(cfg.interstitialPlacementId);
      if (!started) {
        finish('unavailable');
      }
    } catch {
      finish('unavailable');
    }
  });
}

/**
 * Displays a preloaded native Unity Ads Rewarded Video Ad (Game ID: 800498788, Rewarded_Android).
 * Grants the reward ONLY when Unity Ads confirms COMPLETED.
 */
export function showUnityRewardedAd(): Promise<'rewarded' | 'unavailable'> {
  if (typeof window === 'undefined' || gameplayActive) {
    return Promise.resolve('unavailable');
  }

  const bridge = window.UnityAdsBridge;
  if (!bridge?.showRewarded) {
    return Promise.resolve('unavailable');
  }

  const cfg = verifyUnityAdsConfig();
  if (!cfg.isValid) {
    return Promise.resolve('unavailable');
  }

  if (bridge.isRewardedReady && !bridge.isRewardedReady(cfg.rewardedPlacementId)) {
    preloadNextUnityAds();
    return Promise.resolve('unavailable');
  }

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: 'rewarded' | 'unavailable') => {
      if (settled) return;
      settled = true;
      window.clearTimeout(safetyTimer);
      window.__onUnityRewardedCompleted = undefined;
      window.__onUnityRewardedFailed = undefined;
      preloadNextUnityAds();
      resolve(result);
    };

    const safetyTimer = window.setTimeout(() => finish('unavailable'), 75_000);
    window.__onUnityRewardedCompleted = () => finish('rewarded');
    window.__onUnityRewardedFailed = () => finish('unavailable');

    try {
      const started = bridge.showRewarded!(cfg.rewardedPlacementId);
      if (!started) {
        finish('unavailable');
      }
    } catch {
      finish('unavailable');
    }
  });
}
