// The Ashwood: trees, rocks, berry bushes and grass tufts scattered by a
// seeded generator, a pond to walk around, and everything the player builds.
// Resources regrow after a while, so no run can strip the world bare.

import { WORLD, GATHER } from './config.js';
import { makeRng, range, rangeF, clamp } from './random.js';

let nextId = 1;

/** Build a fresh world from a seed. */
export function makeWorld(seed) {
  const rng = makeRng(seed);
  const nodes = [];
  const pond = { x: WORLD.width * 0.72, y: WORLD.height * 0.3, rx: 220, ry: 130 };

  const farFromPond = (x, y, pad) => {
    const dx = (x - pond.x) / (pond.rx + pad);
    const dy = (y - pond.y) / (pond.ry + pad);
    return dx * dx + dy * dy > 1;
  };
  const farFromSpawn = (x, y) => {
    const dx = x - WORLD.width / 2;
    const dy = y - WORLD.height / 2;
    return dx * dx + dy * dy > 150 * 150;
  };

  const scatter = (kind, count, minGap) => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 30) {
      tries += 1;
      const x = rangeF(rng, WORLD.margin + 30, WORLD.width - WORLD.margin - 30);
      const y = rangeF(rng, WORLD.margin + 30, WORLD.height - WORLD.margin - 30);
      if (!farFromPond(x, y, 40) || !farFromSpawn(x, y)) continue;
      let ok = true;
      for (const n of nodes) {
        const dx = n.x - x;
        const dy = n.y - y;
        if (dx * dx + dy * dy < minGap * minGap) { ok = false; break; }
      }
      if (!ok) continue;
      nodes.push({ id: nextId++, kind, x, y, hits: 0, alive: true, respawn: 0, wobble: rangeF(rng, 0, Math.PI * 2), size: rangeF(rng, 0.85, 1.25) });
      placed += 1;
    }
  };

  scatter('tree', 64, 70);
  scatter('rock', 26, 80);
  scatter('bush', 22, 90);
  scatter('grass', 40, 55);

  // A ring of old pines marks the world's edge.
  const border = [];
  for (let x = WORLD.margin; x <= WORLD.width - WORLD.margin; x += 90) {
    border.push({ x, y: WORLD.margin - 6 });
    border.push({ x, y: WORLD.height - WORLD.margin + 6 });
  }
  for (let y = WORLD.margin + 80; y <= WORLD.height - WORLD.margin - 80; y += 90) {
    border.push({ x: WORLD.margin - 6, y });
    border.push({ x: WORLD.width - WORLD.margin + 6, y });
  }

  return {
    seed,
    nodes,
    border,
    pond,
    buildings: [],
    time: 0,
    day: 1,
    /** Seconds since dawn of the current day. */
    dayTime: 8,
    phase: 'day',
    phaseT: 0,
  };
}

/** Advance the clock; returns 'dusk' | 'night' | 'day' when the phase turns. */
export function tickClock(world, dt, daySpec) {
  world.dayTime += dt;
  const total = daySpec.dayLength + daySpec.duskLength + daySpec.nightLength;
  if (world.dayTime >= total) {
    world.dayTime -= total;
    world.day += 1;
  }
  const t = world.dayTime;
  let phase = 'day';
  if (t >= daySpec.dayLength + daySpec.duskLength) phase = 'night';
  else if (t >= daySpec.dayLength) phase = 'dusk';
  if (phase !== world.phase) {
    world.phase = phase;
    world.phaseT = 0;
    return phase;
  }
  world.phaseT += dt;
  return null;
}

/** 0 = high noon, 1 = deep night; drives light, warmth and wolf courage. */
export function darkness(world, daySpec) {
  const t = world.dayTime;
  if (t < daySpec.dayLength * 0.7) return 0;
  if (t < daySpec.dayLength) return (t - daySpec.dayLength * 0.7) / (daySpec.dayLength * 0.3) * 0.45;
  if (t < daySpec.dayLength + daySpec.duskLength) {
    return 0.45 + ((t - daySpec.dayLength) / daySpec.duskLength) * 0.4;
  }
  if (t < daySpec.dayLength + daySpec.duskLength + 6) return 0.85;
  const nightT = t - daySpec.dayLength - daySpec.duskLength;
  const nightLen = daySpec.nightLength;
  if (nightT > nightLen - 8) return 0.85 - ((nightT - (nightLen - 8)) / 8) * 0.85;
  return 0.85;
}

/** The nearest living resource node within range of a point, if any. */
export function nearestNode(world, x, y, rangePx) {
  let best = null;
  let bestD = rangePx;
  for (const n of world.nodes) {
    if (!n.alive) continue;
    const dx = n.x - x;
    const dy = n.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

/** A node gives up its yield and falls (trees/rocks) or is stripped (bush/grass). */
export function harvest(node) {
  node.hits += 1;
  const need = node.kind === 'tree' ? GATHER.treeHits : node.kind === 'rock' ? GATHER.rockHits : 1;
  if (node.hits < need) return { done: false, kind: node.kind, hits: node.hits, need };
  node.alive = false;
  node.respawn = GATHER.respawnSeconds;
  if (node.kind === 'tree') return { done: true, kind: 'tree', wood: GATHER.treeWood };
  if (node.kind === 'rock') return { done: true, kind: 'rock', stone: GATHER.rockStone };
  if (node.kind === 'bush') return { done: true, kind: 'bush', berries: GATHER.bushBerries };
  return { done: true, kind: 'grass', fiber: GATHER.grassFiber };
}

/** Bring dead nodes back after their rest. */
export function tickRegrow(world, dt) {
  for (const n of world.nodes) {
    if (n.alive) continue;
    n.respawn -= dt;
    if (n.respawn <= 0) {
      n.alive = true;
      n.hits = 0;
      n.respawn = 0;
    }
  }
}

/** Is a point inside the pond? */
export function inPond(world, x, y) {
  const dx = (x - world.pond.x) / world.pond.rx;
  const dy = (y - world.pond.y) / world.pond.ry;
  return dx * dx + dy * dy < 1;
}

/** Clamp a walker inside the world and out of the pond. */
export function collideWorld(world, p, radius) {
  p.x = clamp(p.x, WORLD.margin + radius, WORLD.width - WORLD.margin - radius);
  p.y = clamp(p.y, WORLD.margin + radius, WORLD.height - WORLD.margin - radius);
  if (inPond(world, p.x, p.y)) {
    // Push out along the pond's radial direction.
    const dx = (p.x - world.pond.x) / world.pond.rx;
    const dy = (p.y - world.pond.y) / world.pond.ry;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    p.x = world.pond.x + (dx / len) * (world.pond.rx + radius);
    p.y = world.pond.y + (dy / len) * (world.pond.ry + radius);
  }
}

/** A building the player placed: campfire, wall, torch or shelter. */
export function addBuilding(world, kind, x, y) {
  const b = { id: nextId++, kind, x, y, lit: kind === 'campfire' || kind === 'torch', hp: kind === 'wall' ? 60 : 100 };
  world.buildings.push(b);
  return b;
}

/** The nearest lit fire (campfire or torch) to a point, within range. */
export function nearestFire(world, x, y, rangePx) {
  let best = null;
  let bestD = rangePx;
  for (const b of world.buildings) {
    if (!b.lit) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < bestD) { bestD = d; best = b; }
  }
  return best;
}

/** Walls are solid: push a walker out of any wall it overlaps. */
export function collideWalls(world, p, radius) {
  for (const b of world.buildings) {
    if (b.kind !== 'wall') continue;
    const dx = p.x - b.x;
    const dy = p.y - b.y;
    const overlap = 26 + radius - Math.max(Math.abs(dx), Math.abs(dy));
    if (overlap <= 0) continue;
    if (Math.abs(dx) > Math.abs(dy)) p.x += dx > 0 ? overlap : -overlap;
    else p.y += dy > 0 ? overlap : -overlap;
  }
}
