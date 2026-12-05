// HELIOGRAPH — the SSV Astrolabe: thrust, drift, gravity, slingshots, fuel,
// docking, warp. Pure logic: no DOM, no canvas.

import { ENGINES, FIELD, GRAVITY, SHIP, STATION, WARP } from './config.js';
import { bodyById, isInStorm, nearestStation } from './world.js';

export function createShip() {
  return {
    x: SHIP.spawnX,
    y: SHIP.spawnY,
    vx: 0,
    vy: 0,
    heading: SHIP.heading,
    fuel: SHIP.fuelCapacity,
    hull: SHIP.hullCapacity,
    thrusting: false,
    braking: false,
    slingBoostLeft: 0, // seconds of slingshot boost still banked
    slingCooldownLeft: 0,
    slingArmed: true,
    docked: false,
    trail: [], // recent positions for the drift trail renderer
  };
}

function engineStats(tier) {
  return ENGINES[Math.max(0, Math.min(ENGINES.length - 1, tier - 1))];
}

// Effective fuel tank: the fitted engine's bonus extends the hull tank.
export function fuelCapacity(engineTier = 1) {
  return SHIP.fuelCapacity + (engineStats(engineTier).tank || 0);
}

// One thrust step: accelerate along `dir` (unit vector), burn fuel.
export function applyThrust(ship, dir, dt, engineTier = 1) {
  const stats = engineStats(engineTier);
  if (ship.fuel <= 0) return false;
  const accel = SHIP.thrustAccel * stats.thrust;
  ship.vx += dir.x * accel * dt;
  ship.vy += dir.y * accel * dt;
  ship.fuel = Math.max(0, ship.fuel - (SHIP.thrustBurn / stats.efficiency) * dt);
  ship.heading = Math.atan2(dir.y, dir.x);
  ship.thrusting = true;
  return true;
}

// Gravity from the star and from Vermilion Prime, capped so a close pass
// never slingshots the ship to infinity.
function gravityAccel(ship, world) {
  let ax = 0;
  let ay = 0;
  const pull = (cx, cy, strength) => {
    const dx = cx - ship.x;
    const dy = cy - ship.y;
    const d2 = dx * dx + dy * dy + GRAVITY.softening * GRAVITY.softening;
    const d = Math.sqrt(d2);
    const a = Math.min(GRAVITY.maxAccel, strength / d2);
    ax += (dx / d) * a;
    ay += (dy / d) * a;
  };
  pull(FIELD.centerX, FIELD.centerY, GRAVITY.starPull);
  const prime = bodyById(world, 'vermilion-prime');
  if (prime) pull(prime.x, prime.y, GRAVITY.primePull);
  return { x: ax, y: ay };
}

// Slingshot: a fast pass within slingRadius of Vermilion Prime banks a boost
// that fires along the current velocity for a few seconds. High-tier engines
// (Meridian Coil and up) ride the assist harder.
function checkSlingshot(ship, world, dt, engineTier = 1) {
  const prime = bodyById(world, 'vermilion-prime');
  if (!prime) return;
  const d = Math.hypot(prime.x - ship.x, prime.y - ship.y);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (ship.slingCooldownLeft > 0) ship.slingCooldownLeft -= dt;
  if (d > GRAVITY.slingRearm) ship.slingArmed = true;
  if (ship.slingArmed && ship.slingCooldownLeft <= 0 && d < GRAVITY.slingRadius && speed > GRAVITY.slingMinSpeed) {
    ship.slingBoostLeft = GRAVITY.slingSeconds;
    ship.slingCooldownLeft = GRAVITY.slingCooldown;
    ship.slingArmed = false;
    ship.slingshots = (ship.slingshots || 0) + 1;
  }
  if (ship.slingBoostLeft > 0) {
    ship.slingBoostLeft -= dt;
    const v = Math.hypot(ship.vx, ship.vy) || 1;
    const boost = GRAVITY.slingBoost * (engineStats(engineTier).sling || 1);
    ship.vx += (ship.vx / v) * boost * dt;
    ship.vy += (ship.vy / v) * boost * dt;
  }
}

export function tryRefuel(ship, world, dt, engineTier = 1) {
  const { station, distance } = nearestStation(world, ship.x, ship.y);
  const docked = station && distance < STATION.dockRadius + station.radius;
  ship.docked = Boolean(docked);
  if (!docked) return false;
  ship.fuel = Math.min(fuelCapacity(engineTier), ship.fuel + STATION.refuelRate * dt);
  ship.hull = Math.min(SHIP.hullCapacity, ship.hull + STATION.repairRate * dt);
  return true;
}

// Full ship step: thrust, gravity, slingshot, drag, integrate, bounce, storm.
export function stepShip(ship, world, input, dt) {
  ship.thrusting = false;
  ship.braking = Boolean(input.brake);
  const dir = input.thrust || { x: 0, y: 0 };
  const mag = Math.hypot(dir.x, dir.y);
  if (mag > 0.01) {
    applyThrust(ship, { x: dir.x / mag, y: dir.y / mag }, dt, input.engineTier || 1);
  }
  const g = gravityAccel(ship, world);
  ship.vx += g.x * dt;
  ship.vy += g.y * dt;
  checkSlingshot(ship, world, dt, input.engineTier || 1);

  const drag = ship.braking ? SHIP.brakeDrag : SHIP.drag;
  const keep = Math.exp(-drag * dt);
  ship.vx *= keep;
  ship.vy *= keep;

  // Cap speed so the ship never outruns the camera's readable frame.
  const speed = Math.hypot(ship.vx, ship.vy);
  const cap = SHIP.maxSpeed * (input.engineTier ? engineStats(input.engineTier).thrust : 1);
  if (speed > cap) {
    ship.vx = (ship.vx / speed) * cap;
    ship.vy = (ship.vy / speed) * cap;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  if (ship.x < 8) { ship.x = 8; ship.vx = Math.abs(ship.vx) * SHIP.bounce; }
  if (ship.x > FIELD.width - 8) { ship.x = FIELD.width - 8; ship.vx = -Math.abs(ship.vx) * SHIP.bounce; }
  if (ship.y < 8) { ship.y = 8; ship.vy = Math.abs(ship.vy) * SHIP.bounce; }
  if (ship.y > FIELD.height - 8) { ship.y = FIELD.height - 8; ship.vy = -Math.abs(ship.vy) * SHIP.bounce; }

  // Storm damage — unless docked at a station, which shelters the ship.
  if (isInStorm(world, ship.x) && !ship.docked) {
    ship.hull = Math.max(0, ship.hull - 8 * dt);
    world.stormSeconds += dt;
  }

  ship.trail.push({ x: ship.x, y: ship.y });
  if (ship.trail.length > 26) ship.trail.shift();
  return ship;
}

// Warp to an unlocked beacon: costs fuel, drops the ship just clear of it.
export function tryWarp(ship, world, beaconId) {
  const beacon = world.beacons.find((b) => b.id === beaconId);
  if (!beacon) return { ok: false, reason: 'no beacon' };
  if (ship.fuel < WARP.fuelCost) return { ok: false, reason: 'low fuel' };
  ship.fuel -= WARP.fuelCost;
  ship.x = beacon.x + WARP.exitClearance;
  ship.y = beacon.y + WARP.exitClearance;
  ship.vx = 0;
  ship.vy = 0;
  ship.trail.length = 0;
  return { ok: true, beacon };
}
