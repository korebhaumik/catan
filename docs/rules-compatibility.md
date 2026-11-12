# Rules compatibility decisions

New games use `config.rulesVersion: 2`. Historical initial states/configs without
that field use version 1 when applying commands. Schema and protocol versions
remain 1: the optional rules version describes behavior, not a different wire
shape. The server chooses the version for new games; it is not a lobby option.

To reconstruct an exported replay, use the engine's `createReplayGame` API:

```ts
const initial = createReplayGame(replay);
const result = replayCommands(initial, replay.commands);
```

`createReplayGame` restores the recorded version and treats an absent version as
legacy, preserving that absence in the config for state hashes. `createGame`
starts a new game and defaults to current rules; it must not be used directly
to import an unversioned historical replay. Both APIs preserve `boardSeed`.
Unsupported explicit versions are rejected. Serialized new-game configs already
travel in views and replay exports; no separate replay format field is needed.

## CAT-12: random-card theft

Decision: version 2 chooses uniformly among individual resource cards, using
one RNG draw over the total hand and cumulative resource counts in `RESOURCES`
order. A nine-wood/one-ore hand has nine wood slots and one ore slot. Exactly one
card moves; the selected resource remains private to thief and victim.

Version 1 and unversioned legacy states retain the previous uniform choice
among nonempty resource types, with the same RNG draw and transfer outcome.
No existing command, event, or seed is rewritten. Thus new-game theft is fixed
without changing historical theft replays initialized through the replay API.
The broader audit's pre-existing turn-start victory compatibility limitation
is unchanged; this does not emulate engine versions predating that audit.

Verified: all ten slots of a 9:1 hand, empty/single-resource hands, one RNG draw,
conservation, immutable command inputs, event redaction, explicit/unversioned
legacy behavior, replay initialization/state hashes, and command replay.

## CAT-13: sole-recipient resource shortages

Decision: in version 2, if only one player is entitled to a scarce resource on
a roll, they receive the remaining bank supply. Count recipients by player,
not by producing buildings. If multiple players are entitled, none receives
that scarce resource; other resource production is independent. Disabled bank
scarcity still grants full production without drawing down the bank.

Version 1 and unversioned legacy states retain all-or-none payouts even for a
sole recipient. `resourcesProduced.production` reports actual transfers, and
`blockedResources` continues to mark resources with a shortfall, including
partially fulfilled demand. No RNG draws or new event fields are added.

## CAT-14: friendly-robber privacy

Decision: version 2 protects players with at most two building/award VP.
Development-card VP never changes this protection, whether the score-display
option is hidden or visible. Thus swapping a hidden Knight for a hidden VP
card cannot alter a public robber move, steal phase or target list. The bot's
existing public-point protection evaluation uses this same building/award score.
Empty hands and the mover's own buildings remain excluded as before.

Version 1 and unversioned states keep the previous total-point protection for
legacy command replays. The default friendly-robber setting is still false.
No additional hidden hand/card data is published by this fix.
