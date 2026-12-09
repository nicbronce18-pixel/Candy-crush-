import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Crown,
  Flame,
  Home,
  Lock,
  Play,
  Star,
  User,
  X,
} from 'lucide-react';
import {
  getChapterWorld,
  getLevelConfig,
  LEVELS_PER_CHAPTER,
  TOTAL_CHAPTERS,
  TOTAL_LEVELS,
} from '../game/levels';
import { soundEngine } from '../game/sound';
import {
  DifficultySetting,
  GameSaveData,
  LevelConfig,
} from '../game/types';
import { ObjectiveIcon } from './ObjectiveIcon';

interface LevelMapPageProps {
  saveData: GameSaveData;
  difficultySetting: DifficultySetting;
  onPlayLevel: (levelNumber: number) => void;
  onBackHome: () => void;
}

const MAP_WIDTH = 520;
const NODE_STEP_Y = 122;
const TOP_PAD = 185;
const BOTTOM_PAD = 150;
const MILESTONE_JUMPS = [1, 50, 100, 250, 500, 750, 1000];

export const LevelMapPage: React.FC<LevelMapPageProps> = ({
  saveData,
  difficultySetting,
  onPlayLevel,
  onBackHome,
}) => {
  const initialChapter = Math.min(
    TOTAL_CHAPTERS - 1,
    Math.floor((saveData.highestUnlocked - 1) / LEVELS_PER_CHAPTER)
  );
  const [chapter, setChapter] = useState(initialChapter);
  const [previewLevelNum, setPreviewLevelNum] = useState<number | null>(null);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpInput, setJumpInput] = useState(String(saveData.highestUnlocked));
  const [focusLevelNum, setFocusLevelNum] = useState<number | null>(null);
  const [lockedNotice, setLockedNotice] = useState<number | null>(null);
  const [shakingLevel, setShakingLevel] = useState<number | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  const triggerLockedFeedback = (levelNum: number) => {
    soundEngine.playInvalidSwap();
    setLockedNotice(levelNum);
    setShakingLevel(levelNum);

    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    shakeTimerRef.current = window.setTimeout(() => {
      setShakingLevel(null);
    }, 420);

    if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = window.setTimeout(() => {
      setLockedNotice(null);
    }, 3400);
  };

  const world = useMemo(() => getChapterWorld(chapter), [chapter]);

  const chapterLevels = useMemo(() => {
    const start = chapter * LEVELS_PER_CHAPTER + 1;
    const count = Math.min(LEVELS_PER_CHAPTER, TOTAL_LEVELS - start + 1);
    return Array.from({ length: count }, (_, i) =>
      getLevelConfig(start + i, difficultySetting)
    );
  }, [chapter, difficultySetting]);

  const previewLevel: LevelConfig | null = useMemo(
    () => (previewLevelNum !== null ? getLevelConfig(previewLevelNum, difficultySetting) : null),
    [previewLevelNum, difficultySetting]
  );

  const mapHeight = TOP_PAD + (Math.max(1, chapterLevels.length) - 1) * NODE_STEP_Y + BOTTOM_PAD;

  // Compute S-curve coordinates climbing bottom-to-top (index 0 at bottom, highest at top!)
  const nodePositions = useMemo(() => {
    return chapterLevels.map((cfg, idx) => {
      const y = mapHeight - BOTTOM_PAD - idx * NODE_STEP_Y;
      // Smooth Candy Saga S-wave down the sunlit valley
      const x = MAP_WIDTH / 2 + Math.sin(idx * 0.78 + chapter * 0.6) * 92;
      return { cfg, x, y, idx };
    });
  }, [chapterLevels, mapHeight, chapter]);

  // Build smooth SVG path string for the winding valley road & striped candy ribbon
  const roadPathD = useMemo(() => {
    if (nodePositions.length === 0) return '';
    let d = `M ${nodePositions[0].x} ${mapHeight + 40} L ${nodePositions[0].x} ${nodePositions[0].y}`;
    for (let i = 0; i < nodePositions.length - 1; i++) {
      const curr = nodePositions[i];
      const next = nodePositions[i + 1];
      const midY = (curr.y + next.y) / 2;
      d += ` C ${curr.x} ${midY}, ${next.x} ${midY}, ${next.x} ${next.y}`;
    }
    const last = nodePositions[nodePositions.length - 1];
    d += ` C ${last.x} ${last.y - 70}, ${MAP_WIDTH / 2} ${last.y - 120}, ${MAP_WIDTH / 2} 115`;
    return d;
  }, [nodePositions, mapHeight]);

  // Auto-scroll to jumped level or active unlocked level when switching chapters
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const targetNum = focusLevelNum ?? saveData.highestUnlocked;
    const targetNode = nodePositions.find((n) => n.cfg.levelNumber === targetNum);
    if (targetNode) {
      el.scrollTo({
        top: Math.max(0, targetNode.y - el.clientHeight * 0.56),
        behavior: 'smooth',
      });
    } else {
      el.scrollTo({ top: el.scrollHeight, behavior: 'auto' });
    }
  }, [chapter, nodePositions, saveData.highestUnlocked, focusLevelNum]);

  const jumpToLevel = (targetRaw: number, openPreview = false) => {
    const clamped = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(targetRaw || 1)));
    const targetChapter = Math.floor((clamped - 1) / LEVELS_PER_CHAPTER);
    const isTargetUnlocked = clamped <= saveData.highestUnlocked;
    setChapter(targetChapter);
    setFocusLevelNum(clamped);
    setJumpInput(String(clamped));
    setJumpOpen(false);
    if (isTargetUnlocked) {
      soundEngine.playSelect();
      if (openPreview) {
        setPreviewLevelNum(clamped);
      }
    } else if (openPreview) {
      triggerLockedFeedback(clamped);
    } else {
      soundEngine.playSelect();
    }
  };

  const totalStars = Object.values(saveData.levelStars).reduce((a, b) => a + b, 0);
  const startNum = chapter * LEVELS_PER_CHAPTER + 1;
  const endNum = Math.min(TOTAL_LEVELS, startNum + LEVELS_PER_CHAPTER - 1);

  return (
    <div
      className="relative w-screen h-screen overflow-hidden flex flex-col select-none"
      style={{
        background: `linear-gradient(180deg, ${world.skyTop} 0%, ${world.skyMid} 26%, ${world.hillNear} 42%, ${world.hillFar} 100%)`,
      }}
    >
      {/* TOP FLOATING SAGA NAVIGATION BAR */}
      <header className="fixed top-3 left-3 right-3 sm:left-5 sm:right-5 z-30 flex items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              soundEngine.playSelect();
              onBackHome();
            }}
            className="h-11 px-3.5 sm:px-4 rounded-full border-[3px] border-[#ffd6ec] shadow-[0_5px_12px_rgba(0,0,0,0.3)] text-white font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105"
            style={{
              background: 'linear-gradient(180deg, #ff77bd 0%, #d9237e 100%)',
            }}
          >
            <Home className="w-4 h-4" />
            <span className="hidden sm:inline">Home</span>
          </button>

          <div
            className="h-11 px-3.5 sm:px-4 rounded-full border-[3px] border-[#fff0b8] shadow-[0_5px_12px_rgba(0,0,0,0.25)] flex items-center gap-1.5 text-white font-display font-bold text-sm tabular-nums"
            style={{
              background: 'linear-gradient(180deg, #52b7ff 0%, #1676d9 100%)',
            }}
          >
            <Star className="w-4 h-4 text-amber-300 fill-amber-300" />
            <span>{totalStars}</span>
          </div>
        </div>

        {/* 1,000-Level Chapter Pager + Direct Jump Trigger */}
        <div className="pointer-events-auto relative flex items-center gap-1 p-1 rounded-full bg-[#36164a]/95 border-2 border-[#ffcce6]/65 shadow-xl">
          <button
            type="button"
            disabled={chapter === 0}
            onClick={() => {
              soundEngine.playSelect();
              setFocusLevelNum(null);
              setChapter((c) => Math.max(0, c - 1));
            }}
            className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center cursor-pointer"
            title="Lower Levels"
            aria-label="Previous chapter"
          >
            <ChevronDown className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playSelect();
              setJumpOpen((v) => !v);
            }}
            title="Jump to any level from 1 to 1,000"
            className="px-2.5 sm:px-3 py-1 rounded-full hover:bg-white/12 transition-colors flex flex-col items-center leading-tight cursor-pointer"
          >
            <span className="font-display text-xs sm:text-sm font-bold text-white tabular-nums whitespace-nowrap flex items-center gap-1">
              <Compass className="w-3.5 h-3.5 text-pink-300" />
              Lv. {startNum}–{endNum}
              <span className="text-pink-200/75 font-semibold">/ {TOTAL_LEVELS}</span>
            </span>
            <span className="text-[10px] font-semibold text-amber-200/90 whitespace-nowrap">
              Ch. {chapter + 1} · {world.name}
            </span>
          </button>

          <button
            type="button"
            disabled={chapter >= TOTAL_CHAPTERS - 1}
            onClick={() => {
              soundEngine.playSelect();
              setFocusLevelNum(null);
              setChapter((c) => Math.min(TOTAL_CHAPTERS - 1, c + 1));
            }}
            className="w-8 h-8 rounded-full bg-white/12 hover:bg-white/25 disabled:opacity-35 disabled:cursor-not-allowed text-white flex items-center justify-center cursor-pointer"
            title="Higher Levels (up to 1,000)"
            aria-label="Next chapter"
          >
            <ChevronUp className="w-4 h-4" />
          </button>

          {/* Direct 1–1000 Level Jump Popover */}
          {jumpOpen && (
            <div
              className="absolute top-14 left-1/2 -translate-x-1/2 w-72 sm:w-80 rounded-2xl bg-[#2a1038] border-2 border-[#ffb8de] shadow-2xl p-4 z-40"
              role="dialog"
              aria-label="Jump to Level 1 to 1000"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="font-display text-sm font-bold text-white">
                  Jump to Level (1–{TOTAL_LEVELS})
                </span>
                <button
                  type="button"
                  onClick={() => setJumpOpen(false)}
                  className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Close level jump"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsed = parseInt(jumpInput, 10);
                  if (!Number.isNaN(parsed)) {
                    jumpToLevel(parsed, true);
                  }
                }}
                className="flex items-center gap-2 mb-3"
              >
                <input
                  type="number"
                  min={1}
                  max={TOTAL_LEVELS}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  className="flex-1 h-9 px-3 rounded-xl bg-white/12 border border-pink-200/40 text-white font-display font-bold text-sm tabular-nums focus:outline-none focus:border-pink-300"
                  placeholder="1 - 1000"
                  aria-label="Level number"
                />
                <button
                  type="submit"
                  className="h-9 px-4 rounded-xl bg-gradient-to-b from-[#ff70b8] to-[#dc2682] text-white font-display font-bold text-xs shadow cursor-pointer hover:brightness-110"
                >
                  Go!
                </button>
              </form>

              <div className="text-[10px] font-semibold text-pink-200/80 mb-1.5">
                Quick Milestones
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MILESTONE_JUMPS.map((num) => {
                  const milestoneLocked = num > saveData.highestUnlocked;
                  return (
                    <button
                      key={num}
                      type="button"
                      onClick={() => jumpToLevel(num, false)}
                      className={`py-1.5 px-1 rounded-lg text-xs font-display font-bold tabular-nums cursor-pointer transition-colors flex items-center justify-center gap-1 ${
                        num === TOTAL_LEVELS
                          ? milestoneLocked
                            ? 'bg-white/10 hover:bg-white/15 text-amber-200/80 col-span-2'
                            : 'bg-gradient-to-b from-amber-400 to-orange-500 text-[#421204] col-span-2'
                          : milestoneLocked
                            ? 'bg-white/8 hover:bg-white/14 text-white/60'
                            : 'bg-white/15 hover:bg-white/25 text-white'
                      }`}
                    >
                      {milestoneLocked && <Lock className="w-3 h-3 shrink-0 opacity-80" />}
                      <span>{num === TOTAL_LEVELS ? 'Lv. 1000' : `Lv. ${num}`}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            soundEngine.playSelect();
            onPlayLevel(saveData.highestUnlocked);
          }}
          className="pointer-events-auto h-11 px-3.5 sm:px-5 rounded-full border-[3px] border-[#ffd6ec] shadow-[0_5px_12px_rgba(0,0,0,0.3)] text-white font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer transition-transform hover:scale-105 whitespace-nowrap"
          style={{
            background: 'linear-gradient(180deg, #ff70b8 0%, #e01f7c 100%)',
          }}
        >
          <Play className="w-4 h-4 fill-white" />
          <span>Play Lv. {saveData.highestUnlocked}</span>
        </button>
      </header>

      {/* SCROLLABLE WINDING SAGA WORLD (Exact Match to Image 1!) */}
      <div
        ref={scrollRef}
        className="w-full h-full overflow-y-auto overflow-x-hidden relative"
      >
        <div
          className="relative mx-auto w-full max-w-[780px]"
          style={{ height: `${mapHeight}px` }}
        >
          {/* Illustrated Winding Valley, Candy Cottages, Lollipop Trees, Streetlamps & Striped Road */}
          <svg
            viewBox={`0 0 ${MAP_WIDTH} ${mapHeight}`}
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="sagaSky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={world.skyTop} />
                <stop offset="65%" stopColor={world.skyMid} />
                <stop offset="100%" stopColor={world.skyBottom} />
              </linearGradient>
              <linearGradient id="meadowLeft" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={world.hillFar} />
                <stop offset="100%" stopColor={world.hillNear} />
              </linearGradient>
              <linearGradient id="valleyPath" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={world.valleyTop} />
                <stop offset="100%" stopColor={world.valleyBottom} />
              </linearGradient>
              <pattern
                id="candyRibbon"
                width="20"
                height="20"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(40)"
              >
                <rect width="20" height="20" fill={world.ribbonStripe} />
                <rect width="10" height="20" fill="#fff5fb" />
              </pattern>
            </defs>

            {/* Golden Sunset Horizon Sky at the top of the Saga Hill */}
            <rect width={MAP_WIDTH} height="250" fill="url(#sagaSky)" />
            {/* Soft Clouds */}
            <path
              d="M170 95 C170 80 190 74 202 82 C212 68 242 68 250 84 C266 80 278 94 274 106 L168 106 Z"
              fill="#fff7d6"
              opacity="0.88"
            />
            <path
              d="M310 120 C310 110 324 106 334 112 C342 102 362 104 368 114 C378 112 386 122 384 130 L308 130 Z"
              fill="#fff7d6"
              opacity="0.78"
            />

            {/* Rolling Green Hills Background */}
            <path
              d={`M 0 185 Q 130 140 260 175 T ${MAP_WIDTH} 165 L ${MAP_WIDTH} ${mapHeight} L 0 ${mapHeight} Z`}
              fill="url(#meadowLeft)"
            />

            {/* Wide Light-Lime Winding Valley Floor */}
            <path
              d={roadPathD}
              fill="none"
              stroke="url(#valleyPath)"
              strokeWidth="175"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Soft darker grass banks along the valley edge */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#6aa62c"
              strokeWidth="182"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.18"
            />

            {/* Iconic Pink-and-White Striped Candy Ribbon Connecting All Level Nodes */}
            <path
              d={roadPathD}
              fill="none"
              stroke="#c92e88"
              strokeWidth="22"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d={roadPathD}
              fill="none"
              stroke="url(#candyRibbon)"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* Repeating Candy Kingdom Landmarks (Cottages, Cotton-Candy Trees, Streetlamps, Candies) */}
            {nodePositions.map(({ y, idx }) => {
              const onLeft = idx % 2 === 0;
              const propsX = onLeft ? 54 : MAP_WIDTH - 54;
              const treeColor = idx % 3 === 0 ? '#ff5263' : idx % 3 === 1 ? '#ff991f' : '#ff6ec7';
              const roofColor = idx % 2 === 0 ? '#ff9838' : '#ff5777';

              if (idx % 3 === 0) {
                // Glossy Lollipop / Cotton-Candy Tree
                return (
                  <g key={`scenery-${idx}`} transform={`translate(${propsX}, ${y - 12})`}>
                    <rect x="-12" y="10" width="24" height="48" rx="8" fill="#d9a173" />
                    <circle cx="0" cy="-12" r="44" fill={treeColor} />
                    <circle cx="-26" cy="4" r="28" fill={treeColor} />
                    <circle cx="26" cy="6" r="26" fill={treeColor} />
                    <path
                      d="M-18 -38 C2 -48 26 -30 24 -8"
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="9"
                      strokeLinecap="round"
                      opacity="0.45"
                    />
                    {/* Glossy candy orb next to tree */}
                    <circle cx={onLeft ? 48 : -48} cy="48" r="14" fill="#ff9924" />
                    <circle cx={onLeft ? 44 : -52} cy="43" r="4.5" fill="#ffffff" opacity="0.6" />
                  </g>
                );
              }

              if (idx % 3 === 1) {
                // Adorable Candy Frosting Cottage
                return (
                  <g key={`scenery-${idx}`} transform={`translate(${propsX}, ${y - 8})`}>
                    <rect
                      x="-40"
                      y="-4"
                      width="80"
                      height="52"
                      rx="8"
                      fill="#72c2ff"
                      stroke="#eef7ff"
                      strokeWidth="3"
                    />
                    {/* Pink striped wall accents */}
                    <rect x="-40" y="6" width="80" height="8" fill="#ffb8dc" opacity="0.7" />
                    {/* Melting Frosting Roof */}
                    <polygon points="-50,0 0,-46 50,0" fill="#7c4523" />
                    <path
                      d="M-50 0 Q-34 18 -18 0 Q0 18 18 0 Q34 18 50 0 L0 -46 Z"
                      fill={roofColor}
                    />
                    {/* Pink arched door & warm yellow window */}
                    <rect x="-24" y="14" width="20" height="34" rx="10" fill="#ff73b9" stroke="#ffffff" strokeWidth="2.5" />
                    <rect x="6" y="16" width="22" height="18" rx="4" fill="#ffe45e" stroke="#ffffff" strokeWidth="2.5" />
                    {/* Stepping stones */}
                    <ellipse cx="-14" cy="62" rx="14" ry="6" fill="#ebe3d2" />
                    <ellipse cx="10" cy="74" rx="12" ry="5" fill="#dfd5c3" />
                  </g>
                );
              }

              // Candy-Cane Streetlamp + Candy Orb
              return (
                <g key={`scenery-${idx}`} transform={`translate(${propsX}, ${y - 6})`}>
                  <polygon points="-8,46 8,46 4,-16 -4,-16" fill="#ff8ac4" stroke="#ffffff" strokeWidth="2" />
                  <rect x="-11" y="-34" width="22" height="20" rx="5" fill="#70d6ff" stroke="#ff5fa8" strokeWidth="3" />
                  <polygon points="-15,-34 0,-48 15,-34" fill="#ff5fa8" />
                  <circle cx={onLeft ? 42 : -42} cy="24" r="13" fill="#ff4769" />
                  <circle cx={onLeft ? 38 : -46} cy="20" r="4" fill="#ffffff" opacity="0.55" />
                </g>
              );
            })}
          </svg>

          {/* INTERACTIVE GLOSSY STEPPING-STONE LEVEL NODES (ALL 1,000 LEVELS PLAYABLE!) */}
          {nodePositions.map(({ cfg, x, y }) => {
            const isUnlocked = cfg.levelNumber <= saveData.highestUnlocked;
            const isCurrent = cfg.levelNumber === saveData.highestUnlocked;
            const isBossMilestone = cfg.levelNumber === TOTAL_LEVELS || cfg.levelNumber % 50 === 0;
            const stars = saveData.levelStars[cfg.levelNumber] ?? 0;
            const leftPct = (x / MAP_WIDTH) * 100;
            const numTextSize =
              cfg.levelNumber >= 1000
                ? 'text-lg'
                : cfg.levelNumber >= 100
                  ? 'text-xl'
                  : 'text-2xl';

            return (
              <div
                key={cfg.levelNumber}
                style={{
                  left: `${leftPct}%`,
                  top: `${y}px`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center"
              >
                {/* Floating Sky-Blue Player Avatar Pin next to Active Level */}
                {isCurrent && (
                  <div className="animate-pin-bob absolute -left-[74px] sm:-left-[84px] -top-5 flex flex-col items-center pointer-events-none">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-b from-[#6fd2ff] to-[#2186eb] p-1 border-[3px] border-[#d6f3ff] shadow-[0_8px_18px_rgba(0,0,0,0.35)]">
                      <div className="w-full h-full rounded-xl bg-gradient-to-b from-[#e4f5ff] to-[#b8e2ff] flex items-center justify-center">
                        <User className="w-8 h-8 text-white fill-white drop-shadow-[0_1px_2px_rgba(33,134,235,0.45)]" />
                      </div>
                    </div>
                    <div className="w-5 h-5 -mt-1.5 rounded-full bg-gradient-to-b from-[#ff526b] to-[#b50e2b] border-2 border-[#ffc4ce] shadow-md" />
                  </div>
                )}

                {/* Radiant Halo Ring on Active Current Level (or unlocked Grand Level 1000) */}
                {(isCurrent || (cfg.levelNumber === TOTAL_LEVELS && isUnlocked)) && (
                  <div
                    className="pointer-events-none absolute -inset-2.5 rounded-full border-4 border-[#fff9c4]/90 shadow-[0_0_24px_rgba(255,245,157,0.95)]"
                    aria-hidden="true"
                  />
                )}

                {/* Hard / Super Hard / Milestone Boss Crest above special challenge nodes */}
                {cfg.difficulty !== 'normal' && (
                  <div
                    className={`-mb-2 z-20 px-2 py-0.5 rounded-full border-2 text-[9px] font-display font-bold text-white flex items-center gap-0.5 shadow-md whitespace-nowrap ${
                      !isUnlocked ? 'opacity-75 saturate-50' : ''
                    } ${
                      cfg.levelNumber === TOTAL_LEVELS
                        ? 'bg-gradient-to-b from-[#f59e0b] to-[#b45309] border-[#fef08a]'
                        : cfg.difficulty === 'super-hard'
                          ? 'bg-gradient-to-b from-[#ef4444] to-[#991b1b] border-[#fde047]'
                          : 'bg-gradient-to-b from-[#9333ea] to-[#581c87] border-[#e9d5ff]'
                    }`}
                  >
                    {cfg.levelNumber === TOTAL_LEVELS ? (
                      <>
                        <Crown className="w-3 h-3 text-yellow-200 fill-yellow-200" />
                        Finale 1000
                      </>
                    ) : isBossMilestone ? (
                      <>
                        <Crown className="w-3 h-3 text-amber-300 fill-amber-300" />
                        Boss Stage
                      </>
                    ) : cfg.difficulty === 'super-hard' ? (
                      <>
                        <Crown className="w-3 h-3 text-amber-300 fill-amber-300" />
                        Super Hard
                      </>
                    ) : (
                      <>
                        <Flame className="w-3 h-3 text-amber-300 fill-amber-300" />
                        Hard
                      </>
                    )}
                  </div>
                )}

                {/* Stepping-Stone Level Button (Locked until previous level is completed) */}
                <button
                  type="button"
                  aria-disabled={!isUnlocked}
                  onClick={() => {
                    if (!isUnlocked) {
                      triggerLockedFeedback(cfg.levelNumber);
                      return;
                    }
                    soundEngine.playSelect();
                    setPreviewLevelNum(cfg.levelNumber);
                  }}
                  title={
                    isUnlocked
                      ? `Level ${cfg.levelNumber}: ${cfg.boardPalette.name} · ${cfg.shapeName}`
                      : `Level ${cfg.levelNumber} is locked — Complete Level ${saveData.highestUnlocked} first`
                  }
                  className={`relative rounded-full flex items-center justify-center transition-transform duration-150 ${
                    shakingLevel === cfg.levelNumber ? 'animate-lock-shake' : ''
                  } ${
                    isCurrent || (cfg.levelNumber === TOTAL_LEVELS && isUnlocked)
                      ? 'w-16 h-16 sm:w-[72px] sm:h-[72px] border-[4px] border-[#fff5d6] shadow-[0_7px_0_#9e175b,0_12px_20px_rgba(0,0,0,0.35)] cursor-pointer hover:scale-108'
                      : isUnlocked
                        ? 'w-15 h-15 sm:w-16 sm:h-16 border-[3px] border-[#ffe3f2] shadow-[0_6px_0_#9e175b,0_9px_16px_rgba(0,0,0,0.3)] cursor-pointer hover:scale-108'
                        : 'w-14 h-14 sm:w-15 sm:h-15 border-[3px] border-[#e2d7f0] shadow-[0_5px_0_#433457,0_8px_14px_rgba(0,0,0,0.28)] cursor-not-allowed'
                  }`}
                  style={{
                    background: !isUnlocked
                      ? 'linear-gradient(180deg, #aa98bd 0%, #77638f 65%, #56456b 100%)'
                      : cfg.levelNumber === TOTAL_LEVELS
                        ? 'linear-gradient(180deg, #fde047 0%, #f59e0b 55%, #b45309 100%)'
                        : cfg.difficulty === 'super-hard'
                          ? 'linear-gradient(180deg, #ff546b 0%, #c8102e 65%, #8a0820 100%)'
                          : cfg.difficulty === 'hard'
                            ? 'linear-gradient(180deg, #b85cff 0%, #7c22d4 65%, #55129c 100%)'
                            : 'linear-gradient(180deg, #ff70b8 0%, #e02180 65%, #b81464 100%)',
                  }}
                >
                  {/* Top glossy white pill glare */}
                  <span
                    className={`pointer-events-none absolute top-1.5 left-3 right-3 h-2.5 rounded-full ${
                      isUnlocked ? 'bg-white/40' : 'bg-white/25'
                    }`}
                    aria-hidden="true"
                  />
                  <span
                    className={`relative font-display ${numTextSize} font-bold tabular-nums ${
                      isUnlocked
                        ? 'text-white drop-shadow-[0_2px_2px_rgba(95,0,45,0.75)]'
                        : 'text-white/75 drop-shadow-[0_2px_2px_rgba(35,20,55,0.7)]'
                    }`}
                  >
                    {cfg.levelNumber}
                  </span>

                  {/* Crisp Golden Padlock Badge on Locked Levels */}
                  {!isUnlocked && (
                    <span
                      className="pointer-events-none absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gradient-to-b from-[#ffe478] to-[#d98712] border-2 border-[#fff8d6] shadow-[0_3px_6px_rgba(0,0,0,0.4)] flex items-center justify-center"
                      aria-hidden="true"
                    >
                      <Lock className="w-3.5 h-3.5 text-[#542802] stroke-[2.75]" />
                    </span>
                  )}
                </button>

                {/* Scalloped Cream 3-Star Tray below completed levels */}
                {stars > 0 && (
                  <div className="-mt-2 px-2 py-0.5 rounded-full bg-[#fff5d6] border-2 border-[#e8c682] shadow-md flex items-center gap-0.5">
                    {[1, 2, 3].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= stars
                            ? 'text-[#ffb81c] fill-[#ffb81c]'
                            : 'text-[#d6be8d] fill-[#e6d5b3]'
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* PRE-LEVEL PLAY MODAL (Glossy Candy Card when clicking any level node) */}
      {previewLevel && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#14051f]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Level ${previewLevel.levelNumber}`}
        >
          <div
            className="w-full max-w-sm rounded-[32px] p-6 border-[4px] border-[#ffd6ec] shadow-2xl text-center relative"
            style={{
              background: 'linear-gradient(180deg, #ff8ac4 0%, #f04b98 30%, #7d2162 100%)',
            }}
          >
            <button
              type="button"
              onClick={() => setPreviewLevelNum(null)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-[#521442] hover:bg-[#6e1c59] border-2 border-pink-200/70 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close level preview"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="font-display text-3xl font-bold text-white drop-shadow-[0_3px_4px_rgba(80,0,40,0.65)]">
              Level {previewLevel.levelNumber}
            </div>
            <div className="flex items-center justify-center gap-2 text-xs font-bold text-pink-100 mt-1">
              <span
                className="w-3 h-3 rounded-full border border-white/80 inline-block"
                style={{ backgroundColor: previewLevel.boardPalette.bezelHex }}
              />
              <span>{previewLevel.boardPalette.name}</span>
              <span aria-hidden="true">·</span>
              <span>{previewLevel.shapeName}</span>
            </div>

            {previewLevel.difficulty !== 'normal' && (
              <div className="mt-2 inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-xs font-display font-bold text-white bg-black/35 border border-amber-300/70">
                {previewLevel.difficulty === 'super-hard' ? (
                  <>
                    <Crown className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                    Super Hard · {previewLevel.scoreMultiplier}x Points
                  </>
                ) : (
                  <>
                    <Flame className="w-3.5 h-3.5 text-amber-300 fill-amber-300" />
                    Hard Stage · {previewLevel.scoreMultiplier}x Points
                  </>
                )}
              </div>
            )}

            {/* Stars Earned Row */}
            <div className="flex items-center justify-center gap-2 my-3">
              {[1, 2, 3].map((i) => {
                const earned = i <= (saveData.levelStars[previewLevel.levelNumber] ?? 0);
                return (
                  <Star
                    key={i}
                    className={`w-7 h-7 ${
                      earned
                        ? 'text-amber-300 fill-amber-300 drop-shadow'
                        : 'text-white/25 fill-white/10'
                    }`}
                  />
                );
              })}
            </div>

            {/* Target Summary Box */}
            <div className="rounded-2xl bg-[#4d1344]/85 border-2 border-[#ffa3d5]/60 p-3.5 mb-5 flex items-center justify-around">
              <div className="flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-xl bg-white/15 border-2 border-white/50 shadow-inner flex items-center justify-center shrink-0">
                  <ObjectiveIcon objective={previewLevel.objective} size={36} />
                </div>
                <div className="text-left">
                  <div className="text-[10px] font-semibold text-pink-200">Goal</div>
                  <div className="font-display text-base font-bold text-white leading-tight">
                    {previewLevel.objective.label} (
                    {previewLevel.objective.target.toLocaleString()})
                  </div>
                </div>
              </div>
              <div className="w-px h-8 bg-white/15" />
              <div>
                <div className="text-[10px] font-semibold text-pink-200">Moves</div>
                <div className="font-display text-2xl font-bold text-white tabular-nums">
                  {previewLevel.moves}
                </div>
              </div>
            </div>

            {previewLevel.levelNumber <= saveData.highestUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSelect();
                  const targetNum = previewLevel.levelNumber;
                  setPreviewLevelNum(null);
                  onPlayLevel(targetNum);
                }}
                className="w-full py-3.5 rounded-full border-[3px] border-[#d9ffd6] shadow-[0_6px_0_#137a2b,0_10px_18px_rgba(0,0,0,0.35)] font-display text-2xl font-bold text-white cursor-pointer transition-transform hover:scale-[1.02] active:translate-y-0.5"
                style={{
                  background: 'linear-gradient(180deg, #48e563 0%, #19a837 100%)',
                }}
              >
                Play!
              </button>
            ) : (
              <div className="w-full py-3 rounded-full border-2 border-[#e2d7f0] bg-[#4b3b61] font-display text-base font-bold text-white/90 flex items-center justify-center gap-2">
                <Lock className="w-4 h-4 text-amber-300" />
                <span>Complete Level {saveData.highestUnlocked} to Unlock</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LOCKED LEVEL TOAST BANNER */}
      {lockedNotice !== null && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 max-w-[92vw] rounded-full bg-[#2b103a] border-2 border-[#ffd470] shadow-[0_10px_28px_rgba(0,0,0,0.5)] pl-4 pr-2 py-2 flex items-center gap-3"
        >
          <span className="w-7 h-7 rounded-full bg-gradient-to-b from-[#ffe478] to-[#d98712] border border-[#fff8d6] flex items-center justify-center shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#542802] stroke-[2.75]" />
          </span>
          <span className="text-xs sm:text-sm font-bold text-white leading-tight">
            Level {lockedNotice} is locked · Beat Lv. {saveData.highestUnlocked} first!
          </span>
          <button
            type="button"
            onClick={() => {
              setLockedNotice(null);
              jumpToLevel(saveData.highestUnlocked, true);
            }}
            className="px-3 py-1.5 rounded-full bg-gradient-to-b from-[#ff70b8] to-[#dc2682] border border-[#ffd6ec] text-white font-display font-bold text-xs whitespace-nowrap cursor-pointer hover:brightness-110 shrink-0"
          >
            Go to Lv. {saveData.highestUnlocked}
          </button>
        </div>
      )}
    </div>
  );
};
