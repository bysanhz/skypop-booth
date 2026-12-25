'use strict';
/*
 * Offline demo recorder for SkyPop Booth.
 *
 * No headless browser is available in this environment, so this script
 * executes the exact two <script> blocks from index.html against a
 * recording Canvas 2D stub. Every draw call the real game makes is
 * written to video/frames.jsonl (one JSON object per frame), and every
 * Web Audio tone the game triggers is written to video/tones.json.
 * tools/rasterize-demo.py then rasterizes those calls with PIL and
 * synthesizes the audio, and ffmpeg muxes the result.
 *
 * This is an offline render of the real game code, not a screen
 * recording. The auto-player clicks real targets through the game's
 * own pointer handler, with a seeded RNG for reproducibility.
 *
 * Run: node tools/record-demo.js
 */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (scripts.length !== 2) throw new Error('expected logic + browser scripts');

// Seeded RNG so the demo is reproducible.
let seed = 20261225;
function seededRandom() {
  seed = (seed * 1103515245 + 12345) % 2147483648;
  return seed / 2147483648;
}
const mathClone = Object.create(Math);
mathClone.random = seededRandom;

// ---- Recording Canvas 2D context ----
let ops = [];
function gradient(kind, coords) {
  const g = { __gradient: kind, coords, stops: [] };
  g.addColorStop = (offset, color) => g.stops.push([offset, color]);
  return g;
}
function styleValue(v) {
  if (v && typeof v === 'object' && v.__gradient) {
    return { gradient: v.__gradient, coords: v.coords, stops: v.stops };
  }
  return v;
}
function makeContext2d() {
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1,
    globalAlpha: 1, shadowColor: 'transparent', shadowBlur: 0,
    font: '10px sans-serif', textAlign: 'start', textBaseline: 'alphabetic',
    createLinearGradient: (x0, y0, x1, y1) => gradient('linear', [x0, y0, x1, y1]),
    createRadialGradient: (x0, y0, r0, x1, y1, r1) => gradient('radial', [x0, y0, r0, x1, y1, r1]),
  };
  const propStack = [];
  const PROPS = ['fillStyle', 'strokeStyle', 'lineWidth', 'globalAlpha',
    'shadowColor', 'shadowBlur', 'font', 'textAlign', 'textBaseline'];
  const record = (name) => (...args) => {
    if (name === 'save') {
      const snap = {};
      for (const p of PROPS) snap[p] = ctx[p];
      propStack.push(snap);
    } else if (name === 'restore') {
      const snap = propStack.pop();
      if (snap) for (const p of PROPS) ctx[p] = snap[p];
    }
    const op = { op: name, args };
    if (name === 'fill' || name === 'fillRect' || name === 'fillText') {
      op.fillStyle = styleValue(ctx.fillStyle);
      op.alpha = ctx.globalAlpha;
    }
    if (name === 'stroke') {
      op.strokeStyle = styleValue(ctx.strokeStyle);
      op.lineWidth = ctx.lineWidth;
      op.alpha = ctx.globalAlpha;
    }
    if (name === 'fillText') {
      op.font = ctx.font; op.textAlign = ctx.textAlign; op.textBaseline = ctx.textBaseline;
    }
    ops.push(op);
  };
  for (const name of ['save', 'restore', 'translate', 'scale', 'beginPath', 'moveTo',
    'lineTo', 'arcTo', 'arc', 'ellipse', 'closePath', 'fill', 'stroke',
    'fillRect', 'fillText']) {
    ctx[name] = record(name);
  }
  return ctx;
}

// ---- Audio stub: record every tone the game schedules ----
const tones = [];
let clockMs = 0;
function makeAudioContext() {
  return {
    get currentTime() { return clockMs / 1000; },
    state: 'running',
    destination: {},
    resume() {},
    createOscillator() {
      const osc = {
        type: 'sine',
        frequency: {
          value: 440, start: null, end: null,
          setValueAtTime(v) { this.start = v; },
          exponentialRampToValueAtTime(v) { this.end = v; },
        },
        connect(node) { return node; },
        start(t) { osc._start = t; },
        stop(t) {
          tones.push({
            start: osc._start, stop: t, type: osc.type,
            freqStart: osc.frequency.start, freqEnd: osc.frequency.end,
            volume: osc._gain ? osc._gain._peak : 0.1,
          });
        },
      };
      return osc;
    },
    createGain() {
      const gain = {
        _peak: 0.1,
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime(v) { if (v > gain._peak) gain._peak = v; },
        },
        connect(node) { return node; },
      };
      // The game does oscillator.connect(gain).connect(destination);
      // remember which gain belongs to which oscillator via connect order.
      gain._isGain = true;
      return gain;
    },
  };
}
// Patch: capture gain peak per oscillator by wrapping connect.
const baseMakeAudio = makeAudioContext;
makeAudioContext = function () {
  const ac = baseMakeAudio();
  const origOsc = ac.createOscillator.bind(ac);
  ac.createOscillator = function () {
    const osc = origOsc();
    const origConnect = osc.connect.bind(osc);
    osc.connect = function (node) {
      if (node && node._isGain) osc._gain = node;
      return origConnect(node);
    };
    return osc;
  };
  return ac;
};

function makeElement(id) {
  const listeners = {};
  return {
    id, textContent: '', listeners,
    addEventListener(type, fn) { listeners[type] = fn; },
    setAttribute() {},
    getContext() { return makeContext2d(); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; },
  };
}
const elements = {
  game: makeElement('game'),
  soundButton: makeElement('soundButton'),
  resetButton: makeElement('resetButton'),
};
// Pre-seed a leaderboard so the score screen shows a real chase.
const store = new Map([['skypop.leaderboard.v1', JSON.stringify([
  { score: 4200, accuracy: 88, bestCombo: 14, date: '2026-12-24T00:00:00.000Z' },
  { score: 3150, accuracy: 81, bestCombo: 11, date: '2026-12-24T00:00:00.000Z' },
  { score: 2400, accuracy: 76, bestCombo: 9, date: '2026-12-24T00:00:00.000Z' },
])]]);
let frameCallback = null;
const sandbox = {
  console, Math: mathClone, JSON, Number, Array, Object, Date,
  performance: { now: () => clockMs },
  localStorage: {
    getItem: (k) => store.get(k) || null,
    setItem: (k, v) => store.set(k, v),
  },
  document: { getElementById: (id) => elements[id] },
  requestAnimationFrame(fn) { frameCallback = fn; },
  addEventListener() {},
  AudioContext: makeAudioContext,
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
scripts.forEach((script, i) =>
  vm.runInContext(script, sandbox, { filename: `index.html#script-${i + 1}` }));

const FPS = 30;
const out = fs.createWriteStream(path.join(root, 'video', 'frames.jsonl'));
let frameIndex = 0;
let cursor = null; // {x, y, clickAt} for the rasterizer overlay
const events = [];

function pointer(x, y, label) {
  elements.game.listeners.pointerdown({ clientX: x, clientY: y, preventDefault() {} });
  cursor = { x, y, clickFrame: frameIndex };
  events.push({ t: frameIndex / FPS, label, x: Math.round(x), y: Math.round(y) });
}

function stepFrame() {
  clockMs += 1000 / FPS;
  ops = [];
  const cb = frameCallback;
  frameCallback = null;
  cb(clockMs);
  const state = sandbox.SkyPopBooth.getState();
  out.write(JSON.stringify({
    frame: frameIndex,
    mode: state.mode,
    score: state.score,
    combo: state.combo,
    timeLeft: Math.round(state.timeLeft * 10) / 10,
    cursor: cursor && frameIndex - cursor.clickFrame < FPS
      ? { x: cursor.x, y: cursor.y, age: (frameIndex - cursor.clickFrame) / FPS }
      : null,
    ops,
  }) + '\n');
  frameIndex += 1;
}
function runSeconds(seconds) {
  const n = Math.round(seconds * FPS);
  for (let i = 0; i < n; i += 1) stepFrame();
}

// Timeline (seconds): attract 5 -> click start -> 60s round ->
// score screen 7 -> click restart -> 6s of new round -> reset -> attract 4.
runSeconds(5);
pointer(480, 374, 'start');

let nextClickAt = 0.7; // seconds into the round
let missedOnce = false;
const roundStartFrame = frameIndex;
while (sandbox.SkyPopBooth.getState().mode === 'playing') {
  const elapsed = (frameIndex - roundStartFrame) / FPS;
  if (elapsed >= nextClickAt) {
    const state = sandbox.SkyPopBooth.getState();
    const onScreen = state.targets.filter((t) => t.x > 40 && t.x < 920);
    if (!missedOnce && elapsed > 18) {
      // One deliberate miss to show the combo break honestly.
      pointer(480, 500, 'miss');
      missedOnce = true;
      nextClickAt = elapsed + 0.8;
    } else if (onScreen.length > 0) {
      const golden = onScreen.find((t) => t.golden);
      const target = golden || onScreen.reduce((a, b) => (b.radius > a.radius ? b : a));
      // Aim slightly off-centre, like a human.
      const whiff = seededRandom() < 0.14 ? 2.6 : 1.1;
      pointer(target.x + (seededRandom() - 0.5) * target.radius * whiff,
              target.y + (seededRandom() - 0.5) * target.radius * whiff,
              target.golden ? 'golden-hit' : 'hit');
      nextClickAt = elapsed + 0.85 + seededRandom() * 0.65;
    } else {
      nextClickAt = elapsed + 0.3;
    }
  }
  stepFrame();
}
const finalResult = { ...sandbox.SkyPopBooth.getState().lastResult };
runSeconds(7); // score screen + leaderboard
pointer(480, 450, 'restart');
// A few seconds of the next round to prove the clean reset.
let restartClickAt = 1.0;
const restartFrame = frameIndex;
while ((frameIndex - restartFrame) / FPS < 6) {
  const elapsed = (frameIndex - restartFrame) / FPS;
  if (elapsed >= restartClickAt) {
    const state = sandbox.SkyPopBooth.getState();
    const onScreen = state.targets.filter((t) => t.x > 40 && t.x < 920);
    if (onScreen.length > 0) {
      const target = onScreen[0];
      pointer(target.x, target.y, 'hit');
    }
    restartClickAt = elapsed + 0.8;
  }
  stepFrame();
}
elements.resetButton.listeners.click();
events.push({ t: frameIndex / FPS, label: 'reset-to-attract' });
runSeconds(4);

out.end();
fs.writeFileSync(path.join(root, 'video', 'tones.json'), JSON.stringify(tones, null, 1));
fs.writeFileSync(path.join(root, 'video', 'events.json'), JSON.stringify({
  fps: FPS,
  frames: frameIndex,
  durationSeconds: frameIndex / FPS,
  finalResult: finalResult,
  leaderboard: sandbox.SkyPopBooth.getLeaderboard(),
  events,
}, null, 1));
console.log(`recorded ${frameIndex} frames (${(frameIndex / FPS).toFixed(1)}s), ` +
  `${tones.length} tones, final score ${finalResult.score}, ` +
  `hits ${finalResult.hits}, accuracy ${finalResult.accuracy}%`);
