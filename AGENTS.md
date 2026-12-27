# Instructions for coding agents

## Read the repository first

- Use this guide with [DESIGN.md](DESIGN.md), [README.md](README.md), and [docs/architecture.md](docs/architecture.md).
- Treat the checked-in implementation as authoritative. Preserve deliberate rule simplifications documented in engine tests.
- Treat every item labeled **(proposed)** as a new recommendation, not a pre-existing repository convention.
- Use Node.js 24 and pnpm 10.22.0 (`README.md`, `package.json`, `apps/server/Dockerfile`).

## Architecture and coding paradigm

- Use TypeScript ES modules throughout the four-package pnpm workspace. Use Svelte 5/SvelteKit 2, Vite, Tailwind CSS 4, and SVG/HTML for the browser; use Node HTTP and `ws` for the server. Read exact dependency ranges from each `package.json`.
- Use functional rules and a discriminated-union phase machine in `packages/game-engine`; use classes for session/room lifecycle and Svelte runes for UI reactivity. Do not introduce an ECS, scene graph, entity base class, or global event bus: none exists.
- Represent entities as typed records in `model/types.ts` (`Hex`, `Vertex`, `Edge`, `Building`, `PlayerState`). Keep visual scenes as Svelte compositions, not engine scenes.
- Keep resource production/dice/robber in `rules/production.ts`, trade in `rules/trade.ts`, placement/costs/ports in `rules/placement.ts`, card deck/playability in `rules/development.ts`, and awards/VP in `rules/scoring.ts`.
- Keep orchestration and card effects in `engine/applyCommand.ts`; do not assume all effects already live in small rule modules.
- Keep rules independent of Svelte, SVG, DOM, WebSocket, audio, and wall-clock timers. Test them with Vitest without a renderer.
- Treat `applyCommand(state, actorId, command)` as the immutable transition boundary: it uses Immer `produce`, validates invariants, and returns `CommandResult` plus events. Call mutating rule helpers only with an appropriate draft or isolated simulation state.
- Distinguish renderer independence from universal purity: RNG/rule helpers mutate their arguments, and `createGame` uses `Date.now()`/`Math.random()` when no seed is supplied. Supply explicit seeds and IDs for deterministic tests/replay; preserve optional `boardSeed` too.

## State, turns, bots, and transport

- Keep authoritative `GameState` in `LocalGameSession.state` for local play or `Room.game` in `apps/server/src/roomManager.ts` for online play. Replace it with successful `result.state`; never modify a view to execute a move.
- Render `GameView` from `toView`; send commands through `GameSession.send`. Keep only presentation state (open dialogs, build mode, selection, transient effects) in components.
- Use `Phase.kind`: `setup`, `turn`, `discard`, `robber`, `steal`, `gameOver`. Preserve snake-order setup and mandatory discard/robber/steal transitions.
- Keep duplicated `turn`/`phase` flags synchronized with the existing `setTurnFlags` path and invariants. Do not update just one copy.
- Use `getLegalHints` for legal commands and placement overlays; retain engine validation even when UI controls are disabled.
- Use `chooseBotCommand` from `ai/bot.ts` for both local and server bots; keep goal evaluation in `ai/strategy.ts`. Preserve deterministic tie-breaking separate from the game dice RNG.
- Schedule bots and deadlines in session/room classes; use `expiredTurnMove` for forced expiry actions. Clean up timers in `dispose`/disconnect lifecycle paths.
- Preserve the `GameSession` interface (`apps/web/src/lib/game/session.ts`) so `GameTable.svelte` remains transport-independent.
- Extend command unions and Zod schemas together in `packages/protocol/src/index.ts`. Note that client messages are schema-validated, but `parseServerMessage` currently only checks for an object with `type` before casting; do not claim symmetric runtime validation.
- Preserve per-viewer hand/card/event redaction in `engine/view.ts`. Export full replay data only after game completion; preserve command-ID deduplication and bot/timeout commands in replay logs.
- Keep server rooms/sessions in memory; do not promise durable games or horizontal scaling. Follow [docs/deployment.md](docs/deployment.md) for the single-replica deployment.

## Project map and ownership

```text
.
├── apps/
│   ├── web/
│   │   ├── src/routes/             # / setup, /play, /online, /dev/sprites
│   │   ├── src/lib/
│   │   │   ├── game/              # local/remote sessions and voyage options
│   │   │   ├── board/             # SVG board, HexTile, port endpoint mapping
│   │   │   │   └── iso/           # optional isometric view: projection, scene, WebGL sea
│   │   │   ├── components/        # game table, lobby, HUD, hands, trades, dialogs
│   │   │   ├── effects/           # card flights, dice toss, banners, count changes
│   │   │   ├── ui/                # controls, tokens, settings, labels/tooltips
│   │   │   ├── sprites/           # code pixel grids, PNGs, scene/piece renderers
│   │   │   └── audio/             # synthesized sounds, mixer, event cue mapping
│   │   ├── src/app.css            # global theme, controls, motion/accessibility
│   │   ├── src/service-worker.ts  # versioned public shell/build-asset cache
│   │   ├── art/iso/               # voxel models and renderer for the isometric art
│   │   └── static/                # manifest.webmanifest and PWA icons
│   └── server/
│       ├── src/                   # process entry, HTTP/WS server, RoomManager
│       ├── test/server.test.ts    # network lifecycle/authority/reconnect/replay
│       └── Dockerfile             # Node 24 image, bundled server, external ws
├── packages/
│   ├── game-engine/
│   │   ├── src/model/             # state/command/event types, resources, errors
│   │   ├── src/board/             # topology and map presets
│   │   ├── src/rules/             # production, placement, trade, cards, scoring
│   │   ├── src/engine/            # creation, commands, legality, views, replay, expiry
│   │   ├── src/ai/                # shared bot policy and strategy
│   │   ├── test/                  # topology, scenarios, bots, replay tests
│   │   └── bench/                 # competitive runner, frozen legacy policy, results
│   └── protocol/{src,test}/       # wire types/Zod validation and protocol tests
├── e2e/                          # Playwright local/online/maps/lobby flows
├── e2e-pwa/                      # production-preview offline/install/reconnect flow
├── docs/                         # architecture, deployment, reference screenshots
└── .github/workflows/            # Docker publishing and Northflank deployment
```

- Put board coordinates, adjacency, map generation, and port ownership rules in the engine; put SVG geometry conversion and input hit regions in `apps/web/src/lib/board`.
- Put route/session initialization in `routes`; put reusable game UI in `components` and generic controls/theme in `ui`.
- Keep input handling with `Board.svelte` and controls; keep networking with `RemoteSession`, protocol, and server. Do not create empty `entities`, `scenes`, `systems`, or `input` directories to mimic a different engine.
- Keep engine/protocol/server tests in their package `test/` folders. Preserve the web's colocated `*.test.ts` pattern (`board/portVertices.test.ts`, `ui/presentation.test.ts`).

## Types, names, imports, and errors

- Match nearby source: two-space indentation, single-quoted TypeScript strings, semicolons, camelCase functions/variables and ordinary `.ts` filenames, PascalCase types/classes and `.svelte` component filenames, UPPER_SNAKE_CASE shared constants.
- Preserve SvelteKit's `+page.svelte`, `+page.ts`, `+layout.svelte`, and rune-aware `*.svelte.ts` filenames. Use kebab-case for compound PNG names such as `scenes/golden-fields.png`.
- Use explicit unions and `Record` types from `model/types.ts`; use `import type` for type-only imports. Use exhaustive `never` branches where switches cover command/message unions.
- Respect strict typing. Engine/server/protocol inherit `tsconfig.base.json`, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`; the web extends SvelteKit's generated config with `strict`, not that base file.
- Use `@catan/game-engine` and `@catan/protocol` package entry points across packages, `$lib/...` in web code, and relative imports within a package. Do not introduce deep cross-package source imports.
- Return expected move failures through `RuleError`/`ruleError` and `CommandResult`; preserve rethrowing unexpected exceptions in `applyCommand`.
- Keep storage/audio fallbacks narrowly scoped as in the sessions/mixer. Surface actionable session errors through the existing alert UI; do not silently swallow rule failures.
- Do not claim an enforced import order or universal formatter style: none is configured, and compact one-line Svelte/CSS code also exists.

## Develop a feature as a module

- Use existing domains as module boundaries; add a focused rule/helper file and focused UI component when needed. Do not assume a plugin registry or feature-folder loader exists.
- Keep allowed dependency direction: engine → its own modules/Immer; protocol → engine/Zod; web/server → engine/protocol and their platform dependencies. Never import web/server code into engine/protocol.
- Expose cross-package APIs through `packages/game-engine/src/index.ts` or `packages/protocol/src/index.ts`. Note that the engine currently re-exports many helpers; do not mistake that broad surface for enforced private internals.
- **(proposed)** Extract shared code when local/server flows or multiple features need the same rule; retain tiny presentation-specific duplication when abstraction would obscure separate UI behavior. Do not create speculative generic systems.
- For a development card, extend `DevCardType`, command/event unions, deck/effect/playability/legal/view logic, protocol schemas, bot handling, `ui/presentation.ts`, `DevCardModal`/`GameTable`, and sprite registration as applicable.
- For harbor changes, extend `rules/placement.ts`/`trade.ts` first; then update `TradePanel`, `HarborSprite`, and port mapping tests. Keep UI ratios consistent with engine ratios.
- For a map scenario, extend `BoardMapId`, `BOARD_MAPS`, topology distribution/support checks, config validation/options, and `e2e/maps.spec.ts`. **(proposed)** Put additional scenario-specific rules in a focused engine module; no scenario rule-plugin API exists.

### Feature checklist

1. Define legal behavior, rejected cases, supported player counts, and replay compatibility before changing implementation.
2. Extend typed state/config/commands/events only where necessary; preserve `schemaVersion: 1`/protocol compatibility or explicitly design a migration **(proposed)** before changing persisted/wire shapes.
3. Implement rules behind `applyCommand`; update invariants, scoring, legal hints, hidden-data redaction, and bot decisions.
4. Extend protocol schemas and both session/room integrations if the feature needs new transport or scheduling behavior.
5. Render from `GameView`; connect keyboard/pointer controls to commands and add selection/disabled/error/forced-phase UI states.
6. Add code art or imported PNGs using [DESIGN.md](DESIGN.md); register names, labels, animation, reduced-motion behavior, and audio cues when applicable.
7. Add deterministic positive/negative rule scenarios, protocol validation and redaction/replay checks as relevant; add a browser flow for meaningful UI changes.
8. Run the checks below, manually play the affected local/online flow, and document limitations in the PR.

## Assets and generated output

- Keep code sprites in `apps/web/src/lib/sprites/art.ts`, terrain generation in `terrain.ts`, small development icons in `developmentGrids.ts`, and PNGs in `portraits/`, `development/`, `scenes/`, or the existing wool reference path.
- Use `PixelSprite`/`BuildingSprite`/`PixelSpan`/`HarborSprite`; preserve crisp edges, CSS swatches, dot transparency, and the existing caller-specified offsets. Read dimensions and animation timing in [DESIGN.md](DESIGN.md).
- Import PNGs through TypeScript so Vite includes them in hashed build assets/offline caching. Put only public manifest/icons in `static` under the current cache policy.
- Regenerate the isometric board art in `sprites/iso/` from `apps/web/art/iso` with `pnpm art:iso`; do not edit those PNGs or `frames.json` by hand.
- Do not hand-edit generated `dist/`, `build/`, `.svelte-kit/`, test reports, lockfile resolutions, or benchmark `results.json`; regenerate with the owning command. Change dependencies through pnpm.
- Do not hand-edit imported PNG binaries; re-export from source tooling. Record missing source/provenance before replacing artwork. Do not label editable code grids as generated: no generator is checked in.
- Do not invent Aseprite/Tiled/TexturePacker settings, an atlas build command, or existing byte limits. **(proposed)** Document source/export settings and byte-size changes for each new raster; prefer existing dimensions and avoid enlarging assets without a visible need.
- Preserve `bench/legacy-bot.ts` as the frozen comparison policy; run `pnpm bench:bots` to regenerate benchmark results intentionally, not as a routine formatting/check step.

## Commands and verification

Run commands from the repository root:

| Purpose                         | Exact command                                        |
| ------------------------------- | ---------------------------------------------------- |
| Install workspace               | `pnpm install`                                       |
| Run client + server             | `pnpm dev`                                           |
| Run either app                  | `pnpm dev:web` / `pnpm dev:server`                   |
| Unit/integration tests (Vitest) | `pnpm test`                                          |
| TypeScript + Svelte checks      | `pnpm typecheck`                                     |
| Web Svelte check alternative    | `pnpm check` (only the web defines a `check` script) |
| Production build                | `pnpm build`                                         |
| Install browser for E2E         | `pnpm exec playwright install chromium`              |
| Browser suite                   | `pnpm test:e2e`                                      |
| Production offline/PWA suite    | `pnpm test:pwa`                                      |
| Engine-only tests               | `pnpm --filter @catan/game-engine test`              |
| Competitive benchmark           | `pnpm bench:bots` (overwrites `bench/results.json`)  |
| Rebuild isometric board art     | `pnpm art:iso` (overwrites `sprites/iso/`)           |

- Do not run `pnpm lint` or `pnpm format`: neither script exists. Prettier is installed, but no checked-in Prettier/ESLint config or Svelte formatter plugin exists.
- **(proposed)** Check these Markdown guides with `pnpm exec prettier --check AGENTS.md DESIGN.md`; use `pnpm exec prettier --write AGENTS.md DESIGN.md` only to format them. Do not format the whole repository opportunistically.
- Use Playwright's configured Chromium servers on 5173/8787; use preview on 4173 for PWA tests. Read both root Playwright configs before changing test startup.

## Commits, branches, and pull requests

- Follow the dominant recent commit form: `feat: ...`, `fix: ...`, `docs: ...`; use imperative summaries such as `feat: add harbor trade preview` or the real `fix: prioritize winning bot builds and valid resource pairs`.
- Acknowledge inconsistent history: `Refine lobby layout and landscape rotation` and merge commits do not follow that form. Do not claim commit linting exists.
- Use `codex/<short-kebab-description>` for agent branches, matching observed `codex/competitive-bots` and `codex/readme-showcase`; no branch validation config exists.
- **(proposed)** Use the same type-prefixed format for PR titles. Keep one coherent feature/fix per PR; split unrelated refactors or bulk art replacements. No numeric PR-size limit or checked-in PR template exists.
- **(proposed)** Use this description template:

```markdown
## Change

Describe the trigger/problem and resulting player-visible behavior.

## Validation

- Automated: commands run and their outcomes
- Playtest: local/online mode, player count/map, affected flow and result

## Compatibility and review notes

Describe state/protocol/replay changes, assets, dependency justification,
and any unresolved limitations; attach UI screenshots when relevant.
```

### Pre-PR checklist (proposed)

- Inspect the diff for unrelated changes, generated output, secrets, and unintended lockfile/benchmark churn.
- Run `pnpm typecheck`, `pnpm test`, and `pnpm build` for code changes; report any omitted or failing checks. Record that no lint command exists.
- Run affected browser tests; run `pnpm test:pwa` for cache/install/offline/asset-delivery changes. Do not treat deployment workflows as validation CI: the existing workflows publish/deploy images and do not run tests.
- Manually play the affected flow; include setup/turn transitions, bot interaction, rejection/disabled states, and online reconnect where relevant. For visual work, inspect mobile, patterns, larger UI scales, and reduced motion.
- Keep rule logic out of rendering, protect hidden information, keep game RNG separate from presentation/AI noise, and preserve the dev-only `/dev/sprites` production 404 gate.
- Preserve service-worker caching of public route shells and build assets only; never cache room state, credentials, or query-bearing invite/name URLs. Do not add `skipWaiting` without addressing mixed-version tabs.
- Justify each new dependency, added public API, state/config field, and rule change in the PR; preserve existing resource conservation and piece-limit invariants.
