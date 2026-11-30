// Emberwood — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it
// to the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The world the camera roams: bigger than the screen, edged by dark pines. */
export const WORLD = { width: 2400, height: 1800, margin: 48 };

/** One full day: daylight, then dusk, then a night of wolves. */
export const DAY = { dayLength: 75, duskLength: 12, nightLength: 48 };

export const PLAYER = {
  radius: 16,
  speed: 215,
  maxHealth: 100,
  maxHunger: 100,
  maxWarmth: 100,
  hungerPerSecond: 0.55,
  warmthDrainNight: 2.2,
  warmthDrainDay: 0.25,
  starvePerSecond: 2.0,
  freezePerSecond: 1.5,
  healNearFire: 2.5,
  axeDamage: 34,
  axeRange: 62,
  axeCooldown: 0.38,
  chopTime: 0.55,
  gatherRange: 74,
};

export const WOLF = {
  radius: 15,
  speed: 165,
  nightSpeed: 195,
  maxHealth: 100,
  biteDamage: 12,
  biteCooldown: 0.9,
  biteRange: 34,
  senseRange: 520,
  spawnPerNight: 3,
  maxAlive: 6,
};

export const GATHER = {
  treeHits: 3,
  treeWood: 3,
  rockHits: 3,
  rockStone: 3,
  bushBerries: 4,
  grassFiber: 2,
  respawnSeconds: 45,
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
  wall: { wood: 4, label: 'Wooden Wall', key: '2' },
  torch: { wood: 2, fiber: 1, label: 'Torch', key: '3' },
  shelter: { wood: 10, fiber: 4, label: 'Shelter', key: '4' },
};

export const FOOD = { berryHeal: 6, berryHunger: 18, meatHunger: 45, meatHeal: 12 };

export const COST = { wallBlock: 0.6 };

export const PALETTE = {
  daySky: '#9fc98a',
  duskSky: '#e08a4c',
  nightSky: '#0d1526',
  grassA: '#5d8a46',
  grassB: '#527e3e',
  grassDry: '#7d9a4e',
  dirt: '#8a6b46',
  water: '#3f7d9e',
  waterDeep: '#2e5f7d',
  pine: '#2c5230',
  pineDark: '#1e3a22',
  trunk: '#6b4a2f',
  rock: '#8d8d94',
  rockDark: '#6e6e75',
  berry: '#c94f6d',
  fiber: '#b9c25e',
  player: '#e8b34b',
  playerDark: '#a8762a',
  wolf: '#5a5f6b',
  wolfEye: '#ff5a3c',
  fire: '#ff9a2e',
  fireCore: '#ffd94d',
  wall: '#8a6238',
  shelter: '#7a5230',
  torch: '#ffb347',
  panel: 'rgba(12, 18, 10, 0.78)',
  panelEdge: '#3a4a2e',
  text: '#f2f0e4',
  muted: '#b9bfa4',
  danger: '#ff6b57',
  good: '#8fd97a',
  barBack: 'rgba(0,0,0,0.55)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'emberwood.best';
