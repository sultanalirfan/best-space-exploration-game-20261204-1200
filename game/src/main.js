// HELIOGRAPH — the game loop: states, fixed timestep, shot modes, autopilot,
// outfitter, endings. Wires world + ship + scan + progress + render + input.

import { FIELD, MISSION, STEP } from './config.js';
import { buildWorld, updateWorld } from './world.js';
import { createShip, fuelCapacity, stepShip, tryRefuel, tryWarp } from './ship.js';
import { addLog, chartNearby, createScannerState, fireScan, updateScanner } from './scan.js';
import { buyEngine, buyScanner, createProgress, grandChartComplete, MEDALS, rankFor, updateMedals } from './progress.js';
import { drawChart, drawHUD, drawJournal, drawReport, drawScene, drawTitle } from './render.js';
import { createInput, pollInput } from './input.js';
import { createAudio, setMuted, setThrustHum, sfx } from './audio.js';
import { autopilotThrust } from './autopilot.js';
import { seedDemo } from './capture.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const SHOT = params.get('shot') || '';
const SEED = Number(params.get('seed') || MISSION.defaultSeed);

const input = createInput(canvas);
const audio = createAudio();

function newGame(seed) {
  const world = buildWorld(seed);
  const ship = createShip();
  world.ship = ship;
  world.progress = createProgress();
  world.scanner = createScannerState();
  addLog(world, 'SSV Astrolabe launched — chart the Vermilion Reach.', 'info');
  addLog(world, 'Fuel burns on thrust. Vermilion Prime slingshots are free.', 'info');
  return { world, ship };
}

const game = newGame(SEED);
const state = {
  ...game,
  mode: 'title', // title | play | pause | report | chart
  banner: '',
  bannerLeft: 0,
  outfitterOpen: false,
  journalOpen: false,
  grandChartDone: false,
  muted: false,
  endReason: '',
  rank: 'C',
  medals: [],
  navTarget: null,
  titleIdle: 0,
  prevKeys: new Set(),
};

function showBanner(text, seconds = 3) {
  state.banner = text;
  state.bannerLeft = seconds;
}

// ---- Shot modes: what the screenshots show -------------------------------
// ?shot=start  title screen. ?shot=play  dense mid-game + autopilot.
// ?shot=chart  full-system chart. ?shot=relic  the relic moment.
// ?shot=end    expedition report with strong numbers.
// ?shot=complete  report of a genuinely completed expedition (24/24, 6/6).
// Screenshot state is prepared in capture.js (seedDemo), never in the loop.
if (SHOT === 'play' || SHOT === 'chart' || SHOT === 'relic' || SHOT === 'end' || SHOT === 'complete') seedDemo(state, SHOT);

// ---- Per-frame update -------------------------------------------------------

function keyPressed(code) {
  return input.keys.has(code) && !state.prevKeys.has(code);
}

function update(dt) {
  const { world, ship } = state;
  const frame = pollInput(input);

  if (frame.mute) {
    state.muted = !state.muted;
    setMuted(audio, state.muted);
  }
  if (state.bannerLeft > 0) state.bannerLeft -= dt;

  if (state.mode === 'title') {
    state.titleIdle += dt;
    updateWorld(world, dt);
    if (frame.confirm || state.titleIdle > 8) {
      state.mode = 'play';
      sfx.click(audio);
    }
    state.prevKeys = new Set(input.keys);
    return;
  }

  if (state.mode === 'report') {
    updateWorld(world, dt);
    if (frame.restart) {
      const fresh = newGame(SEED);
      state.world = fresh.world;
      state.ship = fresh.ship;
      state.mode = 'title';
      state.titleIdle = 0;
      state.outfitterOpen = false;
    }
    state.prevKeys = new Set(input.keys);
    return;
  }

  if (state.mode === 'chart') {
    updateWorld(world, dt);
    if (frame.confirm) state.mode = 'play';
    state.prevKeys = new Set(input.keys);
    return;
  }

  if (state.mode === 'pause') {
    if (frame.pause || frame.confirm) state.mode = 'play';
    state.prevKeys = new Set(input.keys);
    return;
  }

  // mode === 'play'
  if (frame.pause) { state.mode = 'pause'; state.prevKeys = new Set(input.keys); return; }
  if (frame.outfitter) {
    state.outfitterOpen = !state.outfitterOpen;
    sfx.click(audio);
  }
  if (frame.journal) {
    state.journalOpen = !state.journalOpen;
    sfx.click(audio);
  }

  // Outfitter purchases: E = next engine, R = next scanner.
  if (state.outfitterOpen) {
    if (keyPressed('KeyE')) {
      const r = buyEngine(world.progress, world.progress.engineTier + 1);
      if (r.ok) { sfx.buy(audio); addLog(world, `Outfitter: ${r.name} installed`, 'info'); }
    }
    if (keyPressed('KeyR')) {
      const r = buyScanner(world.progress, world.progress.scannerTier + 1);
      if (r.ok) { sfx.buy(audio); addLog(world, `Outfitter: ${r.name} installed`, 'info'); }
    }
  }

  // Warp keys 1-6.
  if (frame.warp >= 0 && world.beacons[frame.warp]) {
    const r = tryWarp(ship, world, world.beacons[frame.warp].id);
    if (r.ok) {
      sfx.warp(audio);
      addLog(world, `Warped to ${r.beacon.name}`, 'info');
      showBanner(`WARP — ${r.beacon.name.toUpperCase()}`, 2);
    }
  }

  // Steering: keys win; else nav-target click; else autopilot (demo only).
  let thrust = frame.thrust;
  const mag = Math.hypot(thrust.x, thrust.y);
  if (mag < 0.01 && frame.navTarget) state.navTarget = frame.navTarget;
  if (mag < 0.01 && state.navTarget) {
    const dx = state.navTarget.x - ship.x;
    const dy = state.navTarget.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 20) state.navTarget = null;
    else thrust = { x: dx / d, y: dy / d };
  }
  if (mag < 0.01 && !state.navTarget && state.autopilot) thrust = autopilotThrust(world, ship);

  const wasThrusting = Math.hypot(thrust.x, thrust.y) > 0.01;
  stepShip(ship, world, { thrust, brake: frame.brake, engineTier: world.progress.engineTier }, dt);
  setThrustHum(audio, wasThrusting);
  // Solar trickle: coasting recharges a little fuel, so the ship can never
  // strand itself completely out of reach of a station.
  const tank = fuelCapacity(world.progress.engineTier);
  if (!wasThrusting && ship.fuel < tank) ship.fuel = Math.min(tank, ship.fuel + 0.8 * dt);
  tryRefuel(ship, world, dt, world.progress.engineTier);

  const before = world.progress.data;
  const earned = chartNearby(world, ship);
  if (earned > 0) sfx.chart(audio);
  if (frame.scan || (state.autopilot && world.scanner.cooldownLeft <= 0 && world.scanner.charges > 0)) {
    const result = fireScan(world, ship, world.progress.scannerTier);
    if (result.revealed.length > 0) {
      sfx.find(audio);
      if (world.relics.some((r) => r.found && result.revealed.some((s) => s.id === r.siteId))) {
        sfx.relic(audio);
        const relic = world.relics.find((r) => r.found && result.revealed.some((s) => s.id === r.siteId));
        // The sixth relic is a milestone, not the mission: the Grand Chart
        // needs 24 charted worlds too (checked centrally, below).
        if (world.progress.relics >= 6) {
          const left = 24 - world.progress.bodiesCharted;
          showBanner(left > 0 ? `FINAL RELIC RECOVERED — ${left} WORLDS REMAIN` : 'FINAL RELIC RECOVERED', 4);
        } else {
          showBanner(`RELIC RECOVERED — ${relic.name.toUpperCase()}`, 3.5);
        }
      }
    } else if (frame.scan) {
      sfx.scan(audio);
    }
  }
  if (world.progress.data !== before) {
    // Data changed somewhere above; medals may be new.
  }
  const freshMedals = updateMedals(world.progress, world);
  for (const medal of freshMedals) {
    addLog(world, `Medal: ${medal.name} — ${medal.text}`, 'info');
    showBanner(`MEDAL — ${medal.name.toUpperCase()}`, 2.5);
  }

  updateWorld(world, dt);
  updateScanner(world, dt);

  // Endings. The Grand Chart is one shared predicate (progress.js): six
  // relics AND 24 charted worlds, whichever order they finish in, fired once.
  if (!state.grandChartDone && grandChartComplete(world.progress, world)) {
    state.grandChartDone = true;
    endExpedition('GRAND CHART COMPLETE — every world charted, every relic home.');
  } else if (ship.hull <= 0) {
    endExpedition('Hull breached in the storm — the Astrolabe drifts home on reserve power.');
  }

  state.prevKeys = new Set(input.keys);
}

function endExpedition(reason) {
  const { world } = state;
  state.endReason = reason;
  state.rank = rankFor(world.progress.data);
  state.medals = MEDALS.filter((m) => world.progress.medals.includes(m.id));
  state.mode = 'report';
  state.outfitterOpen = false;
  setThrustHum(audio, false);
  if (world.progress.relics >= 6) sfx.relic(audio);
  else sfx.alarm(audio);
}

// ---- Render ---------------------------------------------------------------

function render() {
  const { world } = state;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, FIELD.width, FIELD.height);
  if (state.mode === 'title') {
    drawTitle(ctx, state);
  } else if (state.mode === 'chart') {
    drawChart(ctx, state);
  } else if (state.mode === 'report') {
    drawReport(ctx, state);
  } else {
    drawScene(ctx, state);
    drawHUD(ctx, state);
    if (state.journalOpen) drawJournal(ctx, state);
    if (state.mode === 'pause') {
      ctx.fillStyle = 'rgba(4,6,20,0.6)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.font = '800 40px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.amber;
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', 640, 360);
      ctx.font = '600 15px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText('Press P to resume', 640, 392);
    }
  }
  // Screen-reader status, updated a few times a second.
  if (Math.floor(world.time * 4) !== Math.floor((world.time - STEP) * 4)) {
    const p = world.progress;
    statusLine.textContent =
      `HELIOGRAPH: ${p.data} Survey Data, ${p.bodiesCharted} of 24 bodies charted, ` +
      `${p.sitesFound} of 48 sites found, ${p.relics} of 6 relics, fuel ${Math.round(state.ship.fuel)}, hull ${Math.round(state.ship.hull)} percent.`;
  }
}

// ---- Fixed-timestep loop ----------------------------------------------------

let last = performance.now();
let acc = 0;
function frame(now) {
  const elapsed = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += elapsed;
  while (acc >= STEP) {
    update(STEP);
    acc -= STEP;
  }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Playtest probe (used by the local self-test, never by the game itself).
window.__heliographProbe = () => {
  const { world, ship } = state;
  const p = world.progress;
  return {
    mode: state.mode,
    data: p.data,
    bodiesCharted: p.bodiesCharted,
    sitesFound: p.sitesFound,
    relics: p.relics,
    fuel: Math.round(ship.fuel * 10) / 10,
    hull: Math.round(ship.hull),
    time: Math.round(world.time * 10) / 10,
    logLines: world.log.length,
    shipX: Math.round(ship.x),
    shipY: Math.round(ship.y),
    errors: [],
  };
};
