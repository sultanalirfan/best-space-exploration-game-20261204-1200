// HELIOGRAPH — screenshot-state preparation (?shot= modes). Kept separate
// from the game loop so ordinary play never runs seeded state: each shot is a
// coherent expedition with matching clock, log timestamps and progress.

import { MISSION } from './config.js';
import { addLog } from './scan.js';
import { MEDALS, rankFor, updateMedals } from './progress.js';

// Seed one expedition state per shot kind and return the mode to enter.
export function seedDemo(state, kind) {
  const { world, ship } = state;
  const chartable = world.bodies.filter((b) => b.chartable !== false);
  if (kind === 'play' || kind === 'chart' || kind === 'relic') {
    const bodiesToChart = kind === 'play' ? 9 : kind === 'chart' ? 12 : 6;
    const sitesToFind = kind === 'play' ? 14 : kind === 'chart' ? 20 : 8;
    const relicsToFind = kind === 'play' ? 2 : kind === 'chart' ? 3 : 1;
    chartable.slice(0, bodiesToChart).forEach((b) => { b.charted = true; });
    world.sites.slice(0, sitesToFind).forEach((s) => { s.found = true; s.scanned = true; });
    world.relics.slice(0, relicsToFind).forEach((r) => {
      r.found = true;
      const body = world.bodies.find((b) => b.id === world.sites.find((s) => s.id === r.siteId).bodyId);
      world.beacons.push({ id: r.beaconId, name: r.name, x: body.x + body.radius + 30, y: body.y });
    });
    world.progress.data =
      bodiesToChart * MISSION.chartData +
      world.sites.slice(0, sitesToFind).reduce((sum, s) => sum + s.data, 0) +
      relicsToFind * MISSION.relicBonus;
    updateMedals(world.progress, world);
    // The log is written against a clock that matches the progress: an
    // expedition a couple of minutes in, not 4 seconds in with 3,000 data.
    // All three seeds end before the storm onset (T+180), so the cover shows
    // the deadline pressing ("STORM IN 0:33") instead of a front already here.
    const stamps = kind === 'play'
      ? [6, 22, 38, 55, 72, 88, 105, 120, 132, 142]
      : kind === 'chart' ? [10, 35, 60, 85, 110, 130, 145, 155, 163, 168] : [5, 20, 38, 60, 85, 110, 130, 145, 155, 162];
    const lines = [
      ['Charted Vermilion Prime — +75 data', 'chart'],
      ['Found: Resonant Glass Choir (spire) — +180 data', 'find'],
      ['Found: Amberstorm Eye (vent) — +120 data', 'find'],
      ['Charted Halcyon Scar — +75 data', 'chart'],
      ['Found: Copper Saint Wreck (wreck) — +100 data', 'find'],
      ['Found: Zero-Line Grotto (ice cave) — +160 data', 'find'],
      ['RELIC: Choir of Glass — warp beacon open, +250 data', 'relic'],
      ['Scan pulse — nothing new in range', 'scan'],
      ['Charted Cinnabar Wake — +75 data', 'chart'],
      ['Found: Redwake Gardens (garden) — +70 data', 'find'],
    ];
    world.log.length = 0;
    lines.forEach(([line, kindOf], i) => {
      world.time = stamps[i];
      addLog(world, line, kindOf);
    });
    world.time = stamps[stamps.length - 1] + 5;
    const prime = world.bodies.find((b) => b.id === 'vermilion-prime');
    ship.x = prime.x + 90;
    ship.y = prime.y - 60;
    ship.vx = 60;
    ship.vy = 40;
    ship.fuel = 62;
    ship.hull = 88;
    if (kind === 'relic') {
      state.banner = 'RELIC RECOVERED — CHOIR OF GLASS';
      state.bannerLeft = 10;
      state.mode = 'play';
      state.autopilot = false;
    } else if (kind === 'chart') {
      state.mode = 'chart';
    } else {
      state.mode = 'play';
      state.autopilot = true;
    }
    return state.mode;
  }
  if (kind === 'end') {
    const p = world.progress;
    p.data = 5240;
    p.engineTier = 6;
    p.scannerTier = 4;
    world.bodies.filter((b) => b.chartable !== false).slice(0, 21).forEach((b) => { b.charted = true; });
    world.sites.slice(0, 38).forEach((s) => { s.found = true; s.scanned = true; });
    world.relics.slice(0, 5).forEach((r) => { r.found = true; });
    world.time = 388;
    world.stormActive = true;
    world.stormX = 700;
    world.stormSeconds = 26;
    updateMedals(p, world);
    state.rank = rankFor(p.data);
    state.medals = MEDALS.filter((m) => p.medals.includes(m.id));
    state.endReason = 'Grand Chart nearly complete — 5 of 6 relics, storm weathered.';
    state.mode = 'report';
    return 'report';
  }
  if (kind === 'complete') {
    // A genuinely completed expedition: every world charted, every relic
    // home. game/tests/grand-chart.mjs proves this state is reachable
    // through ordinary play (relics-first T+41.5s, worlds-first T+220.7s);
    // this seed only stages the report screen for that outcome.
    const p = world.progress;
    chartable.forEach((b) => { b.charted = true; });
    world.sites.forEach((s) => { s.found = true; s.scanned = true; });
    world.relics.forEach((r) => {
      r.found = true;
      const body = world.bodies.find((b) => b.id === world.sites.find((s) => s.id === r.siteId).bodyId);
      world.beacons.push({ id: r.beaconId, name: r.name, x: body.x + body.radius + 30, y: body.y });
    });
    p.data =
      chartable.length * MISSION.chartData +
      world.sites.reduce((sum, s) => sum + s.data, 0) +
      world.relics.length * MISSION.relicBonus;
    p.engineTier = 8;
    p.scannerTier = 5;
    world.time = 165; // a fast relics-first-style finish, before the storm onset (T+180)
    world.stormActive = false;
    world.stormSeconds = 0;
    updateMedals(p, world);
    state.rank = rankFor(p.data);
    state.medals = MEDALS.filter((m) => p.medals.includes(m.id));
    state.endReason = 'GRAND CHART COMPLETE — every world charted, every relic home.';
    state.mode = 'report';
    return 'report';
  }
  return 'title';
}
