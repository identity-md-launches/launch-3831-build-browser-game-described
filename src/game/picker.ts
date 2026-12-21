// Choosing a piece. Move (keys, stick, touch stick) or look (mouse, drag,
// right stick) hops the cursor to the nearest turnable piece in that direction,
// so every way of playing picks pieces the same way.
import type { InputState } from '../platform/kit/types';
import type { Board } from './beam';

export interface Picker {
  reset(): void;
  /** The piece the cursor starts on: the one nearest the lantern. */
  first(board: Board): number;
  /** Returns the piece chosen after this frame's input. */
  step(dt: number, input: InputState, board: Board, selected: number): number;
}

const HOLD_FIRST = 0.34;
const HOLD_NEXT = 0.17;
const LOOK_STEP = 0.11;

/** The nearest piece to piece number origin in direction (dx, dz), or that same piece when there is none. */
export function neighbour(board: Board, origin: number, dx: number, dz: number): number {
  const a = board.pieces[origin];
  let best = origin;
  let bestScore = Infinity;
  board.pieces.forEach((p, i) => {
    if (i === origin) return;
    const vx = p.col - a.col;
    const vz = p.row - a.row;
    const along = vx * dx + vz * dz;
    if (along <= 0) return;
    const across = Math.abs(vx * dz - vz * dx);
    if (across > along * 2) return;
    const score = along + across * 2.5;
    if (score < bestScore) { bestScore = score; best = i; }
  });
  return best;
}

export function createPicker(): Picker {
  let heldX = 0;
  let heldZ = 0;
  let repeat = 0;
  let lookX = 0;
  let lookY = 0;
  return {
    reset() {
      heldX = 0; heldZ = 0; repeat = 0; lookX = 0; lookY = 0;
    },
    first(board) {
      let best = 0;
      let bestD = Infinity;
      board.pieces.forEach((p, i) => {
        const d = Math.abs(p.col - board.lantern.col) + Math.abs(p.row - board.lantern.row);
        if (d < bestD) { bestD = d; best = i; }
      });
      return best;
    },
    step(dt, input, board, selected) {
      if (board.pieces.length === 0) return selected;
      // Move: the stronger axis wins; y forward is north, which is -z.
      const mx = input.move.x;
      const my = input.move.y;
      let dx = 0;
      let dz = 0;
      if (Math.max(Math.abs(mx), Math.abs(my)) > 0.5) {
        if (Math.abs(mx) >= Math.abs(my)) dx = Math.sign(mx);
        else dz = -Math.sign(my);
      }
      let next = selected;
      if (dx === 0 && dz === 0) {
        heldX = 0; heldZ = 0;
      } else if (dx !== heldX || dz !== heldZ) {
        heldX = dx; heldZ = dz;
        repeat = HOLD_FIRST;
        next = neighbour(board, selected, dx, dz);
      } else {
        repeat -= dt;
        if (repeat <= 0) {
          repeat = HOLD_NEXT;
          next = neighbour(board, selected, dx, dz);
        }
      }
      // Look: gathered until it is a clear push one way.
      lookX += input.look.x;
      lookY += input.look.y;
      const decay = Math.exp(-dt * 3);
      if (Math.abs(lookX) >= LOOK_STEP || Math.abs(lookY) >= LOOK_STEP) {
        if (Math.abs(lookX) >= Math.abs(lookY)) next = neighbour(board, next, Math.sign(lookX), 0);
        else next = neighbour(board, next, 0, -Math.sign(lookY));
        lookX = 0;
        lookY = 0;
      } else {
        lookX *= decay;
        lookY *= decay;
      }
      return next;
    },
  };
}
