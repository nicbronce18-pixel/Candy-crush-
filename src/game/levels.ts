import {
  CANDY_COLORS,
  CandyColor,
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

interface ShapeTemplate {
  name: string;
  rows: number;
  cols: number;
  mask: (r: number, c: number, rows: number, cols: number) => boolean;
}

const SHAPE_TEMPLATES: ShapeTemplate[] = [
  {
    name: 'Sugar Crown',
    rows: 8,
    cols: 9,
    mask: (r, c, _rows, cols) => !(r === 0 && (c === 0 || c === cols - 1)),
  },
  {
    name: 'Classic Vault',
    rows: 8,
    cols: 8,
    mask: () => true,
  },
  {
    name: 'Crystal Diamond',
    rows: 9,
    cols: 9,
    mask: (r, c) => {
      const dr = Math.abs(r - 4);
      const dc = Math.abs(c - 4);
      return dr + dc <= 6;
    },
  },
  {
    name: 'Caramel Hourglass',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if ((r === 3 || r === 4) && (c === 0 || c === 8)) return false;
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
    name: 'Twin Dispensers',
    rows: 8,
    cols: 9,
    mask: (r, c) => {
      if (c === 4 && (r === 0 || r === 7)) return false;
      if ((r === 0 || r === 7) && (c === 0 || c === 8)) return false;
      return true;
    },
  },
  {
    name: 'Clover Cross',
    rows: 9,
    cols: 9,
    mask: (r, c) => {
      const corner = (r < 2 || r > 6) && (c < 2 || c > 6);
      return !corner;
    },
  },
  {
    name: 'Grand Factory',
    rows: 9,
    cols: 9,
    mask: (r, c) => !(r === 0 && (c === 0 || c === 8)),
  },
];

const LEVEL_ADJECTIVES = [
  'Gumball',
  'Caramel',
  'Fizzing',
  'Velvet',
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
  'Cascade',
  'Sanctuary',
  'Factory',
  'Boulevard',
  'Spire',
  'Plaza',
  'Foundry',
  'Terrace',
  'Vault',
  'Canyon',
  'Atrium',
  'Pavilion',
];

const THEME_ACCENTS = [
  '#ff4da6',
  '#ff8a18',
  '#38bdf8',
  '#a855f7',
  '#22c55e',
  '#f43f5e',
];

function createEmptyGrid<T>(rows: number, cols: number, val: T): T[][] {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => val));
}

function buildLevelOne(): LevelConfig {
  const rows = 8;
  const cols = 9;
  const activeMask = createEmptyGrid(rows, cols, true);
  // Notched top-left and top-right corners matching the reference board
  activeMask[0][0] = false;
  activeMask[0][8] = false;

  const jellyMap = createEmptyGrid(rows, cols, 0);
  const frostingMap = createEmptyGrid(rows, cols, 0);
  const licoriceMap = createEmptyGrid(rows, cols, false);

  // Creamy meringue frosting cupcakes along the left/right edges
  frostingMap[3][0] = 1;
  frostingMap[3][8] = 1;
  frostingMap[5][0] = 1;
  frostingMap[5][8] = 1;

  // Glossy dark licorice X-cages framing the lower flanks
  licoriceMap[4][0] = true;
  licoriceMap[4][8] = true;
  licoriceMap[5][1] = true;
  licoriceMap[6][1] = true;
  licoriceMap[6][7] = true;

  // 12 glowing jelly tiles across the bottom row & central cross zone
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
  for (const [r, c] of jellyCoords) {
    jellyMap[r][c] = 1;
  }

  // Starter specials so the player gets an iconic cross-beam & color-bomb spectacle right away!
  const starterSpecials: StarterSpecial[] = [
    { row: 1, col: 4, color: 'red', special: 'striped-v' },
    { row: 3, col: 4, color: 'orange', special: 'striped-v' },
    { row: 4, col: 4, color: 'red', special: 'striped-h' },
    { row: 4, col: 1, color: 'red', special: 'striped-h' },
    { row: 3, col: 1, color: 'purple', special: 'color-bomb' },
  ];

  return {
    levelNumber: 1,
    name: 'Gumball Crown',
    shapeName: 'Sugar Crown',
    rows,
    cols,
    moves: 23,
    colorsCount: 6,
    objective: {
      type: 'jelly',
      target: jellyCoords.length,
      label: 'Clear Jelly',
    },
    starThresholds: [4500, 9000, 15000],
    activeMask,
    jellyMap,
    frostingMap,
    licoriceMap,
    starterSpecials,
    themeAccent: '#ff4da6',
  };
}

export function getLevelConfig(levelNumber: number): LevelConfig {
  if (levelNumber <= 1) {
    return buildLevelOne();
  }

  const rng = mulberry32(levelNumber * 2654435761 + 1013904223);
  const template = SHAPE_TEMPLATES[(levelNumber - 1) % SHAPE_TEMPLATES.length];
  const { rows, cols } = template;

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

  const tier = Math.floor((levelNumber - 1) / 4);
  const objectiveCycle = (levelNumber - 1) % 4;
  const colorsCount = levelNumber % 3 === 2 ? 5 : 6;

  // Symmetric obstacle placement so every endless board looks handcrafted
  const frostPairs = Math.min(5, 1 + Math.floor(levelNumber / 3) + (objectiveCycle === 1 ? 3 : 0));
  const placedFrost: [number, number][] = [];
  for (let attempt = 0; attempt < 50 && placedFrost.length < frostPairs * 2; attempt++) {
    const r = Math.floor(rng() * (rows - 2)) + 1;
    const c = Math.floor(rng() * Math.ceil(cols / 2));
    const mirrorC = cols - 1 - c;
    if (!activeMask[r][c] || !activeMask[r][mirrorC]) continue;
    if (frostingMap[r][c] > 0) continue;
    // Keep center column open for flow
    if (c === Math.floor(cols / 2) && r < 2) continue;
    const layers = levelNumber >= 6 && rng() < 0.35 ? 2 : 1;
    frostingMap[r][c] = layers;
    placedFrost.push([r, c]);
    if (mirrorC !== c) {
      frostingMap[r][mirrorC] = layers;
      placedFrost.push([r, mirrorC]);
    }
  }

  // Licorice cages on active non-frosting cells
  const licoricePairs = Math.min(4, Math.floor((levelNumber + 1) / 3));
  for (let attempt = 0; attempt < 40 && attempt < licoricePairs * 6; attempt++) {
    const r = Math.floor(rng() * (rows - 3)) + 2;
    const c = Math.floor(rng() * Math.floor(cols / 2));
    const mirrorC = cols - 1 - c;
    if (!activeMask[r][c] || !activeMask[r][mirrorC]) continue;
    if (frostingMap[r][c] > 0 || frostingMap[r][mirrorC] > 0) continue;
    if (licoriceMap[r][c]) continue;
    licoriceMap[r][c] = true;
    licoriceMap[r][mirrorC] = true;
    if (attempt > licoricePairs) break;
  }

  let objective: LevelObjective;
  let moves = Math.max(16, 24 - Math.min(5, Math.floor(tier / 2)));

  if (objectiveCycle === 0) {
    // Clear Jelly objective
    const desiredJelly = Math.min(24, 10 + Math.floor(levelNumber * 1.1));
    let jellyTotal = 0;
    // Prioritize bottom rows and symmetric center patterns
    const candidates = activeCells
      .filter(([r, c]) => frostingMap[r][c] === 0)
      .sort((a, b) => b[0] - a[0] + (rng() - 0.5) * 3.5);

    for (const [r, c] of candidates) {
      if (jellyTotal >= desiredJelly) break;
      if (jellyMap[r][c] > 0) continue;
      const mirrorC = cols - 1 - c;
      const thick = levelNumber >= 5 && rng() < 0.25 ? 2 : 1;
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
    moves = Math.max(18, 22 + Math.floor(jellyTotal / 6));
  } else if (objectiveCycle === 1) {
    // Crush Frosting objective
    let frostingTotal = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        frostingTotal += frostingMap[r][c];
      }
    }
    if (frostingTotal < 6) {
      for (let c = 1; c < cols - 1; c++) {
        if (activeMask[rows - 2][c] && frostingMap[rows - 2][c] === 0) {
          frostingMap[rows - 2][c] = 1;
          licoriceMap[rows - 2][c] = false;
          frostingTotal += 1;
        }
      }
    }
    objective = {
      type: 'frosting',
      target: frostingTotal,
      label: 'Crush Frosting',
    };
    moves = Math.max(18, 20 + Math.floor(frostingTotal / 3));
  } else if (objectiveCycle === 2) {
    // Collect target candy color
    const colorIdx = Math.floor(rng() * colorsCount);
    const candyColor: CandyColor = CANDY_COLORS[colorIdx];
    const targetCount = Math.min(55, 22 + levelNumber * 2);
    const colorName = candyColor.charAt(0).toUpperCase() + candyColor.slice(1);
    objective = {
      type: 'collect',
      target: targetCount,
      candyColor,
      label: `Collect ${colorName}`,
    };
    moves = Math.max(18, 22 + Math.floor(targetCount / 14));
  } else {
    // Score Rush objective
    const targetScore = 7000 + levelNumber * 1400;
    objective = {
      type: 'score',
      target: targetScore,
      label: 'Reach Score',
    };
    moves = 20;
  }

  // Drop 1-2 starter specials on open tiles for juicy opening turns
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
    const pick = openCenter[Math.floor(rng() * openCenter.length)];
    starterSpecials.push({
      row: pick[0],
      col: pick[1],
      color: CANDY_COLORS[Math.floor(rng() * colorsCount)],
      special: rng() < 0.5 ? 'striped-h' : 'striped-v',
    });
  }

  const baseStar = 4000 + levelNumber * 950;
  const starThresholds: [number, number, number] = [
    objective.type === 'score' ? objective.target : baseStar,
    Math.round((objective.type === 'score' ? objective.target : baseStar) * 1.8),
    Math.round((objective.type === 'score' ? objective.target : baseStar) * 2.75),
  ];

  const adj = LEVEL_ADJECTIVES[(levelNumber * 3) % LEVEL_ADJECTIVES.length];
  const noun = LEVEL_NOUNS[(levelNumber * 5) % LEVEL_NOUNS.length];

  return {
    levelNumber,
    name: `${adj} ${noun}`,
    shapeName: template.name,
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
    themeAccent: THEME_ACCENTS[(levelNumber - 1) % THEME_ACCENTS.length],
  };
}
