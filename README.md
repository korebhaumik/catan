# Catan

A browser-based Colonist/Catan clone for 3–6 players. The rules engine is a pure, deterministic
TypeScript package; the SvelteKit client runs it locally against bots or talks to an authoritative
WebSocket server for online rooms.

## Layout

| Path | Purpose |
| --- | --- |
| `packages/game-engine` | Board topology, rules reducer, scoring, legal-move generation, redacted views, replay, bots |
| `packages/protocol` | Shared WebSocket message types and Zod runtime validation |
| `apps/server` | Authoritative rooms, guest tokens, reconnect, bot scheduling, personalized broadcasts |
| `apps/web` | Svelte 5 + Tailwind client: local table, online lobby, SVG board |
| `e2e` | Playwright browser tests for local play and two-player online reconnect |

## Run it

```bash
pnpm install
pnpm dev          # web on http://localhost:5173 and server on ws://localhost:8787/ws
```

Open `http://localhost:5173/` and choose **Start local game** or **Play online**. A four-seat
online room can start with three players. Five- and six-seat rooms must fill every seat and
use a 30-hex board with a larger bank and development deck. Hosts can fill open seats with bots.
In **Board & bot options**, tables of three to six can choose Lagoon, Long Coast, Peninsula, or Highlands.
Each preset has a 30-hex layout for five or six players. Reuse the same map, size, and world seed to
reproduce its terrain, numbers, and ports.

Useful individual commands:

```bash
pnpm dev:web
pnpm dev:server
pnpm test          # engine, protocol and server unit/integration tests
pnpm bench:bots    # seeded competitive bot benchmark against the previous policy
pnpm test:e2e      # Playwright (starts both dev servers when needed)
pnpm test:pwa      # production preview with desktop and mobile Chromium tests
pnpm check         # svelte-check
pnpm typecheck
pnpm build
```

On the HTTPS site, use your browser’s install or add-to-home-screen command to launch Catan
as an app. After an online visit has cached the game, the homepage and new local bot games work
offline. A new version takes over after all open Catan tabs and app windows close.

Server environment variables: `PORT` (default `8787`), `HOST` (default `0.0.0.0`),
`BOT_DELAY_MS` (default `450`). The web client can point at a different server with
`VITE_WS_URL`, otherwise it derives `ws://<current host>:8787/ws`.

## Deploy online multiplayer

1. Push this workspace to a Git repository accessible to Northflank and Vercel.
2. In Northflank, create a **Combined** service from the repository. Use
   **Dockerfile** as the build type, `/apps/server/Dockerfile` as the Dockerfile
   path, and `/` as the build context so the build can access the workspace
   packages. Set the service to one replica and disable horizontal autoscaling.
   Expose container port `8787` publicly as **HTTP**, which supports WebSocket
   upgrades, and configure an HTTP readiness check on `/health` at that port.
   Turn off automatic deployment if you want to choose when to interrupt games.
3. Confirm that `https://<backend-host>/health` returns `"ok": true`. In Vercel,
   import the repository, choose the SvelteKit preset, and set the Root Directory
   to `apps/web`. Enable **Include source files outside of the Root Directory**
   so the build can use the shared workspace packages.
4. Set the Vercel Production variable `VITE_WS_URL` to
   `wss://<backend-host>/ws` using the public hostname Northflank assigned. Deploy the
   frontend after setting the variable because Vite reads it at build time.
5. Open **Play online** on the deployed frontend. Create a room in one browser
   session, join from another, and refresh one session to check reconnect.

Restarting or redeploying the backend clears rooms and sessions. To build the
backend image locally, run `docker build -f apps/server/Dockerfile -t catan-server .`
from the repository root.

## Design notes

- **Deterministic engine.** A game is `seed + config + players + command log`. State transitions are
  immutable and seeded, so replaying the log produces the same state and hash.
- **Server authority.** Clients only send commands. The server validates them with the engine and
  sends each player a redacted `GameView`; hidden hands, dev cards and the deck never leave the
  server for other players.
- **Reconnect.** The server issues a guest token on the first welcome. The browser stores it in
  `localStorage`; reconnecting with `auth` restores the same player, seat and room.
- **Shared session surface.** `GameSession` is implemented by `LocalGameSession` (in-browser engine)
  and `RemoteSession` (WebSocket), so the game table is transport-agnostic.
- **Rule choices.** Active domestic trade offers are cleared when a 7 is rolled, and trade responses
  are only legal during the `turn` phase. Both are deliberate simplifications documented in the
  engine tests.
- **Core rules covered.** Setup snake order and starting resources, dice production and bank
  scarcity, roads/settlements/cities, robber, discard, steal, friendly robber, maritime and domestic
  trade, all 25 development cards, largest army, longest road (including cuts), victory points and
  win detection.

## Tests

Bots share a deterministic, goal-based policy in local and online games. Setup considers
production, resource coverage and expansion; turn decisions plan builds, cards, trades and
discards. See [the bot benchmark](packages/game-engine/bench/README.md) for the comparison
method, win rates and decision timings.


The engine suite includes forced scenarios for the robber/discard/steal chain, longest-road awards
and cuts, Year of Plenty, Monopoly, Road Building, Largest Army, victory-point cards, bank/port
ratios, bank exhaustion and domestic trade. It also runs ten complete bot games and checks
deterministic replay and hidden-event redaction. The server suite covers room lifecycle, command
rejection, bot turns, reconnect tokens and replay export. Playwright covers local setup/robber flow
and a two-human online room with reconnect.
