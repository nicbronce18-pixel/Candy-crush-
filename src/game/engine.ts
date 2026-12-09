import {
  BoardCoord,
  CANDY_COLORS,
  CandyColor,
  CandyPiece,
  CellData,
  LevelConfig,
  SpecialType,
  SpawnMove,
  VfxEvent,
} from './types';

let globalCandyId = 1;

export function nextCandyId(): number {
  return globalCandyId++;
}

function randomColor(colorsCount: number): CandyColor {
  const idx = Math.floor(Math.random() * Math.min(colorsCount, CANDY_COLORS.length));
  return CANDY_COLORS[idx];
}

export function cloneBoard(board: CellData[][]): CellData[][] {
  return board.map((row) =>
    row.map((cell) => ({
      ...cell,
      candy: cell.candy ? { ...cell.candy } : null,
    }))
  );
}

export function countJelly(board: CellData[][]): number {
  let total = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.active) total += cell.jelly;
    }
  }
  return total;
}

export function countFrosting(board: CellData[][]): number {
  let total = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.active) total += cell.frosting;
    }
  }
  return total;
}

export function countLicorice(board: CellData[][]): number {
  let total = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell.active && cell.licorice) total++;
    }
  }
  return total;
}

export function createInitialBoard(config: LevelConfig): CellData[][] {
  const { rows, cols, colorsCount, activeMask, jellyMap, frostingMap, licoriceMap, starterSpecials } =
    config;

  const board: CellData[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      row: r,
      col: c,
      active: activeMask[r][c],
      jelly: activeMask[r][c] ? jellyMap[r][c] : 0,
      frosting: activeMask[r][c] ? frostingMap[r][c] : 0,
      licorice: activeMask[r][c] ? licoriceMap[r][c] : false,
      candy: null,
    }))
  );

  // Fill candies without creating immediate 3-in-a-row matches
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cell = board[r][c];
      if (!cell.active || cell.frosting > 0) continue;

      const forbidden = new Set<CandyColor>();
      if (
        c >= 2 &&
        board[r][c - 1].candy &&
        board[r][c - 2].candy &&
        board[r][c - 1].candy!.color === board[r][c - 2].candy!.color
      ) {
        forbidden.add(board[r][c - 1].candy!.color);
      }
      if (
        r >= 2 &&
        board[r - 1][c].candy &&
        board[r - 2][c].candy &&
        board[r - 1][c].candy!.color === board[r - 2][c].candy!.color
      ) {
        forbidden.add(board[r - 1][c].candy!.color);
      }

      const pool = CANDY_COLORS.slice(0, colorsCount).filter((col) => !forbidden.has(col));
      const color = pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : randomColor(colorsCount);

      cell.candy = {
        id: nextCandyId(),
        color,
        special: 'none',
      };
    }
  }

  // Place starter specials cleanly (breaking any accidental 3-match)
  for (const s of starterSpecials) {
    if (s.row >= 0 && s.row < rows && s.col >= 0 && s.col < cols) {
      const cell = board[s.row][s.col];
      if (cell.active && cell.frosting === 0 && !cell.licorice) {
        cell.candy = {
          id: nextCandyId(),
          color: s.color,
          special: s.special,
        };
      }
    }
  }

  // Make sure no initial matches exist from starter specials
  let safety = 0;
  while (findMatchGroups(board).length > 0 && safety < 25) {
    safety++;
    const groups = findMatchGroups(board);
    for (const g of groups) {
      const target = g.cells.find(
        (pos) => !starterSpecials.some((s) => s.row === pos.row && s.col === pos.col)
      );
      if (target) {
        const cell = board[target.row][target.col];
        if (cell.candy) {
          const others = CANDY_COLORS.slice(0, colorsCount).filter((col) => col !== cell.candy!.color);
          cell.candy.color = others[Math.floor(Math.random() * others.length)];
        }
      }
    }
  }

  // Ensure at least one valid move exists
  if (findValidMoves(board).length === 0) {
    shuffleBoardInPlace(board, colorsCount);
  }

  return board;
}

export function isAdjacent(a: BoardCoord, b: BoardCoord): boolean {
  return Math.abs(a.row - b.row) + Math.abs(a.col - b.col) === 1;
}

export function canSwapCells(board: CellData[][], a: BoardCoord, b: BoardCoord): boolean {
  if (!isAdjacent(a, b)) return false;
  const rows = board.length;
  const cols = board[0].length;
  if (a.row < 0 || a.row >= rows || a.col < 0 || a.col >= cols) return false;
  if (b.row < 0 || b.row >= rows || b.col < 0 || b.col >= cols) return false;
  const cellA = board[a.row][a.col];
  const cellB = board[b.row][b.col];
  if (!cellA.active || !cellB.active) return false;
  if (cellA.frosting > 0 || cellB.frosting > 0) return false;
  if (cellA.licorice || cellB.licorice) return false;
  if (!cellA.candy || !cellB.candy) return false;
  return true;
}

export interface MatchGroup {
  cells: BoardCoord[];
  color: CandyColor;
  spawnSpecial: SpecialType;
  spawnCoord: BoardCoord;
}

interface RawRun {
  cells: BoardCoord[];
  color: CandyColor;
  orientation: 'h' | 'v';
}

export function findMatchGroups(
  board: CellData[][],
  preferredCoords: BoardCoord[] = []
): MatchGroup[] {
  const rows = board.length;
  const cols = board[0].length;
  const runs: RawRun[] = [];

  // Horizontal runs
  for (let r = 0; r < rows; r++) {
    let c = 0;
    while (c < cols) {
      const candy = board[r][c].active && board[r][c].frosting === 0 ? board[r][c].candy : null;
      if (!candy || candy.special === 'color-bomb') {
        c++;
        continue;
      }
      let end = c + 1;
      while (
        end < cols &&
        board[r][end].active &&
        board[r][end].frosting === 0 &&
        board[r][end].candy &&
        board[r][end].candy!.special !== 'color-bomb' &&
        board[r][end].candy!.color === candy.color
      ) {
        end++;
      }
      if (end - c >= 3) {
        const cells: BoardCoord[] = [];
        for (let k = c; k < end; k++) cells.push({ row: r, col: k });
        runs.push({ cells, color: candy.color, orientation: 'h' });
      }
      c = end;
    }
  }

  // Vertical runs
  for (let c = 0; c < cols; c++) {
    let r = 0;
    while (r < rows) {
      const candy = board[r][c].active && board[r][c].frosting === 0 ? board[r][c].candy : null;
      if (!candy || candy.special === 'color-bomb') {
        r++;
        continue;
      }
      let end = r + 1;
      while (
        end < rows &&
        board[end][c].active &&
        board[end][c].frosting === 0 &&
        board[end][c].candy &&
        board[end][c].candy!.special !== 'color-bomb' &&
        board[end][c].candy!.color === candy.color
      ) {
        end++;
      }
      if (end - r >= 3) {
        const cells: BoardCoord[] = [];
        for (let k = r; k < end; k++) cells.push({ row: k, col: c });
        runs.push({ cells, color: candy.color, orientation: 'v' });
      }
      r = end;
    }
  }

  if (runs.length === 0) return [];

  // Merge intersecting runs of the same color
  const visited = new Array(runs.length).fill(false);
  const groups: MatchGroup[] = [];

  for (let i = 0; i < runs.length; i++) {
    if (visited[i]) continue;
    visited[i] = true;
    const queue = [runs[i]];
    const clusterRuns: RawRun[] = [runs[i]];

    while (queue.length > 0) {
      const current = queue.shift()!;
      for (let j = 0; j < runs.length; j++) {
        if (visited[j] || runs[j].color !== current.color) continue;
        const overlaps = runs[j].cells.some((a) =>
          current.cells.some((b) => a.row === b.row && a.col === b.col)
        );
        if (overlaps) {
          visited[j] = true;
          queue.push(runs[j]);
          clusterRuns.push(runs[j]);
        }
      }
    }

    const cellMap = new Map<string, BoardCoord>();
    let maxH = 0;
    let maxV = 0;
    for (const run of clusterRuns) {
      if (run.orientation === 'h') maxH = Math.max(maxH, run.cells.length);
      if (run.orientation === 'v') maxV = Math.max(maxV, run.cells.length);
      for (const cell of run.cells) {
        cellMap.set(`${cell.row},${cell.col}`, cell);
      }
    }

    const uniqueCells = Array.from(cellMap.values());
    let spawnSpecial: SpecialType = 'none';
    if (maxH >= 5 || maxV >= 5) {
      spawnSpecial = 'color-bomb';
    } else if (maxH >= 3 && maxV >= 3) {
      spawnSpecial = 'wrapped';
    } else if (maxH === 4) {
      spawnSpecial = 'striped-v';
    } else if (maxV === 4) {
      spawnSpecial = 'striped-h';
    }

    // Pick spawn location: prefer swapped cell inside cluster, else intersection, else center
    let spawnCoord = uniqueCells[Math.floor(uniqueCells.length / 2)];
    const preferred = preferredCoords.find((p) =>
      uniqueCells.some((u) => u.row === p.row && u.col === p.col)
    );
    if (preferred) {
      spawnCoord = preferred;
    } else if (maxH >= 3 && maxV >= 3) {
      const counts = new Map<string, number>();
      for (const run of clusterRuns) {
        for (const c of run.cells) {
          const k = `${c.row},${c.col}`;
          counts.set(k, (counts.get(k) || 0) + 1);
        }
      }
      for (const c of uniqueCells) {
        if ((counts.get(`${c.row},${c.col}`) || 0) >= 2) {
          spawnCoord = c;
          break;
        }
      }
    }

    groups.push({
      cells: uniqueCells,
      color: clusterRuns[0].color,
      spawnSpecial,
      spawnCoord,
    });
  }

  return groups;
}

export interface ResolutionResult {
  clearedCount: number;
  pointsEarned: number;
  jellyCleared: number;
  frostingCleared: number;
  licoriceCleared: number;
  stripedTriggered: number;
  specialsTriggered: number;
  collectedColors: Record<CandyColor, number>;
  vfx: VfxEvent[];
  spawnedSpecials: BoardCoord[];
}

function makeEmptyColorCounts(): Record<CandyColor, number> {
  return { red: 0, orange: 0, yellow: 0, green: 0, blue: 0, purple: 0 };
}

export function checkSpecialComboSwap(
  board: CellData[][],
  a: BoardCoord,
  b: BoardCoord
): boolean {
  const cA = board[a.row][a.col].candy;
  const cB = board[b.row][b.col].candy;
  if (!cA || !cB) return false;
  if (cA.special === 'color-bomb' || cB.special === 'color-bomb') return true;
  if (cA.special !== 'none' && cB.special !== 'none') return true;
  return false;
}

export function executeSpecialCombo(
  board: CellData[][],
  a: BoardCoord,
  b: BoardCoord,
  comboMultiplier: number
): ResolutionResult {
  const rows = board.length;
  const cols = board[0].length;
  const cA = board[a.row][a.col].candy!;
  const cB = board[b.row][b.col].candy!;
  const vfx: VfxEvent[] = [];
  const toHit = new Set<string>();
  const key = (r: number, c: number) => `${r},${c}`;

  const isStriped = (s: SpecialType) => s === 'striped-h' || s === 'striped-v';

  // Color Bomb + Color Bomb => Full board supernova
  if (cA.special === 'color-bomb' && cB.special === 'color-bomb') {
    vfx.push({ type: 'supernova', row: b.row, col: b.col, color: 'rainbow' });
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (board[r][c].active) toHit.add(key(r, c));
      }
    }
  } else if (cA.special === 'color-bomb' || cB.special === 'color-bomb') {
    const bombPos = cA.special === 'color-bomb' ? a : b;
    const otherCandy = cA.special === 'color-bomb' ? cB : cA;
    const targetColor = otherCandy.color;
    const upgradeSpecial = otherCandy.special !== 'none' ? otherCandy.special : 'none';

    toHit.add(key(a.row, a.col));
    toHit.add(key(b.row, b.col));

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = board[r][c];
        if (!cell.active || !cell.candy) continue;
        if (cell.candy.color === targetColor) {
          if (upgradeSpecial !== 'none' && cell.candy.special === 'none') {
            cell.candy.special =
              isStriped(upgradeSpecial)
                ? Math.random() < 0.5
                  ? 'striped-h'
                  : 'striped-v'
                : 'wrapped';
          }
          vfx.push({
            type: 'color-beam',
            row: bombPos.row,
            col: bombPos.col,
            targetRow: r,
            targetCol: c,
            color: targetColor,
          });
          toHit.add(key(r, c));
        }
      }
    }
  } else if (isStriped(cA.special) && isStriped(cB.special)) {
    // Striped + Striped => Iconic Cross Laser (like the screenshot!)
    vfx.push({ type: 'laser-cross', row: b.row, col: b.col, color: 'magenta' });
    for (let c = 0; c < cols; c++) {
      if (board[b.row][c].active) toHit.add(key(b.row, c));
    }
    for (let r = 0; r < rows; r++) {
      if (board[r][b.col].active) toHit.add(key(r, b.col));
    }
  } else if (
    (isStriped(cA.special) && cB.special === 'wrapped') ||
    (cA.special === 'wrapped' && isStriped(cB.special))
  ) {
    // Striped + Wrapped => 3 rows + 3 columns Mega Cross Laser
    vfx.push({ type: 'laser-mega-cross', row: b.row, col: b.col, color: 'magenta' });
    for (let dr = -1; dr <= 1; dr++) {
      const rr = b.row + dr;
      if (rr >= 0 && rr < rows) {
        for (let c = 0; c < cols; c++) {
          if (board[rr][c].active) toHit.add(key(rr, c));
        }
      }
    }
    for (let dc = -1; dc <= 1; dc++) {
      const cc = b.col + dc;
      if (cc >= 0 && cc < cols) {
        for (let r = 0; r < rows; r++) {
          if (board[r][cc].active) toHit.add(key(r, cc));
        }
      }
    }
  } else if (cA.special === 'wrapped' && cB.special === 'wrapped') {
    // Wrapped + Wrapped => 5x5 blast
    vfx.push({ type: 'wrapped-blast', row: b.row, col: b.col, color: cB.color });
    vfx.push({ type: 'shockwave', row: b.row, col: b.col, color: 'magenta' });
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const rr = b.row + dr;
        const cc = b.col + dc;
        if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && board[rr][cc].active) {
          toHit.add(key(rr, cc));
        }
      }
    }
  }

  // Record swapped specials before clearing their tags so they count toward objectives
  const initialStripedTriggered =
    (isStriped(cA.special) ? 1 : 0) + (isStriped(cB.special) ? 1 : 0);
  const initialSpecialsTriggered =
    (cA.special !== 'none' ? 1 : 0) + (cB.special !== 'none' ? 1 : 0);

  // Clear the original swapped special tags so they don't recursively double-fire
  cA.special = 'none';
  cB.special = 'none';

  const result = applyHitsAndChainReactions(board, toHit, new Map(), vfx, comboMultiplier, false);
  result.stripedTriggered += initialStripedTriggered;
  result.specialsTriggered += initialSpecialsTriggered;
  return result;
}

export function resolveMatchesOnBoard(
  board: CellData[][],
  groups: MatchGroup[],
  comboMultiplier: number
): ResolutionResult {
  const toHit = new Set<string>();
  const spawnMap = new Map<string, { color: CandyColor; special: SpecialType }>();
  const vfx: VfxEvent[] = [];

  for (const group of groups) {
    for (const coord of group.cells) {
      toHit.add(`${coord.row},${coord.col}`);
    }
    if (group.spawnSpecial !== 'none') {
      spawnMap.set(`${group.spawnCoord.row},${group.spawnCoord.col}`, {
        color: group.color,
        special: group.spawnSpecial,
      });
    }
  }

  return applyHitsAndChainReactions(board, toHit, spawnMap, vfx, comboMultiplier, true);
}

export function applyHammerAt(
  board: CellData[][],
  coord: BoardCoord
): ResolutionResult {
  const cell = board[coord.row][coord.col];
  const vfx: VfxEvent[] = [
    {
      type: 'shockwave',
      row: coord.row,
      col: coord.col,
      color: cell.candy ? cell.candy.color : 'cream',
    },
  ];
  const toHit = new Set<string>([`${coord.row},${coord.col}`]);
  return applyHitsAndChainReactions(board, toHit, new Map(), vfx, 1, false);
}

function applyHitsAndChainReactions(
  board: CellData[][],
  initialHits: Set<string>,
  spawnMap: Map<string, { color: CandyColor; special: SpecialType }>,
  vfx: VfxEvent[],
  comboMultiplier: number,
  damageAdjacentFrosting: boolean
): ResolutionResult {
  const rows = board.length;
  const cols = board[0].length;
  const key = (r: number, c: number) => `${r},${c}`;

  const hitSet = new Set<string>(initialHits);
  const triggeredSpecials = new Set<string>();
  let stripedTriggered = 0;
  let specialsTriggered = 0;
  const queue = Array.from(initialHits);

  // Chain reaction BFS for special candies caught inside blasts
  while (queue.length > 0) {
    const k = queue.shift()!;
    if (triggeredSpecials.has(k)) continue;
    const [r, c] = k.split(',').map(Number);
    const cell = board[r]?.[c];
    if (!cell || !cell.active || !cell.candy) continue;

    const spec = cell.candy.special;
    if (spec === 'none') continue;
    // Don't detonate a special if it's being freshly spawned at this coordinate (impossible before spawn anyway)
    triggeredSpecials.add(k);
    specialsTriggered++;
    if (spec === 'striped-h' || spec === 'striped-v') {
      stripedTriggered++;
    }

    if (spec === 'striped-h') {
      vfx.push({ type: 'laser-h', row: r, col: c, color: cell.candy.color });
      for (let cc = 0; cc < cols; cc++) {
        if (board[r][cc].active) {
          const nk = key(r, cc);
          if (!hitSet.has(nk)) {
            hitSet.add(nk);
            queue.push(nk);
          }
        }
      }
    } else if (spec === 'striped-v') {
      vfx.push({ type: 'laser-v', row: r, col: c, color: cell.candy.color });
      for (let rr = 0; rr < rows; rr++) {
        if (board[rr][c].active) {
          const nk = key(rr, c);
          if (!hitSet.has(nk)) {
            hitSet.add(nk);
            queue.push(nk);
          }
        }
      }
    } else if (spec === 'wrapped') {
      vfx.push({ type: 'wrapped-blast', row: r, col: c, color: cell.candy.color });
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const rr = r + dr;
          const cc = c + dc;
          if (rr >= 0 && rr < rows && cc >= 0 && cc < cols && board[rr][cc].active) {
            const nk = key(rr, cc);
            if (!hitSet.has(nk)) {
              hitSet.add(nk);
              queue.push(nk);
            }
          }
        }
      }
    } else if (spec === 'color-bomb') {
      // Pick most abundant color on board
      const counts = makeEmptyColorCounts();
      let bestColor: CandyColor = 'red';
      let bestCount = -1;
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          const cand = board[rr][cc].candy;
          if (cand && cand.special !== 'color-bomb') {
            counts[cand.color]++;
            if (counts[cand.color] > bestCount) {
              bestCount = counts[cand.color];
              bestColor = cand.color;
            }
          }
        }
      }
      for (let rr = 0; rr < rows; rr++) {
        for (let cc = 0; cc < cols; cc++) {
          const cand = board[rr][cc].candy;
          if (cand && cand.color === bestColor) {
            vfx.push({
              type: 'color-beam',
              row: r,
              col: c,
              targetRow: rr,
              targetCol: cc,
              color: bestColor,
            });
            const nk = key(rr, cc);
            if (!hitSet.has(nk)) {
              hitSet.add(nk);
              queue.push(nk);
            }
          }
        }
      }
    }
  }

  let clearedCount = 0;
  let pointsEarned = 0;
  let jellyCleared = 0;
  let frostingCleared = 0;
  let licoriceCleared = 0;
  const collectedColors = makeEmptyColorCounts();
  const adjacentFrostDamaged = new Set<string>();
  const spawnedSpecials: BoardCoord[] = [];

  // Process direct hits
  for (const k of hitSet) {
    const [r, c] = k.split(',').map(Number);
    const cell = board[r]?.[c];
    if (!cell || !cell.active) continue;

    // Direct hit on frosting (from special laser/blast/hammer)
    if (cell.frosting > 0) {
      cell.frosting--;
      frostingCleared++;
      pointsEarned += 150 * comboMultiplier;
      vfx.push({ type: 'frosting-break', row: r, col: c, color: 'cream' });
      continue;
    }

    // Licorice lock absorbs the first hit and unlocks the candy
    if (cell.licorice) {
      cell.licorice = false;
      licoriceCleared++;
      pointsEarned += 120 * comboMultiplier;
      vfx.push({ type: 'licorice-break', row: r, col: c, color: 'magenta' });
      // Also clear jelly beneath if struck by special
      if (cell.jelly > 0 && !damageAdjacentFrosting) {
        cell.jelly--;
        jellyCleared++;
        vfx.push({ type: 'jelly-clear', row: r, col: c, color: 'ice' });
      }
      continue;
    }

    // Normal / special candy clear
    if (cell.candy) {
      collectedColors[cell.candy.color]++;
      clearedCount++;
      pointsEarned += (cell.candy.special !== 'none' ? 180 : 60) * comboMultiplier;
      vfx.push({ type: 'pop', row: r, col: c, color: cell.candy.color });

      if (cell.jelly > 0) {
        cell.jelly--;
        jellyCleared++;
        pointsEarned += 100 * comboMultiplier;
        vfx.push({ type: 'jelly-clear', row: r, col: c, color: 'ice' });
      }

      const spawn = spawnMap.get(k);
      if (spawn) {
        cell.candy = {
          id: nextCandyId(),
          color: spawn.color,
          special: spawn.special,
        };
        spawnedSpecials.push({ row: r, col: c });
        vfx.push({ type: 'shockwave', row: r, col: c, color: spawn.color });
      } else {
        cell.candy = null;
      }

      // Splash damage to orthogonally adjacent frosting swirls
      if (damageAdjacentFrosting) {
        const dirs = [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];
        for (const [dr, dc] of dirs) {
          const nr = r + dr;
          const nc = c + dc;
          const nk = key(nr, nc);
          if (
            nr >= 0 &&
            nr < rows &&
            nc >= 0 &&
            nc < cols &&
            !adjacentFrostDamaged.has(nk) &&
            !hitSet.has(nk)
          ) {
            const adj = board[nr][nc];
            if (adj.active && adj.frosting > 0) {
              adjacentFrostDamaged.add(nk);
              adj.frosting--;
              frostingCleared++;
              pointsEarned += 150 * comboMultiplier;
              vfx.push({ type: 'frosting-break', row: nr, col: nc, color: 'cream' });
            }
          }
        }
      }
    }
  }

  return {
    clearedCount,
    pointsEarned,
    jellyCleared,
    frostingCleared,
    licoriceCleared,
    stripedTriggered,
    specialsTriggered,
    collectedColors,
    vfx,
    spawnedSpecials,
  };
}

export function applyGravityAndRefill(
  board: CellData[][],
  colorsCount: number
): SpawnMove[] {
  const rows = board.length;
  const cols = board[0].length;
  const moves: SpawnMove[] = [];

  for (let c = 0; c < cols; c++) {
    // Work bottom-to-top per column, letting candies fall past inactive holes & around locked/frosting blockers
    for (let r = rows - 1; r >= 0; r--) {
      const target = board[r][c];
      if (!target.active || target.frosting > 0 || target.candy !== null) continue;

      // Look upward for the nearest movable candy
      let sourceRow = -1;
      for (let sr = r - 1; sr >= 0; sr--) {
        const src = board[sr][c];
        if (!src.active) continue;
        if (src.frosting > 0 || src.licorice) {
          // Stop vertical drop here; try diagonal slide if available
          break;
        }
        if (src.candy !== null) {
          sourceRow = sr;
          break;
        }
      }

      if (sourceRow !== -1) {
        const candy = board[sourceRow][c].candy!;
        board[r][c].candy = candy;
        board[sourceRow][c].candy = null;
        moves.push({
          candyId: candy.id,
          fromRow: sourceRow,
          fromCol: c,
          toRow: r,
          toCol: c,
          isNew: false,
        });
      }
    }
  }

  // Diagonal slip under frosting/licorice blockers if any cells remain empty
  for (let pass = 0; pass < 3; pass++) {
    for (let r = rows - 1; r >= 1; r--) {
      for (let c = 0; c < cols; c++) {
        const target = board[r][c];
        if (!target.active || target.frosting > 0 || target.candy !== null) continue;
        const diagCols = Math.random() < 0.5 ? [c - 1, c + 1] : [c + 1, c - 1];
        for (const dc of diagCols) {
          if (dc < 0 || dc >= cols) continue;
          const src = board[r - 1][dc];
          if (src.active && src.frosting === 0 && !src.licorice && src.candy) {
            const candy = src.candy;
            target.candy = candy;
            src.candy = null;
            moves.push({
              candyId: candy.id,
              fromRow: r - 1,
              fromCol: dc,
              toRow: r,
              toCol: c,
              isNew: false,
            });
            break;
          }
        }
      }
    }
  }

  // Spawn fresh candies from above the board for any still-empty active slots
  for (let c = 0; c < cols; c++) {
    let spawnOffset = 1;
    for (let r = rows - 1; r >= 0; r--) {
      const cell = board[r][c];
      if (!cell.active || cell.frosting > 0 || cell.candy !== null) continue;
      const newCandy: CandyPiece = {
        id: nextCandyId(),
        color: randomColor(colorsCount),
        special: 'none',
      };
      cell.candy = newCandy;
      moves.push({
        candyId: newCandy.id,
        fromRow: -spawnOffset,
        fromCol: c,
        toRow: r,
        toCol: c,
        isNew: true,
      });
      spawnOffset++;
    }
  }

  return moves;
}

export function findValidMoves(board: CellData[][]): [BoardCoord, BoardCoord][] {
  const rows = board.length;
  const cols = board[0].length;
  const valid: [BoardCoord, BoardCoord][] = [];

  const testPair = (a: BoardCoord, b: BoardCoord) => {
    if (!canSwapCells(board, a, b)) return;
    if (checkSpecialComboSwap(board, a, b)) {
      valid.push([a, b]);
      return;
    }
    // Temporarily swap
    const tmp = board[a.row][a.col].candy;
    board[a.row][a.col].candy = board[b.row][b.col].candy;
    board[b.row][b.col].candy = tmp;

    const groups = findMatchGroups(board);
    // Swap back
    board[b.row][b.col].candy = board[a.row][a.col].candy;
    board[a.row][a.col].candy = tmp;

    if (groups.length > 0) {
      valid.push([a, b]);
    }
  };

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (c + 1 < cols) testPair({ row: r, col: c }, { row: r, col: c + 1 });
      if (r + 1 < rows) testPair({ row: r, col: c }, { row: r + 1, col: c });
    }
  }

  return valid;
}

export function shuffleBoardInPlace(board: CellData[][], colorsCount: number): void {
  const movableCells: CellData[] = [];
  for (const row of board) {
    for (const cell of row) {
      if (cell.active && cell.frosting === 0 && !cell.licorice && cell.candy) {
        movableCells.push(cell);
      }
    }
  }

  if (movableCells.length < 3) return;

  for (let attempt = 0; attempt < 20; attempt++) {
    const candies = movableCells.map((cell) => cell.candy!);
    for (let i = candies.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [candies[i], candies[j]] = [candies[j], candies[i]];
    }
    movableCells.forEach((cell, idx) => {
      cell.candy = candies[idx];
    });

    // Clear accidental immediate matches
    const groups = findMatchGroups(board);
    if (groups.length === 0 && findValidMoves(board).length > 0) {
      return;
    }
  }

  // Fallback: force a guaranteed valid matchable triad if board is super tight
  for (let r = 0; r < board.length; r++) {
    for (let c = 0; c < board[0].length - 2; c++) {
      const c0 = board[r][c];
      const c1 = board[r][c + 1];
      const c2 = board[r][c + 2];
      if (
        c0.active &&
        c1.active &&
        c2.active &&
        !c0.licorice &&
        !c1.licorice &&
        !c2.licorice &&
        c0.candy &&
        c1.candy &&
        c2.candy
      ) {
        const chosen = randomColor(colorsCount);
        c0.candy.color = chosen;
        c1.candy.color = chosen;
        if (r + 1 < board.length && board[r + 1][c + 2].candy && !board[r + 1][c + 2].licorice) {
          board[r + 1][c + 2].candy!.color = chosen;
          return;
        }
      }
    }
  }
}
