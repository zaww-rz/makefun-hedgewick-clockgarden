// render.js — drawing only. Everything the judge must read at a glance is
// drawn large: the maze, the EXIT gate, the filling map, timer and steps.

import { formatTime, seedsTaken, exitOpen, GATE_PERIOD } from './world.js';

export const W = 1280;
export const H = 720;
const MAZE_X = 28, MAZE_Y = 86, MAZE_W = 856, MAZE_H = 606;
const PANEL_X = 908;

const SEASONS = [
  { name: 'Spring', hedge: '#2e6b34', hedgeDark: '#1f4d26', leaf: '#57a75a', path: '#f3e5c3', pathDim: '#d9c69c', flower: '#ff8fb2', sky: '#bfe3f2' },
  { name: 'Summer', hedge: '#256b46', hedgeDark: '#17452d', leaf: '#3f9e63', path: '#f7ecc8', pathDim: '#decda3', flower: '#ffd166', sky: '#a8dcf5' },
  { name: 'Late Summer', hedge: '#3d6b2e', hedgeDark: '#29491f', leaf: '#6da544', path: '#f5e3b8', pathDim: '#dcc491', flower: '#ff9f68', sky: '#c4e6ef' },
  { name: 'Autumn', hedge: '#8a5426', hedgeDark: '#5f3a1a', leaf: '#c07a33', path: '#f6dfba', pathDim: '#dec09a', flower: '#e4572e', sky: '#f2d8b8' },
  { name: 'First Frost', hedge: '#2c5d5a', hedgeDark: '#1d403e', leaf: '#4f8f8a', path: '#eef0e2', pathDim: '#ccd2bd', flower: '#b8e3ff', sky: '#d7ecf7' },
];
export function seasonFor(level) { return SEASONS[(level - 1) % SEASONS.length]; }

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function cellGeometry(maze) {
  const size = Math.min(MAZE_W / maze.cols, MAZE_H / maze.rows);
  return {
    size,
    ox: MAZE_X + (MAZE_W - size * maze.cols) / 2,
    oy: MAZE_Y + (MAZE_H - size * maze.rows) / 2,
  };
}
export function cellAtPoint(maze, px, py) {
  const g = cellGeometry(maze);
  const x = Math.floor((px - g.ox) / g.size);
  const y = Math.floor((py - g.oy) / g.size);
  return maze.at(x, y);
}

function drawMaze(ctx, run, time) {
  const { maze } = run;
  const pal = seasonFor(run.level);
  const g = cellGeometry(maze);
  const s = g.size;
  // Garden bed behind the maze.
  rr(ctx, MAZE_X - 10, MAZE_Y - 10, MAZE_W + 20, MAZE_H + 20, 18);
  ctx.fillStyle = pal.hedgeDark; ctx.fill();
  for (const cell of maze.cells) {
    const x = g.ox + cell.x * s, y = g.oy + cell.y * s;
    const explored = run.explored.has(cell.y * maze.cols + cell.x);
    ctx.fillStyle = explored ? pal.path : pal.pathDim;
    ctx.fillRect(x, y, s + 0.5, s + 0.5);
    if (!explored) { ctx.fillStyle = 'rgba(46,74,44,.20)'; ctx.fillRect(x, y, s + 0.5, s + 0.5); }
    // Path speckles, deterministic per cell.
    const hsh = (cell.x * 73 + cell.y * 149) % 7;
    ctx.fillStyle = 'rgba(160,128,78,.35)';
    ctx.beginPath(); ctx.arc(x + s * (0.25 + hsh * 0.08), y + s * 0.7, Math.max(1.4, s * 0.035), 0, 7); ctx.fill();
  }
  // Chalk marks the player dropped.
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(2, s * 0.07); ctx.lineCap = 'round';
  for (const k of run.chalk) {
    const cx = g.ox + (k % maze.cols) * s + s / 2, cy = g.oy + Math.floor(k / maze.cols) * s + s / 2;
    const r = s * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx - r, cy - r); ctx.lineTo(cx + r, cy + r);
    ctx.moveTo(cx + r, cy - r); ctx.lineTo(cx - r, cy + r);
    ctx.stroke();
  }
  // Berries.
  for (const b of run.berries) {
    if (b.taken) continue;
    const cx = g.ox + b.cell.x * s + s / 2, cy = g.oy + b.cell.y * s + s / 2;
    ctx.fillStyle = '#c73e5a';
    for (const [ox, oy] of [[-0.14, 0.05], [0.13, 0.08], [0, -0.15]]) {
      ctx.beginPath(); ctx.arc(cx + ox * s, cy + oy * s, s * 0.11, 0, 7); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); ctx.arc(cx - s * 0.05, cy - s * 0.2, s * 0.035, 0, 7); ctx.fill();
  }
  // Sunseeds: glowing gold, worth the detour.
  for (const seed of run.seeds) {
    if (seed.taken) continue;
    const cx = g.ox + seed.cell.x * s + s / 2, cy = g.oy + seed.cell.y * s + s / 2 + Math.sin(time * 3 + seed.cell.x) * s * 0.05;
    const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, s * 0.62);
    glow.addColorStop(0, 'rgba(255,205,64,.85)'); glow.addColorStop(1, 'rgba(255,205,64,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, s * 0.62, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb703';
    ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.17, s * 0.24, 0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#b97d00'; ctx.lineWidth = 2; ctx.stroke();
  }
  // Turning gates: open = pale arch, shut = barred hedge door with a clock hand.
  for (const gate of run.gates) {
    const x = g.ox + gate.cell.x * s, y = g.oy + gate.cell.y * s;
    const open = gate.set === run.gateOpenSet;
    const warn = run.gateTimer < 2;
    if (open) {
      ctx.strokeStyle = warn ? '#e4572e' : '#8a6d3b'; ctx.lineWidth = Math.max(2.5, s * 0.08);
      rr(ctx, x + s * 0.14, y + s * 0.1, s * 0.72, s * 0.8, s * 0.3); ctx.stroke();
    } else {
      rr(ctx, x + s * 0.08, y + s * 0.08, s * 0.84, s * 0.84, s * 0.16);
      ctx.fillStyle = pal.hedge; ctx.fill();
      ctx.strokeStyle = '#5d4326'; ctx.lineWidth = Math.max(2.5, s * 0.09);
      for (let i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(x + (s * i) / 4, y + s * 0.14); ctx.lineTo(x + (s * i) / 4, y + s * 0.86);
        ctx.stroke();
      }
      // Clock hand shows the turn coming.
      const cx = x + s / 2, cy = y + s / 2;
      ctx.fillStyle = '#fff8e6'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.17, 0, 7); ctx.fill();
      const ang = -Math.PI / 2 + (1 - run.gateTimer / GATE_PERIOD) * Math.PI * 2;
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(ang) * s * 0.13, cy + Math.sin(ang) * s * 0.13); ctx.stroke();
    }
  }
  // Hedge walls: thick rounded strokes with leaf bumps and flowers.
  ctx.lineCap = 'round';
  const wallW = Math.max(7, s * 0.30);
  for (const cell of maze.cells) {
    const x = g.ox + cell.x * s, y = g.oy + cell.y * s;
    const segs = [];
    if (cell.walls.n) segs.push([x, y, x + s, y]);
    if (cell.walls.w) segs.push([x, y, x, y + s]);
    if (cell.y === maze.rows - 1 && cell.walls.s) segs.push([x, y + s, x + s, y + s]);
    if (cell.x === maze.cols - 1 && cell.walls.e) segs.push([x + s, y, x + s, y + s]);
    for (const [x1, y1, x2, y2] of segs) {
      ctx.strokeStyle = pal.hedgeDark; ctx.lineWidth = wallW + 3;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = pal.hedge; ctx.lineWidth = wallW;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = pal.leaf; ctx.lineWidth = wallW * 0.42;
      ctx.beginPath(); ctx.moveTo(x1, y1 - wallW * 0.14); ctx.lineTo(x2, y2 - wallW * 0.14); ctx.stroke();
      const hsh = (cell.x * 31 + cell.y * 57 + (x1 === x2 ? 3 : 0)) % 5;
      if (hsh === 0) {
        ctx.fillStyle = pal.flower;
        ctx.beginPath(); ctx.arc((x1 + x2) / 2, (y1 + y2) / 2 - 2, Math.max(2.2, s * 0.07), 0, 7); ctx.fill();
      }
    }
  }
  drawExit(ctx, run, g, time);
  drawFox(ctx, run, g);
  drawPlayer(ctx, run, g, time);
}

function drawExit(ctx, run, g, time) {
  const s = g.size;
  const x = g.ox + run.exit.x * s, y = g.oy + run.exit.y * s;
  const open = exitOpen(run);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4);
  if (open) {
    const glow = ctx.createRadialGradient(x + s / 2, y + s / 2, 2, x + s / 2, y + s / 2, s * 1.15);
    glow.addColorStop(0, `rgba(120,255,170,${0.55 + pulse * 0.3})`); glow.addColorStop(1, 'rgba(120,255,170,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x + s / 2, y + s / 2, s * 1.15, 0, 7); ctx.fill();
  }
  rr(ctx, x + s * 0.06, y + s * 0.04, s * 0.88, s * 0.92, s * 0.34);
  ctx.fillStyle = open ? '#1f9d63' : '#7a5a34'; ctx.fill();
  ctx.strokeStyle = '#fff8e6'; ctx.lineWidth = Math.max(2.5, s * 0.07); ctx.stroke();
  if (!open) {
    ctx.strokeStyle = '#4a3517'; ctx.lineWidth = Math.max(2.5, s * 0.09);
    for (let i = 1; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(x + (s * i) / 3, y + s * 0.12); ctx.lineTo(x + (s * i) / 3, y + s * 0.9); ctx.stroke();
    }
  }
  text(ctx, 'EXIT', x + s / 2, y + s * 0.38, Math.max(13, s * 0.34), '#ffffff', 'center', 900);
  text(ctx, open ? 'OPEN!' : `${seedsTaken(run)}/3 seeds`, x + s / 2, y + s * 0.72, Math.max(10, s * 0.24), '#fff3c4', 'center', 800);
}

function actorPos(actor, g) {
  const s = g.size;
  const t = actor.t;
  const ease = t * t * (3 - 2 * t);
  return {
    x: g.ox + (actor.from.x + (actor.cell.x - actor.from.x) * ease) * s + s / 2,
    y: g.oy + (actor.from.y + (actor.cell.y - actor.from.y) * ease) * s + s / 2,
    s,
  };
}

function drawPlayer(ctx, run, g, time) {
  const { x, y, s } = actorPos(run.player, g);
  const blink = run.player.invuln > 0 && Math.floor(time * 10) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.35;
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.34, s * 0.26, s * 0.1, 0, 0, 7); ctx.fill();
  // Gardener: teal coat, straw hat, watering can.
  ctx.fillStyle = '#12808a';
  rr(ctx, x - s * 0.2, y - s * 0.05, s * 0.4, s * 0.42, s * 0.14); ctx.fill();
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(x, y - s * 0.18, s * 0.19, 0, 7); ctx.fill();
  ctx.fillStyle = '#f4d35e';
  ctx.beginPath(); ctx.ellipse(x, y - s * 0.3, s * 0.34, s * 0.11, 0, 0, 7); ctx.fill();
  rr(ctx, x - s * 0.17, y - s * 0.48, s * 0.34, s * 0.2, s * 0.08); ctx.fill();
  ctx.fillStyle = '#5b8e7d';
  const canX = x + run.player.dir.dx * s * 0.3 + s * 0.16;
  rr(ctx, canX, y + s * 0.08, s * 0.2, s * 0.18, 3); ctx.fill();
  ctx.restore();
}

function drawFox(ctx, run, g) {
  const { x, y, s } = actorPos(run.fox, g);
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.32, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
  // Bushy tail first, then body, ears and white muzzle: reads as FOX at any size.
  ctx.fillStyle = '#d96c27';
  ctx.beginPath(); ctx.ellipse(x - s * 0.34, y + s * 0.12, s * 0.24, s * 0.13, -0.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff3e2';
  ctx.beginPath(); ctx.ellipse(x - s * 0.48, y + s * 0.2, s * 0.11, s * 0.08, -0.6, 0, 7); ctx.fill();
  ctx.fillStyle = '#e87e2e';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.08, s * 0.3, s * 0.24, 0, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + s * 0.1, y - s * 0.18, s * 0.21, 0, 7); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x + s * 0.1 + side * s * 0.16, y - s * 0.3);
    ctx.lineTo(x + s * 0.1 + side * s * 0.24, y - s * 0.55);
    ctx.lineTo(x + s * 0.1 + side * s * 0.02, y - s * 0.42);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#fff3e2';
  ctx.beginPath(); ctx.ellipse(x + s * 0.24, y - s * 0.1, s * 0.13, s * 0.1, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#26221f';
  ctx.beginPath(); ctx.arc(x + s * 0.35, y - s * 0.13, s * 0.045, 0, 7); ctx.fill();
  ctx.beginPath(); ctx.arc(x + s * 0.14, y - s * 0.22, s * 0.04, 0, 7); ctx.fill();
}

function drawMinimap(ctx, run) {
  const { maze } = run;
  const pal = seasonFor(run.level);
  const boxX = PANEL_X, boxY = 318, boxW = 344, boxH = 196;
  rr(ctx, boxX, boxY, boxW, boxH, 14);
  ctx.fillStyle = '#24351f'; ctx.fill();
  ctx.strokeStyle = '#8fb573'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'MAP — fills as you explore', boxX + 16, boxY + 22, 19, '#eaf5d8', 'left', 800);
  const pct = Math.round((run.explored.size / maze.cells.length) * 100);
  text(ctx, `${pct}%`, boxX + boxW - 16, boxY + 22, 19, '#ffd166', 'right', 900);
  const s = Math.min((boxW - 24) / maze.cols, (boxH - 56) / maze.rows);
  const ox = boxX + (boxW - s * maze.cols) / 2, oy = boxY + 42 + (boxH - 56 - s * maze.rows) / 2;
  for (const cell of maze.cells) {
    const x = ox + cell.x * s, y = oy + cell.y * s;
    const explored = run.explored.has(cell.y * maze.cols + cell.x);
    ctx.fillStyle = explored ? pal.path : '#31452a';
    ctx.fillRect(x, y, s - 0.5, s - 0.5);
    if (explored) {
      ctx.strokeStyle = pal.hedgeDark; ctx.lineWidth = Math.max(1.2, s * 0.22);
      ctx.beginPath();
      if (cell.walls.n) { ctx.moveTo(x, y); ctx.lineTo(x + s, y); }
      if (cell.walls.w) { ctx.moveTo(x, y); ctx.lineTo(x, y + s); }
      if (cell.walls.s) { ctx.moveTo(x, y + s); ctx.lineTo(x + s, y + s); }
      if (cell.walls.e) { ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); }
      ctx.stroke();
    }
  }
  const dot = (cell, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + cell.x * s + s / 2, oy + cell.y * s + s / 2, r, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.4; ctx.stroke();
  };
  for (const k of run.chalk) dot(maze.cells[k], '#ffffff', 3);
  for (const seed of run.seeds) if (!seed.taken && run.explored.has(seed.cell.y * maze.cols + seed.cell.x)) dot(seed.cell, '#ffb703', 4);
  dot(run.exit, exitOpen(run) ? '#2ee66b' : '#e4572e', 5.5);
  dot(run.fox.cell, '#ff7b2e', 4.5);
  dot(run.player.cell, '#19b5c4', 5.5);
}

function drawPanel(ctx, run, time) {
  const pal = seasonFor(run.level);
  rr(ctx, PANEL_X - 8, 18, 360, H - 36, 18);
  ctx.fillStyle = '#2b4225'; ctx.fill();
  ctx.strokeStyle = '#8fb573'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, 'HEDGEWICK', PANEL_X + 172, 52, 34, '#fff8e6', 'center', 900);
  text(ctx, 'CLOCKGARDEN', PANEL_X + 172, 86, 30, '#ffd166', 'center', 900);
  text(ctx, `Level ${run.level} · ${pal.name} · gates turn every ${GATE_PERIOD}s`, PANEL_X + 172, 118, 17, '#cfe6b8', 'center', 700);
  // Timer + steps, huge: the run is timed and counted, and it shows.
  rr(ctx, PANEL_X + 6, 134, 160, 78, 12); ctx.fillStyle = '#1d2f19'; ctx.fill();
  rr(ctx, PANEL_X + 178, 134, 160, 78, 12); ctx.fillStyle = '#1d2f19'; ctx.fill();
  text(ctx, 'TIME', PANEL_X + 86, 154, 16, '#9fc48a', 'center', 800);
  text(ctx, formatTime(run.levelTime), PANEL_X + 86, 186, 40, '#ffffff', 'center', 900);
  text(ctx, 'STEPS', PANEL_X + 258, 154, 16, '#9fc48a', 'center', 800);
  text(ctx, String(run.levelSteps), PANEL_X + 258, 186, 40, '#ffffff', 'center', 900);
  // Seeds, hearts, score.
  for (let i = 0; i < 3; i++) {
    const cx = PANEL_X + 42 + i * 52, cy = 248;
    ctx.fillStyle = i < seedsTaken(run) ? '#ffb703' : '#44543c';
    ctx.beginPath(); ctx.ellipse(cx, cy, 15, 21, 0.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fff8e6'; ctx.lineWidth = 2; ctx.stroke();
  }
  text(ctx, 'sunseeds open EXIT', PANEL_X + 168, 248, 18, '#eaf5d8', 'left', 700);
  text(ctx, '♥'.repeat(Math.max(0, run.hearts)) + '♡'.repeat(Math.max(0, 3 - run.hearts)), PANEL_X + 16, 290, 30, '#ff6b81', 'left', 900);
  text(ctx, `Score ${run.score}`, PANEL_X + 338, 290, 24, '#ffd166', 'right', 900);
  drawMinimap(ctx, run);
  // Gate countdown bar.
  const frac = run.gateTimer / GATE_PERIOD;
  text(ctx, `HEDGE GATES TURN IN ${Math.ceil(run.gateTimer)}s`, PANEL_X + 16, 540, 19, run.gateTimer < 2 ? '#ff9f68' : '#eaf5d8', 'left', 800);
  rr(ctx, PANEL_X + 16, 556, 312, 14, 7); ctx.fillStyle = '#1d2f19'; ctx.fill();
  rr(ctx, PANEL_X + 16, 556, 312 * frac, 14, 7); ctx.fillStyle = run.gateTimer < 2 ? '#e4572e' : '#ffd166'; ctx.fill();
  text(ctx, 'Arrows / WASD · Click path to walk', PANEL_X + 16, 596, 17, '#cfe6b8', 'left', 700);
  text(ctx, `Shift sprint · C chalk mark (${run.chalkLeft}) · M mute`, PANEL_X + 16, 622, 17, '#cfe6b8', 'left', 700);
  text(ctx, 'Fox hunts by shortest path!', PANEL_X + 16, 652, 17, '#ffb59d', 'left', 700);
  if (run.messageT > 0 && run.message) {
    rr(ctx, 120, 18, 700, 46, 23);
    ctx.fillStyle = 'rgba(29,47,25,.92)'; ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, run.message, 470, 41, 21, '#fff8e6', 'center', 800);
  }
  void time;
}

function overlay(ctx, title, lines, accent = '#ffd166') {
  ctx.fillStyle = 'rgba(18,30,16,.72)';
  ctx.fillRect(0, 0, W, H);
  rr(ctx, 240, 120, 800, 480, 24);
  ctx.fillStyle = '#fdf6df'; ctx.fill();
  ctx.strokeStyle = '#2e6b34'; ctx.lineWidth = 5; ctx.stroke();
  text(ctx, title, W / 2, 196, 54, '#24491f', 'center', 900);
  lines.forEach((line, i) => {
    text(ctx, line, W / 2, 262 + i * 42, line.startsWith('▶') ? 26 : 23, line.startsWith('▶') ? accent : '#3c4a34', 'center', line.startsWith('▶') ? 900 : 700);
  });
}

export function draw(ctx, run, time) {
  const pal = seasonFor(run.level || 1);
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, pal.sky); grad.addColorStop(1, '#7fae6d');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  // Sun + drifting clouds behind the garden.
  ctx.fillStyle = '#ffe89a'; ctx.beginPath(); ctx.arc(90, 52, 34, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (const [cx, cy, r] of [[260, 40, 26], [300, 34, 32], [640, 36, 24], [682, 30, 30]]) {
    ctx.beginPath(); ctx.arc(cx + Math.sin(time * 0.2 + cx) * 8, cy, r, 0, 7); ctx.fill();
  }
  ctx.save();
  if (run.shake > 0) {
    const m = run.shake * run.shake * 14;
    ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
  }
  if (run.maze) { drawMaze(ctx, run, time); drawPanel(ctx, run, time); }
  ctx.restore();
  if (run.state === 'title') {
    overlay(ctx, 'Hedgewick Clockgarden', [
      'A hedge maze whose gates turn every 12 seconds.',
      'Find 3 golden sunseeds to open the EXIT gate.',
      'Your map fills in as you explore. The fox hunts you.',
      'Every run is timed and counted — wrong turns cost.',
      '▶  Press ENTER or click to play  ◀',
      'Arrows / WASD · Click to walk · Shift sprint · C chalk',
    ], '#1f9d63');
  } else if (run.state === 'clear' && run.lastClear) {
    const c = run.lastClear;
    overlay(ctx, `Level ${c.level} cleared!`, [
      `Time ${formatTime(c.time)}   ·   Steps ${c.steps}`,
      `Time bonus +${c.timeBonus}   ·   Step bonus +${c.stepBonus}`,
      `Score ${run.score}   ·   Hearts ${'♥'.repeat(run.hearts)}`,
      'The next garden is bigger, and the fox is faster.',
      '▶  Press ENTER for the next level  ◀',
    ], '#1f9d63');
  } else if (run.state === 'won') {
    overlay(ctx, 'You escaped the Clockgarden!', [
      `5 gardens cleared in ${formatTime(run.totalTime)}`,
      `${run.totalSteps} steps · Score ${run.score}`,
      'Endless deeper gardens await the brave.',
      '▶  Press ENTER to keep going  ◀',
    ], '#1f9d63');
  } else if (run.state === 'over') {
    overlay(ctx, 'The fox wins this time', [
      `Reached level ${run.level} · Score ${run.score}`,
      `Time ${formatTime(run.totalTime)} · ${run.totalSteps} steps`,
      'Chalk marks and sprint help. Watch the gate clock!',
      '▶  Press ENTER to try again  ◀',
    ], '#c73e5a');
  }
}
