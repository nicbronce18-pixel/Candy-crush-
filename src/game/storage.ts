import { TOTAL_LEVELS } from './levels';
import {
  BoardAngleId,
  BoosterType,
  DifficultySetting,
  GameSaveData,
  SceneThemeId,
} from './types';

const STORAGE_KEY = 'sugar_crush_3d_save_v1';
const BEACH_DEFAULT_MIGRATION_KEY = 'sugar_crush_3d_beach_img_v2';

const DEFAULT_SAVE: GameSaveData = {
  highestUnlocked: 1,
  levelStars: {},
  levelHighScores: {},
  boosters: {
    hammer: 3,
    swap: 3,
    shuffle: 3,
  },
  preferredAngle: 'classic',
  sceneTheme: 'beach',
  difficultySetting: 'classic',
  muted: false,
  musicEnabled: true,
};

export function loadSaveData(): GameSaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(BEACH_DEFAULT_MIGRATION_KEY, '1');
      return { ...DEFAULT_SAVE, boosters: { ...DEFAULT_SAVE.boosters } };
    }
    const parsed = JSON.parse(raw) as Partial<GameSaveData>;
    let resolvedTheme: SceneThemeId = (parsed.sceneTheme as SceneThemeId) ?? 'beach';
    let migrated = false;
    if (!window.localStorage.getItem(BEACH_DEFAULT_MIGRATION_KEY)) {
      resolvedTheme = 'beach';
      migrated = true;
      window.localStorage.setItem(BEACH_DEFAULT_MIGRATION_KEY, '1');
    }
    const loaded: GameSaveData = {
      highestUnlocked: Math.min(TOTAL_LEVELS, Math.max(1, parsed.highestUnlocked ?? 1)),
      levelStars: parsed.levelStars ?? {},
      levelHighScores: parsed.levelHighScores ?? {},
      boosters: {
        hammer: parsed.boosters?.hammer ?? 3,
        swap: parsed.boosters?.swap ?? 3,
        shuffle: parsed.boosters?.shuffle ?? 3,
      },
      preferredAngle: (parsed.preferredAngle as BoardAngleId) ?? 'classic',
      sceneTheme: resolvedTheme,
      difficultySetting: (parsed.difficultySetting as DifficultySetting) ?? 'classic',
      muted: Boolean(parsed.muted),
      musicEnabled: parsed.musicEnabled ?? true,
    };
    if (migrated) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loaded));
    }
    return loaded;
  } catch {
    return { ...DEFAULT_SAVE, boosters: { ...DEFAULT_SAVE.boosters } };
  }
}

export function saveGameData(data: GameSaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function recordLevelVictory(
  current: GameSaveData,
  levelNumber: number,
  score: number,
  stars: number
): GameSaveData {
  const prevStars = current.levelStars[levelNumber] ?? 0;
  const prevHigh = current.levelHighScores[levelNumber] ?? 0;
  const isFirstClear = prevStars === 0;

  const updatedBoosters: Record<BoosterType, number> = { ...current.boosters };
  // Reward a bonus booster every 2 levels cleared across the 1,000-level Saga
  if (isFirstClear && levelNumber % 2 === 0) {
    const order: BoosterType[] = ['hammer', 'swap', 'shuffle'];
    const reward = order[(levelNumber / 2 - 1) % order.length];
    updatedBoosters[reward] = Math.min(9, updatedBoosters[reward] + 1);
  }

  const next: GameSaveData = {
    ...current,
    highestUnlocked: Math.min(TOTAL_LEVELS, Math.max(current.highestUnlocked, levelNumber + 1)),
    levelStars: {
      ...current.levelStars,
      [levelNumber]: Math.max(prevStars, stars),
    },
    levelHighScores: {
      ...current.levelHighScores,
      [levelNumber]: Math.max(prevHigh, score),
    },
    boosters: updatedBoosters,
  };
  saveGameData(next);
  return next;
}
