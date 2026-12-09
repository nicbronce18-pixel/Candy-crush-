import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Volume2, VolumeX, X } from 'lucide-react';
import {
  consumePreloadedWebVastUrl,
  loadGoogleImaSdk,
  preloadNextInterstitialAd,
} from '../game/ads';

interface InterstitialVideoAdOverlayProps {
  open: boolean;
  onFinish: () => void;
}

interface ImaAdsManagerLike {
  addEventListener: (type: string, listener: (e?: unknown) => void) => void;
  init: (width: number, height: number, viewMode: string) => void;
  start: () => void;
  resize: (width: number, height: number, viewMode: string) => void;
  setVolume: (volume: number) => void;
  getRemainingTime: () => number;
  destroy: () => void;
}

/**
 * Full-Screen Auto-Playing Interstitial Video Ad Player (Google IMA HTML5 VAST).
 * - Starts muted with playsInline so browser/mobile/iframe autoplay ALWAYS succeeds automatically
 *   without requiring an extra tap, with a one-tap speaker toggle to unmute.
 * - Strictly full-screen interstitial video (no banner, no rewarded flow).
 * - If unavailable (offline / adblocker / load error), closes immediately and continues gameplay normally.
 * - Automatically preloads the next interstitial ad upon completion or dismissal.
 */
export const InterstitialVideoAdOverlay: React.FC<InterstitialVideoAdOverlayProps> = ({
  open,
  onFinish,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const adContainerRef = useRef<HTMLDivElement | null>(null);
  const adsManagerRef = useRef<ImaAdsManagerLike | null>(null);
  const finishedRef = useRef(false);

  const [isLoading, setIsLoading] = useState(true);
  const [remainingSec, setRemainingSec] = useState<number>(10);
  const [canClose, setCanClose] = useState(false);
  const [adMuted, setAdMuted] = useState(true);

  useEffect(() => {
    if (!open) return;

    finishedRef.current = false;
    let cancelled = false;
    let pollTimer: number | null = null;
    let loadGuardTimer: number | null = null;
    let skipUnlockTimer: number | null = null;
    let adsLoader: { destroy?: () => void } | null = null;
    let adDisplayContainer: { destroy?: () => void } | null = null;
    let imaViewModeFullscreen = 'fullscreen';

    const cleanupIma = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
      if (loadGuardTimer !== null) {
        window.clearTimeout(loadGuardTimer);
        loadGuardTimer = null;
      }
      if (skipUnlockTimer !== null) {
        window.clearTimeout(skipUnlockTimer);
        skipUnlockTimer = null;
      }
      try {
        adsManagerRef.current?.destroy();
      } catch {
        // Ignore cleanup errors
      }
      adsManagerRef.current = null;
      try {
        adsLoader?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      adsLoader = null;
      try {
        adDisplayContainer?.destroy?.();
      } catch {
        // Ignore cleanup errors
      }
      adDisplayContainer = null;
      if (adContainerRef.current) {
        adContainerRef.current.innerHTML = '';
      }
    };

    const closeAndContinue = () => {
      if (cancelled || finishedRef.current) return;
      finishedRef.current = true;
      cleanupIma();
      // Automatically preload the next interstitial ad in advance
      preloadNextInterstitialAd();
      onFinish();
    };

    setIsLoading(true);
    setRemainingSec(10);
    setCanClose(false);
    setAdMuted(true);

    const handleResize = () => {
      const stage = stageRef.current;
      const mgr = adsManagerRef.current;
      if (!stage || !mgr) return;
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        try {
          mgr.resize(Math.round(rect.width), Math.round(rect.height), imaViewModeFullscreen);
        } catch {
          // Ignore resize errors
        }
      }
    };
    window.addEventListener('resize', handleResize);

    // If an ad is unavailable or blocked, continue gameplay smoothly without blocking
    loadGuardTimer = window.setTimeout(() => {
      closeAndContinue();
    }, 5500);

    (async () => {
      const ima = await loadGoogleImaSdk();
      if (cancelled) return;

      const videoEl = videoRef.current;
      const containerEl = adContainerRef.current;
      const stageEl = stageRef.current;

      if (!ima || !videoEl || !containerEl || !stageEl) {
        closeAndContinue();
        return;
      }

      imaViewModeFullscreen = ima.ViewMode.FULLSCREEN;
      // Guarantee muted inline playback so auto-triggered interstitials NEVER fail autoplay policy
      videoEl.muted = true;
      videoEl.playsInline = true;

      try {
        const displayContainer = new ima.AdDisplayContainer(containerEl, videoEl);
        adDisplayContainer = displayContainer;
        displayContainer.initialize();

        const loader = new ima.AdsLoader(displayContainer);
        adsLoader = loader;

        loader.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, () => {
          closeAndContinue();
        });

        loader.addEventListener(
          ima.AdsManagerLoadedEvent.Type.ADS_MANAGER_LOADED,
          (evt: unknown) => {
            if (cancelled) return;
            try {
              const settings = new ima.AdsRenderingSettings();
              settings.restoreCustomPlaybackStateOnAdBreakComplete = true;
              settings.enablePreloading = true;

              const loadedEvent = evt as {
                getAdsManager: (v: HTMLVideoElement, s: unknown) => ImaAdsManagerLike;
              };
              const mgr = loadedEvent.getAdsManager(videoEl, settings);
              adsManagerRef.current = mgr;

              mgr.addEventListener(ima.AdErrorEvent.Type.AD_ERROR, () => {
                closeAndContinue();
              });

              mgr.addEventListener(ima.AdEvent.Type.STARTED, () => {
                if (cancelled) return;
                if (loadGuardTimer !== null) {
                  window.clearTimeout(loadGuardTimer);
                  loadGuardTimer = null;
                }
                setIsLoading(false);

                const initialRem = mgr.getRemainingTime();
                if (initialRem > 0 && Number.isFinite(initialRem)) {
                  setRemainingSec(Math.ceil(initialRem));
                }

                // Allow skipping/closing after 5 seconds (standard interstitial video pacing)
                skipUnlockTimer = window.setTimeout(() => {
                  if (!cancelled) setCanClose(true);
                }, 5000);

                pollTimer = window.setInterval(() => {
                  if (cancelled || !adsManagerRef.current) return;
                  const rem = adsManagerRef.current.getRemainingTime();
                  if (Number.isFinite(rem) && rem >= 0) {
                    setRemainingSec(Math.ceil(rem));
                  }
                }, 250);
              });

              mgr.addEventListener(ima.AdEvent.Type.COMPLETE, closeAndContinue);
              mgr.addEventListener(ima.AdEvent.Type.ALL_ADS_COMPLETED, closeAndContinue);
              mgr.addEventListener(ima.AdEvent.Type.SKIPPED, closeAndContinue);

              const rect = stageEl.getBoundingClientRect();
              const w = Math.max(300, Math.round(rect.width || window.innerWidth));
              const h = Math.max(200, Math.round(rect.height || window.innerHeight));

              mgr.init(w, h, ima.ViewMode.FULLSCREEN);
              // Start muted for 100% reliable automatic video start across Android, iOS & desktop
              videoEl.muted = true;
              mgr.setVolume(0);
              mgr.start();
            } catch {
              closeAndContinue();
            }
          }
        );

        const rect = stageEl.getBoundingClientRect();
        const req = new ima.AdsRequest();
        req.adTagUrl = consumePreloadedWebVastUrl();
        req.linearAdSlotWidth = Math.max(300, Math.round(rect.width || window.innerWidth));
        req.linearAdSlotHeight = Math.max(200, Math.round(rect.height || window.innerHeight));
        req.nonLinearAdSlotWidth = req.linearAdSlotWidth;
        req.nonLinearAdSlotHeight = Math.round(req.linearAdSlotHeight / 3);
        req.setAdWillAutoPlay?.(true);
        req.setAdWillPlayMuted?.(true);

        loader.requestAds(req);
      } catch {
        closeAndContinue();
      }
    })();

    return () => {
      cancelled = true;
      window.removeEventListener('resize', handleResize);
      cleanupIma();
    };
  }, [open, onFinish]);

  if (!open) return null;

  const handleToggleMute = () => {
    const nextMuted = !adMuted;
    setAdMuted(nextMuted);
    if (videoRef.current) videoRef.current.muted = nextMuted;
    try {
      adsManagerRef.current?.setVolume(nextMuted ? 0 : 1);
    } catch {
      // Ignore if manager inactive
    }
  };

  const handleManualClose = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    try {
      adsManagerRef.current?.destroy();
    } catch {
      // Ignore
    }
    adsManagerRef.current = null;
    preloadNextInterstitialAd();
    onFinish();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black flex flex-col"
      role="dialog"
      aria-modal="true"
      aria-label="Full-Screen Interstitial Video Ad"
    >
      {/* Top Overlay Controls */}
      <div className="absolute top-3 left-3 right-3 z-30 flex items-center justify-between pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/75 border border-white/20 text-white text-xs font-bold">
          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#3b1c00] text-[10px] font-extrabold uppercase">
            Ad
          </span>
          {!isLoading && <span className="tabular-nums">{remainingSec}s</span>}
          {!isLoading && (
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={adMuted ? 'Unmute ad' : 'Mute ad'}
              className="ml-1 px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 flex items-center gap-1 cursor-pointer"
            >
              {adMuted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5" />
                  <span className="text-[10px]">Sound</span>
                </>
              ) : (
                <Volume2 className="w-3.5 h-3.5 text-emerald-300" />
              )}
            </button>
          )}
        </div>

        {canClose && (
          <button
            type="button"
            onClick={handleManualClose}
            aria-label="Close interstitial ad"
            className="pointer-events-auto w-9 h-9 rounded-full bg-black/75 hover:bg-black/90 border border-white/30 text-white flex items-center justify-center shadow-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Full-Screen Auto-Playing Video Stage */}
      <div
        ref={stageRef}
        className="relative w-full h-full bg-black flex items-center justify-center overflow-hidden"
      >
        <video
          ref={videoRef}
          autoPlay
          muted
          playsInline
          preload="auto"
          className="w-full h-full object-contain"
        />
        <div ref={adContainerRef} className="absolute inset-0 z-10" />

        {isLoading && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/90 gap-2">
            <Loader2 className="w-8 h-8 text-amber-300 animate-spin" />
            <span className="text-xs font-semibold text-white/80">Loading video ad...</span>
          </div>
        )}
      </div>
    </div>
  );
};
