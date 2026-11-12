# Modularity and bug audit

Branch: `codex/modularity-cleanup`. Baseline: `9577c4a`.
Runtime: Node 24.11.1, pnpm 10.22.0.

## Validation record

| Check | Baseline | Phase 0 |
| --- | --- | --- |
| Lint | Unavailable: no lint script/config | Same |
| Typecheck | Pass, zero Svelte errors/warnings | Pass |
| Unit/integration tests | 71 passed | 87 passed |
| Build | Pass | Pass |

The explicitly requested baseline `pnpm lint` returned “Command lint not found”.
AGENTS.md explicitly says not to run that nonexistent command; subsequent phase
gates check script availability and record lint as unavailable. No lint tooling
was added as part of this refactoring. HTTP/WebSocket tests require permission to
bind loopback ports; the sandboxed baseline stalled, and the network-enabled run
passed. The build retains adapter-auto's existing deployment-target notice.

## Phase 0: characterization

Existing tests exercise setup order, robber/discard/steal, friendly robber,
longest-road cuts and award ties, development cards, ports, VP wins, replay,
redaction, and complete bot games. Added focused deterministic tests in
`packages/game-engine/test/rules.test.ts` for production amounts, per-resource
bank shortages, robber blocking, disabled scarcity, exact build/card payments,
atomic rejection and immutable inputs, placement distance/connectivity, setup
roads, city ownership, pre-roll knight return flags, road loops/branches, and
public/private VP totals. Rule behavior is unchanged in this phase.

## Phase 1: dead code

Removed 17 unused exported functions, one private helper, three unused protocol
type aliases, and their unused imports. The removed exports are:

- RNG: `pick`, `randomResourceKey`.
- Resource maps: `cloneResources`, `resourceEntries`, `isEmptyResourceMap`.
- Placement/scoring: `canPayFor`, `portRatiosForPlayer`, `hasWon`,
  `countRoadsForPlayer` (duplicated `countPlayerRoads`).
- Trade: `tradeCommandValue`, `emptyTradeMaps`, `canRespondWithTrade`.
- Command/legal wrappers: `getSetupCandidates`, `canPlayerAct`,
  `getDiscardAmount`, `getRobberTargets`, `getTradeValue`.
- Protocol aliases: `ParsedGameCommand`, `ClientMessageType`, `ServerMessageType`.

Usage was checked across source, tests, benchmarks, routes, and configuration,
including namespace imports. These are private workspace packages; their entry
points no longer expose the removed helpers. No wire/state shapes changed.
`countPlayerSettlements` is retained for the piece-count correction in phase 3.
The frozen legacy bot was left intact, including an unused parameter reported by
an optional `tsc --noUnusedLocals --noUnusedParameters` audit.

No whole source files or raster assets were proven unused. Reviewed sprite
name lookups, card/portrait/landscape maps, scene particles, dev gallery,
manifest icons, CSS references, and service-worker asset inclusion. Retained
legacy avatar/color registrations and gallery art because usage is data driven.
All package dependencies have runtime, build, test, CLI, or documented tooling
roles. The direct root `playwright` dependency overlaps `@playwright/test`'s
transitive dependency; retained it as explicit browser-install tooling. An
attempt to remove it with pnpm was blocked by this environment's store-location
mismatch and made no package/lockfile changes.

Phase 1 gate: lint unavailable (scripts inspected), typecheck pass with zero
Svelte diagnostics, 87 tests pass, production build pass.
