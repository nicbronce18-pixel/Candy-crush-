import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Star, X } from 'lucide-react';
import { getLevelConfig } from '../game/levels';
import { GameSaveData } from '../game/types';

interface LevelMapModalProps {
  open: boolean;
  currentLevel: number;
  saveData: GameSaveData;
  onSelectLevel: (levelNumber: number) => void;
  onClose: () => void;
}

const LEVELS_PER_PAGE = 20;

export const LevelMapModal: React.FC<LevelMapModalProps> = ({
  open,
  currentLevel,
  saveData,
  onSelectLevel,
  onClose,
}) => {
  const initialPage = Math.floor((currentLevel - 1) / LEVELS_PER_PAGE);
  const [page, setPage] = useState(initialPage);

  const pageLevels = useMemo(() => {
    const start = page * LEVELS_PER_PAGE + 1;
    return Array.from({ length: LEVELS_PER_PAGE }, (_, i) => getLevelConfig(start + i));
  }, [page]);

  if (!open) return null;

  const totalStars = Object.values(saveData.levelStars).reduce((sum, s) => sum + s, 0);
  const startNum = page * LEVELS_PER_PAGE + 1;
  const endNum = startNum + LEVELS_PER_PAGE - 1;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e0415]/85 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Endless Levels"
    >
      <div className="w-full max-w-3xl rounded-2xl bg-[#241033] border border-pink-300/20 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-white/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-tight">
              Endless Level Map
            </h2>
            <div className="flex items-center gap-2 text-xs text-pink-200/80 mt-0.5 tabular-nums">
              <span>Unlocked up to Level {saveData.highestUnlocked}</span>
              <span aria-hidden="true">·</span>
              <span>{totalStars} Stars Earned</span>
              <span aria-hidden="true">·</span>
              <span>Infinite Stages</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close level map"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Endless Page Switcher */}
        <div className="flex items-center justify-between px-6 py-3 bg-[#1c0b29] border-b border-white/10">
          <button
            type="button"
            disabled={page === 0}
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 disabled:opacity-35 disabled:cursor-not-allowed text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous 20
          </button>

          <span className="text-sm font-semibold text-pink-100 tabular-nums">
            Levels {startNum} – {endNum}
          </span>

          <button
            type="button"
            onClick={() => setPage((p) => p + 1)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            Next 20
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Level Grid */}
        <div className="p-6 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-3">
          {pageLevels.map((cfg) => {
            const isUnlocked = cfg.levelNumber <= saveData.highestUnlocked;
            const isCurrent = cfg.levelNumber === currentLevel;
            const stars = saveData.levelStars[cfg.levelNumber] ?? 0;

            return (
              <button
                key={cfg.levelNumber}
                type="button"
                disabled={!isUnlocked}
                onClick={() => {
                  onSelectLevel(cfg.levelNumber);
                  onClose();
                }}
                className={`group text-left rounded-xl p-3.5 border transition-transform duration-150 ${
                  isCurrent
                    ? 'bg-pink-600/35 border-pink-400 text-white'
                    : isUnlocked
                      ? 'bg-[#311745] hover:bg-[#3c1d54] border-white/10 hover:border-pink-300/40 text-white hover:-translate-y-0.5 cursor-pointer'
                      : 'bg-[#1a0b24] border-white/5 text-white/40 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-display text-lg font-bold tabular-nums">
                    Lv. {cfg.levelNumber}
                  </span>
                  {!isUnlocked ? (
                    <Lock className="w-4 h-4 text-white/35" />
                  ) : (
                    <div className="flex items-center gap-0.5" aria-label={`${stars} of 3 stars`}>
                      {[1, 2, 3].map((idx) => (
                        <Star
                          key={idx}
                          className={`w-3.5 h-3.5 ${
                            idx <= stars
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-white/20'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-xs font-medium text-pink-100/90 truncate">
                  {cfg.shapeName}
                </div>
                <div className="text-[11px] text-pink-200/60 truncate mt-0.5">
                  {cfg.objective.label} · {cfg.moves} moves
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
