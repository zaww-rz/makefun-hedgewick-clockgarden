// world.js — the rules of a run: levels, sunseeds, turning gates, the fox,
// hearts, score, timer and step count. Pure state + step functions; the
// renderer only reads this, input only asks it to move.

import { generateMaze, bfsDistances, bfsPath, deadEnds, mulberry32, DIRS } from './maze.js';

export const GATE_PERIOD = 12; // seconds between gate turns

const LEVEL_SHAPES = [
  { cols: 15, rows: 11, foxEvery: 0.62, gates: 4 },
  { cols: 17, rows: 12, foxEvery: 0.56, gates: 5 },
  { cols: 19, rows: 13, foxEvery: 0.51, gates: 6 },
  { cols: 21, rows: 14, foxEvery: 0.47, gates: 7 },
  { cols: 23, rows: 15, foxEvery: 0.43, gates: 8 },
];

export function levelShape(level) {
  if (level <= LEVEL_SHAPES.length) return LEVEL_SHAPES[level - 1];
  const extra = level - LEVEL_SHAPES.length;
  return { cols: 23 + extra, rows: 15 + Math.floor(extra / 2), foxEvery: Math.max(0.34, 0.43 - extra * 0.02), gates: 8 + extra };
}

function pickSpread(candidates, count, rng) {
  const pool = [...candidates];
  const picked = [];
  while (pool.length && picked.length < count) {
    const i = Math.floor(rng() * pool.length);
    picked.push(pool.splice(i, 1)[0]);
  }
  return picked;
}

export function newRun(seed = (Math.random() * 1e9) | 0) {
  return {
    seed, level: 1, score: 0, hearts: 3, totalTime: 0, totalSteps: 0,
    state: 'title', // title | playing | clear | over | won
    message: '', messageT: 0, shake: 0,
  };
}

export function startLevel(run, level) {
  const shape = levelShape(level);
  const rng = mulberry32(run.seed + level * 7919);
  const maze = generateMaze(shape.cols, shape.rows, rng, 0.66 + level * 0.03, 0.42);
  const start = maze.at(0, shape.rows - 1);
  const dist = bfsDistances(maze, start);
  const key = (c) => c.y * maze.cols + c.x;
  // Exit: the cell farthest to *walk* to, never merely the far corner.
  let exit = start;
  for (const c of maze.cells) if (dist[key(c)] > dist[key(exit)]) exit = c;
  // Sunseeds hide in dead ends worth the detour; the gate stays shut without them.
  const seedSpots = deadEnds(maze)
    .filter((c) => c !== start && c !== exit && dist[key(c)] >= 8)
    .sort((a, b) => dist[key(b)] - dist[key(a)]);
  const seeds = pickSpread(seedSpots.slice(0, 9), 3, rng)
    .map((cell) => ({ cell, taken: false }));
  // Turning gates: hedge doors on through-corridors, in two sets that swap
  // every GATE_PERIOD seconds, so a memorised route expires.
  const gateSpots = maze.cells.filter((c) => {
    const open = DIRS.filter((d) => !c.walls[d.wall]).length;
    return open >= 2 && c !== start && c !== exit && dist[key(c)] >= 5
      && !seeds.some((s) => s.cell === c);
  });
  // Greedy pick with a solvability proof: a gate is only placed if, with its
  // whole set shut, start can still walk to the exit and every sunseed.
  // Turning gates must change the route, never delete it.
  const gates = [];
  for (const cell of pickSpread(gateSpots, gateSpots.length, rng)) {
    if (gates.length >= shape.gates) break;
    const set = gates.length % 2;
    const blocked = new Set(gates.filter((g) => g.set === set).map((g) => key(g.cell)));
    blocked.add(key(cell));
    const d = bfsDistances(maze, start, blocked);
    const reachable = d[key(exit)] >= 0 && seeds.every((s) => d[key(s.cell)] >= 0);
    if (reachable) gates.push({ cell, set });
  }
  // The fox starts far away by walking distance, then hunts by shortest path.
  const foxSpots = maze.cells.filter((c) => dist[key(c)] >= Math.floor(dist[key(exit)] * 0.55));
  const foxCell = foxSpots[Math.floor(rng() * foxSpots.length)] || exit;
  const berries = pickSpread(
    maze.cells.filter((c) => dist[key(c)] >= 4 && c !== exit && !seeds.some((s) => s.cell === c)),
    6, rng,
  ).map((cell) => ({ cell, taken: false }));

  run.level = level;
  run.maze = maze;
  run.start = start;
  run.exit = exit;
  run.seeds = seeds;
  run.gates = gates;
  run.berries = berries;
  run.gateOpenSet = 0;
  run.gateTimer = GATE_PERIOD;
  run.player = { cell: start, from: start, t: 1, dir: { dx: 1, dy: 0 }, invuln: 0, stamina: 1 };
  run.fox = { cell: foxCell, from: foxCell, t: 1, timer: 1.2, every: shape.foxEvery };
  run.explored = new Set();
  run.chalk = new Set();
  run.chalkLeft = 6;
  run.levelTime = 0;
  run.levelSteps = 0;
  run.path = [];
  reveal(run, start, 2);
  run.state = 'playing';
  say(run, `Level ${level}: find 3 sunseeds, then the EXIT gate`);
  return run;
}

export function say(run, text) { run.message = text; run.messageT = 3.2; }

export function reveal(run, cell, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const c = run.maze.at(cell.x + dx, cell.y + dy);
      if (c) run.explored.add(c.y * run.maze.cols + c.x);
    }
  }
}

export function blockedCells(run) {
  const blocked = new Set();
  for (const g of run.gates) {
    if (g.set !== run.gateOpenSet) blocked.add(g.cell.y * run.maze.cols + g.cell.x);
  }
  return blocked;
}

export function seedsTaken(run) { return run.seeds.filter((s) => s.taken).length; }
export function exitOpen(run) { return seedsTaken(run) >= run.seeds.length; }

// Ask the world to step the player one cell. Returns true if the step began.
export function tryStep(run, dx, dy) {
  const p = run.player;
  if (run.state !== 'playing' || p.t < 1) return false;
  const dir = DIRS.find((d) => d.dx === dx && d.dy === dy);
  if (!dir || p.cell.walls[dir.wall]) return false;
  const next = run.maze.at(p.cell.x + dx, p.cell.y + dy);
  if (!next) return false;
  if (blockedCells(run).has(next.y * run.maze.cols + next.x)) {
    say(run, 'That hedge gate is shut — gates turn soon');
    return false;
  }
  p.from = p.cell;
  p.cell = next;
  p.t = 0;
  p.dir = { dx, dy };
  run.levelSteps += 1;
  run.totalSteps += 1;
  reveal(run, next, 2);
  return true;
}

export function walkTo(run, cell) {
  const path = bfsPath(run.maze, run.player.cell, cell, blockedCells(run));
  if (path) run.path = path;
  return Boolean(path);
}

export function dropChalk(run) {
  const k = run.player.cell.y * run.maze.cols + run.player.cell.x;
  if (run.chalkLeft <= 0 || run.chalk.has(k)) return false;
  run.chalk.add(k);
  run.chalkLeft -= 1;
  say(run, `Chalk mark dropped (${run.chalkLeft} left)`);
  return true;
}

function onArrive(run, events) {
  const p = run.player;
  for (const s of run.seeds) {
    if (!s.taken && s.cell === p.cell) {
      s.taken = true;
      run.score += 150;
      events.push('seed');
      say(run, exitOpen(run) ? 'All 3 sunseeds! The EXIT gate is open' : `Sunseed ${seedsTaken(run)}/3 — the gate needs them all`);
    }
  }
  for (const b of run.berries) {
    if (!b.taken && b.cell === p.cell) { b.taken = true; run.score += 40; events.push('berry'); }
  }
  if (p.cell === run.exit) {
    if (exitOpen(run)) {
      const timeBonus = Math.max(0, 300 - Math.floor(run.levelTime) * 2);
      const stepBonus = Math.max(0, 200 - run.levelSteps);
      run.score += 300 + timeBonus + stepBonus;
      run.lastClear = { level: run.level, time: run.levelTime, steps: run.levelSteps, timeBonus, stepBonus };
      run.state = run.level >= 5 ? 'won' : 'clear';
      events.push('clear');
    } else {
      say(run, `The EXIT gate is shut — ${run.seeds.length - seedsTaken(run)} sunseed(s) still hidden`);
      events.push('locked');
    }
  }
}

function foxStep(run, events) {
  const fox = run.fox;
  const path = bfsPath(run.maze, fox.cell, run.player.cell, blockedCells(run));
  if (!path || !path.length) return;
  fox.from = fox.cell;
  fox.cell = path[0];
  fox.t = 0;
  if (fox.cell === run.player.cell && run.player.invuln <= 0) {
    run.hearts -= 1;
    run.shake = 0.55;
    run.player.invuln = 2.5;
    events.push('caught');
    if (run.hearts <= 0) { run.state = 'over'; events.push('over'); return; }
    say(run, `The fox got you! ${run.hearts} heart(s) left`);
    // Fox is sent back to a far corner; the wrong turn cost a heart, not the run.
    const dist = bfsDistances(run.maze, run.player.cell);
    let far = run.exit;
    for (const c of run.maze.cells) {
      if (dist[c.y * run.maze.cols + c.x] > dist[far.y * run.maze.cols + far.x]) far = c;
    }
    fox.cell = far; fox.from = far; fox.t = 1; fox.timer = 1.6;
  }
}

// Advance the simulation by dt seconds (fixed-step from main.js).
export function update(run, dt, input) {
  const events = [];
  if (run.messageT > 0) run.messageT -= dt;
  if (run.shake > 0) run.shake = Math.max(0, run.shake - dt * 1.4);
  if (run.state !== 'playing') return events;
  run.levelTime += dt;
  run.totalTime += dt;
  const p = run.player;
  if (p.invuln > 0) p.invuln -= dt;

  // Turning gates swap sets on a clock the player can read and plan around.
  run.gateTimer -= dt;
  if (run.gateTimer <= 0) {
    run.gateTimer = GATE_PERIOD;
    run.gateOpenSet = 1 - run.gateOpenSet;
    // Never trap the player inside a closing gate cell.
    for (const g of run.gates) {
      if (g.cell === p.cell && g.set !== run.gateOpenSet) run.gateOpenSet = g.set;
    }
    run.path = [];
    events.push('gates');
    say(run, 'The hedge gates turn — routes change!');
  }

  const sprinting = input.sprint && p.stamina > 0.05;
  p.stamina = Math.max(0, Math.min(1, p.stamina + (sprinting && p.t < 1 ? -dt * 0.45 : dt * 0.3)));
  const speed = sprinting ? 7.5 : 4.6; // cells per second
  if (p.t < 1) {
    p.t = Math.min(1, p.t + dt * speed);
    if (p.t >= 1) onArrive(run, events);
  }
  if (run.state === 'playing' && p.t >= 1) {
    if (input.dir && tryStep(run, input.dir.dx, input.dir.dy)) run.path = [];
    else if (run.path.length) {
      const next = run.path[0];
      if (tryStep(run, next.x - p.cell.x, next.y - p.cell.y)) run.path.shift();
      else run.path = [];
    }
  }

  const fox = run.fox;
  if (fox.t < 1) fox.t = Math.min(1, fox.t + dt / fox.every);
  fox.timer -= dt;
  if (fox.timer <= 0 && run.state === 'playing') {
    fox.timer = fox.every;
    foxStep(run, events);
  }
  return events;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
