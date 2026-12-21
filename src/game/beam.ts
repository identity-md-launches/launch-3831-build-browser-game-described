// The rules of light. Pure logic with no Three.js, so it can be reasoned about
// (and solved) on its own.
//
// The board is a grid of cells: col runs east (+x), row runs south (+z).
// Directions: 0 east, 1 south, 2 west, 3 north.
//
// The rules, in the order the rooms bring them in:
// - A mirror turns light a quarter turn. It has two settings, '/' and '\'.
// - A prism sends any light that enters it out of its bright face, except
//   light that arrives on that face, which it swallows. Four settings.
// - A coloured filter (fixed) tints white light its own colour, lets light of
//   its own colour through and stops light of any other colour. A coloured
//   lock opens only to light of its colour; a plain lock takes any light.
// - A splitter is a half-silvered mirror: light both passes straight on and
//   turns as a mirror would. Two settings, like a mirror.
// - Doors (fixed) stop light, but stand open while every eye in the room is
//   lit. Light passes over an eye. Doors start shut: they open only if the eyes
//   are lit with the doors shut, and they stay open only if the eyes are still
//   lit once they are open.
// A room is open when every lock in it is lit at once.

export type Dir = 0 | 1 | 2 | 3;

export const DX: readonly number[] = [1, 0, -1, 0];
export const DZ: readonly number[] = [0, 1, 0, -1];

/** 0 white (the lantern's own), 1 red, 2 green, 3 blue. */
export type Hue = 0 | 1 | 2 | 3;
export const HUE_NAMES: readonly string[] = ['white', 'red', 'green', 'blue'];

export type PieceKind = 'mirror' | 'prism' | 'splitter';

export interface Piece {
  kind: PieceKind;
  col: number;
  row: number;
  /** How many settings it has: a mirror or splitter 2, a prism 4. */
  states: number;
}

export interface Cell { col: number; row: number }
export interface Filter extends Cell { hue: Hue }
export interface Lock extends Cell { hue: Hue }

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
  locks: Lock[];
  filters: Filter[];
  doors: Cell[];
  eyes: Cell[];
}

export interface Segment { ax: number; az: number; bx: number; bz: number; hue: Hue }

/** A traced beam, which a splitter may have split into several. Cell centres are whole numbers. */
export interface Trace {
  segments: Segment[];
  /** Where light stopped short of a lock: against a wall, a shut door, a filter or a lock of the wrong colour. */
  ends: Array<{ x: number; z: number; hue: Hue }>;
  /** True when every lock is lit. */
  lit: boolean;
  /** One per lock. */
  locksLit: boolean[];
  /** One per eye. */
  eyesLit: boolean[];
  doorsOpen: boolean;
  /** Each lock that light of the wrong colour struck. */
  refused: number[];
  /** Index of each piece the light touched. */
  touched: number[];
}

function turnDir(d: number, by: number): Dir {
  const r = (((d + by) % 4) + 4) % 4;
  return r === 0 ? 0 : r === 1 ? 1 : r === 2 ? 2 : 3;
}

// A mirror in setting 0 runs like '/', setting 1 like '\' (seen from above, north up).
const SLASH: readonly Dir[] = [3, 2, 1, 0];
const BACKSLASH: readonly Dir[] = [1, 0, 3, 2];

/** Where light travelling in direction `d` leaves a piece. An empty list: the piece stops it. */
export function bend(kind: PieceKind, setting: number, d: Dir): Dir[] {
  if (kind === 'mirror') return [setting % 2 === 0 ? SLASH[d] : BACKSLASH[d]];
  if (kind === 'splitter') return [d, setting % 2 === 0 ? SLASH[d] : BACKSLASH[d]];
  const out = turnDir(setting, 0);
  const enteredFrom = turnDir(d, 2);
  return enteredFrom === out ? [] : [out];
}

/** What a filter does to light of a hue: the hue it leaves with, or -1 if it stops it. */
export function filtered(filter: Hue, hue: Hue): Hue | -1 {
  if (hue === 0 || hue === filter) return filter;
  return -1;
}

function traceWith(board: Board, settings: number[], doorsOpen: boolean): Trace {
  const key = (c: number, r: number) => r * board.cols + c;
  const pieceAt = new Map<number, number>();
  board.pieces.forEach((p, i) => pieceAt.set(key(p.col, p.row), i));
  const filterAt = new Map<number, Hue>();
  for (const f of board.filters) filterAt.set(key(f.col, f.row), f.hue);
  const lockAt = new Map<number, number>();
  board.locks.forEach((l, i) => lockAt.set(key(l.col, l.row), i));
  const eyeAt = new Map<number, number>();
  board.eyes.forEach((e, i) => eyeAt.set(key(e.col, e.row), i));
  const doorAt = new Set<number>();
  for (const d of board.doors) doorAt.add(key(d.col, d.row));

  const segments: Segment[] = [];
  const ends: Array<{ x: number; z: number; hue: Hue }> = [];
  const locksLit = board.locks.map(() => false);
  const eyesLit = board.eyes.map(() => false);
  const touched: number[] = [];
  const refused: number[] = [];
  const seen = new Set<number>();
  const queue: Array<{ c: number; r: number; d: Dir; hue: Hue }> = [
    { c: board.lantern.col, r: board.lantern.row, d: board.lantern.dir, hue: 0 },
  ];
  let guard = 0;
  while (queue.length > 0 && guard < 64) {
    guard += 1;
    const ray = queue.shift();
    if (!ray) break;
    let { c, r, d, hue } = ray;
    let sx = c;
    let sz = r;
    const close = (x: number, z: number) => {
      if (x !== sx || z !== sz) segments.push({ ax: sx, az: sz, bx: x, bz: z, hue });
      sx = x;
      sz = z;
    };
    for (let step = 0; step < 400; step += 1) {
      const nc = c + DX[d];
      const nr = r + DZ[d];
      const k = key(nc, nr);
      const blocked = nc < 0 || nr < 0 || nc >= board.cols || nr >= board.rows || board.walls[k] || (doorAt.has(k) && !doorsOpen);
      if (blocked) {
        close(c + DX[d] * 0.5, r + DZ[d] * 0.5);
        ends.push({ x: sx, z: sz, hue });
        break;
      }
      c = nc;
      r = nr;
      const lock = lockAt.get(k);
      if (lock !== undefined) {
        const want = board.locks[lock].hue;
        const ok = want === 0 || want === hue;
        if (ok) {
          close(c, r);
          locksLit[lock] = true;
        } else {
          close(c - DX[d] * 0.3, r - DZ[d] * 0.3);
          ends.push({ x: sx, z: sz, hue });
          if (refused.indexOf(lock) < 0) refused.push(lock);
        }
        break;
      }
      if (c === board.lantern.col && r === board.lantern.row) {
        close(c - DX[d] * 0.3, r - DZ[d] * 0.3);
        ends.push({ x: sx, z: sz, hue });
        break;
      }
      const eye = eyeAt.get(k);
      if (eye !== undefined) eyesLit[eye] = true;
      const f = filterAt.get(k);
      if (f !== undefined) {
        const out = filtered(f, hue);
        close(c, r);
        if (out === -1) {
          ends.push({ x: sx, z: sz, hue });
          break;
        }
        hue = out;
        continue;
      }
      const index = pieceAt.get(k);
      if (index === undefined) continue;
      const seenKey = (k * 4 + d) * 4 + hue;
      if (seen.has(seenKey)) {
        close(c, r);
        break;
      }
      seen.add(seenKey);
      if (touched.indexOf(index) < 0) touched.push(index);
      close(c, r);
      const outs = bend(board.pieces[index].kind, settings[index], d);
      if (outs.length === 0) {
        ends.push({ x: sx, z: sz, hue });
        break;
      }
      for (let i = 1; i < outs.length; i += 1) queue.push({ c, r, d: outs[i], hue });
      d = outs[0];
    }
  }
  return {
    segments,
    ends,
    lit: locksLit.length > 0 && locksLit.every((x) => x),
    locksLit,
    eyesLit,
    doorsOpen,
    refused,
    touched,
  };
}

/** Follows the lantern's light across the board with every piece in `settings`. */
export function trace(board: Board, settings: number[]): Trace {
  const shut = traceWith(board, settings, false);
  if (board.doors.length === 0 || board.eyes.length === 0) return shut;
  if (!shut.eyesLit.every((x) => x)) return shut;
  const open = traceWith(board, settings, true);
  return open.eyesLit.every((x) => x) ? open : shut;
}
