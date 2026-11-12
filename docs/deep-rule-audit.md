# Deep rules and board audit

Follow-up: CAT-12 through CAT-16 resolved all five deferred findings below on
`codex/catan-backlog-fixes`. Their reproductions are now ordinary passing tests.
See [rules compatibility decisions](rules-compatibility.md) for current-game
behavior, legacy replay handling, and the scope of each fix. The remainder of
this report records the original audit and its findings at that time.

Branch: `codex/deep-rule-audit`. Baseline: `ef67bd8`.
Node 24.11.1; pnpm 10.22.0.

Read AGENTS.md, DESIGN.md, README.md, and docs/architecture.md before changing
code. No refactoring, dead-code removal, dependency changes, asset changes,
new state fields, or protocol/schema version changes were made. Production
changes are confined to three fixes: ten added legality lines, one added
victory check, and one corrected animation predicate.

## Bugs fixed

### P2: pre-roll bank trades missing from legal commands

- File: `packages/game-engine/src/engine/legal.ts:90`.
- Reproduction: enable `allowTradeBeforeRoll`, give the active player enough
  resources, and inspect commands before rolling. The engine accepts the
  exchange, but `getLegalCommands` and `getLegalHints` omit it.
- Fix: advertise affordable pre-roll bank/port exchanges only when the option
  is enabled, preserving bank availability and active-player restrictions.
  Default rules are unchanged.
- Test: `packages/game-engine/test/preRollTrade.test.ts`. Four cases failed
  before the change; five now pass, including 2:1/3:1/4:1 ports/bank, disabled
  options, empty bank, insufficient resources, and unchanged roll flags.
- Commit: `7674a88` — `fix: include enabled pre-roll bank trades in legal hints`.

### P2: victory not detected when the next turn starts

- File: `packages/game-engine/src/engine/applyCommand.ts:625`.
- Reproduction: a settlement cuts a six-road holder's route and transfers
  Longest Road to a different player with eight existing points. That player
  correctly does not win off-turn, but then begins their own turn with ten
  points without the game ending. They can be forced to build/buy something
  else before the existing win checks run.
- Fix: use the existing victory check after the next turn starts. This adds no
  RNG draw and retains the existing scoring and `gameWon` event path.
- Test: `packages/game-engine/test/endGame.test.ts`. The ten-point case failed
  first; it now passes alongside an eleven-point target control. The fixture
  uses real board paths and a legal cutting settlement, verifies no premature
  off-turn win, event ordering, game-over command rejection, and deterministic
  replay of the cut/end-turn commands.
- Commit: `ebdda3b` — `fix: detect victory when an award holder starts their turn`.
- Compatibility: historical logs that continued past this newly recognized
  winning turn can reject subsequent commands under the corrected engine.
  Replay/schema version remains 1; no legacy rules mode was added.

### P2: batched seven replays an older roll's harvest animation

- File: `apps/web/src/lib/components/GameTable.svelte:169`.
- Reproduction: deliver one remote snapshot containing a producing roll,
  end-turn, and a later seven. The UI selects the latest dice event but the
  earlier production event, showing harvest lighting/travel for the old roll
  while the current dice show seven and the robber phase is authoritative.
- Fix: pair production only with an event whose sequence follows the latest
  dice event. No authority or phase transition waits for animation.
- Test: `e2e/production.spec.ts`. Both normal-motion and reduced-motion cases
  failed first with four stale harvest elements. Both now pass, checking the
  displayed dice, lack of stale harvest, actual resource count, and robber
  phase. Snapshots are produced using real engine commands with forced dice.
- Commit: `b41235e` — `fix: pair harvest animation with the latest dice roll`.

## Findings deliberately not fixed

All five cases were first executed as ordinary failing tests. At audit time,
`packages/game-engine/test/deferredRules.test.ts` retained them as `it.fails`
expected failures so the suite remained usable while decisions were pending.
The CAT-12 through CAT-16 follow-up has converted all five to ordinary passing
regressions, with separate tests for the legacy compatibility path.

For rule comparisons, the [official CATAN base-game FAQ](https://www.catan.com/faq/basegame)
describes the single-recipient shortage exception, circular roads, incumbent
tie ownership, and winning during one's own turn. Project-specific behavior
and documented simplifications remain authoritative; external rules were not
used to silently change variants.

| File / severity                                                    | Exact reproduction and observed result                                                                                                                                                                                                   | Suggested fix / reason deferred                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/game-engine/src/rules/production.ts:109` / P2            | `selects a random card rather than a random resource type when stealing`: victim has 9 wood/1 ore; choose a seeded draw in `[.5,.9)`. Engine steals ore instead of a wood card                                                           | Choose an index across total resource cards and use cumulative counts if card-uniform theft is intended. This changes probabilities and seeded outcomes/replays; a gameplay/compatibility decision is required                                                                |
| `packages/game-engine/src/rules/production.ts:45` / P2             | `gives the remaining bank card to the sole player entitled to that resource`: one city demands 2 wood, bank has 1, nobody else produces wood. Engine pays 0                                                                              | Implement the single-recipient partial payout if desired, retaining all-or-none allocation when multiple players compete. The repository currently uses all-or-none scarcity; changing distribution and downstream replays needs an explicit rule-variant decision            |
| `packages/game-engine/src/rules/production.ts:103` / P2            | `does not change public robber eligibility when an opponent has a hidden VP card`: with friendly robber enabled, an opponent has 2 public VP and 1 resource. Adding one hidden VP changes a move from no steal to a visible steal target | Decide whether friendly-robber protection uses public or total VP. Public scoring would avoid this hidden-information side channel, but changes eligibility under this option. Keep bot evaluation, legal hints, redaction, and replay semantics consistent                   |
| `packages/game-engine/src/engine/view.ts:28` / P3                  | `reveals VP totals when hiddenVictoryPoints is explicitly disabled`: opponent owns 1 VP card; `hiddenVictoryPoints: false` still publishes public VP 0                                                                                   | Define which totals/card identities the option should reveal and at which phases. Do not widen disclosure without that privacy/product decision                                                                                                                               |
| `packages/game-engine/src/board/topology.ts:264` / P3, conditional | `keeps red number tokens nonadjacent if Classic exhausts all shuffle retries`: fault-inject identity shuffling to force 500 failed attempts. The Classic fallback produces neighboring 6/8 tokens                                        | Consider a safe fallback under a versioned board-generation policy. The code explicitly preserves the Classic fallback for seed/replay compatibility. **No naturally failing seed was found or claimed**; the test proves the fallback branch's limitation, not its frequency |

## Areas reviewed without a new defect in the exercised cases

- **Resources and build costs:** exact road/settlement/city/card payments,
  immutable failed moves, bank conservation, matching-roll production,
  settlement/city yield, robber-blocked hexes, multi-recipient scarcity,
  starting-resource grants and disabled-scarcity production. Sole-recipient
  scarcity and theft distribution are excluded from this clean assessment.
- **Placement:** distance checks in setup and normal play; owned versus
  opposing buildings; occupied/missing sites; road connectivity on either
  endpoint; setup-road anchoring; separate road/settlement/city piece limits;
  city ownership and settlement reuse. Existing focused regressions remain green.
- **Seven and mandatory phases:** added eight limit-boundary scenarios for
  configurable discard limits 5–12. Verified threshold exclusion, floor-half
  for odd/even hands, exact discard amounts, waiting for all pending players,
  duplicate-discard rejection, no early end-turn, robber transition, and
  resource conservation.
- **Knight/card flags:** verified pre-roll Knight does not trigger discard,
  robber/steal actor restrictions, return to synchronized turn flags, required
  dice roll afterward, one development card per turn, and atomic rollback of a
  Year of Plenty card/flags on an insufficient-bank error.
- **Longest Road:** added explicit cycle-with-tail, shared-loop/11-edge,
  revisited-junction, opposing settlement/city cut, own-building, initial
  unclaimed tie, and incumbent tie cases. Existing longer-route transfers,
  minimum-five threshold, and cuts also pass. No road-length algorithm change.
- **Largest Army:** minimum three knights, unclaimed initial ties, incumbent
  ties, and transfer only to a strictly larger army. No award-policy change.
- **Trade and VP:** nonnegative integer maps, fractional/non-finite rejection,
  overlapping/empty offers, affordability rechecked on acceptance, port ratios,
  empty bank, active/off-turn bot routing, private VP addition, and target
  boundaries. The pre-roll legality and turn-start victory defects above were
  fixed. Hidden-VP option semantics remain deferred.
- **Hex math:** 21 supported map/player layouts, including two-player Classic
  simulation support and 3–6-player presets. An independent physical-distance
  oracle matches center-neighbor relationships and six corners/sides per hex.
  Checked unique edges, unit edge lengths, symmetric vertex-edge membership,
  degree bounds, and port endpoints on coastal edges. Existing seeded token
  distribution/map/replay tests pass; the forced Classic fallback is excluded.
- **Legal commands and turn consistency:** four 180-command seeded traces for
  3–6 players execute every advertised command at each sampled state and check
  placement hints against commands. Each trace checks more than 500 advertised
  commands, with both pre-roll-trade option settings represented.
- **Timers and animation:** reviewed local/server timeout scheduling, bot trade
  windows, room disposal, remote snapshot replacement, and presentation timer
  cancellation on game switches/unmount. Existing expiry/reconnect/award tests
  pass. The reproduced stale-production pairing was fixed; no authoritative
  state mutation was found in animation callbacks.

The review is bounded by these scenarios and the code examined. Passing tests
are not a claim of complete rules coverage or proof of absence of all races.

## Validation

| Check              | Baseline                                          | Final                                                         |
| ------------------ | ------------------------------------------------- | ------------------------------------------------------------- |
| `pnpm test`        | 117 passed                                        | 164 passed, 5 documented expected failures; exit 0            |
| `pnpm typecheck`   | Prior clean checkpoint; baseline test suite rerun | Pass, zero Svelte errors/warnings                             |
| `pnpm build`       | Prior clean checkpoint                            | Pass                                                          |
| `pnpm test:e2e`    | Existing 42-case suite                            | 44 passed, including 2 added animation regressions            |
| `git diff --check` | Clean                                             | Clean                                                         |
| Lint               | No script exists                                  | Unavailable; AGENTS.md says not to run the nonexistent script |

Added 52 unit cases (47 passing plus 5 expected failures) and two browser cases.
The final engine count is 140 passing plus 5 expected failures; protocol 6,
server 9, web 9. Each production-fix commit passed typecheck, tests, and build;
the animation fix also passed its two browser regressions before commit.
All final checks passed again after adding the remaining audit coverage.

Browser validation includes actual local setup/robber/expiry flows, online
turns/reconnect, custom maps at desktop/mobile sizes, trade ratios, disabled
controls, patterns, large text, and reduced motion. No additional manual
two-client playtest was performed for this audit. PWA tests were not rerun:
cache policy, public assets, installation behavior, and transport code did not
change. Bot benchmarks were not run or regenerated.
