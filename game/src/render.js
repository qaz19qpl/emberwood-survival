// Drawing: the world through a camera that follows the player, day and
// night light, firelight, and the whole HUD — bars, inventory, build bar,
// clock, hints, title and game-over screens. No assets: every sprite is
// drawn from shapes, so the game loads nothing from the network.

import { FIELD, WORLD, PALETTE, FONT, PLAYER, BUILD } from './config.js';
import { clamp } from './random.js';
import { darkness } from './world.js';

/** One reusable offscreen canvas for the night overlay. */
const nightCanvas = document.createElement('canvas');
nightCanvas.width = FIELD.width;
nightCanvas.height = FIELD.height;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color, label) {
  ctx.fillStyle = PALETTE.barBack;
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) {
    roundRect(ctx, x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4, 4);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
}

function drawTree(ctx, n, t) {
  const sway = Math.sin(t * 1.2 + n.wobble) * 2;
  const s = n.size;
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(n.x - 4 * s, n.y - 6 * s, 8 * s, 16 * s);
  ctx.fillStyle = PALETTE.pine;
  ctx.beginPath();
  ctx.moveTo(n.x + sway - 26 * s, n.y - 2 * s);
  ctx.lineTo(n.x + sway, n.y - 52 * s);
  ctx.lineTo(n.x + sway + 26 * s, n.y - 2 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.pineDark;
  ctx.beginPath();
  ctx.moveTo(n.x + sway - 19 * s, n.y - 18 * s);
  ctx.lineTo(n.x + sway, n.y - 44 * s);
  ctx.lineTo(n.x + sway + 19 * s, n.y - 18 * s);
  ctx.closePath();
  ctx.fill();
}

function drawRock(ctx, n) {
  const s = n.size;
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.ellipse(n.x, n.y + 4 * s, 22 * s, 13 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  ctx.ellipse(n.x - 2 * s, n.y, 18 * s, 12 * s, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath();
  ctx.ellipse(n.x - 7 * s, n.y - 4 * s, 6 * s, 3.5 * s, -0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawBush(ctx, n, t) {
  const s = n.size;
  ctx.fillStyle = '#3d6b2f';
  ctx.beginPath();
  ctx.arc(n.x - 10 * s, n.y, 11 * s, 0, Math.PI * 2);
  ctx.arc(n.x + 10 * s, n.y, 11 * s, 0, Math.PI * 2);
  ctx.arc(n.x, n.y - 8 * s, 13 * s, 0, Math.PI * 2);
  ctx.fill();
  const bob = Math.sin(t * 2 + n.wobble) * 1.5;
  ctx.fillStyle = PALETTE.berry;
  for (const [ox, oy] of [[-8, -4], [6, -8], [10, 2], [-2, 4]]) {
    ctx.beginPath();
    ctx.arc(n.x + ox * s, n.y + (oy + bob) * s, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawGrass(ctx, n, t) {
  const sway = Math.sin(t * 1.6 + n.wobble) * 3;
  ctx.strokeStyle = PALETTE.fiber;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (const ox of [-8, 0, 8]) {
    ctx.moveTo(n.x + ox, n.y + 6);
    ctx.quadraticCurveTo(n.x + ox + sway, n.y - 8, n.x + ox + sway * 1.6, n.y - 14);
  }
  ctx.stroke();
}

function drawNode(ctx, n, t) {
  if (!n.alive) {
    // A stump or a bare patch marks where something regrows.
    ctx.fillStyle = n.kind === 'tree' ? PALETTE.trunk : 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(n.x, n.y, 10, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  if (n.kind === 'tree') drawTree(ctx, n, t);
  else if (n.kind === 'rock') drawRock(ctx, n);
  else if (n.kind === 'bush') drawBush(ctx, n, t);
  else drawGrass(ctx, n, t);
  // Chop progress: a ring that fills as the player works the node.
  if (n.hits > 0) {
    const need = n.kind === 'tree' ? 3 : n.kind === 'rock' ? 3 : 1;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(n.x, n.y - 34 * n.size, 9, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * n.hits) / need);
    ctx.stroke();
  }
}

function drawBuilding(ctx, b, t) {
  if (b.kind === 'wall') {
    ctx.fillStyle = PALETTE.wall;
    ctx.fillRect(b.x - 26, b.y - 26, 52, 52);
    ctx.strokeStyle = '#5f4423';
    ctx.lineWidth = 3;
    ctx.strokeRect(b.x - 26, b.y - 26, 52, 52);
    ctx.beginPath();
    ctx.moveTo(b.x - 26, b.y);
    ctx.lineTo(b.x + 26, b.y);
    ctx.stroke();
    return;
  }
  if (b.kind === 'shelter') {
    ctx.fillStyle = PALETTE.shelter;
    ctx.beginPath();
    ctx.moveTo(b.x - 34, b.y + 18);
    ctx.lineTo(b.x, b.y - 30);
    ctx.lineTo(b.x + 34, b.y + 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#2c1e10';
    ctx.fillRect(b.x - 12, b.y - 2, 24, 20);
    ctx.fillStyle = '#c9a25e';
    ctx.fillRect(b.x - 34, b.y + 18, 68, 6);
    return;
  }
  if (b.kind === 'torch') {
    ctx.fillStyle = '#5a3d22';
    ctx.fillRect(b.x - 3, b.y - 6, 6, 22);
    const fl = 1 + Math.sin(t * 9 + b.x) * 0.15;
    ctx.fillStyle = PALETTE.fire;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y - 14, 6 * fl, 10 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.ellipse(b.x, b.y - 12, 3 * fl, 5 * fl, 0, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  // Campfire: stone ring, logs, and a flickering flame.
  ctx.fillStyle = PALETTE.rock;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(b.x + Math.cos(a) * 20, b.y + Math.sin(a) * 14, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(b.x - 12, b.y + 6);
  ctx.lineTo(b.x + 12, b.y - 6);
  ctx.moveTo(b.x - 12, b.y - 6);
  ctx.lineTo(b.x + 12, b.y + 6);
  ctx.stroke();
  const fl = 1 + Math.sin(t * 11 + b.y) * 0.18 + Math.sin(t * 23) * 0.07;
  ctx.fillStyle = PALETTE.fire;
  ctx.beginPath();
  ctx.moveTo(b.x - 10 * fl, b.y + 2);
  ctx.quadraticCurveTo(b.x - 6 * fl, b.y - 26 * fl, b.x, b.y - 30 * fl);
  ctx.quadraticCurveTo(b.x + 6 * fl, b.y - 26 * fl, b.x + 10 * fl, b.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.fireCore;
  ctx.beginPath();
  ctx.moveTo(b.x - 5 * fl, b.y + 2);
  ctx.quadraticCurveTo(b.x, b.y - 16 * fl, b.x + 5 * fl, b.y + 2);
  ctx.closePath();
  ctx.fill();
}

function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.sin(t * 12) * 2 : 0;
  const blink = p.inv > 0 && Math.floor(t * 14) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: a hooded survivor with a satchel and an axe.
  ctx.fillStyle = '#7a5a34';
  ctx.beginPath();
  ctx.arc(p.x, p.y + bob, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.player;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 2 + bob, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d8a0';
  ctx.beginPath();
  ctx.arc(p.x + p.face * 4, p.y - 4 + bob, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c2620';
  ctx.beginPath();
  ctx.arc(p.x + p.face * 6, p.y - 5 + bob, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // The axe, raised while swinging.
  const swingA = p.swing > 0 ? Math.sin((0.45 - p.swing) / 0.45 * Math.PI) * -1.4 : -0.5;
  ctx.save();
  ctx.translate(p.x + p.face * 12, p.y + 2 + bob);
  ctx.rotate(p.face * swingA);
  ctx.strokeStyle = '#6b4a2f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(p.face * 16, -8);
  ctx.stroke();
  ctx.fillStyle = '#cfd6dd';
  ctx.beginPath();
  ctx.moveTo(p.face * 16, -14);
  ctx.lineTo(p.face * 24, -8);
  ctx.lineTo(p.face * 16, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
  if (p.hurtFlash > 0) {
    ctx.fillStyle = `rgba(255,60,40,${p.hurtFlash * 0.9})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 20, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWolf(ctx, w, t) {
  const bob = Math.sin(t * 10 + w.x * 0.05) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 12, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = w.flash > 0 ? '#8a8f9b' : PALETTE.wolf;
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + bob, 17, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w.x + w.face * 16, w.y - 4 + bob, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(w.x + w.face * 12, w.y - 10 + bob);
  ctx.lineTo(w.x + w.face * 15, w.y - 18 + bob);
  ctx.lineTo(w.x + w.face * 18, w.y - 10 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.wolfEye;
  ctx.beginPath();
  ctx.arc(w.x + w.face * 19, w.y - 5 + bob, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = PALETTE.wolf;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(w.x - w.face * 16, w.y + bob);
  ctx.lineTo(w.x - w.face * 26, w.y - 6 + bob);
  ctx.stroke();
  if (w.health < WOLF_MAX) {
    ctx.fillStyle = PALETTE.barBack;
    ctx.fillRect(w.x - 16, w.y - 26 + bob, 32, 5);
    ctx.fillStyle = PALETTE.danger;
    ctx.fillRect(w.x - 16, w.y - 26 + bob, 32 * clamp(w.health / 100, 0, 1), 5);
  }
}
const WOLF_MAX = 100;

function drawHud(ctx, game) {
  const { player, world } = game;
  const inv = player.inventory;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, 12, 12, 300, 108, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  roundRect(ctx, 12, 12, 300, 108, 10);
  ctx.stroke();

  bar(ctx, 24, 22, 276, 18, player.health / PLAYER.maxHealth, '#d94f3d', `Health ${Math.ceil(player.health)}`);
  bar(ctx, 24, 46, 276, 18, player.hunger / PLAYER.maxHunger, '#e8a13c', `Hunger ${Math.ceil(player.hunger)}`);
  bar(ctx, 24, 70, 276, 18, player.warmth / PLAYER.maxWarmth, '#e86a8a', `Warmth ${Math.ceil(player.warmth)}`);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `600 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${world.day}  ·  ${world.phase === 'day' ? 'Daylight' : world.phase === 'dusk' ? 'Dusk — night is coming' : 'Night — wolves hunt'}`, 24, 104);

  // Clock: a sun/moon dial on the top right.
  const daySpec = game.daySpec;
  const total = daySpec.dayLength + daySpec.duskLength + daySpec.nightLength;
  const frac = world.dayTime / total;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, FIELD.width - 212, 12, 200, 40, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  roundRect(ctx, FIELD.width - 212, 12, 200, 40, 10);
  ctx.stroke();
  ctx.fillStyle = world.phase === 'night' ? '#cfd6e4' : '#ffd94d';
  ctx.beginPath();
  ctx.arc(FIELD.width - 188, 32, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(FIELD.width - 130, 32, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
  ctx.stroke();
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(world.phase === 'night' ? 'Night' : world.phase === 'dusk' ? 'Dusk' : 'Day ' + world.day, FIELD.width - 108, 32);

  // Inventory strip along the bottom.
  const items = [
    ['🪵 Wood', inv.wood],
    ['🪨 Stone', inv.stone],
    ['🌿 Fiber', inv.fiber],
    ['🫐 Berries', inv.berries],
    ['🍖 Meat', inv.meat],
    ['🍗 Cooked', inv.cooked],
  ];
  ctx.fillStyle = PALETTE.panel;
  const iw = 118;
  const ix0 = (FIELD.width - items.length * iw - (items.length - 1) * 8) / 2;
  items.forEach(([label, count], i) => {
    const x = ix0 + i * (iw + 8);
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, x, FIELD.height - 52, iw, 40, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`${label}  ×${count}`, x + iw / 2, FIELD.height - 30);
  });

  // Build bar, when build mode is on.
  if (player.buildMode) {
    ctx.fillStyle = PALETTE.panel;
    roundRect(ctx, FIELD.width / 2 - 260, FIELD.height - 108, 520, 44, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 13px ${FONT}`;
    ctx.textAlign = 'center';
    const parts = Object.entries(BUILD).map(([kind, c]) => {
      const cost = [c.wood ? `${c.wood} wood` : '', c.stone ? `${c.stone} stone` : '', c.fiber ? `${c.fiber} fiber` : ''].filter(Boolean).join(' + ');
      const mark = player.buildChoice === kind ? '▶ ' : '';
      return `${mark}[${c.key}] ${c.label} (${cost})`;
    });
    ctx.fillText(parts.join('   '), FIELD.width / 2, FIELD.height - 84);
  }

  // Context hint above the inventory.
  const hint = game.hint;
  if (hint) {
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 6;
    ctx.fillText(hint, FIELD.width / 2, FIELD.height - 122);
    ctx.shadowBlur = 0;
  }

  // Toasts: recent events, fading.
  game.toasts.forEach((toast, i) => {
    ctx.globalAlpha = clamp(toast.life / 0.6, 0, 1);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `600 14px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(toast.text, FIELD.width / 2, 150 + i * 22);
    ctx.globalAlpha = 1;
  });
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(8, 14, 6, 0.72)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = '#ffb347';
  ctx.font = `800 64px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBERWOOD', FIELD.width / 2, 190);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 24px ${FONT}`;
  ctx.fillText('Survive the Ashwood', FIELD.width / 2, 232);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  const lines = [
    'Gather wood, stone, fiber and berries — chop trees, crack rocks, pick bushes.',
    'Build a campfire before dark: warmth and light keep the cold and the wolves at bay.',
    'Wolves hunt at night. Swing your axe with Space or a click. Cook meat at the fire with C.',
    'Eat berries with Q, cooked meat with F. Shelter heals you. Survive as many days as you can.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 300 + i * 26));
  ctx.fillStyle = PALETTE.good;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText('WASD / arrows to move  ·  E or click to gather  ·  B to build  ·  Enter to begin', FIELD.width / 2, 470);
  if (game.best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.fillText(`Best run: ${game.best} day${game.best === 1 ? '' : 's'}`, FIELD.width / 2, 510);
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(8, 14, 6, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 44px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Paused', FIELD.width / 2, FIELD.height / 2 - 10);
  ctx.font = `600 17px ${FONT}`;
  ctx.fillText('Press P to keep surviving', FIELD.width / 2, FIELD.height / 2 + 30);
}

function drawGameOver(ctx, game) {
  ctx.fillStyle = 'rgba(10, 6, 6, 0.78)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.danger;
  ctx.font = `800 52px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('The Ashwood claims you', FIELD.width / 2, 210);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `600 20px ${FONT}`;
  const p = game.player;
  ctx.fillText(`You survived ${p.daysSurvived} day${p.daysSurvived === 1 ? '' : 's'}  ·  ${p.kills} ${p.kills === 1 ? 'wolf' : 'wolves'} driven off  ·  ${p.gathered} harvests  ·  ${p.built} things built`, FIELD.width / 2, 268);
  if (game.best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 16px ${FONT}`;
    ctx.fillText(`Best run: ${game.best} day${game.best === 1 ? '' : 's'}`, FIELD.width / 2, 306);
  }
  ctx.fillStyle = PALETTE.good;
  ctx.font = `700 20px ${FONT}`;
  ctx.fillText('Press R to try again', FIELD.width / 2, 380);
}

/** Draw one frame. `game` carries world, player, wolves, camera and UI state. */
export function draw(ctx, game, t) {
  const { world, player, wolves, camera } = game;
  const dark = darkness(world, game.daySpec);

  // Ground: two-tone grass with a dirt clearing at spawn and the pond.
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.save();
  ctx.translate(-camera.x, -camera.y);
  // Base fill in world space too: tiles only paint every other square, and
  // the translated tiles spill past the field's edges, so the world itself
  // must be solid underneath or the page shows through in a checkerboard.
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let gx = 0; gx < WORLD.width; gx += 120) {
    for (let gy = 0; gy < WORLD.height; gy += 120) {
      if (((gx / 120) + (gy / 120)) % 2 === 0) {
        ctx.fillStyle = PALETTE.grassB;
        ctx.fillRect(gx, gy, 120, 120);
      }
    }
  }
  ctx.fillStyle = PALETTE.dirt;
  ctx.beginPath();
  ctx.ellipse(WORLD.width / 2, WORLD.height / 2, 190, 130, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.waterDeep;
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx, world.pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.water;
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx - 16, world.pond.ry - 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(world.pond.x, world.pond.y, world.pond.rx - 60, world.pond.ry - 44, 0.3, 0, Math.PI * 2);
  ctx.stroke();

  // Border pines.
  for (const b of world.border) drawTree(ctx, { ...b, wobble: 0, size: 1.1 }, t);

  // Everything in the world, sorted so nearer things draw over farther ones.
  const drawables = [];
  for (const n of world.nodes) drawables.push({ y: n.y, draw: () => drawNode(ctx, n, t) });
  for (const b of world.buildings) drawables.push({ y: b.y, draw: () => drawBuilding(ctx, b, t) });
  for (const w of wolves) {
    if (!w.dead) drawables.push({ y: w.y, draw: () => drawWolf(ctx, w, t) });
  }
  drawables.push({ y: player.y, draw: () => drawPlayer(ctx, player, t) });
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();

  // Build ghost: where the chosen building would land.
  if (player.buildMode && game.state === 'playing') {
    const gx = game.input.mouse.worldX;
    const gy = game.input.mouse.worldY;
    const near = Math.sqrt((gx - player.x) ** 2 + (gy - player.y) ** 2) < 190;
    ctx.globalAlpha = 0.55;
    drawBuilding(ctx, { kind: player.buildMode, x: gx, y: gy, lit: true, hp: 100 }, t);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = near ? PALETTE.good : PALETTE.danger;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(gx, gy, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Target ring on the node being gathered.
  if (player.chopTarget && player.chopTarget.alive && game.state === 'playing') {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(player.chopTarget.x, player.chopTarget.y, 30, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Night falls: a dark overlay, cut by warm circles around every fire.
  if (dark > 0.02) {
    const overlay = nightCanvas;
    const octx = overlay.getContext('2d');
    octx.clearRect(0, 0, FIELD.width, FIELD.height);
    octx.globalCompositeOperation = 'source-over';
    octx.fillStyle = `rgba(6, 10, 26, ${dark * 0.92})`;
    octx.fillRect(0, 0, FIELD.width, FIELD.height);
    octx.globalCompositeOperation = 'destination-out';
    const lights = [];
    for (const b of world.buildings) {
      if (!b.lit) continue;
      lights.push({ x: b.x - camera.x, y: b.y - camera.y, r: b.kind === 'campfire' ? 260 : 150 });
    }
    lights.push({ x: player.x - camera.x, y: player.y - camera.y, r: 90 });
    for (const l of lights) {
      const g = octx.createRadialGradient(l.x, l.y, 10, l.x, l.y, l.r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      octx.fillStyle = g;
      octx.beginPath();
      octx.arc(l.x, l.y, l.r, 0, Math.PI * 2);
      octx.fill();
    }
    ctx.drawImage(overlay, 0, 0);
  }

  // Dusk tint over everything.
  if (world.phase === 'dusk') {
    ctx.fillStyle = 'rgba(224, 138, 76, 0.10)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  drawHud(ctx, game);
  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'paused') drawPaused(ctx);
  else if (game.state === 'over') drawGameOver(ctx, game);
}
