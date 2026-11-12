# Modularity and bug audit

Branch: `codex/modularity-cleanup`. Baseline: `9577c4a`.
Runtime: Node 24.11.1, pnpm 10.22.0.

## Validation record

| Check                        | Baseline                                                        | Final                             |
| ---------------------------- | --------------------------------------------------------------- | --------------------------------- |
| Lint                         | Unavailable: no lint script/config                              | Same                              |
| Typecheck                    | Pass, zero Svelte errors/warnings                               | Pass, zero Svelte errors/warnings |
| Unit/integration tests       | 71 passed                                                       | 117 passed                        |
| Build                        | Pass                                                            | Pass                              |
| Browser suite                | Not initially run; later confirmed one existing fixture failure | 42 passed                         |
| Production offline/PWA suite | Not run                                                         | 2 passed (desktop/mobile)         |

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

## Phase 2: modularity

Small, separately verified commits:

- `engine/invariants.ts`: transition consistency, resource conservation, and
  piece limits, still called inside `applyCommand`'s Immer transaction. The
  command boundary and unexpected-error propagation are unchanged. The view
  now uses existing `PIECE_LIMITS` instead of repeating 15/5/4.
- `ai/actor.ts`: one renderer-independent `nextBotActor` used by both local
  sessions and server rooms. Timers, trade windows, expiry and cleanup remain
  in their lifecycle classes. Ten focused tests cover phases and trade routing;
  existing room timer tests also pass. This is the only new package-entry API.
- `board/viewport.ts`: pure board bounds, viewBox, pan constraints and anchored
  zoom calculations, with seven tests for aspect ratios, zoom limits and pan.
  DOM/pointer handling and Svelte state stay in `Board.svelte`. No rule logic
  moved into rendering. Desktop (1440px) and mobile (390px) screenshots and SVG
  viewBoxes are identical before/after the extraction, including screenshot
  SHA-1 hashes `baca0859c96b016c1539dee94c2fcf8eebb7e64f` and
  `a33bb64f603446bd39338e192eb91e8069580649` respectively. Both were inspected.

A static relative/alias/package import-graph audit of 103 source, test, and
benchmark files found no cycles. The existing engine/platform boundary was
already sound; no new architecture or speculative framework was introduced.

Every extraction checkpoint passed typecheck, unit/integration tests and build;
lint remains unavailable. Tests grew from 87 to 104.

The first complete browser run had 41 passes and one failure in the existing
timed local-game fixture: `timed-1` gives Ada no brick, yet the test demanded she
accept a request for brick. Reproduced the same failure on an isolated archive
of baseline `9577c4a`. Changed only the fixture seed to `timed-17`, which covers
both declined and accepted trades; verified that test passes on baseline and
refactored implementations. Full unit/type/build gates passed again. This
test correction has its own commit and does not alter bot behavior.

## Phase 3: fixes

Each production fix has its own commit. Regression tests failed for the expected
reason before the fix, then passed with the full workspace gate.

| Fix                                       | Before                                                                                               | After                                                                                                        | Regression coverage                                                                                                    |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Independent building supplies (`568714e`) | Cities consumed the five-piece settlement allowance in placement, invariants, and the HUD            | A city upgrade returns a settlement; five settlements can coexist with four cities                           | Upgrade/rebuild, nine buildings, legal hints/view counts, conservation, and rejection above either piece limit         |
| Road blocking (`a2e3ba1`)                 | A road could extend through an opponent's settlement/city                                            | Connectivity stops at opposing buildings, matching existing scoring and AI paths                             | Both building types reject hints/commands atomically; own buildings and connections from the other endpoint still work |
| Trade amount validation (`50bd6a2`)       | Fractional offers/requests could enter state; non-finite values lacked a consistent validation error | Reject fractional, NaN, and infinite amounts as `TRADE_INVALID`, matching the protocol's integer requirement | Both sides of a trade; input remains unchanged                                                                         |

The now-unused `countPlayerBuildings` export was removed with the supply fix.
Total cleanup: 18 unused exported functions, one private helper, three type
aliases and unused imports. No files, PNGs, dependencies, lockfile resolutions,
benchmark output, or generated build artifacts were removed/committed.

Final review also replaced the remaining road-supply literal in bot planning
with `PIECE_LIMITS.roads` (`fde4a34`), with another full passing gate, and cleaned
blank lines introduced by the extractions. No bot weights or tie-breaking changed.

## Checkpoints and playtest

Lint script availability was checked; it remains unavailable throughout.
Each row below passed typecheck, tests and build before moving forward.

| Checkpoint                                          | Passing unit/integration tests |
| --------------------------------------------------- | -----------------------------: |
| Baseline                                            |                             71 |
| Phase 0 characterization                            |                             87 |
| Phase 1 dead code                                   |                             87 |
| Phase 2 invariant extraction                        |                             87 |
| Phase 2 shared actor                                |                             97 |
| Phase 2 viewport and fixture correction             |                            104 |
| Phase 3 piece supplies                              |                            108 |
| Phase 3 road blocking                               |                            111 |
| Phase 3 trade validation and final constant cleanup |                            117 |

Final package totals: engine 93, protocol 6, server 9, web 9. The 42-test browser
suite passed after the gameplay fixes, including local setup/expiry/audio,
online turns/reconnect, all custom maps at desktop/mobile sizes, trade flows,
320px layouts, large text, patterns, and reduced motion. The production PWA
suite passed for desktop and mobile offline local play and online reconnect.
The final constant substitution kept its existing numeric value; subsequent
typecheck, tests and build passed. `git diff --check` is clean.

Manual local playtest: three players, classic map, seed `manual-audit`, no turn
deadline. Completed both setup settlements/roads around bot snake-order setup,
received starting resources, rolled 3+4, resolved the robber move, observed
disabled unaffordable builds, zoomed and keyboard-panned, reset with Home, and
ended the turn. Ada rolled and entered the human trade-offer window. Checked
the existing parchment/pixel presentation visually. Online play/reconnect was
covered by the browser and server suites rather than an additional manual
two-client playtest. Screenshot evidence was saved outside the repository.

Reviewed turn/phase synchronization, session/room timers, audio cleanup, hex
adjacency, SVG geometry, and imported assets. No further clear low-risk fixes
were established. Characterization and existing replay/redaction simulations
remain green; this is a focused audit, not a proof that every rule/path is covered.

## Deferred findings and decisions

P2 means a functional/reliability issue; P3 means a lower-priority configuration
or cleanup question. These are observations/candidates, not changes made here.

| File / severity                                         | Reproduction / observation                                                                                                                                                                | Suggested fix and decision needed                                                                                                                                                                                                                                                          |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/game-engine/src/rules/production.ts:109` / P2 | `stealRandomResource` chooses uniformly among resource types. A hand with 9 wood/1 ore gives ore about half the time; an isolated 10,000-draw seeded audit yielded wood 5,142 / ore 4,858 | If canonical card-uniform theft is intended, sample an index across total cards and resolve cumulative resource counts. Decide replay/version compatibility first: changing the resource picked by existing seeds changes later states. No documented simplification specifies this choice |
| `apps/server/src/roomManager.ts:123` / P2               | Repeatedly connect/disconnect without joining a room. An isolated 100-cycle audit left 0 live sessions and 100 retained token/session records                                             | Add bounded retention/expiry and tests, after choosing a reconnect retention policy. Tombstones intentionally preserve identity; deleting them immediately would change reconnect behavior                                                                                                 |
| `packages/protocol/src/index.ts:234` / P2               | `parseServerMessage('{"type":"view"}')` returns that incomplete object. Client handlers assume nested view/room data exists                                                               | Design full server-message runtime schemas and a malformed/version-mismatch recovery path. This existing asymmetry is explicitly documented in AGENTS.md; a partial ad hoc validator would give false assurance                                                                            |
| `packages/game-engine/src/engine/view.ts:28` / P3       | Set `hiddenVictoryPoints: false` and give a player one VP card. Their private total is 1; opponents still see public VP 0                                                                 | Define what the option should reveal (totals, card identities, endgame disclosure), then implement consistent view/UI/redaction behavior. Retained current privacy semantics pending that decision                                                                                         |

Uncertain cleanup candidates retained:

- `apps/web/src/lib/sprites/art.ts` registry entries `avatar0`, `avatar1`,
  `dock`, `kiln`, `clay`, `skull`, `wheatPlant`, `rock`, and `sheepAnimal`
  have no direct name consumers outside the registry. They are still compiled
  and included in `SpriteName`/dynamic lookup. Decide whether to retire that
  legacy art catalog before deleting source drawings or registry names. Raster
  provenance/source files remain unavailable, as documented in DESIGN.md.
- The direct root `playwright` devDependency overlaps the dependency supplied
  by `@playwright/test`; it also explicitly supplies documented CLI tooling.
  Optional removal should use pnpm with the configured store and verify CLI
  availability. No dependency or lockfile changes were made here.

## Compatibility and guide conflicts

No state/command/event/config fields or protocol/schema versions changed.
Game RNG consumption and visual/audio timings are unchanged by the refactors.
The placement fixes intentionally affect newly legal/illegal moves and bot
choices downstream. Previously exported unused workspace helpers were removed;
no in-repository consumers were found. Existing valid command logs remain
replayable, but logs containing previously accepted roads through rival
buildings or fractional trade amounts can now be rejected. No automatic replay
migration or legacy rules mode was introduced.

No architectural or visual conflicts between AGENTS.md and DESIGN.md were
found. The task's request to run lint conflicts with AGENTS.md's explicit
instruction not to run a nonexistent `pnpm lint`; the baseline attempt confirmed
the missing command. Later gates report it unavailable instead of inventing a
lint setup. Proposed guide items were treated as recommendations. Deliberate
trade simplifications, the frozen legacy bot, session interfaces, hidden data,
service-worker cache policy, and the production sprite-gallery gate remain intact.
