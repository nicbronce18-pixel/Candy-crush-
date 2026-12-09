import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Crown,
  Flame,
  Hammer,
  Hand,
  Home,
  Lightbulb,
  Map as MapIcon,
  Music,
  RotateCcw,
  Settings,
  Shuffle,
  Star,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CandyBoard3D, CandyBoard3DHandle } from './components/CandyBoard3D';
import { HomePage } from './components/HomePage';
import { LevelMapPage } from './components/LevelMapPage';
import { LoadingScreen } from './components/LoadingScreen';
import {
  formatObjectiveRemaining,
  getObjectiveShortTag,
  ObjectiveIcon,
} from './components/ObjectiveIcon';
import { ResultModal } from './components/ResultModal';
import {
  initUnityAds,
  InterstitialPlacement,
  isNativeUnityAdsAvailable,
  setGameplayActive,
  setUnityBannerVisible,
  shouldShowUnityInterstitialForEvent,
  showUnityInterstitial,
  showUnityRewardedAd,
} from './game/ads';
import { getLevelConfig, TOTAL_LEVELS } from './game/levels';
import { soundEngine } from './game/sound';
import { loadSaveData, recordLevelVictory, saveGameData } from './game/storage';
import {
  AppScreen,
  BoardAngleId,
  BoosterType,
  CalloutMessage,
  DifficultySetting,
  GameHudState,
  GameSaveData,
  SceneThemeId,
} from './game/types';

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('home');
  const [saveData, setSaveData] = useState<GameSaveData>(() => loadSaveData());
  const [levelNumber, setLevelNumber] = useState<number>(() => saveData.highestUnlocked || 1);
  const [boardAngle] = useState<BoardAngleId>(() => saveData.preferredAngle);
  const [sceneTheme, setSceneTheme] = useState<SceneThemeId>(() => saveData.sceneTheme);
  const [difficultySetting] = useState<DifficultySetting>(
    () => saveData.difficultySetting
  );
  const [activeBooster, setActiveBooster] = useState<BoosterType | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [appLoading, setAppLoading] = useState(true);
  const [levelLoading, setLevelLoading] = useState<{
    levelNumber: number;
    shapeName: string;
    paletteName: string;
  } | null>(null);
  const [resultModal, setResultModal] = useState<{
    mode: 'won' | 'lost';
    score: number;
    stars: number;
  } | null>(null);
  const [isShowingUnityAd, setIsShowingUnityAd] = useState(false);
  const [rewardedAdNote, setRewardedAdNote] = useState<string | null>(null);
  const [callouts, setCallouts] = useState<CalloutMessage[]>([]);

  const boardRef = useRef<CandyBoard3DHandle | null>(null);
  const calloutIdRef = useRef(1);

  const levelConfig = useMemo(
    () => getLevelConfig(levelNumber, difficultySetting),
    [levelNumber, difficultySetting]
  );

  const [hud, setHud] = useState<GameHudState>(() => ({
    levelNumber: levelConfig.levelNumber,
    levelName: levelConfig.name,
    shapeName: levelConfig.shapeName,
    difficulty: levelConfig.difficulty,
    paletteName: levelConfig.boardPalette.name,
    movesLeft: levelConfig.moves,
    score: 0,
    starThresholds: levelConfig.starThresholds,
    objective: levelConfig.objective,
    objectiveRemaining: levelConfig.objective.target,
    objectiveCollected: 0,
    comboCount: 0,
    status: 'playing',
    activeBooster: null,
    boosters: saveData.boosters,
    isAnimating: false,
  }));

  useEffect(() => {
    soundEngine.setMuted(saveData.muted || isShowingUnityAd);
    soundEngine.setMusicEnabled(saveData.musicEnabled);
  }, [saveData.muted, saveData.musicEnabled, isShowingUnityAd]);

  // Hard guard: Unity Ads interstitials can NEVER appear during active gameplay;
  // Unity Banner hides automatically during gameplay so the 3D board stays unobstructed
  useEffect(() => {
    const active =
      screen === 'play' &&
      hud.status === 'playing' &&
      !resultModal &&
      !isShowingUnityAd &&
      !levelLoading;
    setGameplayActive(active);
    setUnityBannerVisible(screen !== 'play' && !isShowingUnityAd && !appLoading);
  }, [screen, hud.status, resultModal, isShowingUnityAd, levelLoading, appLoading]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveBooster(null);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Automatic full-screen mode: enters browser fullscreen seamlessly on load / first user interaction
  useEffect(() => {
    let attemptedOnGesture = false;

    const enterAutoFullScreen = () => {
      try {
        const doc = document as Document & {
          webkitFullscreenElement?: Element | null;
        };
        if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
        const root = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (typeof root.requestFullscreen === 'function') {
          root.requestFullscreen().catch(() => {});
        } else if (typeof root.webkitRequestFullscreen === 'function') {
          root.webkitRequestFullscreen();
        }
      } catch {
        // Fallback: app already renders edge-to-edge full viewport
      }
    };

    const onFirstGesture = () => {
      if (attemptedOnGesture) return;
      attemptedOnGesture = true;
      enterAutoFullScreen();
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('click', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };

    enterAutoFullScreen();
    window.addEventListener('pointerdown', onFirstGesture, true);
    window.addEventListener('touchstart', onFirstGesture, true);
    window.addEventListener('click', onFirstGesture, true);
    window.addEventListener('keydown', onFirstGesture, true);

    return () => {
      window.removeEventListener('pointerdown', onFirstGesture, true);
      window.removeEventListener('touchstart', onFirstGesture, true);
      window.removeEventListener('click', onFirstGesture, true);
      window.removeEventListener('keydown', onFirstGesture, true);
    };
  }, []);

  const handleChangeTheme = useCallback((theme: SceneThemeId) => {
    setSceneTheme(theme);
    soundEngine.playSelect();
    setSaveData((prev) => {
      const next = { ...prev, sceneTheme: theme };
      saveGameData(next);
      return next;
    });
  }, []);

  // Initialize Unity Ads (Game ID: 800498788) & preload first interstitial in advance
  useEffect(() => {
    initUnityAds();
  }, []);

  const handleToggleMute = useCallback(() => {
    setSaveData((prev) => {
      const next = { ...prev, muted: !prev.muted };
      soundEngine.setMuted(next.muted);
      saveGameData(next);
      return next;
    });
  }, []);

  const handleToggleMusic = useCallback(() => {
    setSaveData((prev) => {
      const next = { ...prev, musicEnabled: !prev.musicEnabled };
      soundEngine.setMusicEnabled(next.musicEnabled);
      if (next.musicEnabled && !next.muted) {
        soundEngine.playSelect();
      }
      saveGameData(next);
      return next;
    });
  }, []);

  const runInterstitialVideoAd = useCallback(
    (placement: InterstitialPlacement, onContinue: () => void) => {
      // Explicitly mark gameplay inactive for end-of-level / between-level transition
      setGameplayActive(false);

      if (!shouldShowUnityInterstitialForEvent(placement)) {
        onContinue();
        return;
      }

      const wasMuted = saveData.muted;
      setIsShowingUnityAd(true);
      soundEngine.setMuted(true);

      void showUnityInterstitial().then(() => {
        setIsShowingUnityAd(false);
        soundEngine.setMuted(wasMuted);
        onContinue();
      });
    },
    [saveData.muted]
  );

  const handleWatchUnityRewardedAd = useCallback(() => {
    if (isShowingUnityAd) return;
    setRewardedAdNote(null);

    if (!isNativeUnityAdsAvailable()) {
      setRewardedAdNote('Unity Ads (ID: 800498788) plays inside the Android app.');
      return;
    }

    const wasMuted = saveData.muted;
    setGameplayActive(false);
    setIsShowingUnityAd(true);
    soundEngine.setMuted(true);

    void showUnityRewardedAd().then((res) => {
      setIsShowingUnityAd(false);
      soundEngine.setMuted(wasMuted);
      if (res === 'rewarded') {
        setResultModal(null);
        setRewardedAdNote(null);
        boardRef.current?.addExtraMoves(5);
      } else {
        setRewardedAdNote('Unity Ad not ready yet. Please try again.');
      }
    });
  }, [isShowingUnityAd, saveData.muted]);

  const handleCallout = useCallback(
    (text: string, subtext: string | undefined, color: string) => {
      const id = calloutIdRef.current++;
      setCallouts((prev) => [...prev.slice(-2), { id, text, subtext, color }]);
      window.setTimeout(() => {
        setCallouts((prev) => prev.filter((c) => c.id !== id));
      }, 1080);
    },
    []
  );

  const handleBoosterUsed = useCallback((booster: BoosterType) => {
    setActiveBooster(null);
    setSaveData((prev) => {
      const next: GameSaveData = {
        ...prev,
        boosters: {
          ...prev.boosters,
          [booster]: Math.max(0, prev.boosters[booster] - 1),
        },
      };
      saveGameData(next);
      return next;
    });
  }, []);

  const handleBoosterClick = useCallback(
    (booster: BoosterType) => {
      if (hud.status !== 'playing' || hud.isAnimating) return;
      if (saveData.boosters[booster] <= 0) {
        soundEngine.playInvalidSwap();
        return;
      }

      if (booster === 'shuffle') {
        setActiveBooster(null);
        boardRef.current?.triggerShuffle(false);
        return;
      }

      soundEngine.playSelect();
      setActiveBooster((prev) => (prev === booster ? null : booster));
    },
    [hud.isAnimating, hud.status, saveData.boosters]
  );

  const handleLevelComplete = useCallback(
    (score: number, stars: number) => {
      setSaveData((prev) => recordLevelVictory(prev, levelNumber, score, stars));
      runInterstitialVideoAd('after-level-win', () => {
        setResultModal({ mode: 'won', score, stars });
      });
    },
    [levelNumber, runInterstitialVideoAd]
  );

  const handleLevelFailed = useCallback(
    (score: number) => {
      runInterstitialVideoAd('after-level-loss', () => {
        setResultModal({ mode: 'lost', score, stars: 0 });
      });
    },
    [runInterstitialVideoAd]
  );

  const startPlayingLevel = useCallback(
    (num: number) => {
      const requested = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(num || 1)));
      if (requested > saveData.highestUnlocked) {
        soundEngine.playInvalidSwap();
        return;
      }
      runInterstitialVideoAd('between-levels', () => {
        const nextCfg = getLevelConfig(requested, difficultySetting);
        setLevelNumber(requested);
        setResultModal(null);
        setActiveBooster(null);
        setSettingsOpen(false);
        setCallouts([]);
        setLevelLoading({
          levelNumber: requested,
          shapeName: nextCfg.shapeName,
          paletteName: nextCfg.boardPalette.name,
        });
        setScreen('play');
      });
    },
    [saveData.highestUnlocked, difficultySetting, runInterstitialVideoAd]
  );

  const handleNextLevel = useCallback(() => {
    runInterstitialVideoAd('between-levels', () => {
      const nextNum = Math.min(TOTAL_LEVELS, saveData.highestUnlocked, levelNumber + 1);
      const nextCfg = getLevelConfig(nextNum, difficultySetting);
      setResultModal(null);
      setActiveBooster(null);
      setLevelNumber(nextNum);
      setLevelLoading({
        levelNumber: nextNum,
        shapeName: nextCfg.shapeName,
        paletteName: nextCfg.boardPalette.name,
      });
    });
  }, [levelNumber, saveData.highestUnlocked, difficultySetting, runInterstitialVideoAd]);

  const handleReplay = useCallback(() => {
    setResultModal(null);
    setActiveBooster(null);
    setSettingsOpen(false);
    boardRef.current?.restartLevel();
  }, []);

  // 1. HOME PAGE (Fairytale Candy Kingdom matching Image 2)
  if (screen === 'home') {
    return (
      <>
        <HomePage
          saveData={saveData}
          onOpenMap={() => setScreen('map')}
          onToggleMute={handleToggleMute}
          onChangeTheme={handleChangeTheme}
        />
        {appLoading && (
          <LoadingScreen mode="app" onComplete={() => setAppLoading(false)} />
        )}
      </>
    );
  }

  // 2. ENDLESS LEVEL SAGA MAP PAGE (Winding Saga Road matching Image 1)
  if (screen === 'map') {
    return (
      <LevelMapPage
        saveData={saveData}
        difficultySetting={difficultySetting}
        onPlayLevel={startPlayingLevel}
        onBackHome={() => setScreen('home')}
      />
    );
  }

  // 3. PREMIUM 3D PLAY PAGE (Exact Glossy Pink Scalloped Top Bar & 5-Orb Bottom Dock matching Images 3 & 4!)
  const maxStarScore = hud.starThresholds[2] || 1;
  const scorePct = Math.min(100, Math.round((hud.score / maxStarScore) * 100));
  const earnedStarsLive =
    hud.score >= hud.starThresholds[2]
      ? 3
      : hud.score >= hud.starThresholds[1]
        ? 2
        : hud.score >= hud.starThresholds[0]
          ? 1
          : 0;

  return (
    <div
      className={`relative w-screen h-screen overflow-hidden select-none ${
        sceneTheme === 'beach'
          ? 'bg-[#38bdf8]'
          : sceneTheme === 'meadow'
            ? 'bg-[#9be6c8]'
            : 'bg-[#1b0b18]'
      }`}
    >
      {/* Full-Bleed User Tropical Beach Background Image behind the 3D Candy Crush Board */}
      {sceneTheme === 'beach' && (
        <img
          src="/assets/aistudio/dddddd_b46a24ff.jpeg"
          alt="Tropical Beach Background"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 z-0 w-full h-full object-cover object-center select-none"
        />
      )}

      {/* 100% Full-Viewport Interactive 3D WebGL Board */}
      <div className="absolute inset-0 z-[1]">
        <CandyBoard3D
          ref={boardRef}
          levelConfig={levelConfig}
          boardAngle={boardAngle}
          sceneTheme={sceneTheme}
          glassStyle="prism-glass"
          fullScreenZoom={true}
          activeBooster={activeBooster}
          boosters={saveData.boosters}
          onHudUpdate={setHud}
          onBoosterUsed={handleBoosterUsed}
          onCancelBooster={() => setActiveBooster(null)}
          onCallout={handleCallout}
          onLevelComplete={handleLevelComplete}
          onLevelFailed={handleLevelFailed}
        />
      </div>

      {/* TOP GLOSSY PINK SCALLOPED HEADER BAR (Automatic Full-Screen Compact Layout) */}
      <header className="fixed top-0 left-0 right-0 z-20 pointer-events-none flex justify-center">
        <div
          className="pointer-events-auto relative w-full transition-all duration-200 max-w-[760px] rounded-b-[22px] px-3 sm:px-5 pt-1 pb-1.5 opacity-92 border-b-[4px] border-x-[3px] border-[#ff72b8] shadow-[0_8px_22px_rgba(70,10,45,0.38)] grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-5"
          style={{
            background:
              'linear-gradient(180deg, #ffe2f2 0%, #ffb5dc 45%, #ff8bc9 100%)',
          }}
        >
          {/* LEFT: 3 Golden Stars + Glossy Sky-Blue Filling Score Bar */}
          <div className="flex flex-col items-stretch justify-center min-w-0">
            <div className="flex items-center justify-between px-3 sm:px-5 -mb-0.5 z-10">
              {[1, 2, 3].map((i) => (
                <Star
                  key={i}
                  className={`w-5 h-5 sm:w-6 sm:h-6 ${
                    i <= earnedStarsLive
                      ? 'text-[#ffb703] fill-[#ffd23f] drop-shadow-[0_2px_2px_rgba(140,60,0,0.5)]'
                      : 'text-[#d94890] fill-[#ffc4e4]/70'
                  }`}
                />
              ))}
            </div>
            <div className="relative h-6 sm:h-7 w-full rounded-full bg-[#e64d9c] border-2 border-[#ff9dd2] shadow-[inset_0_3px_6px_rgba(110,15,65,0.55)] overflow-hidden flex items-center justify-center">
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-b from-[#6ce0ff] via-[#27b3f5] to-[#0d82d9] transition-all duration-300"
                style={{ width: `${Math.max(12, scorePct)}%` }}
              />
              <span className="relative z-10 font-display text-sm sm:text-base font-bold text-white tabular-nums drop-shadow-[0_1px_2px_rgba(0,45,95,0.85)]">
                {hud.score.toLocaleString()}
              </span>
            </div>
          </div>

          {/* CENTER: Scalloped Cream-Pink Moves Medallion Dipping Down */}
          <div className="relative -mb-6 sm:-mb-7 px-4 sm:px-6 pt-1 pb-2.5 rounded-b-full bg-gradient-to-b from-[#ffeef7] to-[#ffd2ea] border-[3px] border-t-0 border-[#ff82c4] shadow-[0_6px_14px_rgba(90,10,55,0.3)] flex flex-col items-center justify-center min-w-[104px] sm:min-w-[132px]">
            <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-[#c24685] leading-none mb-0.5 whitespace-nowrap tabular-nums">
              {hud.difficulty === 'super-hard' ? (
                <span className="text-[#dc2626] flex items-center gap-0.5">
                  <Crown className="w-3 h-3 fill-amber-400 text-amber-500" />
                  Super
                </span>
              ) : hud.difficulty === 'hard' ? (
                <span className="text-[#7c22d4] flex items-center gap-0.5">
                  <Flame className="w-3 h-3 fill-purple-500 text-purple-600" />
                  Hard
                </span>
              ) : (
                <span className="text-[#f03e7b]">♥ 5</span>
              )}
              <span aria-hidden="true">|</span>
              <span>
                Lv. {hud.levelNumber}/{TOTAL_LEVELS}
              </span>
            </div>
            <div
              className={`font-display text-3xl sm:text-4xl font-bold leading-none tabular-nums ${
                hud.movesLeft <= 5 ? 'text-[#e11d48]' : 'text-[#8c1d5a]'
              }`}
            >
              {hud.movesLeft}
            </div>
            <div className="text-[9px] font-bold text-[#9c2a6b] leading-none mt-0.5 whitespace-nowrap">
              {hud.shapeName}
            </div>
          </div>

          {/* RIGHT: Per-Level Target Mission Capsule with Custom Glossy Icon */}
          <div className="flex items-center justify-end min-w-0">
            <div
              className="flex items-center gap-1.5 sm:gap-2.5 pl-1.5 pr-2.5 sm:pl-2 sm:pr-3.5 py-1 rounded-2xl bg-gradient-to-b from-[#d93688] to-[#a81b64] border-2 border-[#ffaad7] shadow-[inset_0_2px_6px_rgba(85,8,48,0.45),0_3px_8px_rgba(95,10,55,0.28)] max-w-full"
              title={`${hud.objective.label}: ${hud.objectiveRemaining} left`}
            >
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-[#ffe6f3]/20 border border-white/35 flex items-center justify-center shrink-0">
                <ObjectiveIcon
                  objective={hud.objective}
                  size={30}
                  className="w-7 h-7 sm:w-8 sm:h-8"
                />
              </div>
              <div className="flex flex-col items-start justify-center leading-none min-w-0">
                {hud.objectiveRemaining <= 0 ? (
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-400 border-2 border-white text-emerald-950 shadow">
                    <Check className="w-4 h-4 stroke-[3]" />
                  </span>
                ) : (
                  <span className="font-display text-lg sm:text-xl font-bold text-white tabular-nums drop-shadow-[0_1px_2px_rgba(65,5,35,0.85)] leading-none">
                    {formatObjectiveRemaining(hud.objective, hud.objectiveRemaining)}
                  </span>
                )}
                <span className="text-[9px] sm:text-[10px] font-bold text-[#ffe2f2] leading-tight truncate max-w-[60px] sm:max-w-[76px] mt-0.5">
                  {getObjectiveShortTag(hud.objective)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Active Booster Prompt Banner */}
      {activeBooster && (
        <div className="fixed top-[84px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-1.5 rounded-full bg-[#e6358c] border-2 border-[#ffd6ec] text-white text-xs font-bold shadow-lg">
          <span>
            {activeBooster === 'hammer'
              ? 'Tap any candy, frosting, or cage to smash it'
              : 'Swap any two adjacent candies for free'}
          </span>
          <button
            type="button"
            onClick={() => setActiveBooster(null)}
            className="px-2.5 py-0.5 rounded-full bg-black/25 hover:bg-black/40 text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Floating Combo Callouts ("Sweet!", "Delicious!", "Sugar Crush!") */}
      <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
        {callouts.map((c) => (
          <div
            key={c.id}
            className="animate-callout-pop absolute left-1/2 top-[44%] text-center"
          >
            <div
              className="font-display text-4xl sm:text-5xl font-bold drop-shadow-[0_4px_14px_rgba(0,0,0,0.75)]"
              style={{ color: c.color }}
            >
              {c.text}
            </div>
            {c.subtext && (
              <div className="text-xs sm:text-sm font-semibold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)] mt-0.5">
                {c.subtext}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* BOTTOM GLOSSY PINK BOOSTER PILL DOCK + SIDE BUTTONS */}
      <div className="fixed bottom-3 left-0 right-0 z-20 px-2 sm:px-5 flex items-center justify-between gap-1 sm:gap-2 pointer-events-none">
        {/* Bottom-Left Glossy Pink Settings Orb */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playSelect();
            setSettingsOpen((s) => !s);
          }}
          title="Menu & Settings"
          aria-label="Menu and Settings"
          className="pointer-events-auto w-10 h-10 sm:w-14 sm:h-14 rounded-full border-[3px] border-[#ffd6ec] shadow-[0_6px_14px_rgba(0,0,0,0.4),inset_0_3px_6px_rgba(255,255,255,0.65)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer shrink-0"
          style={{
            background: 'linear-gradient(180deg, #ff79be 0%, #df2381 100%)',
          }}
        >
          <Settings className="w-5 h-5 sm:w-7 sm:h-7 text-white drop-shadow" />
        </button>

        {/* Center Glossy Bubblegum-Pink Booster Pill Dock */}
        <div
          className="pointer-events-auto rounded-full px-2 sm:px-4 py-1.5 sm:py-2 border-[3px] border-[#ffe3f2] shadow-[0_8px_22px_rgba(50,8,35,0.45),inset_0_3px_6px_rgba(255,255,255,0.65)] flex items-center gap-1.5 sm:gap-3.5"
          style={{
            background: 'linear-gradient(180deg, #ffd4ea 0%, #ff9ccf 55%, #f573b8 100%)',
          }}
        >
          {/* Orb 1: Free Swap Hand (Sky Blue Rim) */}
          <button
            type="button"
            disabled={saveData.boosters.swap <= 0 || hud.isAnimating}
            onClick={() => handleBoosterClick('swap')}
            title="Free Swap: Swap any two adjacent candies"
            className={`relative w-9 h-9 sm:w-13 sm:h-13 rounded-full border-[3px] flex items-center justify-center transition-transform hover:scale-108 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              activeBooster === 'swap'
                ? 'border-white scale-110 shadow-[0_0_14px_#38bdf8]'
                : 'border-[#bce8ff] shadow-[0_4px_8px_rgba(0,0,0,0.3)]'
            }`}
            style={{
              background: 'linear-gradient(180deg, #53c8ff 0%, #1580eb 100%)',
            }}
          >
            <Hand className="w-4 h-4 sm:w-6 sm:h-6 text-[#ff87be] fill-[#ffb8d9] drop-shadow" />
            <span className="absolute -top-1 -left-1 w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-[#6d1f7a] border-2 border-white text-[9px] sm:text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
              {saveData.boosters.swap}
            </span>
          </button>

          {/* Orb 2: Board Shuffle (Violet-Blue Rim) */}
          <button
            type="button"
            disabled={saveData.boosters.shuffle <= 0 || hud.isAnimating}
            onClick={() => handleBoosterClick('shuffle')}
            title="Shuffle all candies"
            className="relative w-9 h-9 sm:w-13 sm:h-13 rounded-full border-[3px] border-[#c4e0ff] shadow-[0_4px_8px_rgba(0,0,0,0.3)] flex items-center justify-center transition-transform hover:scale-108 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            style={{
              background: 'linear-gradient(180deg, #72b2ff 0%, #4b55d6 100%)',
            }}
          >
            <Shuffle className="w-4 h-4 sm:w-6 sm:h-6 text-[#ffd6f0] drop-shadow" />
            <span className="absolute -top-1 -left-1 w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-[#6d1f7a] border-2 border-white text-[9px] sm:text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
              {saveData.boosters.shuffle}
            </span>
          </button>

          {/* Orb 3: Lollipop Hammer (Emerald Green Rim) */}
          <button
            type="button"
            disabled={saveData.boosters.hammer <= 0 || hud.isAnimating}
            onClick={() => handleBoosterClick('hammer')}
            title="Lollipop Hammer: Smash any candy or obstacle"
            className={`relative w-9 h-9 sm:w-13 sm:h-13 rounded-full border-[3px] flex items-center justify-center transition-transform hover:scale-108 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
              activeBooster === 'hammer'
                ? 'border-white scale-110 shadow-[0_0_14px_#4ade80]'
                : 'border-[#c7ffc7] shadow-[0_4px_8px_rgba(0,0,0,0.3)]'
            }`}
            style={{
              background: 'linear-gradient(180deg, #4be865 0%, #16a338 100%)',
            }}
          >
            <Hammer className="w-4 h-4 sm:w-6 sm:h-6 text-[#ff82d6] fill-[#ffd1f0] drop-shadow" />
            <span className="absolute -top-1 -left-1 w-4.5 h-4.5 sm:w-5 sm:h-5 rounded-full bg-[#6d1f7a] border-2 border-white text-[9px] sm:text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
              {saveData.boosters.hammer}
            </span>
          </button>

          {/* Orb 4: Smart Hint (Sky Blue Rim) */}
          <button
            type="button"
            disabled={hud.isAnimating}
            onClick={() => boardRef.current?.triggerHint()}
            title="Highlight a valid move"
            className="relative w-9 h-9 sm:w-13 sm:h-13 rounded-full border-[3px] border-[#bce8ff] shadow-[0_4px_8px_rgba(0,0,0,0.3)] flex items-center justify-center transition-transform hover:scale-108 cursor-pointer disabled:opacity-45"
            style={{
              background: 'linear-gradient(180deg, #4dc4ff 0%, #1577e0 100%)',
            }}
          >
            <Lightbulb className="w-4 h-4 sm:w-6 sm:h-6 text-amber-200 fill-amber-300 drop-shadow" />
          </button>
        </div>

        {/* Bottom-Right Glossy Map Button */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundEngine.playSelect();
              setScreen('map');
            }}
            title="Back to Level Saga Map"
            aria-label="Back to Level Saga Map"
            className="w-10 h-10 sm:w-14 sm:h-14 rounded-full border-[3px] border-[#ffd6ec] shadow-[0_6px_14px_rgba(0,0,0,0.4),inset_0_3px_6px_rgba(255,255,255,0.65)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
            style={{
              background: 'linear-gradient(180deg, #9d68e8 0%, #632db0 100%)',
            }}
          >
            <MapIcon className="w-4.5 h-4.5 sm:w-6 sm:h-6 text-white drop-shadow" />
          </button>
        </div>
      </div>

      {/* Play Page Settings Popover (Clean: Sound, Theme, Map, Home, Restart) */}
      {settingsOpen && (
        <div
          className="fixed bottom-20 left-3 sm:left-5 z-30 w-64 rounded-2xl bg-[#2b103a] border-2 border-[#ffb8de] shadow-2xl p-4"
          role="dialog"
          aria-label="Play Settings"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-display text-base font-bold text-white">Settings</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close settings"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={handleToggleMute}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Sound Effects</span>
              {saveData.muted ? (
                <VolumeX className="w-4 h-4 text-white/55" />
              ) : (
                <Volume2 className="w-4 h-4 text-pink-300" />
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleMusic}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Candy Music</span>
              <Music
                className={`w-4 h-4 ${
                  saveData.musicEnabled && !saveData.muted ? 'text-amber-300' : 'text-white/40'
                }`}
              />
            </button>

            <button
              type="button"
              onClick={() =>
                handleChangeTheme(
                  sceneTheme === 'beach'
                    ? 'meadow'
                    : sceneTheme === 'meadow'
                      ? 'factory'
                      : 'beach'
                )
              }
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>
                Theme:{' '}
                {sceneTheme === 'beach'
                  ? '3D Beach'
                  : sceneTheme === 'meadow'
                    ? 'Sunny Meadow'
                    : 'Candy Factory'}
              </span>
              <Sun className="w-4 h-4 text-amber-300" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setScreen('map');
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Level Saga Map</span>
              <MapIcon className="w-4 h-4 text-sky-300" />
            </button>

            <button
              type="button"
              onClick={() => {
                setSettingsOpen(false);
                setScreen('home');
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Home Page</span>
              <Home className="w-4 h-4 text-pink-300" />
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-bold text-white cursor-pointer"
            >
              <span>Restart Level</span>
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Victory / Out-of-Moves Modal */}
      <ResultModal
        mode={resultModal?.mode ?? null}
        levelConfig={levelConfig}
        score={resultModal?.score ?? hud.score}
        stars={resultModal?.stars ?? 0}
        highScore={saveData.levelHighScores[levelNumber] ?? 0}
        rewardedBusy={isShowingUnityAd}
        rewardedNote={rewardedAdNote}
        onWatchRewardedAd={handleWatchUnityRewardedAd}
        onNextLevel={() => {
          setRewardedAdNote(null);
          handleNextLevel();
        }}
        onReplay={() => {
          setRewardedAdNote(null);
          handleReplay();
        }}
        onBackToMap={() => {
          setRewardedAdNote(null);
          setResultModal(null);
          setScreen('map');
        }}
      />

      {/* Quick Glossy Level Loading Screen while 3D Board Initializes */}
      {levelLoading && (
        <LoadingScreen
          mode="level"
          levelNumber={levelLoading.levelNumber}
          shapeName={levelLoading.shapeName}
          paletteName={levelLoading.paletteName}
          onComplete={() => setLevelLoading(null)}
        />
      )}
    </div>
  );
}
