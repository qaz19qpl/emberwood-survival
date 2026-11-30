// Keyboard and mouse state, in logical playfield coordinates.
// The game reads this, never the raw events: one place owns the listeners.

export function makeInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, worldX: 0, worldY: 0 };

  const keyName = (event) => {
    const k = event.key;
    if (k === ' ') return 'Space';
    return k.length === 1 ? k.toLowerCase() : k;
  };

  window.addEventListener('keydown', (event) => {
    const k = keyName(event);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(event.key)) {
      event.preventDefault();
    }
    if (!keys.has(k)) pressed.add(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (event) => keys.delete(keyName(event)));
  window.addEventListener('blur', () => keys.clear());

  const toLogical = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const ox = (rect.width - 1280 * scale) / 2;
    const oy = (rect.height - 720 * scale) / 2;
    return { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  };

  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    const p = toLogical(event.clientX, event.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.down = true;
    mouse.clicked = true;
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    keys,
    mouse,
    /** True while the key is held. */
    down(name) { return keys.has(name); },
    /** True only on the frame the key went down; consumed by endFrame. */
    hit(name) { return pressed.has(name); },
    /** True while any of these movement keys is held. */
    move() {
      return {
        x: (this.down('d') || this.down('ArrowRight') ? 1 : 0) - (this.down('a') || this.down('ArrowLeft') ? 1 : 0),
        y: (this.down('s') || this.down('ArrowDown') ? 1 : 0) - (this.down('w') || this.down('ArrowUp') ? 1 : 0),
      };
    },
    endFrame() { pressed.clear(); mouse.clicked = false; },
  };
}
