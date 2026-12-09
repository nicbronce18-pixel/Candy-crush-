export type CandyColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'purple';

export type SpecialType = 'none' | 'striped-h' | 'striped-v' | 'wrapped' | 'color-bomb';

export type AppScreen = 'home' | 'map' | 'play';

export type SceneThemeId = 'beach' | 'meadow' | 'factory';

export type DifficultyTier = 'normal' | 'hard' | 'super-hard';

export type DifficultySetting = 'classic' | 'hard' | 'expert';

export type BoardGlassStyle = 'prism-glass' | 'frosted-glass' | 'royal-jewel';

export type BoardAngleId =
  | 'classic'
  | 'isometric'
  | 'tabletop'
  | 'heroic'
  | 'topdown'
  | 'orbit';

export type BoosterType = 'hammer' | 'swap' | 'shuffle';

export type ObjectiveType =
  | 'jelly'
  | 'frosting'
  | 'licorice'
  | 'collect'
  | 'striped'
  | 'special'
  | 'score';

export interface BoardPalette {
  id: string;
  name: string;
  bezelHex: string;
  bezelEmissive: string;
  trimHex: string;
  tileAHex: string;
  tileBHex: string;
  tileEmissive: string;
  gemHex: string;
  accentHex: string;
}

export interface CandyPiece {
  id: number;
  color: CandyColor;
  special: SpecialType;
}

export interface CellData {
  row: number;
  col: number;
  active: boolean;
  jelly: number; // 0 = none, 1 = single jelly, 2 = double thick jelly
  frosting: number; // 0 = none, 1-2 = meringue cupcake swirl blocker
  licorice: boolean; // dark X-cage locking the candy
  candy: CandyPiece | null;
}

export interface LevelObjective {
  type: ObjectiveType;
  target: number;
  candyColor?: CandyColor;
  label: string;
}

export interface StarterSpecial {
  row: number;
  col: number;
  color: CandyColor;
  special: SpecialType;
}

export interface LevelConfig {
  levelNumber: number;
  name: string;
  shapeName: string;
  difficulty: DifficultyTier;
  scoreMultiplier: number;
  boardPalette: BoardPalette;
  rows: number;
  cols: number;
  moves: number;
  colorsCount: number;
  objective: LevelObjective;
  starThresholds: [number, number, number];
  activeMask: boolean[][];
  jellyMap: number[][];
  frostingMap: number[][];
  licoriceMap: boolean[][];
  starterSpecials: StarterSpecial[];
  themeAccent: string;
}

export interface BoardCoord {
  row: number;
  col: number;
}

export interface VfxEvent {
  type:
    | 'laser-h'
    | 'laser-v'
    | 'laser-cross'
    | 'laser-mega-cross'
    | 'wrapped-blast'
    | 'color-beam'
    | 'pop'
    | 'frosting-break'
    | 'licorice-break'
    | 'jelly-clear'
    | 'shockwave'
    | 'supernova';
  row: number;
  col: number;
  color: CandyColor | 'rainbow' | 'magenta' | 'cream' | 'ice';
  targetRow?: number;
  targetCol?: number;
}

export interface SpawnMove {
  candyId: number;
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  isNew: boolean;
}

export interface GameHudState {
  levelNumber: number;
  levelName: string;
  shapeName: string;
  difficulty: DifficultyTier;
  paletteName: string;
  movesLeft: number;
  score: number;
  starThresholds: [number, number, number];
  objective: LevelObjective;
  objectiveRemaining: number;
  objectiveCollected: number;
  comboCount: number;
  status: 'playing' | 'won' | 'lost';
  activeBooster: BoosterType | null;
  boosters: Record<BoosterType, number>;
  isAnimating: boolean;
}

export interface CalloutMessage {
  id: number;
  text: string;
  subtext?: string;
  color: string;
}

export interface GameSaveData {
  highestUnlocked: number;
  levelStars: Record<number, number>;
  levelHighScores: Record<number, number>;
  boosters: Record<BoosterType, number>;
  preferredAngle: BoardAngleId;
  sceneTheme: SceneThemeId;
  difficultySetting: DifficultySetting;
  muted: boolean;
  musicEnabled: boolean;
}

export const CANDY_COLORS: CandyColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'purple',
];

export const CANDY_HEX: Record<CandyColor, string> = {
  red: '#e6001c',
  orange: '#ff7300',
  yellow: '#ffca00',
  green: '#16c900',
  blue: '#0078ff',
  purple: '#9b1aff',
};

export interface BoardAnglePreset {
  id: BoardAngleId;
  label: string;
  shortLabel: string;
  position: [number, number, number];
  target: [number, number, number];
  fov: number;
  description: string;
}

export const BOARD_ANGLE_PRESETS: BoardAnglePreset[] = [
  {
    id: 'classic',
    label: 'Classic Front',
    shortLabel: 'Front',
    position: [0, 0.05, 11.9],
    target: [0, -0.05, 0],
    fov: 42,
    description: 'Iconic straight-on match-3 perspective',
  },
  {
    id: 'isometric',
    label: '3D Isometric',
    shortLabel: 'Isometric',
    position: [6.2, 4.6, 10.6],
    target: [0, -0.15, 0],
    fov: 40,
    description: 'Angled 3/4 view showing 3D depth & gloss',
  },
  {
    id: 'tabletop',
    label: 'Tabletop Tilt',
    shortLabel: 'Tilt',
    position: [0, 7.2, 10.4],
    target: [0, -0.3, 0],
    fov: 41,
    description: 'Elevated arcade tilt over the candy world',
  },
  {
    id: 'heroic',
    label: 'Low Heroic',
    shortLabel: 'Heroic',
    position: [-5.0, -2.9, 11.4],
    target: [0, 0.25, 0],
    fov: 42,
    description: 'Dramatic upward angle across the candies',
  },
  {
    id: 'topdown',
    label: 'Steep Overhead',
    shortLabel: 'Overhead',
    position: [0, 9.8, 8.1],
    target: [0, -0.2, 0],
    fov: 41,
    description: 'High strategic board angle',
  },
  {
    id: 'orbit',
    label: 'Free 3D Orbit',
    shortLabel: 'Free 3D',
    position: [4.0, 2.8, 11.8],
    target: [0, 0, 0],
    fov: 41,
    description: 'Drag background or right-drag to orbit freely',
  },
];
