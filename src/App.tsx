import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Box,
  ChevronDown,
  ChevronUp,
  Grid2x2,
  Hammer,
  Lightbulb,
  RotateCcw,
  Settings,
  Shuffle,
  Star,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CandyBoard3D, CandyBoard3DHandle } from './components/CandyBoard3D';
import { LevelMapModal } from './components/LevelMapModal';
import { ResultModal } from './components/ResultModal';
import { getLevelConfig } from './game/levels';
import { soundEngine } from './game/sound';
import { loadSaveData, recordLevelVictory, saveGameData } from './game/storage';
import {
  BOARD_ANGLE_PRESETS,
  BoardAngleId,
  BoosterType,
  CANDY_HEX,
  CalloutMessage,
  GameHudState,
  GameSaveData,
} from './game/types';

export default function App() {
  const [saveData, setSaveData] = useState<GameSaveData>(() => loadSaveData());
  const [levelNumber, setLevelNumber] = useState<number>(() => 1);
  const [boardAngle, setBoardAngle] = useState<BoardAngleId>(() => saveData.preferredAngle);
  const [activeBooster, setActiveBooster] = useState<BoosterType | null>(null);
  const [angleDockOpen, setAngleDockOpen] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [levelMapOpen, setLevelMapOpen] = useState(false);
  const [resultModal, setResultModal] = useState<{
    mode: 'won' | 'lost';
    score: number;
    stars: number;
  } | null>(null);
  const [callouts, setCallouts] = useState<CalloutMessage[]>([]);

  const boardRef = useRef<CandyBoard3DHandle | null>(null);
  const calloutIdRef = useRef(1);

  const levelConfig = useMemo(() => getLevelConfig(levelNumber), [levelNumber]);

  const [hud, setHud] = useState<GameHudState>(() => ({
    levelNumber: levelConfig.levelNumber,
    levelName: levelConfig.name,
    shapeName: levelConfig.shapeName,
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
    soundEngine.setMuted(saveData.muted);
  }, [saveData.muted]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        setAngleDockOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setActiveBooster(null);
        setSettingsOpen(false);
        setLevelMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleSelectAngle = useCallback((angleId: BoardAngleId) => {
    setBoardAngle(angleId);
    soundEngine.playSelect();
    setSaveData((prev) => {
      const next = { ...prev, preferredAngle: angleId };
      saveGameData(next);
      return next;
    });
  }, []);

  const handleCycleAngle = useCallback(() => {
    const idx = BOARD_ANGLE_PRESETS.findIndex((p) => p.id === boardAngle);
    const nextPreset = BOARD_ANGLE_PRESETS[(idx + 1) % BOARD_ANGLE_PRESETS.length];
    handleSelectAngle(nextPreset.id);
    const id = calloutIdRef.current++;
    setCallouts((prev) => [
      ...prev.slice(-1),
      { id, text: nextPreset.label, subtext: nextPreset.description, color: '#7dd3fc' },
    ]);
    window.setTimeout(() => {
      setCallouts((prev) => prev.filter((c) => c.id !== id));
    }, 1000);
  }, [boardAngle, handleSelectAngle]);

  const handleToggleMute = useCallback(() => {
    setSaveData((prev) => {
      const next = { ...prev, muted: !prev.muted };
      soundEngine.setMuted(next.muted);
      saveGameData(next);
      return next;
    });
  }, []);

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
      if (saveData.boosters[booster] <= 0) return;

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
      setResultModal({ mode: 'won', score, stars });
    },
    [levelNumber]
  );

  const handleLevelFailed = useCallback((score: number) => {
    setResultModal({ mode: 'lost', score, stars: 0 });
  }, []);

  const handleNextLevel = useCallback(() => {
    setResultModal(null);
    setActiveBooster(null);
    setLevelNumber((n) => n + 1);
  }, []);

  const handleReplay = useCallback(() => {
    setResultModal(null);
    setActiveBooster(null);
    setSettingsOpen(false);
    boardRef.current?.restartLevel();
  }, []);

  const handleSelectLevel = useCallback((num: number) => {
    setResultModal(null);
    setActiveBooster(null);
    setSettingsOpen(false);
    setLevelNumber(num);
  }, []);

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
    <div className="relative w-screen h-screen overflow-hidden bg-[#1b0b18] select-none">
      {/* 100% Full-Viewport 3D WebGL Scene */}
      <div className="absolute inset-0 z-0">
        <CandyBoard3D
          ref={boardRef}
          levelConfig={levelConfig}
          boardAngle={boardAngle}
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

      {/* LEFT GLOSSY CANDY PINK SIDEBAR HUD (Exact Screenshot Layout) */}
      <aside
        aria-label="Game status and boosters"
        className="fixed left-3 sm:left-5 top-1/2 -translate-y-1/2 z-20 w-[92px] sm:w-[114px] rounded-[28px] p-2 sm:p-2.5 flex flex-col items-center gap-2.5 border-[3px] border-[#ffd6ec] shadow-[0_12px_32px_rgba(0,0,0,0.65),inset_0_3px_8px_rgba(255,255,255,0.65)]"
        style={{
          background: 'linear-gradient(180deg, #ff8ac4 0%, #f456a0 45%, #d63b86 100%)',
        }}
      >
        {/* Top Moves Glossy Pink Capsule */}
        <div
          className="w-full rounded-[20px] py-2 sm:py-2.5 px-2 text-center border-2 border-[#ffcce6] shadow-[inset_0_4px_6px_rgba(255,255,255,0.45),0_4px_8px_rgba(110,12,62,0.45)]"
          style={{
            background: 'linear-gradient(180deg, #ff6db5 0%, #db2e80 100%)',
          }}
        >
          <div
            className={`font-display text-3xl sm:text-4xl font-bold leading-none tabular-nums drop-shadow-[0_2px_3px_rgba(90,0,40,0.65)] ${
              hud.movesLeft <= 5 ? 'text-amber-200' : 'text-white'
            }`}
          >
            {hud.movesLeft}
          </div>
          <div className="text-[10px] font-bold text-pink-100/90 mt-0.5 leading-none">
            Moves
          </div>
        </div>

        {/* Middle Recessed Plum Objective Box (Glossy Jelly Cube + Counter) */}
        <div
          className="w-full rounded-[18px] py-2.5 px-2 border-2 border-[#ff9dd2]/75 shadow-[inset_0_4px_10px_rgba(32,4,36,0.75)] flex flex-col items-center gap-1"
          style={{
            background: 'linear-gradient(180deg, #742868 0%, #4b1548 100%)',
          }}
        >
          <div className="flex items-center justify-center gap-2">
            {/* Glossy 3D Jelly Cube / Objective Icon */}
            <div
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg border-2 border-white/60 shadow-[0_3px_8px_rgba(0,0,0,0.45),inset_0_3px_5px_rgba(255,255,255,0.6)] shrink-0"
              style={{
                background:
                  hud.objective.type === 'jelly'
                    ? 'linear-gradient(135deg, #c084fc 0%, #7c3aed 55%, #4f46e5 100%)'
                    : hud.objective.type === 'frosting'
                      ? 'linear-gradient(135deg, #fff5e1 0%, #f3c186 100%)'
                      : hud.objective.candyColor
                        ? `linear-gradient(135deg, #ffffff55 0%, ${CANDY_HEX[hud.objective.candyColor]} 100%)`
                        : 'linear-gradient(135deg, #fde047 0%, #f59e0b 100%)',
              }}
              aria-hidden="true"
            />
            <span className="font-display text-xl sm:text-2xl font-bold text-white tabular-nums drop-shadow-[0_2px_2px_rgba(0,0,0,0.7)]">
              {hud.objective.type === 'score'
                ? hud.objectiveRemaining === 0
                  ? '✓'
                  : `${Math.ceil(hud.objectiveRemaining / 1000)}k`
                : hud.objectiveRemaining}
            </span>
          </div>
          <span className="text-[10px] font-semibold text-pink-100/85 truncate max-w-full">
            {hud.objective.label}
          </span>
        </div>

        {/* 3-Star Progress Meter (Sky Blue Bar matching screenshot!) */}
        <div className="w-full px-1">
          <div className="flex items-center justify-between px-1 mb-1">
            {[1, 2, 3].map((i) => (
              <Star
                key={i}
                className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${
                  i <= earnedStarsLive
                    ? 'text-amber-300 fill-amber-300 drop-shadow-[0_1px_3px_rgba(0,0,0,0.6)]'
                    : 'text-[#6e1c4a]/70 fill-[#8f2d64]/60'
                }`}
              />
            ))}
          </div>
          <div className="h-2.5 w-full rounded-full bg-[#6d1e4c] border border-[#ffb6dc]/60 p-0.5 shadow-inner overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#38bdf8] via-[#60d5ff] to-[#a5f3fc] transition-all duration-300"
              style={{ width: `${Math.max(10, scorePct)}%` }}
            />
          </div>
          <div className="text-center text-[10px] font-bold text-white/95 tabular-nums mt-1 drop-shadow-[0_1px_2px_rgba(90,0,40,0.7)]">
            {hud.score.toLocaleString()}
          </div>
        </div>

        {/* Bottom 3 Glossy Pink Booster Orbs (Hammer, Free Swap, Shuffle) */}
        <div className="w-full pt-1 border-t border-white/25 flex flex-col items-center gap-1.5">
          <div className="flex items-center justify-center gap-1.5">
            <button
              type="button"
              disabled={saveData.boosters.hammer <= 0 || hud.isAnimating}
              onClick={() => handleBoosterClick('hammer')}
              title="Lollipop Hammer: Smash any tile"
              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                activeBooster === 'hammer'
                  ? 'bg-amber-400 border-white scale-110 shadow-[0_0_12px_#fde047]'
                  : 'bg-gradient-to-b from-[#ffb3da] to-[#d93d8b] border-white/80 shadow-[0_3px_6px_rgba(80,0,40,0.45)]'
              }`}
            >
              <Hammer className="w-4 h-4 text-white drop-shadow" />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#5a1746] border border-pink-200 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                {saveData.boosters.hammer}
              </span>
            </button>

            <button
              type="button"
              disabled={saveData.boosters.swap <= 0 || hud.isAnimating}
              onClick={() => handleBoosterClick('swap')}
              title="Free Swap: Swap any two adjacent candies"
              className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                activeBooster === 'swap'
                  ? 'bg-sky-400 border-white scale-110 shadow-[0_0_12px_#38bdf8]'
                  : 'bg-gradient-to-b from-[#ffb3da] to-[#d93d8b] border-white/80 shadow-[0_3px_6px_rgba(80,0,40,0.45)]'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 text-white drop-shadow" />
              <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#5a1746] border border-pink-200 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                {saveData.boosters.swap}
              </span>
            </button>
          </div>

          <button
            type="button"
            disabled={saveData.boosters.shuffle <= 0 || hud.isAnimating}
            onClick={() => handleBoosterClick('shuffle')}
            title="Shuffle all candies"
            className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border-2 bg-gradient-to-b from-[#ffb3da] to-[#d93d8b] border-white/80 shadow-[0_3px_6px_rgba(80,0,40,0.45)] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Shuffle className="w-4 h-4 text-white drop-shadow" />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#5a1746] border border-pink-200 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
              {saveData.boosters.shuffle}
            </span>
          </button>
        </div>
      </aside>

      {/* RIGHT SIDE CONTROLS (Top Glossy Blue Gear + Vertical Purple 3-Slot Capsule matching screenshot!) */}
      <aside
        aria-label="Menu and view controls"
        className="fixed right-3 sm:right-5 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center gap-3.5"
      >
        {/* Glossy Sky-Blue Settings Gear Orb */}
        <button
          type="button"
          onClick={() => setSettingsOpen((o) => !o)}
          title="Settings & Level Menu"
          aria-label="Settings and Level Menu"
          className="w-12 h-12 sm:w-14 sm:h-14 rounded-full border-[3px] border-[#ffd6ec] shadow-[0_6px_16px_rgba(0,0,0,0.55),inset_0_3px_6px_rgba(255,255,255,0.75)] flex items-center justify-center transition-transform duration-150 hover:scale-105 cursor-pointer"
          style={{
            background: 'linear-gradient(180deg, #5cd8ff 0%, #1690f5 65%, #0c62c7 100%)',
          }}
        >
          <Settings className="w-6 h-6 sm:w-7 sm:h-7 text-white drop-shadow-[0_2px_2px_rgba(0,40,100,0.6)]" />
        </button>

        {/* Vertical Glossy Purple Capsule with 3 Circular Slots */}
        <div
          className="rounded-full p-2 sm:p-2.5 flex flex-col items-center gap-2.5 border-[3px] border-[#dfbeff] shadow-[0_10px_28px_rgba(0,0,0,0.6),inset_0_3px_8px_rgba(255,255,255,0.4)]"
          style={{
            background: 'linear-gradient(180deg, #8253aa 0%, #5b3280 55%, #422063 100%)',
          }}
        >
          {/* Slot 1: Endless Level Map */}
          <button
            type="button"
            onClick={() => setLevelMapOpen(true)}
            title={`Level ${hud.levelNumber} — Open Endless Level Map`}
            aria-label="Open Endless Level Map"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#361c52] hover:bg-[#4c2873] border-2 border-[#c69cf2]/70 shadow-inner flex flex-col items-center justify-center text-white transition-colors cursor-pointer"
          >
            <Grid2x2 className="w-4 h-4 text-pink-200" />
            <span className="text-[9px] font-bold leading-none mt-0.5 tabular-nums">
              L{hud.levelNumber}
            </span>
          </button>

          {/* Slot 2: Cycle 3D Board Camera Angles */}
          <button
            type="button"
            onClick={handleCycleAngle}
            title="Switch 3D Board Angle"
            aria-label="Switch 3D Board Angle"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#361c52] hover:bg-[#4c2873] border-2 border-[#c69cf2]/70 shadow-inner flex flex-col items-center justify-center text-white transition-colors cursor-pointer"
          >
            <Box className="w-4 h-4 text-sky-300" />
            <span className="text-[9px] font-bold leading-none mt-0.5">3D</span>
          </button>

          {/* Slot 3: Hint */}
          <button
            type="button"
            disabled={hud.isAnimating}
            onClick={() => boardRef.current?.triggerHint()}
            title="Show Hint"
            aria-label="Show Hint"
            className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#361c52] hover:bg-[#4c2873] border-2 border-[#c69cf2]/70 shadow-inner flex flex-col items-center justify-center text-amber-300 transition-colors cursor-pointer disabled:opacity-45"
          >
            <Lightbulb className="w-4 h-4" />
            <span className="text-[9px] font-bold leading-none mt-0.5 text-amber-200">
              Hint
            </span>
          </button>
        </div>
      </aside>

      {/* Settings Quick Popover (from top-right blue gear button) */}
      {settingsOpen && (
        <div
          className="fixed right-20 top-1/2 -translate-y-1/2 z-30 w-60 rounded-2xl bg-[#2a1038] border-2 border-pink-300/40 shadow-2xl p-4"
          role="dialog"
          aria-label="Game Settings"
        >
          <div className="flex items-center justify-between mb-3">
            <div>
              <div className="font-display text-base font-bold text-white leading-tight">
                Level {hud.levelNumber}
              </div>
              <div className="text-[11px] text-pink-200/80">{hud.shapeName}</div>
            </div>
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
              onClick={() => {
                setSettingsOpen(false);
                setLevelMapOpen(true);
              }}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Endless Level Map</span>
              <Grid2x2 className="w-4 h-4 text-pink-300" />
            </button>

            <button
              type="button"
              onClick={handleReplay}
              className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-pink-600/80 hover:bg-pink-500 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Restart Level</span>
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active Booster Prompt Banner */}
      {activeBooster && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 px-4 py-1.5 rounded-full bg-[#e63e90] border-2 border-[#ffd4ea] text-white text-xs font-bold shadow-lg">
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
              className="font-display text-4xl sm:text-5xl font-bold drop-shadow-[0_4px_14px_rgba(0,0,0,0.8)]"
              style={{ color: c.color }}
            >
              {c.text}
            </div>
            {c.subtext && (
              <div className="text-xs sm:text-sm font-semibold text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] mt-0.5">
                {c.subtext}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Collapsible Bottom 3D Board Angle Dock (Lets user switch any 3D angle or hide for pure screenshot view!) */}
      <div
        className={`fixed bottom-2.5 left-1/2 z-20 -translate-x-1/2 transition-transform duration-300 ease-out ${
          angleDockOpen ? 'translate-y-0' : 'translate-y-[calc(100%-24px)]'
        }`}
      >
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setAngleDockOpen((v) => !v)}
            className="px-3 py-0.5 rounded-t-xl rounded-b-md bg-[#2b1038]/92 hover:bg-[#3d1750] border border-pink-300/35 text-[10px] font-semibold text-pink-100 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {angleDockOpen ? (
              <>
                <ChevronDown className="w-3 h-3" />
                Hide Angles (H)
              </>
            ) : (
              <>
                <ChevronUp className="w-3 h-3" />
                Board Angles
              </>
            )}
          </button>
        </div>

        <div className="rounded-2xl bg-[#271033]/94 border-2 border-pink-300/35 shadow-2xl px-2.5 py-1.5 flex items-center gap-1 overflow-x-auto max-w-[92vw]">
          {BOARD_ANGLE_PRESETS.map((preset) => {
            const active = boardAngle === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectAngle(preset.id)}
                title={preset.description}
                className={`px-3 py-1 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-gradient-to-b from-[#ff71b8] to-[#de3288] text-white border border-[#ffd6ec]'
                    : 'text-pink-100/80 hover:text-white hover:bg-white/10'
                }`}
              >
                {preset.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Endless Level Map Modal */}
      <LevelMapModal
        open={levelMapOpen}
        currentLevel={levelNumber}
        saveData={saveData}
        onSelectLevel={handleSelectLevel}
        onClose={() => setLevelMapOpen(false)}
      />

      {/* Victory / Out-of-Moves Modal */}
      <ResultModal
        mode={resultModal?.mode ?? null}
        levelConfig={levelConfig}
        score={resultModal?.score ?? hud.score}
        stars={resultModal?.stars ?? 0}
        highScore={saveData.levelHighScores[levelNumber] ?? 0}
        onNextLevel={handleNextLevel}
        onReplay={handleReplay}
      />
    </div>
  );
}
