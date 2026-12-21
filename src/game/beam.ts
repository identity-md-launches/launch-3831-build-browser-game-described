// The rules of light. Pure logic with no Three.js, so it can be reasoned about
// (and solved) on its own.
//
// The board is a grid of cells: col runs east (+x), row runs south (+z).
// Directions: 0 east, 1 south, 2 west, 3 north.

export type Dir = 0 | 1 | 2 | 3;

export const DX: readonly number[] = [1, 0, -1, 0];
export const DZ: readonly number[] = [0, 1, 0, -1];

export type PieceKind = 'mirror' | 'prism';

export interface Piece {
  kind: PieceKind;
  col: number;
  row: number;
  /** How many settings it has: a mirror 2, a prism 4. */
  states: number;
}

export interface Board {
  name: string;
  note: string;
  cols: number;
  rows: number;
  /** One per cell, row by row: true where a pillar stands. */
  walls: boolean[];
  pieces: Piece[];
  /** The setting each piece starts in. */
  start: number[];
  lantern: { col: number; row: number; dir: Dir };
  lock: { col: number; row: number };
}

/** A traced beam: the corners it turns, in cell units (cell centres are whole numbers). */
export interface Trace {
  points: Array<{ x: number; z: number }>;
  /** True if the beam reached the lock. */
  lit: boolean;
  /** Index of each piece the beam touched. */
  touched: number[];
}

function turnDir(d: number, by: number): Dir {
  const r = (((d + by) % 4) + 4) % 4;
  return r === 0 ? 0 : r === 1 ? 1 : r === 2 ? 2 : 3;
}

// A mirror in setting 0 runs like '/', setting 1 like '\' (seen from above, north up).
const SLASH: readonly Dir[] = [3, 2, 1, 0];
const BACKSLASH: readonly Dir[] = [1, 0, 3, 2];

/**
 * Where a beam travelling in direction `d` goes after entering a piece.
 * null: the piece stops it.
 */
export function bend(kind: PieceKind, setting: number, d: Dir): Dir | null {
  if (kind === 'mirror') return setting % 2 === 0 ? SLASH[d] : BACKSLASH[d];
  // A prism sends any light that enters it out through its bright face (its
  // setting), except light that arrives on that face, which it swallows.
  const out = turnDir(setting, 0);
  const enteredFrom = turnDir(d, 2);
  return enteredFrom === out ? null : out;
}

/** Follows the lantern's beam across the board with every piece in `settings`. */
export function trace(board: Board, settings: number[]): Trace {
  const at = new Map<number, number>();
  board.pieces.forEach((p, i) => at.set(p.row * board.cols + p.col, i));
  let c = board.lantern.col;
  let r = board.lantern.row;
  let d: Dir = board.lantern.dir;
  const points: Array<{ x: number; z: number }> = [{ x: c, z: r }];
  const touched: number[] = [];
  const seen = new Set<number>();
  for (let step = 0; step < 400; step += 1) {
    const nc = c + DX[d];
    const nr = r + DZ[d];
    if (nc < 0 || nr < 0 || nc >= board.cols || nr >= board.rows || board.walls[nr * board.cols + nc]) {
      points.push({ x: c + DX[d] * 0.5, z: r + DZ[d] * 0.5 });
      return { points, lit: false, touched };
    }
    c = nc;
    r = nr;
    if (c === board.lock.col && r === board.lock.row) {
      points.push({ x: c, z: r });
      return { points, lit: true, touched };
    }
    if (c === board.lantern.col && r === board.lantern.row) {
      points.push({ x: c - DX[d] * 0.3, z: r - DZ[d] * 0.3 });
      return { points, lit: false, touched };
    }
    const index = at.get(r * board.cols + c);
    if (index === undefined) continue;
    const piece = board.pieces[index];
    touched.push(index);
    const key = (r * board.cols + c) * 4 + d;
    if (seen.has(key)) {
      points.push({ x: c, z: r });
      return { points, lit: false, touched };
    }
    seen.add(key);
    points.push({ x: c, z: r });
    const next = bend(piece.kind, settings[index], d);
    if (next === null) return { points, lit: false, touched };
    d = next;
  }
  return { points, lit: false, touched };
}
