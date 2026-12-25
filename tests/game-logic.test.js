'use strict';

/*
 * Automated checks for SkyPop Booth.
 * Run: node tests/game-logic.test.js
 *
 * The tests load the exact logic script embedded in index.html, so the
 * single-file game and the tested code cannot silently drift apart.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

function extractLogic() {
  const match = html.match(/<script id="skypop-logic">([\s\S]*?)<\/script>/);
  assert.ok(match, 'index.html must contain the skypop-logic script');
  const sandbox = { console, Math, JSON, Number, Array, Object };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(match[1], sandbox, { filename: 'index.html#skypop-logic' });
  assert.ok(sandbox.SkyPopLogic, 'logic script must expose SkyPopLogic');
  return sandbox.SkyPopLogic;
}

function seededRng(seed) {
  let value = seed >>> 0;
  return function rng() {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

const Logic = extractLogic();
let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`ok ${passed} - ${name}`);
}

test('page is a self-contained playable HTML document', () => {
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<canvas id="game" width="960" height="540"/);
  assert.match(html, /requestAnimationFrame/);
  assert.match(html, /localStorage/);
  assert.match(html, /AudioContext/);
  assert.doesNotMatch(html, /https?:\/\//, 'game must not depend on external assets');
  assert.doesNotMatch(html, /Cloud9|Riot/i, 'game must not use organizer/game trademarks in the page');
});

test('attract mode starts a clean 60-second round on any click', () => {
  const state = Logic.createState();
  Logic.resetToAttract(state, seededRng(7));
  assert.equal(state.mode, 'attract');
  assert.ok(state.targets.length >= 7);

  const result = Logic.clickAt(state, 12, 12, seededRng(11));
  assert.equal(result.type, 'started');
  assert.equal(state.mode, 'playing');
  assert.equal(state.timeLeft, 60);
  assert.equal(state.score, 0);
  assert.equal(state.combo, 0);
  assert.equal(state.targets.length, 3);
});

test('hits score points, build combo, and remove only the hit target', () => {
  const state = Logic.createState();
  Logic.startGame(state, seededRng(21));
  const first = state.targets[0];
  const before = state.targets.length;
  const firstResult = Logic.clickAt(state, first.x, first.y, seededRng(22));
  assert.equal(firstResult.type, 'hit');
  assert.ok(firstResult.points >= 100);
  assert.equal(state.combo, 1);
  assert.equal(state.hits, 1);
  assert.equal(state.targets.length, before - 1);

  const second = state.targets[0];
  const secondResult = Logic.clickAt(state, second.x, second.y, seededRng(23));
  assert.equal(secondResult.type, 'hit');
  assert.equal(state.combo, 2);
  assert.equal(state.bestCombo, 2);
  assert.ok(state.score > firstResult.points);
});

test('a miss resets combo and lowers accuracy', () => {
  const state = Logic.createState();
  Logic.startGame(state, seededRng(31));
  const target = state.targets[0];
  Logic.clickAt(state, target.x, target.y, seededRng(32));
  assert.equal(state.combo, 1);
  const miss = Logic.clickAt(state, 480, 20, seededRng(33));
  assert.equal(miss.type, 'miss');
  assert.equal(state.combo, 0);
  assert.equal(state.misses, 1);
  assert.equal(Logic.accuracy(state), 50);
});

test('difficulty increases across the round', () => {
  const early = Logic.difficultyAt(0);
  const late = Logic.difficultyAt(60);
  assert.ok(late.spawnInterval < early.spawnInterval);
  assert.ok(late.speedMultiplier > early.speedMultiplier);
  assert.ok(late.radiusMultiplier < early.radiusMultiplier);
  assert.ok(late.maxTargets > early.maxTargets);
});

test('timer finishes the round and click resets cleanly for the next player', () => {
  const state = Logic.createState();
  const rng = seededRng(41);
  Logic.startGame(state, rng);
  const target = state.targets[0];
  Logic.clickAt(state, target.x, target.y, rng);
  const scoreBeforeFinish = state.score;

  // updateGame clamps each frame step, mirroring the browser loop.
  for (let i = 0; i < 1300 && state.mode === 'playing'; i += 1) {
    Logic.updateGame(state, 0.05, rng);
  }
  assert.equal(state.mode, 'finished');
  assert.equal(state.timeLeft, 0);
  assert.equal(state.lastResult.score, scoreBeforeFinish);
  assert.equal(state.targets.length, 0);

  const restart = Logic.clickAt(state, 480, 270, seededRng(42));
  assert.equal(restart.type, 'started');
  assert.equal(state.mode, 'playing');
  assert.equal(state.score, 0);
  assert.equal(state.hits, 0);
  assert.equal(state.misses, 0);
  assert.equal(state.timeLeft, 60);
});

test('leaderboard sorts, caps at ten, sanitizes, and persists', () => {
  let entries = [];
  for (let score = 100; score <= 1200; score += 100) {
    entries = Logic.addLeaderboardEntry(entries, {
      score,
      accuracy: 80,
      bestCombo: 5,
      date: '2026-12-25T00:00:00.000Z'
    });
  }
  assert.equal(entries.length, 10);
  assert.equal(entries[0].score, 1200);
  assert.equal(entries[9].score, 300);

  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) || null,
    setItem: (key, value) => store.set(key, value)
  };
  Logic.saveLeaderboard(storage, entries.concat([{ score: 'bad' }, null]));
  const loaded = Logic.loadLeaderboard(storage);
  assert.equal(loaded.length, 10);
  assert.equal(loaded[0].score, 1200);

  const brokenStorage = {
    getItem: () => '{not json',
    setItem: () => { throw new Error('blocked'); }
  };
  assert.equal(Logic.loadLeaderboard(brokenStorage).length, 0);
  assert.doesNotThrow(() => Logic.saveLeaderboard(brokenStorage, entries));
});

test('attract mode keeps demo targets moving without starting the timer', () => {
  const state = Logic.createState();
  const rng = seededRng(51);
  Logic.resetToAttract(state, rng);
  const before = state.targets.map((target) => target.x);
  for (let i = 0; i < 20; i += 1) Logic.updateGame(state, 0.05, rng);
  assert.equal(state.mode, 'attract');
  assert.equal(state.timeLeft, 60);
  assert.ok(state.targets.length >= 7);
  assert.notDeepEqual(state.targets.slice(0, before.length).map((target) => target.x), before);
});

console.log(`\n${passed} tests passed`);
