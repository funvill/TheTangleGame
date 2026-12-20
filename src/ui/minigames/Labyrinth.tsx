import { useEffect, useMemo, useState } from 'react';
import type { Rng } from '../../engine/rng';
import type { MinigameProps } from './MinigameModal';

const N = 11;
// walls[y][x] = [top, right, bottom, left]
type Cell = [boolean, boolean, boolean, boolean];
const DIRS: [number, number, number, number][] = [
  [0, -1, 0, 2],
  [1, 0, 1, 3],
  [0, 1, 2, 0],
  [-1, 0, 3, 1],
];

export function makeMaze(rng: Rng, n = N): Cell[][] {
  const walls: Cell[][] = Array.from({ length: n }, () => Array.from({ length: n }, () => [true, true, true, true] as Cell));
  const seen = Array.from({ length: n }, () => Array(n).fill(false));
  const stack: [number, number][] = [[0, 0]];
  seen[0][0] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const opts = DIRS.filter(([dx, dy]) => {
      const nx = x + dx;
      const ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny][nx];
    });
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const [dx, dy, w, back] = rng.pick(opts);
    walls[y][x][w] = false;
    walls[y + dy][x + dx][back] = false;
    seen[y + dy][x + dx] = true;
    stack.push([x + dx, y + dy]);
  }
  return walls;
}

/** Walk the 🕵️ from the top-left to the 🚉 exit with arrow keys / WASD or by clicking next to you. */
export function Labyrinth({ rng, onWin }: MinigameProps) {
  const maze = useMemo(() => makeMaze(rng), [rng]);
  const [pos, setPos] = useState<[number, number]>([0, 0]);

  const step = (d: number) =>
    setPos(([x, y]) => {
      if (maze[y][x][DIRS[d][2]]) return [x, y];
      return [x + DIRS[d][0], y + DIRS[d][1]];
    });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, number> = { ArrowUp: 0, w: 0, ArrowRight: 1, d: 1, ArrowDown: 2, s: 2, ArrowLeft: 3, a: 3 };
      if (e.key in map) {
        e.preventDefault();
        step(map[e.key]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    if (pos[0] === N - 1 && pos[1] === N - 1) onWin();
  }, [pos, onWin]);

  const clickCell = (x: number, y: number) => {
    const d = DIRS.findIndex(([dx, dy]) => pos[0] + dx === x && pos[1] + dy === y);
    if (d >= 0) step(d);
  };

  return (
    <div className="labyrinth">
      <p>Reach the 🚉 exit. Use the arrow keys or WASD, or click a square next to you.</p>
      <div className="maze" style={{ gridTemplateColumns: `repeat(${N}, 30px)` }}>
        {maze.map((row, y) =>
          row.map((w, x) => (
            <div
              key={`${x}-${y}`}
              className="maze-cell"
              onClick={() => clickCell(x, y)}
              style={{
                borderTopWidth: w[0] ? 3 : 0,
                borderRightWidth: w[1] ? 3 : 0,
                borderBottomWidth: w[2] ? 3 : 0,
                borderLeftWidth: w[3] ? 3 : 0,
              }}
            >
              {pos[0] === x && pos[1] === y ? '🕵️' : x === N - 1 && y === N - 1 ? '🚉' : ''}
            </div>
          )),
        )}
      </div>
    </div>
  );
}
