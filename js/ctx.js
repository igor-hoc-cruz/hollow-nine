'use strict';
// Shared state and small helpers. Loaded first; every other script reads G.

const G = {
  state: 'menu',          // menu | playing | paused | upgrade | dead | won
  time: 0,
  noLock: false,          // test mode: play without pointer lock
  god: false,             // test mode: ignore damage
  settings: { sens: 1, volume: 0.7, quality: 'medium', fov: 70, difficulty: 'normal', map: 'depot', op: 'pyro', subs: {}, rules: 'endless', music: 0.6, weather: 'clear', fullscreen: true, daily: false, showFps: false },
  // Difficulty multipliers: enemy health, damage taken, bonus to enemy aim, enemies per wave.
  DIFFS: {
    easy: { hp: 0.8, dmg: 0.6, acc: -0.14, count: 0.75 },
    normal: { hp: 1, dmg: 1, acc: 0, count: 1 },
    hard: { hp: 1.25, dmg: 1.35, acc: 0.1, count: 1.3 },
  },
  diff: null,
  daily: null,            // today's challenge modifiers while a daily run is on
  perks: {},              // permanent unlocks that act during a run
  ambientBase: 3.4,
  objective: null,        // power switch to throw before the next wave: { sw, door, text }
  mods: null,             // upgrade multipliers, see resetMods()
  input: { keys: {}, fire: false, tap: false, ads: false, dx: 0, dy: 0 },   // tap: a click shorter than one frame still fires
  shake: 0,
  wx: { speed: 1, fire: 1, ring: [30, 55], rain: 0, lightning: false },   // what the chosen weather does to play; set by relight() in main.js
  stats: null,
  wave: { n: 0, queue: [], spawnT: 0, breakT: 0 },
};

G.diff = G.DIFFS.normal;

function resetMods() {
  G.mods = { dmg: 1, mag: 1, reload: 1, speed: 1, spread: 1, loot: 1, melee: 1, cash: 1, ammo: 1 };
}

const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const pick = arr => arr[(Math.random() * arr.length) | 0];
// Move v toward target by at most step.
const approach = (v, target, step) => (v < target ? Math.min(target, v + step) : Math.max(target, v - step));
