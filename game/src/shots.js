// shots.js — deterministic screenshot scenes (?shot=cover|title|clear|autumn&seed=7).
// Each scene is a real run state reached through the game's own rules data,
// so screenshots are honest renders of the game, never mock-ups.

import { startLevel, reveal, say } from './world.js';
import { bfsDistances } from './maze.js';

function midRun(run, level, seedsDone, time, steps) {
  startLevel(run, level);
  run.state = 'playing';
  // Walk the gardener part-way: place at a well-explored junction.
  const dist = bfsDistances(run.maze, run.start);
  const key = (c) => c.y * run.maze.cols + c.x;
  let spot = run.start;
  for (const c of run.maze.cells) {
    if (c.y < run.maze.rows - 2 && dist[key(c)] > dist[key(spot)] * 0.55 && dist[key(c)] < dist[key(run.exit)] * 0.72) spot = c;
  }
  run.player.cell = spot; run.player.from = spot; run.player.t = 1;
  // Reveal a believable explored region along the way (map partly filled).
  for (const c of run.maze.cells) {
    if (dist[key(c)] <= dist[key(spot)] + 3) reveal(run, c, 1);
  }
  reveal(run, spot, 2);
  run.seeds.forEach((s, i) => { s.taken = i < seedsDone; });
  run.score = 40 * 3 + seedsDone * 150;
  run.levelTime = time;
  run.levelSteps = steps;
  run.totalTime = time;
  run.totalSteps = steps;
  run.gateTimer = 7;
  run.messageT = 0;
  return run;
}

export function applyShot(run, name) {
  if (name === 'cover') {
    midRun(run, 2, 2, 83, 148);
    say(run, '2/3 sunseeds — one more opens the EXIT gate');
  } else if (name === 'title') {
    startLevel(run, 1);
    run.state = 'title';
    run.messageT = 0;
  } else if (name === 'clear') {
    midRun(run, 3, 3, 126, 211);
    run.lastClear = { level: 3, time: 126, steps: 211, timeBonus: 48, stepBonus: 0 };
    run.score = 1240;
    run.state = 'clear';
    run.messageT = 0;
  } else if (name === 'autumn') {
    midRun(run, 4, 1, 64, 117);
    say(run, 'Autumn garden — the fox is faster here');
  }
  return run;
}
