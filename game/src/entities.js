// The living things: the survivor and the wolves that hunt after dark.
// Movement, hunger, warmth, gathering, building and combat all live here;
// drawing lives in render.js and the loop in main.js.

import { PLAYER, WOLF, FOOD, BUILD, WORLD } from './config.js';
import { clamp, dist } from './random.js';
import { nearestNode, harvest, nearestFire, addBuilding, collideWorld, collideWalls } from './world.js';

export function makePlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    vx: 0,
    vy: 0,
    face: 1,
    moving: false,
    health: PLAYER.maxHealth,
    hunger: PLAYER.maxHunger,
    warmth: PLAYER.maxWarmth,
    inv: 0,
    axeTimer: 0,
    chopTimer: 0,
    chopTarget: null,
    swing: 0,
    dead: false,
    daysSurvived: 0,
    kills: 0,
    gathered: 0,
    built: 0,
    inventory: { wood: 0, stone: 0, fiber: 0, berries: 2, meat: 0, cooked: 0 },
    buildMode: null,
    buildChoice: 'campfire',
    hurtFlash: 0,
  };
}

export function makeWolf(x, y) {
  return {
    x, y, vx: 0, vy: 0, face: 1,
    health: WOLF.maxHealth,
    biteTimer: 0,
    howl: 0,
    dead: false,
    flash: 0,
  };
}

/** Can the player afford this building? */
export function canAfford(player, kind) {
  const cost = BUILD[kind];
  const inv = player.inventory;
  return (inv.wood >= (cost.wood || 0)) && (inv.stone >= (cost.stone || 0)) && (inv.fiber >= (cost.fiber || 0));
}

/** Pay for a building; returns false when the player cannot afford it. */
export function payFor(player, kind) {
  if (!canAfford(player, kind)) return false;
  const cost = BUILD[kind];
  player.inventory.wood -= cost.wood || 0;
  player.inventory.stone -= cost.stone || 0;
  player.inventory.fiber -= cost.fiber || 0;
  return true;
}

/** Eat berries (key 1) or cooked meat (key 2) from the inventory. */
export function eat(player, what) {
  if (what === 'berries' && player.inventory.berries > 0) {
    player.inventory.berries -= 1;
    player.hunger = clamp(player.hunger + FOOD.berryHunger, 0, PLAYER.maxHunger);
    player.health = clamp(player.health + FOOD.berryHeal, 0, PLAYER.maxHealth);
    return 'berries';
  }
  if (what === 'cooked' && player.inventory.cooked > 0) {
    player.inventory.cooked -= 1;
    player.hunger = clamp(player.hunger + FOOD.meatHunger, 0, PLAYER.maxHunger);
    player.health = clamp(player.health + FOOD.meatHeal, 0, PLAYER.maxHealth);
    return 'cooked';
  }
  return null;
}

/** Cook raw meat at a nearby campfire. */
export function cookMeat(world, player) {
  const fire = nearestFire(world, player.x, player.y, 130);
  if (!fire || fire.kind !== 'campfire') return false;
  if (player.inventory.meat <= 0) return false;
  player.inventory.meat -= 1;
  player.inventory.cooked += 1;
  return true;
}

/** One fixed-step update of the player. Returns event strings for sounds/log. */
export function tickPlayer(world, player, input, dt, dark) {
  const events = [];
  if (player.dead) return events;
  player.inv = Math.max(0, player.inv - dt);
  player.hurtFlash = Math.max(0, player.hurtFlash - dt);
  player.axeTimer = Math.max(0, player.axeTimer - dt);
  player.swing = Math.max(0, player.swing - dt * 2.2);

  // Movement.
  const mv = input.move();
  const len = Math.sqrt(mv.x * mv.x + mv.y * mv.y) || 1;
  const moving = mv.x !== 0 || mv.y !== 0;
  player.moving = moving;
  if (moving) {
    player.x += (mv.x / len) * PLAYER.speed * dt;
    player.y += (mv.y / len) * PLAYER.speed * dt;
    if (mv.x !== 0) player.face = mv.x > 0 ? 1 : -1;
  }
  collideWorld(world, player, PLAYER.radius);
  collideWalls(world, player, PLAYER.radius);

  // Needs: hunger always drains; warmth drains faster at night, worse far from fire.
  player.hunger = clamp(player.hunger - PLAYER.hungerPerSecond * dt, 0, PLAYER.maxHunger);
  const fire = nearestFire(world, player.x, player.y, 220);
  if (fire) {
    player.warmth = clamp(player.warmth + 6 * dt, 0, PLAYER.maxWarmth);
    if (player.health < PLAYER.maxHealth) {
      player.health = clamp(player.health + PLAYER.healNearFire * dt, 0, PLAYER.maxHealth);
    }
  } else {
    const drain = dark > 0.4 ? PLAYER.warmthDrainNight : PLAYER.warmthDrainDay;
    player.warmth = clamp(player.warmth - drain * dt, 0, PLAYER.maxWarmth);
  }
  if (player.hunger <= 0) player.health -= PLAYER.starvePerSecond * dt;
  if (player.warmth <= 0) player.health -= PLAYER.freezePerSecond * dt;
  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
    events.push('died');
    return events;
  }

  // Gathering: hold E (or click a node) near a resource to work it.
  const target = nearestNode(world, player.x, player.y, PLAYER.gatherRange);
  player.chopTarget = target;
  const gathering = target && (input.down('e') || input.mouse.down);
  if (gathering && target) {
    player.chopTimer += dt;
    if (player.chopTimer >= PLAYER.chopTime) {
      player.chopTimer = 0;
      const got = harvest(target);
      events.push(got.done ? 'harvest' : 'chop');
      if (got.done) {
        player.gathered += 1;
        if (got.wood) player.inventory.wood += got.wood;
        if (got.stone) player.inventory.stone += got.stone;
        if (got.berries) player.inventory.berries += got.berries;
        if (got.fiber) player.inventory.fiber += got.fiber;
      }
    }
  } else {
    player.chopTimer = 0;
  }

  // Axe swing: Space, or a click with no node in reach.
  const wantSwing = input.hit('Space') || (input.mouse.clicked && !target);
  if (wantSwing && player.axeTimer <= 0) {
    player.axeTimer = PLAYER.axeCooldown;
    player.swing = 0.45;
    events.push('swing');
  }

  // Eating.
  if (input.hit('q')) {
    const ate = eat(player, 'berries');
    if (ate) events.push('eat');
  }
  if (input.hit('f')) {
    const ate = eat(player, 'cooked');
    if (ate) events.push('eat');
  }
  if (input.hit('c')) {
    if (cookMeat(world, player)) events.push('cook');
  }

  // Build mode: B toggles, 1-4 pick, click places the ghost.
  if (input.hit('b')) {
    player.buildMode = player.buildMode ? null : player.buildChoice;
    events.push('build-toggle');
  }
  if (player.buildMode) {
    for (const kind of ['campfire', 'wall', 'torch', 'shelter']) {
      if (input.hit(BUILD[kind].key)) {
        player.buildChoice = kind;
        player.buildMode = kind;
        events.push('build-pick');
      }
    }
    if (input.mouse.clicked && player.axeTimer <= 0) {
      const wx = input.mouse.worldX;
      const wy = input.mouse.worldY;
      if (dist(wx, wy, player.x, player.y) < 190 && canAfford(player, player.buildMode)) {
        payFor(player, player.buildMode);
        addBuilding(world, player.buildMode, wx, wy);
        player.built += 1;
        events.push('build');
      } else {
        events.push('build-fail');
      }
    }
  }
  if (input.hit('Escape')) player.buildMode = null;

  return events;
}

/** Hurt the player; returns true when the hit landed (not invulnerable). */
export function hurtPlayer(player, amount) {
  if (player.inv > 0 || player.dead) return false;
  player.health = clamp(player.health - amount, 0, PLAYER.maxHealth);
  player.inv = 0.8;
  player.hurtFlash = 0.35;
  if (player.health <= 0) player.dead = true;
  return true;
}

/** One fixed-step update of every wolf. Returns event strings. */
export function tickWolves(world, player, wolves, dt, dark, rng) {
  const events = [];
  for (const w of wolves) {
    if (w.dead) continue;
    w.biteTimer = Math.max(0, w.biteTimer - dt);
    w.flash = Math.max(0, w.flash - dt);
    w.howl = Math.max(0, w.howl - dt);
    const d = dist(w.x, w.y, player.x, player.y);
    const speed = (dark > 0.4 ? WOLF.nightSpeed : WOLF.speed);
    let tx = w.x;
    let ty = w.y;
    if (!player.dead && d < WOLF.senseRange) {
      tx = player.x;
      ty = player.y;
    } else {
      // Prowl: drift toward the camp, never far from the treeline.
      tx = w.x + Math.sin(w.howl * 3 + w.x * 0.01) * 40;
      ty = w.y + Math.cos(w.howl * 2 + w.y * 0.01) * 40;
    }
    const dx = tx - w.x;
    const dy = ty - w.y;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    if (d > WOLF.biteRange && d < WOLF.senseRange) {
      w.x += (dx / len) * speed * dt;
      w.y += (dy / len) * speed * dt;
      if (dx !== 0) w.face = dx > 0 ? 1 : -1;
    }
    collideWorld(world, w, WOLF.radius);
    collideWalls(world, w, WOLF.radius);

    // The axe: a swing in range and roughly in front of the player hurts.
    if (player.swing > 0.2 && player.axeTimer > 0) {
      const wd = dist(w.x, w.y, player.x, player.y);
      if (wd < PLAYER.axeRange + WOLF.radius) {
        w.health -= PLAYER.axeDamage;
        w.flash = 0.25;
        w.x += (w.x - player.x) / (wd || 1) * 26;
        w.y += (w.y - player.y) / (wd || 1) * 26;
        events.push('wolf-hit');
        if (w.health <= 0) {
          w.dead = true;
          player.kills += 1;
          player.inventory.meat += 2;
          events.push('wolf-kill');
        }
      }
    }

    // The bite.
    if (!player.dead && d < WOLF.biteRange + PLAYER.radius && w.biteTimer <= 0) {
      w.biteTimer = WOLF.biteCooldown;
      if (hurtPlayer(player, WOLF.biteDamage)) events.push('bite');
    }
  }
  return events;
}

/** Spawn the night's wolves at the treeline, away from the player. */
export function spawnWolves(world, wolves, count, rng) {
  let made = 0;
  let tries = 0;
  while (made < count && tries < 40) {
    tries += 1;
    const edge = Math.floor(rng() * 4);
    let x;
    let y;
    if (edge === 0) { x = WORLD.margin + rng() * WORLD.width * 0.5; y = WORLD.margin + 20; }
    else if (edge === 1) { x = WORLD.margin + rng() * WORLD.width * 0.5; y = WORLD.height - WORLD.margin - 20; }
    else if (edge === 2) { x = WORLD.margin + 20; y = WORLD.margin + rng() * WORLD.height * 0.5; }
    else { x = WORLD.width - WORLD.margin - 20; y = WORLD.margin + rng() * WORLD.height * 0.5; }
    if (dist(x, y, WORLD.width / 2, WORLD.height / 2) < 500) continue;
    wolves.push(makeWolf(x, y));
    made += 1;
  }
  return made;
}
