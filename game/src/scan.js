// HELIOGRAPH — scanner, charting and the Captain's log. A scan pulse reveals
// sites around the ship and pays Survey Data; flying close to a body charts it.
// Pure logic: no DOM, no canvas.

import { MISSION, SCANNERS, SCANNING } from './config.js';
import { bodyById, nearestBody, siteById, sitesAtBody } from './world.js';
import { fuelCapacity } from './ship.js';

export function createScannerState() {
  return { charges: SCANNING.maxCharges, rechargeLeft: 0, cooldownLeft: 0, pulses: [] };
}

export function scanCooldown(tier) {
  const scanner = SCANNERS[Math.max(0, Math.min(SCANNERS.length - 1, tier - 1))];
  return scanner.cooldown;
}

export function scannerRecharge(tier) {
  const scanner = SCANNERS[Math.max(0, Math.min(SCANNERS.length - 1, tier - 1))];
  return scanner.recharge;
}

export function scannerRadius(tier) {
  const scanner = SCANNERS[Math.max(0, Math.min(SCANNERS.length - 1, tier - 1))];
  return scanner.radius;
}

export function scannerRevealsHidden(tier) {
  const scanner = SCANNERS[Math.max(0, Math.min(SCANNERS.length - 1, tier - 1))];
  return scanner.revealHidden;
}

// Append a line to the Captain's log (newest last, capped) and to the archive
// (the full history, never truncated — the journal reads it back).
export function addLog(world, text, kind = 'info') {
  const entry = { t: Math.floor(world.time), text, kind };
  world.log.push(entry);
  if (world.log.length > MISSION.logLimit) world.log.splice(0, world.log.length - MISSION.logLimit);
  if (!world.archive) world.archive = [];
  world.archive.push(entry);
}

// Mark a body charted: pays data once, logs it, returns the data earned (0 if
// it was already charted or is the star).
export function chartBody(world, bodyId) {
  const body = bodyById(world, bodyId);
  if (!body || body.chartable === false || body.charted) return 0;
  body.charted = true;
  const data = MISSION.chartData;
  world.progress.data += data;
  addLog(world, `Charted ${body.name} — +${data} data`, 'chart');
  return data;
}

// Chart every body the ship is close enough to.
export function chartNearby(world, ship) {
  let earned = 0;
  for (const body of world.bodies) {
    if (body.chartable === false || body.charted) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d < body.radius + MISSION.chartRange) earned += chartBody(world, body.id);
  }
  return earned;
}

// Fire a scan pulse. Reveals sites within the scanner's radius; hidden sites
// need a scanner that reveals hidden ones, and relic sites need tier 3+.
// Returns { revealed: [site...], data } — data is paid for each newly found site.
export function fireScan(world, ship, tier) {
  const state = world.scanner;
  if (!state) return { revealed: [], data: 0, reason: 'no scanner' };
  if (state.cooldownLeft > 0) return { revealed: [], data: 0, reason: 'cooling down' };
  if (state.charges < SCANNING.chargeCost) return { revealed: [], data: 0, reason: 'no charges' };
  state.charges -= SCANNING.chargeCost;
  state.cooldownLeft = scanCooldown(tier);
  state.rechargeLeft = scannerRecharge(tier);
  const radius = scannerRadius(tier);
  const revealsHidden = scannerRevealsHidden(tier);
  state.pulses.push({ x: ship.x, y: ship.y, r: 8, max: radius, life: 0.9 });
  const revealed = [];
  let data = 0;
  for (const site of world.sites) {
    if (site.found) continue;
    const body = bodyById(world, site.bodyId);
    if (!body) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d > radius + body.radius) continue;
    const isRelicSite = world.relics.some((r) => r.siteId === site.id);
    if (site.hidden && !revealsHidden) continue;
    if (isRelicSite && tier < SCANNING.relicMinTier) continue;
    site.found = true;
    site.scanned = true;
    revealed.push(site);
    data += site.data;
  }
  if (revealed.length > 0) {
    world.progress.data += data;
    for (const site of revealed) {
      addLog(world, `Found: ${site.name} (${site.kind}) — +${site.data} data`, 'find');
      // Consequential findings: a fuel cache pays fuel, a survey lead marks a
      // distant site worth the detour — the find changes the next move.
      if (site.bonus === 'fuel') {
        const cap = fuelCapacity(world.progress.engineTier);
        ship.fuel = Math.min(cap, ship.fuel + 30);
        addLog(world, `Fuel cache at ${site.name}: +30 fuel`, 'find');
      }
      if (site.lead) {
        const target = siteById(world, site.lead);
        if (target && !target.found) {
          target.signaled = true;
          // Keep the provenance on the target: the nav readout shows WHY
          // the detour pays (source + data), not just a bare marker.
          target.leadFrom = site.name;
          const targetBody = bodyById(world, target.bodyId);
          addLog(world, `Survey lead: ${target.name} on ${targetBody ? targetBody.name : 'a far world'} — worth the detour (+${target.data} data)`, 'find');
        }
      }
    }
    // A revealed relic site hands over its relic.
    for (const site of revealed) {
      const relic = world.relics.find((r) => r.siteId === site.id);
      if (relic && !relic.found) {
        relic.found = true;
        world.progress.relics += 1;
        world.progress.data += relic.bonus;
        // The beacon opens beside the relic's own body: a warp gate to the
        // outer ring, not a hop to where the ship already is.
        const relicBody = bodyById(world, site.bodyId);
        world.beacons.push({
          id: relic.beaconId,
          name: relic.name,
          x: relicBody ? relicBody.x + relicBody.radius + 30 : ship.x,
          y: relicBody ? relicBody.y : ship.y,
        });
        addLog(world, `RELIC: ${relic.name} — warp beacon open, +${relic.bonus} data`, 'relic');
      }
    }
  } else {
    // A scan that finds nothing still teaches something: the nearest
    // unresolved signal (bearing + distance) or a clean empty read.
    let nearest = null;
    let nearestD = Infinity;
    for (const site of world.sites) {
      if (site.found) continue;
      const body = bodyById(world, site.bodyId);
      if (!body) continue;
      const d = Math.hypot(body.x - ship.x, body.y - ship.y) - radius;
      if (d < nearestD) {
        nearestD = d;
        nearest = { site, body, distance: Math.max(0, Math.round(d)) };
      }
    }
    if (nearest) {
      const tierNote = world.relics.some((r) => r.siteId === nearest.site.id) && tier < SCANNING.relicMinTier
        ? ' — needs scanner tier 3+'
        : '';
      addLog(world, `No find in range. Nearest unresolved signal: ${nearest.site.name} on ${nearest.body.name}, ~${nearest.distance}px${tierNote}`, 'scan');
    } else {
      addLog(world, 'Scan pulse — no signals left in this system', 'scan');
    }
  }
  return { revealed, data };
}

// Recharge one scan charge per tier interval; shrink pulses.
export function updateScanner(world, dt) {
  const state = world.scanner;
  if (!state) return;
  if (state.cooldownLeft > 0) state.cooldownLeft -= dt;
  if (state.charges < SCANNING.maxCharges) {
    state.rechargeLeft -= dt;
    if (state.rechargeLeft <= 0) {
      state.charges += 1;
      state.rechargeLeft = scannerRecharge(world.progress ? world.progress.scannerTier : 1);
    }
  }
  for (const pulse of state.pulses) {
    pulse.life -= dt;
    pulse.r += (pulse.max - pulse.r) * dt * 3;
  }
  state.pulses = state.pulses.filter((p) => p.life > 0);
}

export { sitesAtBody, siteById };
