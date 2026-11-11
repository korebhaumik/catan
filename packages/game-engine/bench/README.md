# Competitive bot benchmark (CAT-8)

Run `pnpm bench:bots` at the repository root. Set `BOT_BENCH_SEEDS` to change the
number of seeds (default 20). This overwrites `results.json` with per-game results
and aggregate decision timings. A failed win-rate threshold or incomplete game
sets a nonzero exit code; illegal commands fail immediately.

The benchmark pits one improved bot against the frozen pre-CAT-8 policy in
`legacy-bot.ts`. Each of 20 world seeds is repeated with the improved bot in every
seat: 80 four-player games and 120 six-player games. Each seat has a separate,
seeded decision RNG. Games use the default classic/expanded boards, standard
10-point target, bank scarcity and a 12,000-command cap. No domestic offers are
initiated by either policy. The legacy policy retains its historical access to
opponent resource composition for Monopoly; the improved policy does not use it.

Measured on 10 November 2026 with Node 24.18.0:

- Four players: **78/80 wins (97.5%)**, versus 25% equal share; **80/80 completed**.
  Improved decisions: mean **0.575 ms**, p95 **1.119 ms**, max **2.199 ms**.
  Legacy decisions: mean **0.015 ms**, p95 **0.079 ms**.
- Six players: **117/120 wins (97.5%)**, versus 16.7% equal share; **120/120 completed**.
  Improved decisions: mean **0.796 ms**, p95 **1.662 ms**, max **54.683 ms**.
  Legacy decisions: mean **0.028 ms**, p95 **0.163 ms**.

Timings measure the synchronous decision call with `performance.now()`, excluding
state transitions. They include setup, discard, robber and turn decisions without
an explicit warm-up. They vary by machine and concurrent workload. These results
demonstrate improvement over the previous policy on this seeded sample; they do
not measure strength against human players or every map preset.

The shared policy scores setup production, missing resource access and expansion
paths. Each turn it compares city, settlement/road, development-card and nearby
longest-road goals by value and estimated resource wait. It spends on that goal,
uses surplus maritime/port trades to close deficits, and protects the goal during
discards. It responds to domestic offers that advance its plan, and uses public
production/hand totals for Monopoly and public points for opponent threat.
Tie-breaking defaults to the world seed, player ID and public event sequence;
it never consumes the game dice RNG or reads future dice/deck order.

Validation: all 66 workspace tests pass (53 engine, six protocol, five server,
two client), along with workspace type checks and production builds. The 18 new
bot scenarios cover setup, expansion, city saving/upgrading, maritime and domestic
trade, discards, robber placement, development-card use, a complete three-player
game, winning builds using private victory points, limited-bank Year of Plenty,
and hidden-information invariance at three through six seats. Existing
complete-game and replay tests cover four-, five- and six-player tables.
