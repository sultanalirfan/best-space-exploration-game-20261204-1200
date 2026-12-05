// HELIOGRAPH — the Vermilion Reach as a living model: bodies on their orbits,
// sites with found/scanned state, the advancing storm front, the mission clock.
// Pure logic: no DOM, no canvas, deterministic for a given seed.

import { BODIES, FIELD, MISSION, RELICS, SITES, STORM, TAU } from './config.js';
import { makeRng, rngRange } from './random.js';

// Where a body is right now: star fixed at the centre, planets on rings around
// it, moons on rings around their parent planet. `live` is the world's live
// body list (phases live there, not on the static config).
export function bodyPosition(body, t, live = BODIES) {
  if (body.kind === 'star') return { x: FIELD.centerX, y: FIELD.centerY };
  const angle = (body.phase ?? 0) + body.orbitSpeed * t;
  if (body.parent) {
    const parent = live.find((b) => b.id === body.parent);
    const p = bodyPosition(parent, t, live);
    return {
      x: p.x + Math.cos(angle) * body.orbit,
      y: p.y + Math.sin(angle) * body.orbit,
    };
  }
  return {
    x: FIELD.centerX + Math.cos(angle) * body.orbit,
    y: FIELD.centerY + Math.sin(angle) * body.orbit,
  };
}

export function buildWorld(seed = MISSION.defaultSeed) {
  const rng = makeRng(seed);
  const bodies = BODIES.map((def) => ({
    ...def,
    phase: rngRange(rng, 0, TAU),
    x: FIELD.centerX,
    y: FIELD.centerY,
    charted: false,
  }));
  const sites = SITES.map((def) => ({ ...def, found: false, scanned: false }));
  const relics = RELICS.map((def) => ({ ...def, found: false }));
  const stars = [];
  for (let i = 0; i < 190; i++) {
    stars.push({
      x: rng() * FIELD.width,
      y: rng() * FIELD.height,
      r: rng() < 0.85 ? 1 : 2,
      twinkle: rngRange(rng, 0.4, 1.6),
      layer: rng() < 0.6 ? 0 : 1,
    });
  }
  const world = {
    seed,
    time: 0,
    bodies,
    sites,
    relics,
    stars,
    log: [],
    archive: [],
    stormX: -80, // front starts off the left edge; it arrives at STORM.arrivalTime
    stormActive: false,
    stormSeconds: 0,
    beacons: [], // {id, name, x, y} unlocked by relics
    ship: null,
    progress: null,
  };
  for (const body of bodies) {
    const p = bodyPosition(body, 0, bodies);
    body.x = p.x;
    body.y = p.y;
  }
  return world;
}

// Advance orbits, the clock and the storm front one step.
export function updateWorld(world, dt) {
  world.time += dt;
  for (const body of world.bodies) {
    const p = bodyPosition(body, world.time, world.bodies);
    body.x = p.x;
    body.y = p.y;
  }
  if (!world.stormActive && world.time >= STORM.arrivalTime) {
    world.stormActive = true;
    world.stormX = -80;
  }
  if (world.stormActive) {
    world.stormX += STORM.speed * dt;
    if (world.stormX > FIELD.width + 120) world.stormX = FIELD.width + 120;
  }
}

// Closest body to a point (optionally only chartable ones).
export function nearestBody(world, x, y, chartableOnly = false) {
  let best = null;
  let bestD = Infinity;
  for (const body of world.bodies) {
    if (chartableOnly && body.chartable === false) continue;
    const d = Math.hypot(body.x - x, body.y - y);
    if (d < bestD) {
      bestD = d;
      best = body;
    }
  }
  return { body: best, distance: bestD };
}

export function nearestStation(world, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const body of world.bodies) {
    if (!body.fuelDepot) continue;
    const d = Math.hypot(body.x - x, body.y - y);
    if (d < bestD) {
      bestD = d;
      best = body;
    }
  }
  return { station: best, distance: bestD };
}

export function sitesAtBody(world, bodyId) {
  return world.sites.filter((s) => s.bodyId === bodyId);
}

export function bodyById(world, bodyId) {
  return world.bodies.find((b) => b.id === bodyId) || null;
}

export function siteById(world, siteId) {
  return world.sites.find((s) => s.id === siteId) || null;
}

// Distance from a point to the storm front; negative means inside the storm.
export function stormDistance(world, x) {
  if (!world.stormActive) return Infinity;
  return x - world.stormX;
}

export function isInStorm(world, x) {
  return world.stormActive && x < world.stormX;
}

// Seconds until the front arrives (0 once it is here).
export function stormEta(world) {
  if (world.stormActive) return 0;
  return Math.max(0, STORM.arrivalTime - world.time);
}
