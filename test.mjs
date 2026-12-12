// test.mjs — logic tests: generation solvability over many seeds, gate
// rules, fox pathfinding, seed/exit placement, full simulated run.
// Run: node test.mjs   (exit 0 = all pass)
import assert from 'node:assert';
import { generateMaze, bfsDistances, bfsPath, mulberry32 } from './game/src/maze.js';
import { newRun, startLevel, update, tryStep, exitOpen, blockedCells, GATE_PERIOD } from './game/src/world.js';

let checks = 0;
const ok = (cond, msg) => { assert.ok(cond, msg); checks++; };

// 1. Every generated maze is fully solvable, all cells reachable.
for (let seed = 1; seed <= 300; seed++) {
  const maze = generateMaze(19, 13, mulberry32(seed), 0.72, 0.42);
  const dist = bfsDistances(maze, maze.at(0, 12));
  ok(dist.every((d) => d >= 0), `seed ${seed}: unreachable cell`);
}
// 2. Braiding creates loops (more open passages than a spanning tree).
{
  const maze = generateMaze(15, 11, mulberry32(7), 0.72, 0.42);
  let passages = 0;
  for (const c of maze.cells) { if (!c.walls.e) passages++; if (!c.walls.s) passages++; }
  ok(passages > maze.cells.length - 1, 'braid should add loops');
}
// 3. Level setup: 3 seeds, exit is the walking-farthest cell, gates exist.
for (let level = 1; level <= 5; level++) {
  const run = newRun(1234);
  startLevel(run, level);
  ok(run.seeds.length === 3, `level ${level}: 3 seeds`);
  ok(run.gates.length >= 4, `level ${level}: gates`);
  const dist = bfsDistances(run.maze, run.start);
  const maxDist = Math.max(...dist);
  ok(dist[run.exit.y * run.maze.cols + run.exit.x] === maxDist, `level ${level}: exit farthest`);
  ok(!exitOpen(run), 'exit starts locked');
  run.seeds.forEach((s) => { s.taken = true; });
  ok(exitOpen(run), 'exit opens with all seeds');
}
// 3b. With either gate set shut, exit + seeds stay reachable (50 seeds x 5 levels).
for (let seed = 1; seed <= 50; seed++) {
  for (let level = 1; level <= 5; level++) {
    const run = newRun(seed * 131);
    startLevel(run, level);
    for (const openSet of [0, 1]) {
      run.gateOpenSet = openSet;
      const d = bfsDistances(run.maze, run.start, blockedCells(run));
      const k = (c) => c.y * run.maze.cols + c.x;
      ok(d[k(run.exit)] >= 0 && run.seeds.every((s) => d[k(s.cell)] >= 0),
        `seed ${seed} L${level} set ${openSet}: route survives gate turn`);
    }
  }
}
// 4. Gates turn on the clock and swap which set blocks.
{
  const run = newRun(99);
  startLevel(run, 2);
  const before = run.gateOpenSet;
  const input = { dir: null, sprint: false };
  for (let t = 0; t < GATE_PERIOD + 0.1; t += 1 / 60) update(run, 1 / 60, input);
  ok(run.gateOpenSet !== before, 'gates turn after period');
  ok(blockedCells(run).size > 0, 'shut gates block cells');
}
// 5. Fox hunts: over 20 simulated seconds it closes distance or catches.
{
  const run = newRun(42);
  startLevel(run, 1);
  const input = { dir: null, sprint: false };
  const d0 = bfsPath(run.maze, run.fox.cell, run.player.cell)?.length ?? 999;
  let caught = false;
  for (let t = 0; t < 30 && run.state === 'playing'; t += 1 / 60) {
    const events = update(run, 1 / 60, input);
    if (events.includes('caught')) caught = true;
  }
  const d1 = bfsPath(run.maze, run.fox.cell, run.player.cell)?.length ?? 999;
  ok(caught || d1 < d0, 'fox closes in on an idle player');
}
// 6. A scripted gardener can finish level 1: BFS to each seed, then exit.
{
  const run = newRun(2026);
  startLevel(run, 1);
  run.fox.every = 9999; // isolate routing rules from the chase
  const input = { dir: null, sprint: false };
  const goTo = (target) => {
    for (let guard = 0; guard < 4000; guard++) {
      if (run.player.cell === target && run.player.t >= 1) return true;
      if (run.player.t >= 1) {
        const path = bfsPath(run.maze, run.player.cell, target, blockedCells(run));
        if (path && path.length) tryStep(run, path[0].x - run.player.cell.x, path[0].y - run.player.cell.y);
      }
      update(run, 1 / 60, input);
      if (run.state !== 'playing') return run.state === 'clear' || run.state === 'won';
    }
    return false;
  };
  for (const s of run.seeds) ok(goTo(s.cell), 'reach seed');
  ok(exitOpen(run), 'exit open after seeds');
  ok(goTo(run.exit), 'reach exit');
  ok(run.state === 'clear', `level cleared (state=${run.state})`);
  ok(run.levelSteps > 0 && run.levelTime > 0, 'run timed and counted');
  ok(run.explored.size > run.maze.cells.length * 0.3, 'map filled as explored');
}
console.log(`ALL TESTS PASS (${checks} checks)`);
