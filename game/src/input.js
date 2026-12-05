// HELIOGRAPH — keyboard + mouse input. Poll once per frame; edge-triggered
// actions (scan, pause, warp, outfitter) are consumed on read.

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    thrust: { x: 0, y: 0 },
    brake: false,
    scanQueued: false,
    pauseQueued: false,
    outfitterQueued: false,
    journalQueued: false,
    muteQueued: false,
    confirmQueued: false,
    restartQueued: false,
    warpQueued: -1,
    navTarget: null, // {x, y} in logical field coordinates, or null
    mouse: { x: 0, y: 0, down: false },
  };

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    input.keys.add(event.code);
    if (event.code === 'Space') { input.scanQueued = true; event.preventDefault(); }
    if (event.code === 'KeyP') input.pauseQueued = true;
    if (event.code === 'KeyU') input.outfitterQueued = true;
    if (event.code === 'KeyJ') input.journalQueued = true;
    if (event.code === 'KeyM') input.muteQueued = true;
    if (event.code === 'Enter') { input.confirmQueued = true; input.restartQueued = true; }
    if (event.code === 'Digit1') input.warpQueued = 0;
    if (event.code === 'Digit2') input.warpQueued = 1;
    if (event.code === 'Digit3') input.warpQueued = 2;
    if (event.code === 'Digit4') input.warpQueued = 3;
    if (event.code === 'Digit5') input.warpQueued = 4;
    if (event.code === 'Digit6') input.warpQueued = 5;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) {
      event.preventDefault();
    }
  });
  window.addEventListener('keyup', (event) => input.keys.delete(event.code));
  window.addEventListener('blur', () => input.keys.clear());

  // Mouse: click sets a navigation target; the autopilot-free player steers
  // toward it with a gentle thrust. Clicking the scan strip fires a scan.
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * 1280;
    const y = ((event.clientY - rect.top) / rect.height) * 720;
    input.mouse = { x, y, down: true };
    if (y > 668 && x > 980) { input.scanQueued = true; return; } // scan strip
    input.navTarget = { x, y };
  });
  canvas.addEventListener('pointerup', () => { input.mouse.down = false; });
  return input;
}

// Read the current frame's input and clear the one-shot queues.
export function pollInput(input) {
  let tx = 0;
  let ty = 0;
  if (input.keys.has('KeyW') || input.keys.has('ArrowUp')) ty -= 1;
  if (input.keys.has('KeyS') || input.keys.has('ArrowDown')) ty += 1;
  if (input.keys.has('KeyA') || input.keys.has('ArrowLeft')) tx -= 1;
  if (input.keys.has('KeyD') || input.keys.has('ArrowRight')) tx += 1;
  const out = {
    thrust: { x: tx, y: ty },
    brake: input.keys.has('KeyS') && input.keys.has('ShiftLeft'),
    scan: input.scanQueued,
    pause: input.pauseQueued,
    outfitter: input.outfitterQueued,
    journal: input.journalQueued,
    mute: input.muteQueued,
    confirm: input.confirmQueued,
    restart: input.restartQueued,
    warp: input.warpQueued,
    navTarget: input.navTarget,
  };
  input.scanQueued = false;
  input.pauseQueued = false;
  input.outfitterQueued = false;
  input.journalQueued = false;
  input.muteQueued = false;
  input.confirmQueued = false;
  input.restartQueued = false;
  input.warpQueued = -1;
  return out;
}
