// audio.js — tiny procedural WebAudio sounds, no assets, no network.
let ctx = null;
let muted = false;

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  if (muted) return;
  const ac = ensure();
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

export function toggleMute() { muted = !muted; return muted; }

export function playEvent(name) {
  switch (name) {
    case 'seed': tone(880, 0.16, 'sine', 0.14, 1320); tone(1320, 0.22, 'sine', 0.1, null, 0.09); break;
    case 'berry': tone(660, 0.1, 'triangle', 0.1, 990); break;
    case 'gates': tone(196, 0.3, 'triangle', 0.12, 147); tone(392, 0.18, 'sine', 0.06, null, 0.05); break;
    case 'locked': tone(220, 0.18, 'square', 0.05, 185); break;
    case 'caught': tone(520, 0.35, 'sawtooth', 0.1, 130); break;
    case 'clear': [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.28, 'triangle', 0.13, null, i * 0.11)); break;
    case 'over': [392, 330, 262, 196].forEach((f, i) => tone(f, 0.34, 'triangle', 0.12, null, i * 0.16)); break;
    case 'chalk': tone(1200, 0.06, 'sine', 0.05, 900); break;
    case 'step': tone(300 + Math.random() * 60, 0.04, 'sine', 0.015); break;
    default: break;
  }
}
