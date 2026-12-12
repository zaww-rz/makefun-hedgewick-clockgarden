// maze.js — generation and pathfinding only.
// Growing Tree (one texture knob) + braiding (loops, so a chase always has
// an escape route) + BFS distances used to place the exit, seeds and fox
// where the walking distance — not the straight line — makes them matter.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opp: 's' },
  { dx: 1, dy: 0, wall: 'e', opp: 'w' },
  { dx: 0, dy: 1, wall: 's', opp: 'n' },
  { dx: -1, dy: 0, wall: 'w', opp: 'e' },
];
export { DIRS };

export function generateMaze(cols, rows, rng, newestBias = 0.72, braid = 0.42) {
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, seen: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cols || y >= rows ? null : cells[y * cols + x]);
  const start = at(0, rows - 1);
  start.seen = true;
  const active = [start];
  while (active.length) {
    // Growing Tree: mostly extend the newest cell (long winding corridors),
    // sometimes a random one (branches). One knob, two maze textures.
    const idx = rng() < newestBias ? active.length - 1 : Math.floor(rng() * active.length);
    const cell = active[idx];
    const options = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter((o) => o.next && !o.next.seen);
    if (!options.length) { active.splice(idx, 1); continue; }
    const { d, next } = options[Math.floor(rng() * options.length)];
    cell.walls[d.wall] = false;
    next.walls[d.opp] = false;
    next.seen = true;
    active.push(next);
  }
  // Braid: knock through walls at dead ends so the maze has loops.
  // A perfect maze plus a chasing fox is a death sentence at every dead end.
  for (const cell of cells) {
    const open = DIRS.filter((d) => !cell.walls[d.wall]);
    if (open.length !== 1 || rng() > braid) continue;
    const closed = DIRS
      .map((d) => ({ d, next: at(cell.x + d.dx, cell.y + d.dy) }))
      .filter((o) => o.next && cell.walls[o.d.wall]);
    if (!closed.length) continue;
    const { d, next } = closed[Math.floor(rng() * closed.length)];
    cell.walls[d.wall] = false;
    next.walls[d.opp] = false;
  }
  return { cols, rows, cells, at };
}

export function neighbours(maze, cell, blocked = null) {
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const next = maze.at(cell.x + d.dx, cell.y + d.dy);
    if (!next) continue;
    if (blocked && blocked.has(next.y * maze.cols + next.x)) continue;
    out.push(next);
  }
  return out;
}

// Breadth-first distances from one cell; -1 where unreachable.
export function bfsDistances(maze, from, blocked = null) {
  const dist = new Int32Array(maze.cols * maze.rows).fill(-1);
  const queue = [from];
  dist[from.y * maze.cols + from.x] = 0;
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of neighbours(maze, cell, blocked)) {
      const k = next.y * maze.cols + next.x;
      if (dist[k] !== -1) continue;
      dist[k] = dist[cell.y * maze.cols + cell.x] + 1;
      queue.push(next);
    }
  }
  return dist;
}

// Shortest walking path from `from` to `to` (list of cells, excluding `from`).
export function bfsPath(maze, from, to, blocked = null) {
  if (from === to) return [];
  const prev = new Map();
  const queue = [from];
  prev.set(from.y * maze.cols + from.x, null);
  for (let head = 0; head < queue.length; head++) {
    const cell = queue[head];
    for (const next of neighbours(maze, cell, blocked)) {
      const k = next.y * maze.cols + next.x;
      if (prev.has(k)) continue;
      prev.set(k, cell);
      if (next === to) {
        const path = [];
        let cur = next;
        while (cur && cur !== from) { path.push(cur); cur = prev.get(cur.y * maze.cols + cur.x); }
        return path.reverse();
      }
      queue.push(next);
    }
  }
  return null;
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => DIRS.filter((d) => !c.walls[d.wall]).length === 1);
}
