# Catan · The Island Table

A pixel-art Catan-style game for **3–6 players**, built for the browser. Settle the island,
trade resources, and race for victory against bots or friends online.

> **Unofficial fan project.** Not affiliated with, endorsed by, or sponsored by CATAN GmbH or
> CATAN Studio. CATAN is a trademark of its respective owner.

<picture><img src="docs/media/catan-demo.avif" width="900" alt="Animated demo: an island rises from the sea tile by tile, a new map forms for every game, dice roll and tiles pay out, settlements and cities drop into place, trades go through at harbors and between rivals, the robber strikes on a seven, development cards land, the longest road lights up, the board flips between classic and isometric views, day turns to dusk, friends join an online room, and a player reaches ten points."></picture>

![A four-player game showing the island, roads, settlements, resource cards, and player standings](docs/screenshots/gameplay.png)

## Play your way

- **Solo or online.** Play locally against strategic bots, or host a room, share an invite, and fill spare seats with bots. Reconnect to your seat after a refresh.
- **Take a break.** Pause or resume a local game yourself. Online, either action needs votes from at least half the human seats, rounded up. The turn clock and bots wait while the game is paused.
- **A different island each time.** Choose a map preset and world seed, with expanded 30-hex boards for five or six players.
- **Flat map or living island.** Switch the board to an isometric view with cliffs, forests, windmills, moored ships and a moving sea, by day or at dusk.
- **Build, trade, compete.** Roads, settlements, cities, ports, development cards, the robber, Longest Road, and Largest Army.
- **Make it your table.** Pick portraits, name bots, set turn limits and victory targets, and adjust sound, interface size, and motion.
- **Take it offline.** Install the web app from an HTTPS site; after the first visit caches the game, start local bot games without a connection.

## Two ways to see the island

The same game in both views. Switch at any time with the island button beside the zoom controls, or in Settings.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/classic.png" alt="Classic view: a flat hex map with roads, settlements, ports, and the robber" /></td>
    <td width="50%"><img src="docs/screenshots/isometric.png" alt="Isometric view of the same game, with raised terrain, forests, mountains, and ships at the docks" /></td>
  </tr>
  <tr>
    <td align="center">Classic view</td>
    <td align="center">Isometric view</td>
  </tr>
</table>

## Set sail

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/lobby.png" alt="Game setup with island artwork, portrait choices, and local or online play" /></td>
    <td width="50%"><img src="docs/screenshots/multiplayer.png" alt="Online room with an invite code, human host, bots, and an open seat" /></td>
  </tr>
  <tr>
    <td align="center">Choose your voyage</td>
    <td align="center">Gather your crew</td>
  </tr>
</table>

## Run locally

Use **Node.js 24** and **pnpm 10.22.0**.

```bash
pnpm install
pnpm dev
```

Open [localhost:5173](http://localhost:5173) and choose **Start local game** or **Play online**.
The multiplayer server runs at `ws://localhost:8787/ws`. Online rooms with four seats need at
least three players; five- and six-seat rooms must be full. Hosts can add bots to fill seats.

## Development

```bash
pnpm test          # engine, protocol, server, and client tests
pnpm typecheck     # TypeScript and Svelte checks
pnpm build         # production builds
pnpm test:e2e      # Playwright browser tests
pnpm test:pwa      # desktop and mobile offline/install checks
pnpm bench:bots    # seeded competitive bot benchmark
```

Install Playwright's Chromium browser before the first browser test: `pnpm exec playwright install chromium`.

| Directory | Purpose |
| --- | --- |
| `apps/web` | Svelte 5 / SvelteKit client and SVG game board |
| `apps/server` | Authoritative WebSocket rooms, reconnect, and bot scheduling |
| `packages/game-engine` | Deterministic rules, scoring, replay, and shared bot strategy |
| `packages/protocol` | Shared message types and runtime validation |
| `e2e` | Playwright browser tests |

See [deployment and configuration](docs/deployment.md), [architecture and testing](docs/architecture.md),
and [bot benchmark results](packages/game-engine/bench/README.md) for more detail.

## License

The source code is available under the [MIT License](LICENSE). The license does **not** cover the
artwork: every image file in this repository, including the PNG sprites, portraits, scenes, app
icons, and screenshots, is excluded, and no permission to reuse those images is granted. The MIT
License also grants no rights to the CATAN name or trademarks.
