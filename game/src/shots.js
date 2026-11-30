// Screenshot scenes (?shot=...&seed=...): each one stages the real game —
// the same world, rules and renderer a player gets — at a chosen moment,
// then lets the driver take the picture. Nothing here is drawn for the
// camera; the shots are renders of the game's own code.

import { addBuilding } from './world.js';
import { spawnWolves } from './entities.js';

/** Move the player next to something worth showing, and hand them supplies. */
function equip(game, wood, stone, fiber, berries, meat, cooked) {
  const inv = game.player.inventory;
  inv.wood = wood;
  inv.stone = stone;
  inv.fiber = fiber;
  inv.berries = berries;
  inv.meat = meat;
  inv.cooked = cooked;
}

/** Put the player in the clearing, with the camera already settled on them. */
function settle(game) {
  game.player.x = 1200;
  game.player.y = 900;
  game.camera.x = game.player.x - 640;
  game.camera.y = game.player.y - 360;
}

export function stageShot(game, shot) {
  const { world, player } = game;
  game.state = 'playing';
  settle(game);

  if (shot === 'title') {
    game.state = 'title';
    game.player.x = 1200;
    game.player.y = 900;
    game.camera.x = 560;
    game.camera.y = 540;
    return;
  }

  if (shot === 'day') {
    // Mid-morning on day 1: a campfire already burns, the player chops a pine.
    world.dayTime = 20;
    world.phase = 'day';
    equip(game, 8, 6, 4, 6, 0, 0);
    addBuilding(world, 'campfire', player.x + 90, player.y - 40);
    addBuilding(world, 'wall', player.x - 130, player.y + 60);
    player.built = 2;
    player.gathered = 5;
    player.chopTarget = world.nodes.find((n) => n.alive && n.kind === 'tree' && Math.abs(n.x - player.x) < 400) || null;
    if (player.chopTarget) {
      player.x = player.chopTarget.x - 60;
      player.y = player.chopTarget.y + 10;
      player.chopTarget.hits = 2;
    }
    return;
  }

  if (shot === 'night') {
    // Deep night: wolves close in on a campfire-lit camp with walls and a torch.
    world.dayTime = 108;
    world.phase = 'night';
    equip(game, 4, 2, 3, 3, 2, 1);
    addBuilding(world, 'campfire', player.x + 70, player.y - 30);
    addBuilding(world, 'torch', player.x - 90, player.y - 70);
    addBuilding(world, 'wall', player.x - 140, player.y + 80);
    addBuilding(world, 'shelter', player.x + 150, player.y + 90);
    player.built = 4;
    player.health = 82;
    player.hunger = 64;
    player.warmth = 71;
    player.swing = 0.4;
    player.axeTimer = 0.2;
    const wolves = [];
    const spots = [
      [player.x - 190, player.y - 110],
      [player.x + 210, player.y - 60],
      [player.x - 60, player.y - 210],
    ];
    for (const [x, y] of spots) {
      const w = { x, y, vx: 0, vy: 0, face: x < player.x ? 1 : -1, health: 100, biteTimer: 0, howl: 0, dead: false, flash: 0 };
      wolves.push(w);
    }
    wolves[0].health = 32;
    game.wolves = wolves;
    return;
  }

  if (shot === 'build') {
    // Build mode open: the ghost campfire follows the mouse, supplies ready.
    world.dayTime = 55;
    world.phase = 'day';
    equip(game, 14, 9, 6, 5, 0, 2);
    addBuilding(world, 'campfire', player.x + 100, player.y + 40);
    addBuilding(world, 'wall', player.x - 120, player.y - 50);
    addBuilding(world, 'wall', player.x - 120, player.y + 4);
    player.built = 3;
    player.gathered = 9;
    player.buildMode = 'campfire';
    player.buildChoice = 'campfire';
    game.input.mouse.x = 640;
    game.input.mouse.y = 330;
    return;
  }
}
