// input.js — keyboard + mouse state. Movement keys are held (smooth tile
// walking), action keys are events handed to main.js.

const KEY_DIRS = {
  ArrowUp: { dx: 0, dy: -1 }, KeyW: { dx: 0, dy: -1 },
  ArrowRight: { dx: 1, dy: 0 }, KeyD: { dx: 1, dy: 0 },
  ArrowDown: { dx: 0, dy: 1 }, KeyS: { dx: 0, dy: 1 },
  ArrowLeft: { dx: -1, dy: 0 }, KeyA: { dx: -1, dy: 0 },
};

export function createInput(canvas, handlers) {
  const held = [];
  const input = { dir: null, sprint: false };
  window.addEventListener('keydown', (e) => {
    if (KEY_DIRS[e.code]) {
      e.preventDefault();
      if (!held.includes(e.code)) held.push(e.code);
      input.dir = KEY_DIRS[held[held.length - 1]];
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = true;
    else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); handlers.confirm(); }
    else if (e.code === 'KeyC') handlers.chalk();
    else if (e.code === 'KeyM') handlers.mute();
    else if (e.code === 'KeyR') handlers.restart();
  });
  window.addEventListener('keyup', (e) => {
    const i = held.indexOf(e.code);
    if (i >= 0) held.splice(i, 1);
    input.dir = held.length ? KEY_DIRS[held[held.length - 1]] : null;
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.sprint = false;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    handlers.click(x, y);
  });
  return input;
}
