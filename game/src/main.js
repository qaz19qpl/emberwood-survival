// Emberwood — the loop: fixed-step simulation, a camera that follows the
// survivor, title / playing / paused / game-over states, toast messages,
// tiny synthesized sounds, and the screenshot staging hook (?shot=).

import { FIELD, STEP, DAY, BEST_KEY, WORLD, PLAYER } from './config.js';
import { makeRng, clamp } from './random.js';
import { makeInput } from './input.js';
import { makeWorld, tickClock, tickRegrow, darkness, nearestFire } from './world.js';
import { makePlayer, tickPlayer, tickWolves, spawnWolves } from './entities.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

function fitCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.floor(w * dpr);
  canvas.height = Math.floor(h * dpr);
  const scale = Math.min(w / FIELD.width, h / FIELD.height);
  const ox = (w - FIELD.width * scale) / 2;
  const oy = (h - FIELD.height * scale) / 2;
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, ox * dpr, oy * dpr);
}

/** A few soft blips, synthesized — no audio files to ship. */
let audio = null;
function beep(freq, dur, type, vol) {
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.05, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + dur);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + dur);
  } catch { /* silence is fine */ }
}
const SOUNDS = {
  chop: () => beep(180, 0.08, 'triangle', 0.06),
  harvest: () => { beep(520, 0.1, 'sine', 0.06); setTimeout(() => beep(760, 0.12, 'sine', 0.05), 70); },
  swing: () => beep(300, 0.07, 'sawtooth', 0.03),
  'wolf-hit': () => beep(140, 0.1, 'square', 0.05),
  'wolf-kill': () => { beep(90, 0.25, 'sawtooth', 0.06); },
  bite: () => beep(110, 0.18, 'sawtooth', 0.08),
  eat: () => beep(440, 0.09, 'sine', 0.05),
  cook: () => beep(660, 0.12, 'sine', 0.05),
  build: () => { beep(240, 0.08, 'triangle', 0.06); setTimeout(() => beep(360, 0.1, 'triangle', 0.05), 80); },
  'build-fail': () => beep(140, 0.15, 'square', 0.04),
  died: () => { beep(220, 0.4, 'sawtooth', 0.07); setTimeout(() => beep(110, 0.6, 'sawtooth', 0.07), 200); },
  dusk: () => { beep(196, 0.3, 'sine', 0.05); setTimeout(() => beep(147, 0.4, 'sine', 0.05), 180); },
  night: () => beep(98, 0.5, 'sine', 0.06),
  day: () => { beep(392, 0.15, 'sine', 0.05); setTimeout(() => beep(523, 0.2, 'sine', 0.05), 120); },
};

function makeGame(seed) {
  const world = makeWorld(seed);
  const player = makePlayer();
  return {
    seed,
    world,
    player,
    wolves: [],
    daySpec: DAY,
    state: 'title',
    camera: { x: 0, y: 0 },
    toasts: [],
    hint: '',
    best: Number(localStorage.getItem(BEST_KEY) || 0),
    time: 0,
    accumulator: 0,
    last: 0,
    nightSpawned: false,
    input: null,
    shot: null,
    rng: makeRng(seed * 7919 + 13),
  };
}

function toast(game, text) {
  game.toasts.push({ text, life: 2.4 });
  if (game.toasts.length > 3) game.toasts.shift();
}

function updateHint(game) {
  const { player, world } = game;
  if (game.state !== 'playing') { game.hint = ''; return; }
  if (player.buildMode) {
    game.hint = 'Click near you to place · 1-4 switch building · B or Esc to stop building';
    return;
  }
  if (world.phase === 'dusk') {
    game.hint = 'Night is coming — light a campfire (B) or get ready to fight';
    return;
  }
  if (world.phase === 'night') {
    game.hint = 'Wolves hunt at night — stay near firelight, swing with Space';
    return;
  }
  if (player.chopTarget && player.chopTarget.alive) {
    const names = { tree: 'Hold E to chop this pine', rock: 'Hold E to crack this rock', bush: 'Hold E to pick these berries', grass: 'Hold E to pull this fiber grass' };
    game.hint = names[player.chopTarget.kind] || 'Hold E to gather';
    return;
  }
  if (player.inventory.wood < 5) {
    game.hint = 'Find a pine and hold E to chop wood — you need 5 wood and 3 stone for a campfire';
    return;
  }
  game.hint = 'Press B to build · Q eats berries · C cooks meat at a campfire';
}

function handleEvents(game, events) {
  for (const e of events) {
    const fn = SOUNDS[e];
    if (fn) fn();
    if (e === 'harvest') toast(game, 'Gathered! Check your inventory below.');
    else if (e === 'build') toast(game, 'Built! The Ashwood feels a little more like home.');
    else if (e === 'build-fail') toast(game, 'Too far, or not enough materials.');
    else if (e === 'wolf-kill') toast(game, 'Wolf driven off! +2 raw meat — cook it at a campfire (C).');
    else if (e === 'bite') toast(game, 'A wolf bit you! Get to the firelight.');
    else if (e === 'eat') toast(game, 'You eat. Hunger eases a little.');
    else if (e === 'cook') toast(game, 'Meat sizzles over the fire. Press F to eat it.');
    else if (e === 'died') toast(game, 'You did not survive the night.');
  }
}

function updateCamera(game) {
  const targetX = clamp(game.player.x - FIELD.width / 2, 0, WORLD.width - FIELD.width);
  const targetY = clamp(game.player.y - FIELD.height / 2, 0, WORLD.height - FIELD.height);
  game.camera.x += (targetX - game.camera.x) * 0.12;
  game.camera.y += (targetY - game.camera.y) * 0.12;
}

function step(game, dt) {
  game.time += dt;
  const { world, player, input } = game;

  // Mouse position in world coordinates, for building and gathering.
  // (input.mouse.x/y are already logical field coordinates.)
  input.mouse.worldX = game.camera.x + input.mouse.x;
  input.mouse.worldY = game.camera.y + input.mouse.y;

  if (game.state === 'title') {
    if (input.hit('Enter') || input.mouse.clicked) {
      game.state = 'playing';
      statusEl.textContent = 'Playing Emberwood. Survive the Ashwood.';
      toast(game, 'Day 1 — gather wood and stone before dark.');
    }
    return;
  }
  if (game.state === 'over') {
    if (input.hit('r') || input.hit('Enter')) restart(game);
    return;
  }
  if (input.hit('p')) {
    game.state = game.state === 'paused' ? 'playing' : 'paused';
    statusEl.textContent = game.state === 'paused' ? 'Paused.' : 'Playing Emberwood.';
    return;
  }
  if (game.state === 'paused') return;

  // The clock and the night's wolves.
  const turned = tickClock(world, dt, DAY);
  if (turned === 'dusk') {
    handleEvents(game, ['dusk']);
    toast(game, 'Dusk — the wolves will come soon.');
  } else if (turned === 'night') {
    handleEvents(game, ['night']);
    const alive = game.wolves.filter((w) => !w.dead).length;
    const want = Math.min(WOLF_SPAWN + world.day - 1, 6) - alive;
    if (want > 0) spawnWolves(world, game.wolves, want, game.rng);
    toast(game, `Night ${world.day} — wolves hunt!`);
  } else if (turned === 'day') {
    handleEvents(game, ['day']);
    player.daysSurvived = world.day - 1;
    toast(game, `Day ${world.day} dawns. You survived the night.`);
    game.wolves = game.wolves.filter((w) => !w.dead && Math.random() < 0.3);
  }
  tickRegrow(world, dt);

  const dark = darkness(world, DAY);
  handleEvents(game, tickPlayer(world, player, input, dt, dark));
  handleEvents(game, tickWolves(world, player, game.wolves, dt, dark, game.rng));

  if (player.dead && game.state === 'playing') {
    game.state = 'over';
    player.daysSurvived = Math.max(player.daysSurvived, world.day - 1);
    if (player.daysSurvived > game.best) {
      game.best = player.daysSurvived;
      try { localStorage.setItem(BEST_KEY, String(game.best)); } catch { /* private mode */ }
    }
    statusEl.textContent = `Game over. You survived ${player.daysSurvived} days.`;
  }

  updateCamera(game);
  updateHint(game);
  for (const toastItem of game.toasts) toastItem.life -= dt;
  game.toasts = game.toasts.filter((toastItem) => toastItem.life > 0);
}
const WOLF_SPAWN = 3;

function restart(game) {
  const fresh = makeGame(game.seed);
  fresh.input = game.input;
  fresh.best = game.best;
  fresh.state = 'playing';
  Object.assign(game, fresh);
  game.input = fresh.input;
  statusEl.textContent = 'Playing Emberwood. Survive the Ashwood.';
  toast(game, 'Day 1 — gather wood and stone before dark.');
}

function frame(game, now) {
  requestAnimationFrame((t) => frame(game, t));
  const dtMs = game.last === 0 ? 16 : now - game.last;
  game.last = now;
  game.accumulator += Math.min(dtMs, 100) / 1000;
  while (game.accumulator >= STEP) {
    step(game, STEP);
    game.accumulator -= STEP;
    game.input.endFrame();
  }
  fitCanvas();
  draw(ctx, game, game.time);
  window.__shotReady = true;
}

function boot() {
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') || '7');
  const game = makeGame(seed);
  game.input = makeInput(canvas);
  const shot = params.get('shot');
  if (shot) {
    game.shot = shot;
    stageShot(game, shot);
  }
  window.addEventListener('resize', fitCanvas);
  fitCanvas();
  requestAnimationFrame((t) => frame(game, t));
}

boot();
