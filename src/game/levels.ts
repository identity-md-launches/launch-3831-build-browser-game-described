// The eight rooms, drawn by hand as text, north at the top.
//
//   .  floor              #  pillar (stops light)
//   L  the lantern        K  a lock (its colour, if any, is in `locks`)
//   /  mirror, set '/'    \  mirror, set '\'               (turn)
//   e s w n  prism whose bright face looks east, south, west or north (turn)
//   Z  splitter, set '/'  N  splitter, set '\'             (turn)
//   R G B  red, green or blue glass (fixed)
//   D  door (fixed): open only while every eye is lit
//   o  eye (fixed): light passes over it
//
// Each room adds an idea: 1 mirrors, 2 prisms, 3 coloured glass and coloured
// locks, 4 glass that refuses tinted light, 5 splitters and two locks at once,
// 6 doors and eyes, 7 a splitter holding an eye lit while light goes through
// the door, 8 all of it with two coloured locks. The fewest turns rise
// 4, 6, 7, 8, 9, 10, 11, 12, and the pieces and the lengths of the paths grow.
//
// Solutions: cells are (column, row) counted from 0 at the west and north.
// "Turn" is the Turn action (clockwise, a prism's face goes e > s > w > n).
// A mirror or splitter has two settings, so one turn either way flips it.
// Every room was checked by a scratch solver that tries every setting of
// every piece: each has a solution, none starts solved, and `par` is the
// fewest turns from the start.
import type { Board, Cell, Dir, Filter, Hue, Lock, Piece } from './beam';

export interface LevelDef {
  name: string;
  /** One line shown when the room opens. */
  note: string;
  /** The way the lantern shines. */
  lantern: Dir;
  /** Fewest turns that open the lock. */
  par: number;
  grid: string[];
  /** The colour each lock wants, in reading order. A lock not listed takes any light. */
  locks?: Hue[];
}

export const LEVELS: LevelDef[] = [
  // Solution: Turn mirrors (5,0), (2,2), (2,4) and (5,4) once each. 4 turns.
  {
    name: 'The Antechamber',
    note: 'Turn the mirrors so the lantern light finds the lock.',
    lantern: 0,
    par: 4,
    grid: [
      '...#.\\K',
      '....#..',
      'L./....',
      '.......',
      '../..\\.',
    ],
  },
  // Solution: Turn mirrors (6,0), (0,2) and (3,5) once; turn prism (3,2) once to face south; turn prism (6,5) twice to face north. 6 turns.
  {
    name: 'The Prism Hall',
    note: 'A prism throws all light out of its bright face. Light striking that face is lost.',
    lantern: 1,
    par: 6,
    grid: [
      'L...#.\\K',
      '....#...',
      '/..e...#',
      '.....s..',
      '.\\......',
      '.#./..s.',
    ],
  },
  // Solution: Turn mirror (0,2) once (the north route through blue is refused). Turn prisms (0,4) and (6,4) twice to face east, prism (7,4) twice to face north. Red light reaches the lock. 7 turns.
  {
    name: 'The Tinted Pane',
    note: 'Coloured glass tints white light. This lock opens only to red.',
    lantern: 2,
    par: 7,
    locks: [1],
    grid: [
      '/..B...\\',
      '........',
      '\\L.#..#.',
      '.......K',
      'w..R..ws',
      '........',
    ],
  },
  // Solution: Turn mirror (0,3) once to send light south; turn prism (0,6) twice to face east (through blue glass); turn prism (8,6) twice and prism (8,3) twice to face north; turn mirror (8,1) once to send it west into the lock. 8 turns.
  {
    name: 'Blue Hour',
    note: 'Light already tinted cannot pass glass of another colour.',
    lantern: 2,
    par: 8,
    locks: [3],
    grid: [
      'e...R...\\',
      '.......K/',
      '..#...#..',
      '\\...L...s',
      '.........',
      '..#.G.#..',
      'w...B...s',
    ],
  },
  // Solution: Turn splitter (4,3) once to '\'. Through: prism (7,3) twice to north, prism (7,0) twice to west, mirror (1,0) once, into the lock at (1,1). Turned: prism (4,5) twice to east, mirror (8,5) once, into the lock at (8,6). 9 turns.
  {
    name: 'The Split Beam',
    note: 'A splitter lets light through and turns it too. Light both locks at once.',
    lantern: 0,
    par: 9,
    grid: [
      '.\\.....e.',
      '.K.......',
      '.........',
      'L...Z..s.',
      '.........',
      '....w.../',
      '........K',
    ],
  },
  // Solution: Turn prism (2,0) twice to face east (over the eye), mirror (8,0) once, prism (8,4) twice to face west, mirrors (5,4) and (5,5) once each, prism (0,5) twice to face south, mirror (0,6) once. Light runs east through the open door at (7,6). 10 turns.
  {
    name: 'The Watching Eye',
    note: 'A door stands open only while light falls on the eye.',
    lantern: 0,
    par: 10,
    grid: [
      'L.w.o.../',
      '.........',
      '.........',
      '.........',
      '.....\\..e',
      'n....\\.##',
      '/......DK',
    ],
  },
  // Solution: Turn prism (2,3) twice to face east; splitter (4,3) once to '/'. Up: prism (4,0) twice to west, prism (0,0) twice to south, onto the eye at (0,2). Through red glass: prism (8,3) twice to south, through the door, prism (8,5) twice to east into the red lock. 11 turns.
  {
    name: 'Eye and Door',
    note: 'One beam cannot be in two places. A splitter can.',
    lantern: 0,
    par: 11,
    locks: [1],
    grid: [
      'n...e.....',
      '..........',
      'o.#...#...',
      'L.w.N.R.n.',
      '........D#',
      '........wK',
      '.........#',
    ],
  },
  // Solution: Turn mirror (0,4) once; prism (1,4) twice to east; splitter (2,4) once to '/'. Up: prism (2,0) twice to east, through red glass and over the eye, prism (9,0) twice to south, mirror (9,2) once into the red lock. Through blue glass: prism (8,4) twice to south, through the door, mirror (8,7) once into the blue lock. 12 turns.
  {
    name: 'The Last Lock',
    note: 'Red to one lock, blue to the other, and the eye kept lit.',
    lantern: 1,
    par: 12,
    locks: [1, 3],
    grid: [
      '..w.R.o..n',
      'L.........',
      '........K\\',
      '..........',
      '/wN...B.n.',
      '.......#.#',
      '........D.',
      '......K.\\.',
    ],
  },
];

const PRISM_DIRS = 'eswn';
const FILTERS = '.RGB';

export function parseLevel(def: LevelDef): Board {
  const rows = def.grid.length;
  const cols = def.grid[0].length;
  const walls: boolean[] = [];
  const pieces: Piece[] = [];
  const start: number[] = [];
  const locks: Lock[] = [];
  const filters: Filter[] = [];
  const doors: Cell[] = [];
  const eyes: Cell[] = [];
  let lantern = { col: 0, row: 0, dir: def.lantern };
  for (let row = 0; row < rows; row += 1) {
    const line = def.grid[row];
    for (let col = 0; col < cols; col += 1) {
      const ch = line.charAt(col);
      walls.push(ch === '#');
      if (ch === 'L') lantern = { col, row, dir: def.lantern };
      else if (ch === 'K') {
        const hues = def.locks ?? [];
        const hue: Hue = locks.length < hues.length ? hues[locks.length] : 0;
        locks.push({ col, row, hue });
      } else if (ch === '/' || ch === '\\') {
        pieces.push({ kind: 'mirror', col, row, states: 2 });
        start.push(ch === '/' ? 0 : 1);
      } else if (ch === 'Z' || ch === 'N') {
        pieces.push({ kind: 'splitter', col, row, states: 2 });
        start.push(ch === 'Z' ? 0 : 1);
      } else if (ch === 'D') doors.push({ col, row });
      else if (ch === 'o') eyes.push({ col, row });
      else {
        const f = FILTERS.indexOf(ch);
        if (f > 0) filters.push({ col, row, hue: f === 1 ? 1 : f === 2 ? 2 : 3 });
        const p = PRISM_DIRS.indexOf(ch);
        if (p >= 0) {
          pieces.push({ kind: 'prism', col, row, states: 4 });
          start.push(p);
        }
      }
    }
  }
  return { name: def.name, note: def.note, cols, rows, walls, pieces, start, lantern, locks, filters, doors, eyes };
}
