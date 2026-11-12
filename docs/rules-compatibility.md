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
