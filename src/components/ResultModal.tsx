import React from 'react';
import { ArrowRight, RotateCcw, Star } from 'lucide-react';
import { LevelConfig } from '../game/types';

interface ResultModalProps {
  mode: 'won' | 'lost' | null;
  levelConfig: LevelConfig;
  score: number;
  stars: number;
  highScore: number;
  onNextLevel: () => void;
  onReplay: () => void;
}

export const ResultModal: React.FC<ResultModalProps> = ({
  mode,
  levelConfig,
  score,
  stars,
  highScore,
  onNextLevel,
  onReplay,
}) => {
  if (!mode) return null;

  const isWin = mode === 'won';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e0415]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={isWin ? 'Level Complete' : 'Out of Moves'}
    >
      <div className="w-full max-w-md rounded-2xl bg-[#271138] border border-pink-300/25 shadow-2xl p-7 text-center">
        <p className="text-xs font-semibold text-pink-300 tracking-wide mb-1">
          Level {levelConfig.levelNumber} · {levelConfig.shapeName}
        </p>

        <h2 className="font-display text-3xl font-bold text-white mb-4">
          {isWin ? 'Sugar Crush!' : 'Out of Moves'}
        </h2>

        {/* Stars Row */}
        {isWin && (
          <div className="flex items-center justify-center gap-3 mb-5">
            {[1, 2, 3].map((i) => {
              const earned = i <= stars;
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center rounded-full ${
                    i === 2 ? 'w-14 h-14 -mt-3' : 'w-11 h-11'
                  } ${earned ? 'bg-amber-400/20' : 'bg-white/5'}`}
                >
                  <Star
                    className={`${i === 2 ? 'w-9 h-9' : 'w-7 h-7'} ${
                      earned ? 'text-amber-400 fill-amber-400' : 'text-white/20'
                    }`}
                  />
                </div>
              );
            })}
          </div>
        )}

        {/* Score Summary */}
        <div className="rounded-xl bg-[#1b0b28] border border-white/10 p-4 mb-6 flex items-center justify-around">
          <div>
            <div className="text-xs text-pink-200/70">Score</div>
            <div className="font-display text-2xl font-bold text-white tabular-nums">
              {score.toLocaleString()}
            </div>
          </div>
          <div className="w-px h-9 bg-white/10" aria-hidden="true" />
          <div>
            <div className="text-xs text-pink-200/70">Best</div>
            <div className="font-display text-2xl font-bold text-amber-300 tabular-nums">
              {Math.max(score, highScore).toLocaleString()}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReplay}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {isWin ? 'Replay' : 'Try Again'}
          </button>

          {isWin && (
            <button
              type="button"
              onClick={onNextLevel}
              className="flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-pink-500 hover:bg-pink-400 text-white font-semibold text-sm transition-colors whitespace-nowrap cursor-pointer"
            >
              Next Level
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
