'use strict';

/*
 * Browser smoke test without external dependencies.
 * Run: node tests/browser-smoke.test.js
 *
 * No headless browser is assumed. This test executes both scripts from
 * index.html against a small DOM/Canvas stub, drives animation frames,
 * simulates pointer input, completes a full 60-second round, and checks
 * that the score is written to localStorage and the booth can restart.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
assert.equal(scripts.length, 2, 'index.html should contain logic + browser scripts');

function makeContext2d() {
  const gradient = { addColorStop() {} };
  return new Proxy({}, {
    get(target, prop) {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') return () => gradient;
      if (!(prop in target)) target[prop] = () => {};
      return target[prop];
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    }
  });
}

function makeElement(id) {
  const listeners = {};
  return {
    id,
    textContent: '',
    listeners,
    addEventListener(type, fn) { listeners[type] = fn; },
    setAttribute() {},
    getContext() { return makeContext2d(); },
    getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; }
  };
}

const elements = {
  game: makeElement('game'),
  soundButton: makeElement('soundButton'),
  resetButton: makeElement('resetButton')
};
const store = new Map();
let frameCallback = null;
let clock = 0;

const sandbox = {
  console,
  Math,
  JSON,
  Number,
  Array,
  Object,
  Date,
  performance: { now: () => clock },
  localStorage: {
    getItem: (key) => store.get(key) || null,
    setItem: (key, value) => store.set(key, value)
  },
  document: { getElementById: (id) => elements[id] },
  requestAnimationFrame(fn) { frameCallback = fn; },
  addEventListener() {}
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);

for (const [index, script] of scripts.entries()) {
  vm.runInContext(script, sandbox, { filename: `index.html#script-${index + 1}` });
}

assert.ok(sandbox.SkyPopLogic, 'logic API exposed');
assert.ok(sandbox.SkyPopBooth, 'browser smoke handle exposed');
assert.equal(typeof frameCallback, 'function', 'animation loop registered');

function runFrames(count, stepMs = 50) {
  for (let i = 0; i < count; i += 1) {
    clock += stepMs;
    const callback = frameCallback;
    frameCallback = null;
    callback(clock);
    assert.equal(typeof frameCallback, 'function', 'animation loop keeps running');
  }
}

function pointer(x, y) {
  elements.game.listeners.pointerdown({
    clientX: x,
    clientY: y,
    preventDefault() {}
  });
}

runFrames(5);
assert.equal(sandbox.SkyPopBooth.getState().mode, 'attract', 'booth starts in attract mode');

pointer(480, 374);
let state = sandbox.SkyPopBooth.getState();
assert.equal(state.mode, 'playing', 'click starts the round');
assert.equal(state.score, 0);

runFrames(10);
state = sandbox.SkyPopBooth.getState();
assert.ok(state.targets.length > 0, 'targets are on screen during play');
const target = state.targets[0];
pointer(target.x, target.y);
state = sandbox.SkyPopBooth.getState();
assert.equal(state.hits, 1, 'pointer hit registers');
assert.ok(state.score >= 100, 'hit adds score');

// Advance beyond the full round. Each frame is clamped to 50 ms in-game.
runFrames(1300);
state = sandbox.SkyPopBooth.getState();
assert.equal(state.mode, 'finished', 'round ends after 60 seconds');
assert.ok(state.lastResult, 'final result is available');
const leaderboard = sandbox.SkyPopBooth.getLeaderboard();
assert.equal(leaderboard.length, 1, 'score saved to local leaderboard');
assert.equal(leaderboard[0].score, state.lastResult.score);
assert.ok(store.has('skypop.leaderboard.v1'), 'leaderboard persisted to localStorage');

pointer(480, 450);
state = sandbox.SkyPopBooth.getState();
assert.equal(state.mode, 'playing', 'score-screen click restarts for next player');
assert.equal(state.score, 0, 'restart resets score');
assert.equal(state.hits, 0, 'restart resets hits');
assert.equal(state.timeLeft, 60, 'restart resets timer');

elements.resetButton.listeners.click();
state = sandbox.SkyPopBooth.getState();
assert.equal(state.mode, 'attract', 'reset button returns booth to attract mode');

const blockedWindow = {
  requestAnimationFrame(fn) { frameCallback = fn; },
  addEventListener() {},
  get localStorage() { throw new Error('storage access denied'); }
};
sandbox.window = blockedWindow;
for (const [index, script] of scripts.entries()) {
  vm.runInContext(script, sandbox, { filename: `index.html#blocked-storage-script-${index + 1}` });
}
runFrames(5);
assert.equal(blockedWindow.SkyPopBooth.getState().mode, 'attract', 'blocked storage still starts the booth');
pointer(480, 374);
runFrames(1300);
state = blockedWindow.SkyPopBooth.getState();
assert.equal(state.mode, 'finished', 'round finishes with blocked storage');
assert.equal(blockedWindow.SkyPopBooth.getLeaderboard().length, 1, 'score remains available in memory');
pointer(480, 450);
assert.equal(blockedWindow.SkyPopBooth.getState().mode, 'playing', 'restart works with blocked storage');

let storageAccesses = 0;
let reads = 0;
let writes = 0;
const throwingStorage = {
  getItem() { reads += 1; throw new Error('read denied'); },
  setItem() { writes += 1; throw new Error('write denied'); }
};
const restrictedWindow = {
  requestAnimationFrame(fn) { frameCallback = fn; },
  addEventListener() {},
  get localStorage() {
    storageAccesses += 1;
    if (storageAccesses > 1) throw new Error('storage access denied');
    return throwingStorage;
  }
};
sandbox.window = restrictedWindow;
for (const [index, script] of scripts.entries()) {
  vm.runInContext(script, sandbox, { filename: `index.html#restricted-storage-script-${index + 1}` });
}
assert.equal(reads, 1, 'blocked storage read was attempted');
pointer(480, 374);
runFrames(1300);
assert.equal(restrictedWindow.SkyPopBooth.getState().mode, 'finished', 'round finishes when storage methods throw');
assert.equal(writes, 1, 'blocked storage write was attempted once');
assert.equal(storageAccesses, 1, 'storage getter is not accessed again at finish');
assert.equal(restrictedWindow.SkyPopBooth.getLeaderboard().length, 1, 'failed write keeps the score in memory');

console.log('browser smoke test passed: load → attract → play → hit → finish → leaderboard → restart → reset; blocked storage');
