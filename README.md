# Catan

A browser-based Colonist/Catan clone for 3–4 players. The rules engine is a pure, deterministic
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

Open `http://localhost:5173/` and choose **Start local game** or **Play online**. Online rooms
need at least 3 seats; the host can fill empty seats with bots.

Useful individual commands:

```bash
pnpm dev:web
pnpm dev:server
pnpm test          # engine, protocol and server unit/integration tests
pnpm test:e2e      # Playwright (starts both dev servers when needed)
pnpm check         # svelte-check
pnpm typecheck
pnpm build
```

Server environment variables: `PORT` (default `8787`), `HOST` (default `0.0.0.0`),
`BOT_DELAY_MS` (default `450`). The web client can point at a different server with
`VITE_WS_URL`, otherwise it derives `ws://<current host>:8787/ws`.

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

The engine suite includes forced scenarios for the robber/discard/steal chain, longest-road awards
and cuts, Year of Plenty, Monopoly, Road Building, Largest Army, victory-point cards, bank/port
ratios, bank exhaustion and domestic trade. It also runs ten complete bot games and checks
deterministic replay and hidden-event redaction. The server suite covers room lifecycle, command
rejection, bot turns, reconnect tokens and replay export. Playwright covers local setup/robber flow
and a two-human online room with reconnect.
