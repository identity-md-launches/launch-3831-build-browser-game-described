// The rooms, drawn as text, north at the top.
//
//   .  floor              #  pillar (stops light)
//   L  the lantern        K  the lock
//   /  mirror, set '/'    \  mirror, set '\'   (both turn)
//   e s w n  prism whose bright face looks east, south, west or north (turns)
//
// Every room is checked by a breadth-first solver: each starts unsolved and
// the fewest turns that open it are noted as `par`.
import type { Board, Dir, Piece } from './beam';

export interface LevelDef {
  name: string;
  /** One line shown when the room opens. */
  note: string;
  /** The way the lantern shines. */
  lantern: Dir;
  /** Fewest turns that open the lock. */
  par: number;
  grid: string[];
}

export const LEVELS: LevelDef[] = [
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
];

const PRISM_DIRS = 'eswn';

export function parseLevel(def: LevelDef): Board {
  const rows = def.grid.length;
  const cols = def.grid[0].length;
  const walls: boolean[] = [];
  const pieces: Piece[] = [];
  const start: number[] = [];
  let lantern = { col: 0, row: 0, dir: def.lantern };
  let lock = { col: cols - 1, row: rows - 1 };
  for (let row = 0; row < rows; row += 1) {
    const line = def.grid[row];
    for (let col = 0; col < cols; col += 1) {
      const ch = line.charAt(col);
      walls.push(ch === '#');
      if (ch === 'L') lantern = { col, row, dir: def.lantern };
      else if (ch === 'K') lock = { col, row };
      else if (ch === '/' || ch === '\\') {
        pieces.push({ kind: 'mirror', col, row, states: 2 });
        start.push(ch === '/' ? 0 : 1);
      } else {
        const p = PRISM_DIRS.indexOf(ch);
        if (p >= 0) {
          pieces.push({ kind: 'prism', col, row, states: 4 });
          start.push(p);
        }
      }
    }
  }
  return { name: def.name, note: def.note, cols, rows, walls, pieces, start, lantern, lock };
}
