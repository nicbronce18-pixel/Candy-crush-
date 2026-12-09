import React, { useEffect, useRef, useState } from 'react';

interface LoadingScreenProps {
  mode: 'app' | 'level';
  levelNumber?: number;
  shapeName?: string;
  paletteName?: string;
  onComplete: () => void;
}

const LOADING_CANDIES = [
  {
    id: 'red',
    label: 'Cherry Red',
    gradient: 'radial-gradient(circle at 32% 28%, #ff99ac 0%, #ff0836 52%, #9e001f 100%)',
    border: '#ffb8c6',
    shape: 'rounded-full',
  },
  {
    id: 'blue',
    label: 'Sky Blue',
    gradient: 'radial-gradient(circle at 32% 28%, #a6e9ff 0%, #00aeff 52%, #0058b8 100%)',
    border: '#c7f1ff',
    shape: 'rounded-full',
  },
  {
    id: 'yellow',
    label: 'Golden Yellow',
    gradient: 'radial-gradient(circle at 32% 28%, #fff7a3 0%, #ffd000 52%, #c47a00 100%)',
    border: '#fff1a8',
    shape: 'rounded-[42%_42%_50%_50%]',
  },
  {
    id: 'green',
    label: 'Lime Green',
    gradient: 'radial-gradient(circle at 32% 28%, #baff9e 0%, #32eb14 52%, #138a00 100%)',
    border: '#ccffbd',
    shape: 'rounded-xl',
  },
  {
    id: 'purple',
    label: 'Royal Purple',
    gradient: 'radial-gradient(circle at 32% 28%, #e4b5ff 0%, #981aff 52%, #520099 100%)',
    border: '#ebccff',
    shape: 'rounded-full',
  },
  {
    id: 'pink',
    label: 'Hot Pink',
    gradient: 'radial-gradient(circle at 32% 28%, #ffb8e2 0%, #ff1493 52%, #a8005b 100%)',
    border: '#ffcceb',
    shape: 'rounded-full',
  },
] as const;

function getLoadingStatusText(mode: 'app' | 'level', progress: number): string {
  if (mode === 'level') {
    if (progress < 45) return 'Arranging 3D candies...';
    if (progress < 85) return 'Polishing sugar tiles...';
    return 'Ready to crush!';
  }
  if (progress < 28) return 'Polishing 3D candies...';
  if (progress < 60) return 'Building Candy Kingdom...';
  if (progress < 88) return 'Mixing sweet boosters...';
  return 'Ready to play!';
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  mode,
  levelNumber,
  shapeName,
  paletteName,
  onComplete,
}) => {
  const [progress, setProgress] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    completedRef.current = false;
    setProgress(0);
    setFadingOut(false);

    const durationMs = mode === 'app' ? 1850 : 720;
    const startTime = performance.now();
    let rafId = 0;
    let fadeTimer = 0;
    let fontsReady = mode === 'level';

    if (mode === 'app' && typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready
        .then(() => {
          fontsReady = true;
        })
        .catch(() => {
          fontsReady = true;
        });
    } else {
      fontsReady = true;
    }

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / durationMs);
      // Smooth ease-out curve with lively middle acceleration
      const eased = 1 - Math.pow(1 - rawT, 2.35);
      const cappedPct = !fontsReady && eased > 0.92 ? 92 : Math.round(eased * 100);
      setProgress(cappedPct);

      if (rawT < 1 || !fontsReady) {
        rafId = window.requestAnimationFrame(tick);
      } else if (!completedRef.current) {
        completedRef.current = true;
        setProgress(100);
        fadeTimer = window.setTimeout(() => {
          setFadingOut(true);
          fadeTimer = window.setTimeout(() => {
            onCompleteRef.current();
          }, 320);
        }, 160);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (fadeTimer) window.clearTimeout(fadeTimer);
    };
  }, [mode, levelNumber]);

  const statusText = getLoadingStatusText(mode, progress);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none px-5 transition-all duration-300 ${
        fadingOut ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          mode === 'app'
            ? 'radial-gradient(circle at 50% 38%, #ff99d6 0%, #e6399b 44%, #6a1266 100%)'
            : 'radial-gradient(circle at 50% 42%, #ff7ec8 0%, #c82285 48%, #470d4a 100%)',
      }}
      role="status"
      aria-live="polite"
      aria-label={mode === 'app' ? 'Loading Sugar Crush 3D' : `Loading Level ${levelNumber ?? ''}`}
    >
      {/* Rotating Dreamy Sunburst Rays Behind Centerpiece */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-25"
        aria-hidden="true"
      >
        <div
          className="w-[150vmax] h-[150vmax] animate-sunburst-spin"
          style={{
            background:
              'repeating-conic-gradient(from 0deg, rgba(255,245,214,0.45) 0deg 12deg, transparent 12deg 24deg)',
          }}
        />
      </div>

      {/* Soft Glowing Halo Behind Logo */}
      <div
        className="pointer-events-none absolute w-[420px] h-[420px] rounded-full opacity-55"
        style={{
          background:
            'radial-gradient(circle, rgba(255,235,168,0.75) 0%, rgba(255,112,184,0.22) 52%, transparent 72%)',
        }}
        aria-hidden="true"
      />

      {/* CENTER CONTENT */}
      <div className="relative z-10 w-full max-w-md flex flex-col items-center text-center">
        {mode === 'app' ? (
          /* Official App Logo Centerpiece */
          <div className="mb-7 flex flex-col items-center animate-sign-sway">
            <div className="relative w-44 h-44 sm:w-52 sm:h-52 rounded-[22%] overflow-hidden shadow-[0_18px_42px_rgba(45,6,38,0.58),0_0_28px_rgba(255,216,92,0.5)] ring-[3px] ring-[#ffe27a]/85">
              <img
                src="/assets/aistudio/file_00000000b4fc821180b6a5c3d13531eb_cde72e20.png"
                alt="Candy Crush App Logo"
                className="w-full h-full object-cover scale-[1.03]"
                draggable={false}
              />
            </div>
          </div>
        ) : (
          /* Crisp Level Loading Header with App Logo Emblem */
          <div className="mb-7 flex flex-col items-center">
            <div className="mb-3 w-18 h-18 sm:w-20 sm:h-20 rounded-[22%] overflow-hidden shadow-[0_10px_24px_rgba(45,6,38,0.55),0_0_18px_rgba(255,216,92,0.45)] ring-2 ring-[#ffe27a]/85">
              <img
                src="/assets/aistudio/file_00000000b4fc821180b6a5c3d13531eb_cde72e20.png"
                alt="Candy Crush App Logo"
                className="w-full h-full object-cover scale-[1.03]"
                draggable={false}
              />
            </div>
            <div
              className="font-display text-5xl sm:text-6xl font-bold tracking-tight"
              style={{
                color: '#ffda47',
                WebkitTextStroke: '2.5px #8a3500',
                textShadow: '0 5px 0 #692300, 0 12px 22px rgba(45,6,38,0.55)',
              }}
            >
              Level {levelNumber}
            </div>
            {(paletteName || shapeName) && (
              <div className="mt-2 text-sm font-bold text-[#ffe6f4] drop-shadow-[0_2px_4px_rgba(60,0,40,0.65)]">
                {[paletteName, shapeName].filter(Boolean).join(' · ')}
              </div>
            )}
          </div>
        )}

        {/* Six Vibrant Bouncing 3D-Glossy Candies */}
        <div className="flex items-center justify-center gap-3 sm:gap-3.5 mb-7" aria-hidden="true">
          {LOADING_CANDIES.map((candy, idx) => (
            <div
              key={candy.id}
              className={`relative w-9 h-9 sm:w-11 sm:h-11 ${candy.shape} border-2 shadow-[0_6px_14px_rgba(40,0,35,0.45),inset_0_-4px_6px_rgba(0,0,0,0.22)] animate-candy-wave`}
              style={{
                background: candy.gradient,
                borderColor: candy.border,
                animationDelay: `${idx * 100}ms`,
              }}
            >
              <span className="absolute top-1 left-1.5 w-3.5 h-2 rounded-full bg-white/75 -rotate-18" />
            </div>
          ))}
        </div>

        {/* Glossy Candy-Cane Progress Bar */}
        <div className="w-full max-w-[320px] sm:max-w-[360px]">
          <div
            role="progressbar"
            aria-valuenow={progress}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Loading progress"
            className="relative h-8 sm:h-9 w-full rounded-full p-1 bg-[#4b1047] border-[3px] border-[#ffd6ec] shadow-[0_10px_24px_rgba(35,4,32,0.55),inset_0_4px_8px_rgba(20,0,22,0.65)] overflow-hidden"
          >
            {/* Filling Glossy Gradient Bar */}
            <div
              className="relative h-full rounded-full overflow-hidden shadow-[0_0_16px_rgba(255,212,71,0.55)]"
              style={{
                width: `${Math.max(8, progress)}%`,
                background:
                  'linear-gradient(180deg, #74ebff 0%, #1eb8ff 48%, #0077e6 100%)',
                transition: 'width 90ms linear',
              }}
            >
              {/* Moving Diagonal Candy-Cane Stripes */}
              <div
                className="absolute inset-0 w-[calc(100%+32px)] opacity-35 animate-stripe-slide"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(-45deg, rgba(255,255,255,0.85) 0px, rgba(255,255,255,0.85) 10px, transparent 10px, transparent 22px)',
                }}
              />
              {/* Specular Top Glare */}
              <div className="absolute top-0.5 left-2 right-2 h-2 rounded-full bg-white/55" />
            </div>

            {/* Crisp Centered Percentage */}
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="font-display text-sm sm:text-base font-bold text-white tabular-nums drop-shadow-[0_2px_3px_rgba(30,0,40,0.9)]">
                {progress}%
              </span>
            </div>
          </div>

          <p className="mt-3 font-display text-sm sm:text-base font-bold text-[#fff3fa] drop-shadow-[0_2px_4px_rgba(55,0,45,0.75)]">
            {statusText}
          </p>
        </div>
      </div>
    </div>
  );
};
