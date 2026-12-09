import React, { useEffect, useState } from 'react';
import {
  Check,
  Maximize2,
  Minimize2,
  Settings,
  Star,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { GameSaveData, SceneThemeId } from '../game/types';
import { soundEngine } from '../game/sound';

interface HomePageProps {
  saveData: GameSaveData;
  onOpenMap: () => void;
  onToggleMute: () => void;
  onChangeTheme: (theme: SceneThemeId) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  saveData,
  onOpenMap,
  onToggleMute,
  onChangeTheme,
}) => {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [isFs, setIsFs] = useState(false);

  useEffect(() => {
    const onFs = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleHomeFullScreen = () => {
    soundEngine.playSelect();
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
        setIsFs(true);
      } else {
        document.exitFullscreen?.().catch(() => {});
        setIsFs(false);
      }
    } catch {
      setIsFs((v) => !v);
    }
  };

  const totalStars = Object.values(saveData.levelStars).reduce((a, b) => a + b, 0);
  const levelsCleared = Object.values(saveData.levelStars).filter((s) => s > 0).length;
  const bestScore = Math.max(0, ...Object.values(saveData.levelHighScores));

  return (
    <div
      className="relative w-screen h-screen overflow-hidden flex flex-col items-center justify-between select-none"
      style={{
        background: 'linear-gradient(180deg, #3c9df0 0%, #7ad3ff 46%, #b8ecff 64%, #82c938 64%, #5ca824 100%)',
      }}
    >
      {/* Fairytale Candy Kingdom Illustrated Backdrop (Sky, Clouds, Castle, Hills, Golden Road, Candy Piles) */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="skyGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#3c9df0" />
            <stop offset="55%" stopColor="#83d6ff" />
            <stop offset="100%" stopColor="#d4f4ff" />
          </linearGradient>
          <linearGradient id="hillFar" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#b0e04d" />
            <stop offset="100%" stopColor="#72b92a" />
          </linearGradient>
          <linearGradient id="hillNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8ed435" />
            <stop offset="100%" stopColor="#4f981d" />
          </linearGradient>
          <linearGradient id="caramelRoad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f0dc63" />
            <stop offset="48%" stopColor="#cc9234" />
            <stop offset="100%" stopColor="#a4691c" />
          </linearGradient>
          <linearGradient id="castleGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#9d96ea" />
            <stop offset="100%" stopColor="#6f6bc7" />
          </linearGradient>
          <linearGradient id="waffleRoof" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#c47b35" />
            <stop offset="100%" stopColor="#854815" />
          </linearGradient>
        </defs>

        {/* Sky */}
        <rect width="1440" height="580" fill="url(#skyGrad)" />

        {/* Fluffy Clouds */}
        <g className="animate-cloud-slow" opacity="0.92">
          <path
            d="M110 250 C110 218 148 205 170 222 C185 190 245 190 262 222 C292 216 320 236 312 266 L108 266 Z"
            fill="#ffffff"
          />
          <path
            d="M1070 150 C1070 118 1112 104 1140 120 C1162 84 1235 84 1255 120 C1292 112 1330 138 1320 172 L1068 172 Z"
            fill="#ffffff"
          />
          <path
            d="M440 390 C440 368 470 356 492 370 C508 348 552 350 564 374 C584 370 604 388 598 408 L438 408 Z"
            fill="#ffffff"
            opacity="0.82"
          />
        </g>

        {/* Lavender Candy Castle Silhouette on Right Hill */}
        <g transform="translate(860, 250)">
          <rect x="65" y="135" width="230" height="195" fill="url(#castleGrad)" stroke="#ebe6ff" strokeWidth="6" />
          <rect x="30" y="95" width="76" height="215" fill="url(#castleGrad)" stroke="#ebe6ff" strokeWidth="5" />
          <polygon points="15,95 68,30 120,95" fill="#7c75d4" stroke="#ebe6ff" strokeWidth="5" />
          <rect x="260" y="45" width="84" height="265" fill="url(#castleGrad)" stroke="#ebe6ff" strokeWidth="5" />
          <path d="M255 45 L275 45 L275 68 L292 68 L292 45 L312 45 L312 68 L328 68 L328 45 L348 45 L348 80 L255 80 Z" fill="#8b84de" />
          {/* Waffle-cone Gatehouse */}
          <ellipse cx="145" cy="245" rx="68" ry="62" fill="#9a91e8" stroke="#f0ebff" strokeWidth="5" />
          <polygon points="72,210 145,128 218,210" fill="url(#waffleRoof)" stroke="#f6e3be" strokeWidth="5" />
          <path
            d="M118 265 C118 242 145 245 145 262 C145 245 172 242 172 265 C172 288 145 304 145 304 C145 304 118 288 118 265 Z"
            fill="#d9893d"
            stroke="#fff1d6"
            strokeWidth="4"
          />
        </g>

        {/* Rolling Green Candy Hills */}
        <path d="M0 545 Q380 475 760 540 T1440 505 L1440 900 L0 900 Z" fill="url(#hillFar)" />
        <path d="M0 610 Q420 535 880 615 T1440 575 L1440 900 L0 900 Z" fill="url(#hillNear)" />

        {/* Winding Golden Caramel Path */}
        <path
          d="M1010 535 C1070 568 1030 600 880 622 C730 644 505 688 455 770 C415 835 470 885 520 900 L995 900 C920 840 785 785 835 724 C885 662 1110 626 1115 568 C1118 545 1075 530 1010 535 Z"
          fill="url(#caramelRoad)"
        />

        {/* LEFT GLOSSY CANDY PILE */}
        <g transform="translate(30, 470)">
          {/* Green Chicle Pillow */}
          <rect x="130" y="25" width="115" height="115" rx="28" fill="#1dd83c" stroke="#fff6e8" strokeWidth="7" />
          <rect x="154" y="49" width="66" height="66" rx="16" fill="#63f57c" opacity="0.45" />
          {/* Yellow Lemon Drop */}
          <ellipse cx="95" cy="95" rx="68" ry="82" fill="#ffd90f" stroke="#fff6e8" strokeWidth="7" />
          <ellipse cx="75" cy="68" rx="18" ry="30" fill="#ffffff" opacity="0.5" transform="rotate(-18 75 68)" />
          {/* Purple Grape Cluster */}
          <g transform="translate(230, 125)">
            <circle cx="0" cy="-34" r="36" fill="#c329ff" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="34" cy="-14" r="36" fill="#b01cf0" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="-34" cy="-14" r="36" fill="#c329ff" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="24" cy="26" r="36" fill="#a212e0" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="-24" cy="26" r="36" fill="#b822f5" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="0" cy="4" r="34" fill="#d14eff" />
          </g>
          {/* Red-White Striped Sphere */}
          <g transform="translate(108, 198)">
            <circle cx="0" cy="0" r="68" fill="#ff1e42" stroke="#fff6e8" strokeWidth="7" />
            <path d="M-54 -34 Q0 -52 54 -34" stroke="#ffffff" strokeWidth="14" fill="none" strokeLinecap="round" />
            <path d="M-64 4 Q0 -12 64 4" stroke="#ffffff" strokeWidth="14" fill="none" strokeLinecap="round" />
            <path d="M-50 40 Q0 24 50 40" stroke="#ffffff" strokeWidth="13" fill="none" strokeLinecap="round" />
          </g>
          {/* Blue Lollipop Sphere */}
          <g transform="translate(222, 196)">
            <circle cx="0" cy="0" r="62" fill="#1788ff" stroke="#fff6e8" strokeWidth="7" />
            <ellipse cx="0" cy="0" rx="56" ry="20" fill="#5eb7ff" opacity="0.55" />
            <ellipse cx="-22" cy="-24" rx="18" ry="11" fill="#ffffff" opacity="0.65" transform="rotate(-25 -22 -24)" />
          </g>
          {/* Orange Oval Lozenge */}
          <g transform="translate(318, 224) rotate(14)">
            <ellipse cx="0" cy="0" rx="46" ry="68" fill="#ff8412" stroke="#fff6e8" strokeWidth="7" />
            <ellipse cx="0" cy="0" rx="28" ry="44" fill="#ffaa42" opacity="0.6" />
          </g>
          {/* Chocolate Sprinkle Color Bomb */}
          <g transform="translate(328, 304)">
            <circle cx="0" cy="0" r="56" fill="#472010" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="-22" cy="-20" r="7" fill="#ff274b" />
            <circle cx="8" cy="-28" r="7" fill="#ffe119" />
            <circle cx="28" cy="-8" r="7" fill="#23dc45" />
            <circle cx="-8" cy="4" r="7" fill="#2692ff" />
            <circle cx="18" cy="22" r="7" fill="#ff7ef5" />
            <circle cx="-26" cy="18" r="7" fill="#ff8b14" />
            <circle cx="0" cy="30" r="6" fill="#ffffff" />
          </g>
        </g>

        {/* RIGHT GLOSSY CANDY PILE */}
        <g transform="translate(1020, 560)">
          {/* Chocolate Sprinkle Color Bomb */}
          <g transform="translate(110, 145)">
            <circle cx="0" cy="0" r="58" fill="#472010" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="-24" cy="-16" r="7" fill="#ff274b" />
            <circle cx="10" cy="-26" r="7" fill="#ffe119" />
            <circle cx="26" cy="-4" r="7" fill="#23dc45" />
            <circle cx="-6" cy="8" r="7" fill="#2692ff" />
            <circle cx="16" cy="24" r="7" fill="#ff7ef5" />
            <circle cx="-24" cy="22" r="7" fill="#ff8b14" />
          </g>
          {/* Purple Grape Cluster */}
          <g transform="translate(215, 195)">
            <circle cx="0" cy="-30" r="32" fill="#c329ff" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="30" cy="-10" r="32" fill="#b01cf0" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="-30" cy="-10" r="32" fill="#c329ff" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="20" cy="24" r="32" fill="#a212e0" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="-20" cy="24" r="32" fill="#b822f5" stroke="#fff6e8" strokeWidth="6" />
            <circle cx="0" cy="4" r="30" fill="#d14eff" />
          </g>
          {/* Blue Sphere */}
          <g transform="translate(295, 115)">
            <circle cx="0" cy="0" r="58" fill="#1788ff" stroke="#fff6e8" strokeWidth="7" />
            <ellipse cx="-20" cy="-20" rx="16" ry="10" fill="#ffffff" opacity="0.65" transform="rotate(-25 -20 -20)" />
          </g>
          {/* Red-White Striped Sphere */}
          <g transform="translate(310, 210)">
            <circle cx="0" cy="0" r="64" fill="#ff1e42" stroke="#fff6e8" strokeWidth="7" />
            <path d="M-50 -28 Q0 -44 50 -28" stroke="#ffffff" strokeWidth="13" fill="none" strokeLinecap="round" />
            <path d="M-58 6 Q0 -10 58 6" stroke="#ffffff" strokeWidth="13" fill="none" strokeLinecap="round" />
            <path d="M-44 38 Q0 24 44 38" stroke="#ffffff" strokeWidth="12" fill="none" strokeLinecap="round" />
          </g>
          {/* Foreground Yellow Drop & Blue Ball on Grass */}
          <g transform="translate(60, 265) rotate(-32)">
            <ellipse cx="0" cy="0" rx="34" ry="48" fill="#ffd90f" stroke="#fff6e8" strokeWidth="5" />
          </g>
          <g transform="translate(132, 285)">
            <circle cx="0" cy="0" r="44" fill="#1788ff" stroke="#fff6e8" strokeWidth="5" />
            <ellipse cx="-14" cy="-14" rx="12" ry="7" fill="#ffffff" opacity="0.6" transform="rotate(-25 -14 -14)" />
          </g>
        </g>
      </svg>

      {/* HANGING CANDY CRUSH APP LOGO ON BRAIDED ROPE */}
      <div className="relative z-10 flex flex-col items-center animate-sign-sway">
        {/* Braided Rope */}
        <div
          className="w-2.5 h-10 sm:h-14 rounded-b-full shadow-md"
          style={{
            background:
              'repeating-linear-gradient(45deg, #9c622b, #9c622b 5px, #c98a4a 5px, #c98a4a 10px)',
          }}
        />
        {/* Golden App Logo Medallion */}
        <div className="relative -mt-2 flex flex-col items-center">
          {/* Rope Eyelet Ring */}
          <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10 w-8 h-8 rounded-full bg-[#fff4d8] border-[3px] border-[#e8b84b] shadow flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-[#60a8e6] border-2 border-[#a87039]" />
          </div>
          <div className="w-48 h-48 sm:w-56 sm:h-56 rounded-[22%] overflow-hidden shadow-[0_16px_36px_rgba(32,58,88,0.48),0_0_26px_rgba(255,224,102,0.45)] ring-[3px] ring-[#ffe27a]/90">
            <img
              src="/assets/aistudio/file_00000000b4fc821180b6a5c3d13531eb_cde72e20.png"
              alt="Candy Crush App Logo"
              className="w-full h-full object-cover scale-[1.03]"
              draggable={false}
            />
          </div>
        </div>
      </div>

      {/* CENTER GLOSSY CANDY ACTION BUTTON */}
      <div className="relative z-10 flex flex-col items-center my-2">
        <button
          type="button"
          onClick={() => {
            soundEngine.playSelect();
            onOpenMap();
          }}
          className="group relative w-64 sm:w-72 py-3.5 px-8 rounded-full border-[3px] border-[#ffcce6] shadow-[0_8px_0_#a8185d,0_14px_24px_rgba(0,0,0,0.3)] active:translate-y-1 active:shadow-[0_4px_0_#a8185d] transition-transform cursor-pointer overflow-hidden"
          style={{
            background: 'linear-gradient(180deg, #ff70b8 0%, #f02888 55%, #d1176e 100%)',
          }}
        >
          {/* Glossy Top Specular Highlight */}
          <span
            className="pointer-events-none absolute top-1.5 left-6 right-6 h-3.5 rounded-full bg-white/40"
            aria-hidden="true"
          />
          <span className="relative font-display text-3xl font-bold text-white tracking-wide drop-shadow-[0_2px_3px_rgba(110,0,50,0.65)]">
            Play!
          </span>
        </button>
      </div>

      {/* CHEERFUL WAVING CANDY MASCOT CUTOUT AT BOTTOM CENTER (matching Image 2!) */}
      <div className="relative z-10 flex flex-col items-center -mb-2 pointer-events-none">
        <div className="animate-mascot-bounce">
          <svg width="168" height="156" viewBox="0 0 180 170" aria-hidden="true">
            {/* Paper cutout outline shadow */}
            <g filter="drop-shadow(0px 6px 8px rgba(40,20,0,0.35))">
              {/* Hair pigtails */}
              <path d="M46 72 C22 68 18 92 40 94" fill="#ffcf40" stroke="#fff6e0" strokeWidth="6" />
              <path d="M134 72 C158 68 162 92 140 94" fill="#ffcf40" stroke="#fff6e0" strokeWidth="6" />
              {/* Waving hands */}
              <circle cx="34" cy="94" r="14" fill="#ffd2c2" stroke="#fff6e0" strokeWidth="5" />
              <circle cx="146" cy="94" r="14" fill="#ffd2c2" stroke="#fff6e0" strokeWidth="5" />
              {/* Shoes */}
              <ellipse cx="74" cy="148" rx="14" ry="9" fill="#e6357d" stroke="#fff6e0" strokeWidth="4" />
              <ellipse cx="106" cy="148" rx="14" ry="9" fill="#e6357d" stroke="#fff6e0" strokeWidth="4" />
              {/* Pink plaid candy dress & body */}
              <path
                d="M52 74 C52 38 128 38 128 74 L142 136 C114 146 66 146 38 136 Z"
                fill="#ff9cb8"
                stroke="#fff6e0"
                strokeWidth="6"
              />
              {/* Face skin upper half */}
              <path d="M56 76 C56 42 124 42 124 76 L124 94 L56 94 Z" fill="#ffe1d6" />
              {/* Red hair bow */}
              <polygon points="90,34 70,22 72,44" fill="#ef2b48" stroke="#fff6e0" strokeWidth="3" />
              <polygon points="90,34 110,22 108,44" fill="#ef2b48" stroke="#fff6e0" strokeWidth="3" />
              <circle cx="90" cy="34" r="6" fill="#ff667e" />
              {/* Happy eyes */}
              <path d="M68 68 Q75 58 82 68" stroke="#3b1d12" strokeWidth="3.5" fill="none" strokeLinecap="round" />
              <path d="M98 68 Q105 58 112 68" stroke="#3b1d12" strokeWidth="3.5" fill="none" strokeLinecap="round" />
              {/* Cute rosy nose */}
              <ellipse cx="90" cy="70" rx="5" ry="3.5" fill="#ff9eb5" />
              {/* Big cheerful laugh */}
              <path d="M76 76 Q90 80 104 76 C103 98 77 98 76 76 Z" fill="#591722" />
              <rect x="85" y="77" width="10" height="7" rx="2" fill="#ffffff" />
              <ellipse cx="90" cy="91" rx="8" ry="4.5" fill="#ff6b8b" />
              {/* White collar & buttons */}
              <polygon points="90,96 76,108 90,104 104,108" fill="#ffffff" />
              <circle cx="90" cy="116" r="4" fill="#ffffff" />
              <circle cx="90" cy="128" r="4" fill="#ffffff" />
            </g>
          </svg>
        </div>
        {/* Wooden Cutout Stand Stick */}
        <div className="w-2.5 h-8 bg-[#8a4d1e] border-x border-[#592c0c] -mt-3" />
      </div>

      {/* TOP-RIGHT GLOSSY FULL SCREEN BUTTON */}
      <button
        type="button"
        onClick={toggleHomeFullScreen}
        aria-label={isFs ? 'Exit Full Screen' : 'Full Screen'}
        title={isFs ? 'Exit Full Screen' : 'Full Screen Mode'}
        className="fixed top-4 right-4 sm:top-6 sm:right-6 z-20 w-12 h-12 rounded-full border-[3px] border-[#bce8ff] shadow-[0_6px_14px_rgba(0,0,0,0.35),inset_0_3px_6px_rgba(255,255,255,0.55)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        style={{
          background: 'linear-gradient(180deg, #42c2ff 0%, #1577e0 100%)',
        }}
      >
        {isFs ? (
          <Minimize2 className="w-5 h-5 text-white drop-shadow" />
        ) : (
          <Maximize2 className="w-5 h-5 text-white drop-shadow" />
        )}
      </button>

      {/* BOTTOM-LEFT GLOSSY PINK SETTINGS ORB */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playSelect();
          setStatsOpen(false);
          setSettingsOpen((s) => !s);
        }}
        aria-label="Home Settings"
        title="Settings & 3D Scene Theme"
        className="fixed bottom-4 left-4 sm:bottom-6 sm:left-6 z-20 w-13 h-13 sm:w-14 sm:h-14 rounded-full border-[3px] border-[#ffd6ec] shadow-[0_6px_14px_rgba(0,0,0,0.38),inset_0_3px_6px_rgba(255,255,255,0.65)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        style={{
          background: 'linear-gradient(180deg, #ff79be 0%, #e02482 100%)',
        }}
      >
        <Settings className="w-7 h-7 text-white drop-shadow" />
      </button>

      {/* BOTTOM-RIGHT GLOSSY BLUE PROGRESS CHECKMARK ORB */}
      <button
        type="button"
        onClick={() => {
          soundEngine.playSelect();
          setSettingsOpen(false);
          setStatsOpen((s) => !s);
        }}
        aria-label="Kingdom Progress"
        title="Kingdom Progress & Stats"
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-20 w-13 h-13 sm:w-14 sm:h-14 rounded-full border-[3px] border-[#9be3ff] shadow-[0_6px_14px_rgba(0,0,0,0.38),inset_0_3px_6px_rgba(255,255,255,0.45)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
        style={{
          background: 'linear-gradient(180deg, #1d75c9 0%, #0d4685 100%)',
        }}
      >
        <Check className="w-7 h-7 text-[#4ade80] stroke-[3.5] drop-shadow" />
      </button>

      {/* Settings Popover */}
      {settingsOpen && (
        <div
          className="fixed bottom-22 left-4 sm:left-6 z-30 w-68 rounded-2xl bg-[#2a1038] border-2 border-pink-300/50 shadow-2xl p-4"
          role="dialog"
          aria-label="Settings"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-display text-lg font-bold text-white">Game Settings</span>
            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onToggleMute}
              className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer"
            >
              <span>Sound Effects</span>
              {saveData.muted ? (
                <VolumeX className="w-4 h-4 text-white/55" />
              ) : (
                <Volume2 className="w-4 h-4 text-pink-300" />
              )}
            </button>

            <div className="rounded-xl bg-white/8 p-2.5">
              <div className="text-[11px] font-semibold text-pink-200 mb-2">
                Play Page 3D Backdrop
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeTheme('meadow')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    saveData.sceneTheme === 'meadow'
                      ? 'bg-emerald-500 text-white'
                      : 'bg-white/10 text-white/75 hover:bg-white/15'
                  }`}
                >
                  Sunny Meadow
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTheme('factory')}
                  className={`py-1.5 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                    saveData.sceneTheme === 'factory'
                      ? 'bg-pink-500 text-white'
                      : 'bg-white/10 text-white/75 hover:bg-white/15'
                  }`}
                >
                  Candy Factory
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Kingdom Stats Popover */}
      {statsOpen && (
        <div
          className="fixed bottom-22 right-4 sm:right-6 z-30 w-68 rounded-2xl bg-[#182c54] border-2 border-sky-300/50 shadow-2xl p-4"
          role="dialog"
          aria-label="Kingdom Progress"
        >
          <div className="flex items-center justify-between mb-3">
            <span className="font-display text-lg font-bold text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-300" />
              Kingdom Stats
            </span>
            <button
              type="button"
              onClick={() => setStatsOpen(false)}
              className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-xl bg-white/10 p-2.5">
              <div className="text-[11px] text-sky-200">Saga Progress</div>
              <div className="font-display text-lg font-bold text-white tabular-nums">
                {saveData.highestUnlocked} / 1000
              </div>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <div className="text-[11px] text-sky-200">Stars Earned</div>
              <div className="font-display text-xl font-bold text-amber-300 tabular-nums flex items-center justify-center gap-1">
                <Star className="w-4 h-4 fill-amber-300" />
                {totalStars}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <div className="text-[11px] text-sky-200">Stages Won</div>
              <div className="font-display text-xl font-bold text-emerald-300 tabular-nums">
                {levelsCleared}
              </div>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <div className="text-[11px] text-sky-200">Top Score</div>
              <div className="font-display text-lg font-bold text-white tabular-nums">
                {bestScore.toLocaleString()}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
