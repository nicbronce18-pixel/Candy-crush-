import {
  BoardPalette,
  CANDY_COLORS,
  CandyColor,
  DifficultySetting,
  DifficultyTier,
  LevelConfig,
  LevelObjective,
  StarterSpecial,
} from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const TOTAL_LEVELS = 1000;
export const LEVELS_PER_CHAPTER = 10;
export const TOTAL_CHAPTERS = TOTAL_LEVELS / LEVELS_PER_CHAPTER; // 100 Chapters x 10 Levels = 1,000 Levels

export interface SagaWorldTheme {
  name: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  hillFar: string;
  hillNear: string;
  valleyTop: string;
  valleyBottom: string;
  ribbonStripe: string;
}

export const SAGA_WORLDS: SagaWorldTheme[] = [
  {
    name: 'Candy Town',
    skyTop: '#f5a638',
    skyMid: '#ffd978',
    skyBottom: '#fff4bf',
    hillFar: '#69a82b',
    hillNear: '#84be3c',
    valleyTop: '#e8f08c',
    valleyBottom: '#d2e479',
    ribbonStripe: '#ff73c6',
  },
  {
    name: 'Strawberry Falls',
    skyTop: '#f472b6',
    skyMid: '#fbcfe8',
    skyBottom: '#fff1f7',
    hillFar: '#4ea855',
    hillNear: '#74c66b',
    valleyTop: '#ffe3ef',
    valleyBottom: '#f7c6dd',
    ribbonStripe: '#e11d74',
  },
  {
    name: 'Minty Lagoon',
    skyTop: '#38bdf8',
    skyMid: '#a5f3fc',
    skyBottom: '#ecfeff',
    hillFar: '#1e9e7b',
    hillNear: '#34c49b',
    valleyTop: '#c4f7e4',
    valleyBottom: '#99ebd0',
    ribbonStripe: '#0ea5e9',
  },
  {
    name: 'Amethyst Peaks',
    skyTop: '#7c3aed',
    skyMid: '#c4b5fd',
    skyBottom: '#f5f3ff',
    hillFar: '#6d3fa8',
    hillNear: '#8c5cc9',
    valleyTop: '#e5d4ff',
    valleyBottom: '#cfbaf5',
    ribbonStripe: '#d946ef',
  },
  {
    name: 'Caramel Canyon',
    skyTop: '#ea580c',
    skyMid: '#fdba74',
    skyBottom: '#fff7ed',
    hillFar: '#b56727',
    hillNear: '#d6833c',
    valleyTop: '#fde3a7',
    valleyBottom: '#f5cb78',
    ribbonStripe: '#f97316',
  },
  {
    name: 'Gumball Glade',
    skyTop: '#2563eb',
    skyMid: '#93c5fd',
    skyBottom: '#eff6ff',
    hillFar: '#3f9c4f',
    hillNear: '#5ebd6c',
    valleyTop: '#d7f7a3',
    valleyBottom: '#b8e878',
    ribbonStripe: '#ec4899',
  },
  {
    name: 'Lollipop Gardens',
    skyTop: '#ec4899',
    skyMid: '#f9a8d4',
    skyBottom: '#fdf2f8',
    hillFar: '#5ea82e',
    hillNear: '#85cc49',
    valleyTop: '#f8e69a',
    valleyBottom: '#e5d277',
    ribbonStripe: '#a855f7',
  },
  {
    name: 'Frosting Fortress',
    skyTop: '#0284c7',
    skyMid: '#7dd3fc',
    skyBottom: '#f0f9ff',
    hillFar: '#4c88b8',
    hillNear: '#6ea8d6',
    valleyTop: '#dff4ff',
    valleyBottom: '#bee6fc',
    ribbonStripe: '#38bdf8',
  },
  {
    name: 'Starlight Spire',
    skyTop: '#4338ca',
    skyMid: '#818cf8',
    skyBottom: '#e0e7ff',
    hillFar: '#4e3c8c',
    hillNear: '#6c56b3',
    valleyTop: '#ddd6fe',
    valleyBottom: '#c4b5fd',
    ribbonStripe: '#f43f5e',
  },
  {
    name: 'Grand Sugar Citadel',
    skyTop: '#d97706',
    skyMid: '#fcd34d',
    skyBottom: '#fef9c3',
    hillFar: '#9a3412',
    hillNear: '#c2410c',
    valleyTop: '#fef08a',
    valleyBottom: '#fde047',
    ribbonStripe: '#e11d48',
  },
];

export function getChapterWorld(chapterIndex: number): SagaWorldTheme {
  const safe = Math.max(0, Math.floor(chapterIndex));
  return SAGA_WORLDS[safe % SAGA_WORLDS.length];
}

// 8 Colourful Premium 3D Play-Board Themes (each level rotates to a vibrant new jewel look!)
export const BOARD_PALETTES: BoardPalette[] = [
  {
    id: 'sapphire-frost',
    name: 'Sapphire Frost',
    bezelHex: '#38c7ff',
    bezelEmissive: '#0077e6',
    trimHex: '#bfefff',
    tileAHex: '#173b7a',
    tileBHex: '#2352a3',
    tileEmissive: '#0b2254',
    gemHex: '#ffd43b',
    accentHex: '#38bdf8',
  },
  {
    id: 'strawberry-fizz',
    name: 'Strawberry Fizz',
    bezelHex: '#ff5eb8',
    bezelEmissive: '#d6167a',
    trimHex: '#ffd1eb',
    tileAHex: '#5c144e',
    tileBHex: '#7d1e6a',
    tileEmissive: '#33082b',
    gemHex: '#5ceeff',
    accentHex: '#ff4da6',
  },
  {
    id: 'royal-amethyst',
    name: 'Royal Amethyst',
    bezelHex: '#b86bff',
    bezelEmissive: '#7622d4',
    trimHex: '#ead6ff',
    tileAHex: '#331566',
    tileBHex: '#4a218f',
    tileEmissive: '#1b093d',
    gemHex: '#ffd43b',
    accentHex: '#a855f7',
  },
  {
    id: 'mint-sorbet',
    name: 'Mint Sorbet',
    bezelHex: '#2ef2b8',
    bezelEmissive: '#059669',
    trimHex: '#c7ffed',
    tileAHex: '#0f4c52',
    tileBHex: '#186b70',
    tileEmissive: '#062b30',
    gemHex: '#ff66b8',
    accentHex: '#34d399',
  },
  {
    id: 'sunset-mango',
    name: 'Sunset Mango',
    bezelHex: '#ffa43b',
    bezelEmissive: '#ea580c',
    trimHex: '#ffe3bf',
    tileAHex: '#5e2024',
    tileBHex: '#822d2b',
    tileEmissive: '#330d10',
    gemHex: '#5ceeff',
    accentHex: '#fb923c',
  },
  {
    id: 'berry-lagoon',
    name: 'Berry Lagoon',
    bezelHex: '#2ee2ff',
    bezelEmissive: '#0284c7',
    trimHex: '#c7f7ff',
    tileAHex: '#114169',
    tileBHex: '#1a5c8f',
    tileEmissive: '#06223d',
    gemHex: '#ff5cb8',
    accentHex: '#22d3ee',
  },
  {
    id: 'crimson-royale',
    name: 'Crimson Royale',
    bezelHex: '#ff5c7c',
    bezelEmissive: '#c81038',
    trimHex: '#ffd1da',
    tileAHex: '#571030',
    tileBHex: '#7a1944',
    tileEmissive: '#2e0619',
    gemHex: '#ffe047',
    accentHex: '#f43f5e',
  },
  {
    id: 'golden-caramel',
    name: 'Golden Honey',
    bezelHex: '#ffcf33',
    bezelEmissive: '#ca8a04',
    trimHex: '#fff0b8',
    tileAHex: '#4f2814',
    tileBHex: '#703a1b',
    tileEmissive: '#291206',
    gemHex: '#ff4da6',
    accentHex: '#facc15',
  },
];

interface ShapeTemplate {
  name: string;
  rows: number;
  cols: number;
  mask: (r: number, c: number, rows: number, cols: number) => boolean;
}

// 10 Distinct Shaped Play Boards so every stage feels like a brand-new puzzle!
const SHAPE_TEMPLATES: ShapeTemplate[] = [
  {
    name: 'Sugar Crown',
    rows: 8,
    cols: 9,
    mask: (r, c, _rows, cols) => !(r === 0 && (c === 0 || c === cols - 1)),
  },
  {
    name: 'Crystal Diamond',
    rows: 9,
    cols: 9,
    mask: (r, c) => Math.abs(r - 4) + Math.abs(c - 4) <= 6,
  },
  {
    name: 'Candy Heart',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if (r === 0 && (c === 0 || c === 4 || c === 8)) return false;
      if (r === 6 && (c === 0 || c === 8)) return false;
      if (r === 7 && (c <= 1 || c >= 7)) return false;
      return true;
    },
  },
  {
    name: 'Caramel Hourglass',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if ((r === 3 || r === 4) && (c === 0 || c === 8)) return false;
      if (r === 3 && (c === 1 || c === 7)) return false;
      return true;
    },
  },
  {
    name: 'Berry Fortress',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if ((r === 0 || r === 7) && (c === 0 || c === 8)) return false;
      if ((r === 3 || r === 4) && c === 4) return false;
      return true;
    },
  },
  {
    name: 'Twin Chambers',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if (c === 4 && (r === 0 || r === 1 || r === 6 || r === 7)) return false;
      if ((r === 0 || r === 7) && (c === 0 || c === 8)) return false;
      return true;
    },
  },
  {
    name: 'Clover Cross',
    rows: 9,
    cols: 9,
    mask: (r, c) => !((r < 2 || r > 6) && (c < 2 || c > 6)),
  },
  {
    name: 'Rainbow Arch',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if (r === 0 && (c <= 1 || c >= 7)) return false;
      if (r === 1 && (c === 0 || c === 8)) return false;
      if (r === 7 && c >= 3 && c <= 5) return false;
      return true;
    },
  },
  {
    name: 'Butterfly Wings',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if ((r === 0 || r === 7) && c >= 3 && c <= 5) return false;
      if ((r === 3 || r === 4) && (c === 0 || c === 8)) return false;
      return true;
    },
  },
  {
    name: 'Grand Cascade',
    rows: 9,
    cols: 9,
    mask: (r, c) => !(r === 0 && (c === 0 || c === 8)) && !(r === 8 && (c === 0 || c === 8)),
  },
];

const LEVEL_ADJECTIVES = [
  'Gumball',
  'Strawberry',
  'Amethyst',
  'Minty',
  'Starlight',
  'Tangerine',
  'Frostbite',
  'Lollipop',
  'Raspberry',
  'Prism',
  'Sherbet',
  'Honeycomb',
];

const LEVEL_NOUNS = [
  'Crown',
  'Diamond',
  'Palace',
  'Boulevard',
  'Fortress',
  'Lagoon',
  'Foundry',
  'Terrace',
  'Vault',
  'Canyon',
  'Atrium',
  'Spire',
];

function createEmptyGrid<T>(rows: number, cols: number, val: T): T[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => val));
}

export function getLevelDifficultyTier(
  levelNumber: number,
  setting: DifficultySetting = 'classic'
): DifficultyTier {
  const safeLevel = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(levelNumber)));
  if (safeLevel === TOTAL_LEVELS || safeLevel % 50 === 0) {
    return 'super-hard';
  }
  if (setting === 'expert') {
    return safeLevel % 2 === 0 ? 'super-hard' : 'hard';
  }
  if (setting === 'hard') {
    if (safeLevel % 3 === 0) return 'super-hard';
    return 'hard';
  }
  if (safeLevel === 1) return 'normal';
  if (safeLevel % 5 === 0) return 'super-hard';
  if (safeLevel % 3 === 0) return 'hard';
  return 'normal';
}

function buildLevelOne(setting: DifficultySetting): LevelConfig {
  const rows = 8;
  const cols = 9;
  const activeMask = createEmptyGrid(rows, cols, true);
  activeMask[0][0] = false;
  activeMask[0][8] = false;

  const jellyMap = createEmptyGrid(rows, cols, 0);
  const frostingMap = createEmptyGrid(rows, cols, 0);
  const licoriceMap = createEmptyGrid(rows, cols, false);

  const isHard = setting === 'hard' || setting === 'expert';
  const isExpert = setting === 'expert';

  frostingMap[3][0] = isExpert ? 2 : 1;
  frostingMap[3][8] = isExpert ? 2 : 1;
  frostingMap[5][0] = isHard ? 2 : 1;
  frostingMap[5][8] = isHard ? 2 : 1;

  licoriceMap[4][0] = true;
  licoriceMap[4][8] = true;
  licoriceMap[5][1] = true;
  licoriceMap[6][1] = true;
  licoriceMap[6][7] = true;
  if (isHard) {
    licoriceMap[5][7] = true;
  }

  const jellyCoords: [number, number][] = [
    [7, 0],
    [7, 1],
    [7, 2],
    [7, 3],
    [7, 4],
    [7, 5],
    [7, 6],
    [7, 7],
    [7, 8],
    [4, 3],
    [4, 4],
    [4, 5],
  ];
  let jellyTotal = 0;
  for (const [r, c] of jellyCoords) {
    const layers = isExpert && r === 7 && c % 2 === 0 ? 2 : 1;
    jellyMap[r][c] = layers;
    jellyTotal += layers;
  }

  const starterSpecials: StarterSpecial[] = [
    { row: 1, col: 4, color: 'red', special: 'striped-v' },
    { row: 3, col: 4, color: 'orange', special: 'striped-v' },
    { row: 4, col: 4, color: 'red', special: 'striped-h' },
    { row: 4, col: 1, color: 'red', special: 'striped-h' },
    { row: 3, col: 1, color: 'purple', special: 'color-bomb' },
  ];

  const difficulty = getLevelDifficultyTier(1, setting);
  const scoreMultiplier = difficulty === 'super-hard' ? 1.75 : difficulty === 'hard' ? 1.35 : 1;
  const moves = isExpert ? 17 : isHard ? 20 : 23;

  return {
    levelNumber: 1,
    name: 'Gumball Crown',
    shapeName: 'Sugar Crown',
    difficulty,
    scoreMultiplier,
    boardPalette: BOARD_PALETTES[0],
    rows,
    cols,
    moves,
    colorsCount: 6,
    objective: {
      type: 'jelly',
      target: jellyTotal,
      label: 'Clear Jelly',
    },
    starThresholds: [4500, 9000, 15000],
    activeMask,
    jellyMap,
    frostingMap,
    licoriceMap,
    starterSpecials,
    themeAccent: BOARD_PALETTES[0].accentHex,
  };
}

export function getLevelConfig(
  rawLevelNumber: number,
  difficultySetting: DifficultySetting = 'classic'
): LevelConfig {
  const levelNumber = Math.max(1, Math.min(TOTAL_LEVELS, Math.floor(rawLevelNumber || 1)));
  if (levelNumber <= 1) {
    return buildLevelOne(difficultySetting);
  }

  const rng = mulberry32(levelNumber * 2654435761 + 1013904223);
  // Rotate shape + palette smoothly so consecutive levels always look & play distinctly across 1..1000
  const chapterIndex = Math.floor((levelNumber - 1) / LEVELS_PER_CHAPTER);
  const template = SHAPE_TEMPLATES[(levelNumber - 1 + Math.floor(chapterIndex / 2)) % SHAPE_TEMPLATES.length];
  const palette = BOARD_PALETTES[(levelNumber - 1 + chapterIndex) % BOARD_PALETTES.length];
  const difficulty = getLevelDifficultyTier(levelNumber, difficultySetting);
  const { rows, cols } = template;

  const isHard = difficulty === 'hard';
  const isSuperHard = difficulty === 'super-hard';
  const isMilestone = levelNumber === TOTAL_LEVELS || levelNumber % 50 === 0;
  const scoreMultiplier = isSuperHard ? 1.75 : isHard ? 1.35 : 1;

  // Smooth logarithmic progression curve from 0 (Lv 2) to 1 (Lv 1000) so high levels stay thrilling & winnable
  const sagaProgress = Math.min(1, Math.log10(levelNumber + 9) / Math.log10(TOTAL_LEVELS + 9));
  const chapterWave = ((levelNumber - 1) % LEVELS_PER_CHAPTER) / (LEVELS_PER_CHAPTER - 1);

  const activeMask = createEmptyGrid(rows, cols, false);
  const activeCells: [number, number][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const ok = template.mask(r, c, rows, cols);
      activeMask[r][c] = ok;
      if (ok) activeCells.push([r, c]);
    }
  }

  const jellyMap = createEmptyGrid(rows, cols, 0);
  const frostingMap = createEmptyGrid(rows, cols, 0);
  const licoriceMap = createEmptyGrid(rows, cols, false);

  const objectiveCycle = isMilestone ? 0 : (levelNumber - 1) % 7;
  // Hard & Super Hard always use full 6 colors for deeper strategy
  const colorsCount = isHard || isSuperHard ? 6 : levelNumber % 3 === 2 ? 5 : 6;

  // Symmetric frosting placement (capped cleanly for all 1..1000 levels)
  const extraFrost = isSuperHard ? 3 : isHard ? 2 : 0;
  const frostPairs = Math.min(
    7,
    1 + Math.round(sagaProgress * 3) + extraFrost + (objectiveCycle === 1 ? 2 : 0)
  );
  const placedFrost: [number, number][] = [];
  for (let attempt = 0; attempt < 65 && placedFrost.length < frostPairs * 2; attempt++) {
    const r = Math.floor(rng() * (rows - 2)) + 1;
    const c = Math.floor(rng() * Math.ceil(cols / 2));
    const mirrorC = cols - 1 - c;
    if (!activeMask[r][c] || !activeMask[r][mirrorC]) continue;
    if (frostingMap[r][c] > 0) continue;
    if (c === Math.floor(cols / 2) && r < 2) continue;

    const doubleChance = Math.min(
      0.8,
      (isSuperHard ? 0.55 : isHard ? 0.35 : 0.15) + sagaProgress * 0.25
    );
    const layers = rng() < doubleChance ? 2 : 1;
    frostingMap[r][c] = layers;
    placedFrost.push([r, c]);
    if (mirrorC !== c) {
      frostingMap[r][mirrorC] = layers;
      placedFrost.push([r, mirrorC]);
    }
  }

  // Licorice X-cages (scaled smoothly across 1..1000; extra cages on Break Locks levels)
  const licoricePairs = Math.min(
    7,
    1 +
      Math.round(sagaProgress * 2.5) +
      (isSuperHard ? 2 : isHard ? 1 : 0) +
      (objectiveCycle === 3 ? 3 : 0)
  );
  let placedLicoricePairs = 0;
  for (let attempt = 0; attempt < 75 && placedLicoricePairs < licoricePairs; attempt++) {
    const r = Math.floor(rng() * (rows - 2)) + 1;
    const c = Math.floor(rng() * Math.floor(cols / 2));
    const mirrorC = cols - 1 - c;
    if (!activeMask[r][c] || !activeMask[r][mirrorC]) continue;
    if (frostingMap[r][c] > 0 || frostingMap[r][mirrorC] > 0) continue;
    if (licoriceMap[r][c]) continue;
    licoriceMap[r][c] = true;
    licoriceMap[r][mirrorC] = true;
    placedLicoricePairs++;
  }

  let objective: LevelObjective;
  let moves = 22;

  if (objectiveCycle === 0) {
    // 1. Clear Jelly (double-thick violet jelly on Hard/Super Hard & upper chapters)
    const desiredJelly = Math.min(
      38,
      Math.round(12 + sagaProgress * 14 + chapterWave * 4 + (isSuperHard ? 6 : isHard ? 3 : 0))
    );
    let jellyTotal = 0;
    const candidates = activeCells
      .filter(([r, c]) => frostingMap[r][c] === 0)
      .sort((a, b) => b[0] - a[0] + (rng() - 0.5) * 3.5);

    for (const [r, c] of candidates) {
      if (jellyTotal >= desiredJelly) break;
      if (jellyMap[r][c] > 0) continue;
      const mirrorC = cols - 1 - c;
      const thickChance = Math.min(
        0.78,
        (isSuperHard ? 0.52 : isHard ? 0.32 : 0.14) + sagaProgress * 0.24
      );
      const thick = rng() < thickChance ? 2 : 1;
      jellyMap[r][c] = thick;
      jellyTotal += thick;
      if (
        mirrorC !== c &&
        activeMask[r][mirrorC] &&
        frostingMap[r][mirrorC] === 0 &&
        jellyMap[r][mirrorC] === 0 &&
        jellyTotal < desiredJelly
      ) {
        jellyMap[r][mirrorC] = thick;
        jellyTotal += thick;
      }
    }
    objective = {
      type: 'jelly',
      target: Math.max(1, jellyTotal),
      label: 'Clear Jelly',
    };
    moves = Math.max(17, 22 + Math.floor(jellyTotal / 6) - (isSuperHard ? 3 : isHard ? 2 : 0));
  } else if (objectiveCycle === 1) {
    // 2. Crush Frosting
    let frostingTotal = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        frostingTotal += frostingMap[r][c];
      }
    }
    if (frostingTotal < 6) {
      for (let c = 1; c < cols - 1; c++) {
        if (activeMask[rows - 2][c] && frostingMap[rows - 2][c] === 0) {
          frostingMap[rows - 2][c] = isHard || isSuperHard ? 2 : 1;
          licoriceMap[rows - 2][c] = false;
          frostingTotal += frostingMap[rows - 2][c];
        }
      }
    }
    objective = {
      type: 'frosting',
      target: frostingTotal,
      label: 'Crush Frosting',
    };
    moves = Math.max(17, 21 + Math.floor(frostingTotal / 3) - (isSuperHard ? 3 : isHard ? 2 : 0));
  } else if (objectiveCycle === 2) {
    // 3. Collect Target Candy Color (rotates cleanly through Red, Pink, Yellow, Green, Blue, Purple)
    const colorIdx = (Math.floor(levelNumber / 7) + levelNumber + chapterIndex) % colorsCount;
    const candyColor: CandyColor = CANDY_COLORS[colorIdx];
    const targetCount = Math.min(
      64,
      Math.round(24 + sagaProgress * 24 + chapterWave * 6 + (isSuperHard ? 6 : isHard ? 3 : 0))
    );
    const colorName =
      candyColor === 'orange'
        ? 'Pink'
        : candyColor.charAt(0).toUpperCase() + candyColor.slice(1);
    objective = {
      type: 'collect',
      target: targetCount,
      candyColor,
      label: `Collect ${colorName}`,
    };
    moves = Math.max(17, 22 + Math.floor(targetCount / 13) - (isSuperHard ? 3 : isHard ? 2 : 0));
  } else if (objectiveCycle === 3) {
    // 4. Break Licorice Locks
    let licoriceTotal = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (licoriceMap[r][c]) licoriceTotal++;
      }
    }
    if (licoriceTotal < 6) {
      for (const [r, c] of activeCells) {
        if (licoriceTotal >= 8) break;
        if (r >= 1 && r <= rows - 2 && frostingMap[r][c] === 0 && !licoriceMap[r][c]) {
          licoriceMap[r][c] = true;
          licoriceTotal++;
        }
      }
    }
    objective = {
      type: 'licorice',
      target: Math.max(1, licoriceTotal),
      label: 'Break Locks',
    };
    moves = Math.max(17, 20 + Math.floor(licoriceTotal / 2) - (isSuperHard ? 3 : isHard ? 2 : 0));
  } else if (objectiveCycle === 4) {
    // 5. Blast Striped Candies
    const stripedTarget = Math.min(
      8,
      Math.round(3 + sagaProgress * 3 + (isSuperHard ? 2 : isHard ? 1 : 0))
    );
    objective = {
      type: 'striped',
      target: stripedTarget,
      label: 'Blast Striped',
    };
    moves = Math.max(18, 22 + Math.floor(stripedTarget / 2) - (isSuperHard ? 2 : isHard ? 1 : 0));
  } else if (objectiveCycle === 5) {
    // 6. Score Rush (smoothly capped so even Level 999 is exciting & winnable!)
    const baseTarget = Math.round(9000 + sagaProgress * 18000 + chapterWave * 3500);
    const targetScore = Math.round((baseTarget * scoreMultiplier) / 100) * 100;
    objective = {
      type: 'score',
      target: targetScore,
      label: 'Score Rush',
    };
    moves = isSuperHard ? 18 : isHard ? 20 : 22;
  } else {
    // 7. Trigger Special Candies (Striped, Wrapped, or Color Bombs)
    const specialTarget = Math.min(
      9,
      Math.round(4 + sagaProgress * 3 + (isSuperHard ? 2 : isHard ? 1 : 0))
    );
    objective = {
      type: 'special',
      target: specialTarget,
      label: 'Use Specials',
    };
    moves = Math.max(18, 22 + Math.floor(specialTarget / 2) - (isSuperHard ? 2 : isHard ? 1 : 0));
  }

  // Starter specials (tailored per objective + milestone levels get explosive combos!)
  const starterSpecials: StarterSpecial[] = [];
  const openCenter = activeCells.filter(
    ([r, c]) =>
      frostingMap[r][c] === 0 &&
      !licoriceMap[r][c] &&
      r >= 1 &&
      r <= rows - 2 &&
      c >= 1 &&
      c <= cols - 2
  );
  if (openCenter.length > 0) {
    const pickIdx = Math.floor(rng() * openCenter.length);
    const pick = openCenter[pickIdx];
    const firstSpecial: StarterSpecial['special'] =
      objective.type === 'striped'
        ? rng() < 0.5
          ? 'striped-h'
          : 'striped-v'
        : objective.type === 'special'
          ? 'wrapped'
          : isMilestone
            ? 'color-bomb'
            : isSuperHard
              ? 'wrapped'
              : rng() < 0.5
                ? 'striped-h'
                : 'striped-v';

    starterSpecials.push({
      row: pick[0],
      col: pick[1],
      color: CANDY_COLORS[Math.floor(rng() * colorsCount)],
      special: firstSpecial,
    });

    const needsSecondStarter =
      isMilestone || objective.type === 'striped' || objective.type === 'special';
    if (needsSecondStarter && openCenter.length > 3) {
      const other = openCenter.find(
        ([r, c]) => Math.abs(r - pick[0]) + Math.abs(c - pick[1]) >= 2
      );
      if (other) {
        starterSpecials.push({
          row: other[0],
          col: other[1],
          color: CANDY_COLORS[Math.floor(rng() * colorsCount)],
          special:
            objective.type === 'striped'
              ? firstSpecial === 'striped-h'
                ? 'striped-v'
                : 'striped-h'
              : objective.type === 'special'
                ? isHard || isSuperHard
                  ? 'color-bomb'
                  : 'striped-h'
                : 'striped-h',
        });
      }
    }
  }

  // Smooth star thresholds across Levels 2..1000
  const baseStarRaw = Math.round((5500 + sagaProgress * 12500 + chapterWave * 2000) * scoreMultiplier);
  const baseStar = Math.round(baseStarRaw / 100) * 100;
  const star1 = objective.type === 'score' ? objective.target : baseStar;
  const starThresholds: [number, number, number] = [
    star1,
    Math.round((star1 * 1.75) / 100) * 100,
    Math.round((star1 * 2.6) / 100) * 100,
  ];

  const adj = LEVEL_ADJECTIVES[(levelNumber * 3 + chapterIndex) % LEVEL_ADJECTIVES.length];
  const noun = LEVEL_NOUNS[(levelNumber * 5 + chapterIndex) % LEVEL_NOUNS.length];
  const levelName =
    levelNumber === TOTAL_LEVELS
      ? 'Grand Sugar Citadel'
      : isMilestone
        ? `Royal ${adj} Finale`
        : `${adj} ${noun}`;

  return {
    levelNumber,
    name: levelName,
    shapeName: template.name,
    difficulty,
    scoreMultiplier,
    boardPalette: palette,
    rows,
    cols,
    moves,
    colorsCount,
    objective,
    starThresholds,
    activeMask,
    jellyMap,
    frostingMap,
    licoriceMap,
    starterSpecials,
    themeAccent: palette.accentHex,
  };
}
