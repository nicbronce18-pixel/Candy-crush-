import React from 'react';
import {
  ArrowRight,
  Crown,
  Map as MapIcon,
  Play,
  RotateCcw,
  Star,
} from 'lucide-react';
import { TOTAL_LEVELS } from '../game/levels';
import { LevelConfig } from '../game/types';

interface ResultModalProps {
  mode: 'won' | 'lost' | null;
  levelConfig: LevelConfig;
  score: number;
  stars: number;
  highScore: number;
  rewardedBusy?: boolean;
  rewardedNote?: string | null;
  onWatchRewardedAd?: () => void;
  onNextLevel: () => void;
  onReplay: () => void;
  onBackToMap: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  mode,
  levelConfig,
  score,
  stars,
  highScore,
  rewardedBusy = false,
  rewardedNote = null,
  onWatchRewardedAd,
  onNextLevel,
  onReplay,
  onBackToMap,
}) => {
  if (!mode) return null;

  const isWin = mode === 'won';
  const isGrandFinale = isWin && levelConfig.levelNumber >= TOTAL_LEVELS;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#14051f]/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isWin ? 'Level Complete' : 'Out of Moves'}
    >
      <div
        className="w-full max-w-md rounded-[32px] border-[4px] border-[#ffd6ec] shadow-2xl p-7 text-center"
        style={{
          background: 'linear-gradient(180deg, #ff8ac4 0%, #ee4a98 28%, #6d1c58 100%)',
        }}
      >
        <p className="text-xs font-bold text-pink-100 tracking-wide mb-1">
          Level {levelConfig.levelNumber} / {TOTAL_LEVELS} · {levelConfig.shapeName}
        </p>

        <h2 className="font-display text-4xl font-bold text-white drop-shadow-[0_3px_4px_rgba(90,0,45,0.65)] mb-2">
          {isGrandFinale ? 'Grand Champion!' : isWin ? 'Sugar Crush!' : 'Out of Moves'}
        </h2>

        {isGrandFinale && (
          <div className="inline-flex items-center gap-1.5 px-3 py-1 mb-3 rounded-full bg-amber-400 text-[#471703] font-display font-bold text-xs shadow">
            <Crown className="w-4 h-4 fill-amber-700 text-amber-800" />
            All 1,000 Saga Levels Conquered!
          </div>
        )}

        {/* Stars Row */}
        {isWin && (
          <div className="flex items-center justify-center gap-3 my-4">
            {[1, 2, 3].map((i) => {
              const earned = i <= stars;
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center rounded-full border-2 ${
                    i === 2 ? 'w-16 h-16 -mt-3' : 'w-12 h-12'
                  } ${
                    earned
                      ? 'bg-[#fff3c4] border-[#ffd24d] shadow-lg'
                      : 'bg-[#4f1343]/60 border-white/15'
                  }`}
                >
                  <Star
                    className={`${i === 2 ? 'w-10 h-10' : 'w-7 h-7'} ${
                      earned ? 'text-[#ffb703] fill-[#ffb703]' : 'text-white/25'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Score Summary */}
        <div className="rounded-2xl bg-[#47103f]/85 border-2 border-[#ffa6d5]/60 p-4 mb-5 flex items-center justify-around">
          <div>
            <div className="text-xs font-semibold text-pink-200">Score</div>
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {score.toLocaleString()}
            </div>
          </div>
          <div className="w-px h-9 bg-white/15" aria-hidden="true" />
          <div>
            <div className="text-xs font-semibold text-pink-200">Best</div>
            <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {Math.max(score, highScore).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Unity Rewarded Video Ad (+5 Extra Moves) on Out of Moves */}
        {!isWin && onWatchRewardedAd && (
          <div className="mb-4">
            <button
              type="button"
              disabled={rewardedBusy}
              onClick={onWatchRewardedAd}
              className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-full bg-gradient-to-b from-[#ffd952] to-[#f59e0b] border-2 border-[#fff3b0] shadow-[0_4px_0_#9a5b00] text-[#451a03] font-display font-bold text-sm transition-transform hover:scale-[1.02] disabled:opacity-60 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-[#451a03]" />
              {rewardedBusy ? 'Loading Unity Ad...' : 'Watch Unity Ad · +5 Moves'}
            </button>
            {rewardedNote && (
              <p className="mt-1.5 text-[11px] font-semibold text-pink-100/90">
                {rewardedNote}
              </p>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onBackToMap}
            className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-[#4a1442] hover:bg-[#611a57] border-2 border-pink-200/60 text-white font-display font-bold text-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            <MapIcon className="w-4 h-4" />
            Map
          </button>

          <button
            type="button"
            onClick={onReplay}
            className="flex items-center justify-center gap-1.5 px-5 py-3 rounded-full bg-gradient-to-b from-[#49c6ff] to-[#157be6] border-2 border-[#c2ecff] shadow-[0_4px_0_#0b4d9c] text-white font-display font-bold text-sm transition-transform hover:scale-105 whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {isWin ? 'Replay' : 'Try Again'}
          </button>

          {isWin && !isGrandFinale && (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex items-center justify-center gap-1.5 px-6 py-3 rounded-full bg-gradient-to-b from-[#4be364] to-[#18a636] border-2 border-[#d1ffcf] shadow-[0_4px_0_#0f6e24] text-white font-display font-bold text-sm transition-transform hover:scale-105 whitespace-nowrap cursor-pointer"
            >
              Next
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
