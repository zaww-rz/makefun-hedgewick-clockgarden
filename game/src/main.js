// main.js — boot, fixed-timestep loop, and wiring between input, world,
// render and audio. Simulation always advances in 1/60 steps so the game
// plays identically on 60 Hz and 144 Hz screens.

import { newRun, startLevel, update, dropChalk, walkTo, seedsTaken } from './world.js';
import { draw, cellAtPoint, W, H } from './render.js';
import { createInput } from './input.js';
import { playEvent, toggleMute } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

function fitCanvas() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const run = newRun(seedParam ? Number(seedParam) : (Math.random() * 1e9) | 0);
startLevel(run, 1);
run.state = 'title';
run.messageT = 0;
if (params.get('shot')) applyShot(run, params.get('shot'));

function confirm() {
  if (run.state === 'title') { startLevel(run, 1); }
  else if (run.state === 'clear') { startLevel(run, run.level + 1); }
  else if (run.state === 'won') { startLevel(run, run.level + 1); }
  else if (run.state === 'over') {
    const fresh = newRun((Math.random() * 1e9) | 0);
    Object.assign(run, fresh);
    startLevel(run, 1);
  }
}

const input = createInput(canvas, {
  confirm,
  chalk() { if (dropChalk(run)) playEvent('chalk'); },
  mute() { toggleMute(); },
  restart() {
    const fresh = newRun((Math.random() * 1e9) | 0);
    Object.assign(run, fresh);
    startLevel(run, 1);
  },
  click(x, y) {
    if (run.state !== 'playing') { confirm(); return; }
    const cell = cellAtPoint(run.maze, x, y);
    if (cell) walkTo(run, cell);
  },
});

// Read-only state summary for automated play-testing (never changes the game).
window.__gameState = () => ({
  state: run.state,
  level: run.level,
  score: run.score,
  hearts: run.hearts,
  seeds: seedsTaken(run),
  steps: run.levelSteps,
  time: Math.round(run.levelTime),
  explored: run.explored ? run.explored.size : 0,
  player: run.player ? { x: run.player.cell.x, y: run.player.cell.y } : null,
  fox: run.fox ? { x: run.fox.cell.x, y: run.fox.cell.y } : null,
});

const STEP = 1 / 60;
let last = performance.now();
let acc = 0;
let clock = 0;
function frame(now) {
  acc += Math.min((now - last) / 1000, 0.25);
  last = now;
  while (acc >= STEP) {
    clock += STEP;
    const events = update(run, STEP, input);
    for (const e of events) playEvent(e);
    acc -= STEP;
  }
  draw(ctx, run, clock);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
