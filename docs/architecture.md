# Architecture and testing

- **Deterministic engine.** A game is `seed + config + players + command log`. State transitions are
  immutable and seeded, so replaying the log produces the same state and hash.
- **Server authority.** Clients only send commands. The server validates them with the engine and
  sends each player a redacted `GameView`; hidden hands, dev cards and the deck never leave the
  server for other players.
- **Reconnect.** The server issues a guest token on the first welcome. The browser stores it in
  `localStorage`; reconnecting with `auth` restores the same player, seat and room.
- **Shared session surface.** `GameSession` is implemented by `LocalGameSession` (in-browser engine)
  and `RemoteSession` (WebSocket), so the game table is transport-agnostic.
- **Pause.** The local session or server room stops gameplay and freezes its timers. Online votes
  are per human seat and survive reconnects. A vote can be withdrawn until the threshold is reached.
  Pause and resume leave the engine phase and replay command log intact.
- **Turn clocks.** `nextTurnClock` in the engine decides which step is timed; the local session or room
  owns the timeout. Rolling, discarding, the robber and the turn itself each get their own window.
  A knight holds the interrupted clock until the robber is done, and each player, bank or port trade
  adds 10 seconds. An expired step is completed with `expiredTurnMove`. Zero `turnSeconds` disables all.
- **Match results.** The engine derives final statistics from the authoritative board and full
  event log. Viewers receive the same totals once the match ends. During play, the view keeps
  private card and transfer details redacted. Elapsed time comes from the local session or room
  and includes setup and pauses.
- **Rule choices.** Active domestic trade offers are cleared when a 7 is rolled, and trade responses
  are only legal during the `turn` phase. Both are deliberate simplifications documented in the
  engine tests.
- **Open trades.** `GameState.trades` holds every open offer. Current games let each player keep
  three (`maxOpenTrades`); older replays, which lack the setting, keep one offer for the whole table.
  Answers, confirmations and cancellations name an offer, and ended offers are refused. Several offers
  may promise the same cards. When one completes, the others stay open and only their proposer is told
  that the cards are gone. An acceptance is dropped whenever that player's hand changes, so it always
  matches the hand it was made from; the rule never looks at what they can still pay. The view also
  sends the oldest offer as `trade` for browser tabs loaded before `trades` existed.
- **"Any card" offers.** An offer can leave cards open on one side ("?"). Whoever accepts names them,
  and the proposer sees each answer before confirming one, so the engine only ever moves concrete
  cards that both sides agreed to. The confirmation repeats the named cards and is refused if they have
  changed since. Named cards hint at a hand, so the view sends them only to that player and the
  proposer; asking for a card the proposer lacks is allowed and is never reported back.
- **Core rules covered.** Setup snake order and starting resources, dice production and bank
  scarcity, roads/settlements/cities, robber, discard, steal, friendly robber, maritime and domestic
  trade, development cards, largest army, longest road (including cuts), victory points and
  win detection.

## Tests

Bots share a deterministic, goal-based policy in local and online games. Setup considers
production, resource coverage and expansion; turn decisions plan builds, cards, trades and
discards. See [the bot benchmark](../packages/game-engine/bench/README.md) for the comparison
method, win rates and decision timings.

The engine suite includes forced scenarios for the robber/discard/steal chain, longest-road awards
and cuts, Year of Plenty, Monopoly, Road Building, Largest Army, victory-point cards, bank/port
ratios, bank exhaustion and domestic trade. It also runs ten complete bot games and checks
deterministic replay and hidden-event redaction. The server suite covers room lifecycle, command
rejection, bot turns, reconnect tokens and replay export. Playwright covers local setup/robber flow
and a two-human online room with reconnect.

[Back to README](../README.md)
