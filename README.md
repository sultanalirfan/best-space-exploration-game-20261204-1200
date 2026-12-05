# HELIOGRAPH — Survey of the Vermilion Reach

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/sultanalirfan/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/sultanalirfan/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200)

**HELIOGRAPH: gravity-sling survey of 24 worlds — 48 sites, 6 relics, 9 engine tiers, 5 scanner tiers, 1 storm clock.**

You pilot the survey skiff **SSV Astrolabe** through the Vermilion Reach, a star
system of 24 chartable bodies holding 48 survey sites and 6 hidden relic vaults.
Chart the system before the solar storm front arrives.

## How to play

- **Thrust** — WASD / arrow keys. Thrust burns fuel; drifting is free.
- **Gravity slingshot** — swing past the gas giant Vermilion Prime for free speed.
- **Scan** — Space: fire a scan pulse. Scans reveal hidden sites and pay Survey Data.
- **Chart** — fly close to a body to chart it. Charted bodies pay data and count toward rank.
- **Relics** — 6 relic vaults hide at deep sites (scanner tier 3+). Each relic unlocks a
  warp beacon (keys 1–6) to the outer ring.
- **Storm clock** — the storm front advances from the star. Caught outside a station,
  your hull takes damage. Refuel and repair at stations (E).
- **Upgrades** — spend Survey Data on 9 engine tiers and 5 scanner tiers (U to open the outfitter).

## Progression (3 layered systems)

1. **Fuel & engines** — 9 engine tiers: more thrust, less burn, bigger tank.
2. **Scanner** — 5 scanner tiers: wider pulses, deeper reveals, more charges.
3. **Relic chart** — 6 relics unlock 6 warp beacons; all 6 complete the Grand Chart.

Rank is awarded on Survey Data: S ≥ 6000, A ≥ 4200, B ≥ 2600, C below. 12 medals
reward firsts: first chart, first relic, storm riding, the Grand Chart, and more.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

No build step, no network, no dependencies. Static files under `game/`;
`main.ts` (Node 22, stdlib only) hands the game in with `vendor/makefun-game.ts`.

## Screenshots

`shots.json` lists the four shots: cover (dense mid-game play), full star chart,
relic discovery, expedition report.

## License

MIT — see [LICENSE](LICENSE).
