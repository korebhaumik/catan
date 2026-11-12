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
