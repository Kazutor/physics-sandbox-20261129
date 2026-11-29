# Monsoon Bridge — build a bamboo bridge, get the buffalo cart across

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Kazutor/physics-sandbox-20261129/rank.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/Kazutor/physics-sandbox-20261129/reward.svg)](https://make.fun/c/best-physics-sandbox-game-20261129-0300)

A physics sandbox game for the make.fun bounty **best-physics-sandbox-game-20261129-0300** ("Make the best physics sandbox game"). Build a bamboo bridge over a flooding monsoon river, then test it: a buffalo cart must cross. Planks are bendable beams that snap under strain, ropes sag, the flood rises, and the wind picks up. Three crossings — empty cart, two sacks of rice, a storm with wind and a faster flood.

## How it plays

- **Build** (mouse): click a plank or rope in the toolbar, then click the river to place it. Planks snap to the banks and to each other; ropes hang between two points. Right-click / Erase removes a part. Every part costs budget — 26 planks / 14 ropes on crossings 1–2, 24 / 12 on crossing 3.
- **Test** (Space or the Test button): the buffalo cart drives across at 78 px/s. Watch the strain colours — a plank turns orange past 4% strain and red past 6.4%; at 8% it snaps. A bare chain deck sags and the cart gets stuck; a Warren truss carries it.
- **Win**: cross the river (+250), +100 per sack of rice delivered, plus a time bonus (up to +200). A verified strong truss wins crossing 1 in ~11 s for 407 points. A weak bridge collapses mid-river and the cart is lost.
- **Lose**: the cart falls in the river, the flood reaches the deck, or the cart gets stuck in the sag.

## The physics

A small verlet engine (`game/src/physics.js`, no dependencies): particles, distance constraints with a break strain, static segments, and a load-transfer collision so a bridge sags and strains under the cart instead of feeling nothing. The cart is a box on two 16 px wheels driven at a target speed; the flood is a rising water level that swallows a low deck.

## Files

- `game/index.html` — the page (desktop Chrome, no network, classic scripts)
- `game/src/physics.js` — the verlet engine
- `game/src/world.js` — bridge, cart, flood, levels, scoring
- `game/src/render.js` — monsoon/river/bamboo painting
- `game/src/main.js` — screens, input, toolbar, shot staging
- `game/src/sound.js` — WebAudio synth (place / snap / splash / deliver)
- `main.ts` — copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `screenshots/` — 4 real renders of the game's own code (cover: the cart mid-crossing)

## Run it

Open `game/index.html` in desktop Chrome, or serve the repo and open it. No build step, no network.

## License

MIT — see `LICENSE`.
