import { describe, expect, it } from 'vitest';
import {
  gameCommandSchema,
  parseClientMessage,
  parseServerMessage,
  serializeMessage,
} from '../src';

describe('protocol validation', () => {
  it('keeps the engine rules version out of client-editable lobby config', () => {
    const message = { type: 'updateRoomOptions', config: { rulesVersion: 1, friendlyRobber: true }, boardSeed: '', turnSeconds: 0, bots: [] };
    expect(parseClientMessage(JSON.stringify(message))).toEqual({
      ...message, config: { friendlyRobber: true },
    });
  });
  it('accepts optional roll and robber limits within bounds', () => {
    const message = { type: 'updateRoomOptions', config: {}, boardSeed: '', turnSeconds: 60, rollSeconds: 15, robberSeconds: 20, bots: [] };
    expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
    for (const seconds of [0, 601, 1.5, '15']) {
      expect(parseClientMessage(JSON.stringify({ ...message, rollSeconds: seconds }))).toBeNull();
      expect(parseClientMessage(JSON.stringify({ ...message, robberSeconds: seconds }))).toBeNull();
    }
  });
  it('accepts supported capacities and up to five bot names', () => {
    const create = { type: 'createRoom', name: 'Host' };
    expect(parseClientMessage(JSON.stringify(create))).toEqual(create);
    for (const capacity of [3, 4, 5, 6]) {
      const message = { ...create, capacity };
      expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
    }
    for (const capacity of [2, 7, 5.5, '6', null]) {
      expect(parseClientMessage(JSON.stringify({ ...create, capacity }))).toBeNull();
    }
    const bots = Array.from({ length: 5 }, (_, index) => ({ playerId: `bot-${index}`, name: `Bot ${index}` }));
    const options = { type: 'updateRoomOptions', config: {}, boardSeed: '', turnSeconds: 0, bots };
    expect(parseClientMessage(JSON.stringify(options))).toEqual(options);
    expect(parseClientMessage(JSON.stringify({ ...options, bots: [...bots, bots[0]] }))).toBeNull();
  });

  it('accepts every game command shape', () => {
    const commands = [
      { type: 'placeSetupSettlement', vertexId: 'v1' },
      { type: 'placeSetupRoad', edgeId: 'e1' },
      { type: 'rollDice' },
      { type: 'buildRoad', edgeId: 'e1' },
      { type: 'buildSettlement', vertexId: 'v1' },
      { type: 'buildCity', vertexId: 'v1' },
      { type: 'buyDevCard' },
      { type: 'playKnight' },
      { type: 'playRoadBuilding' },
      { type: 'playYearOfPlenty', resources: ['wood', 'ore'] },
      { type: 'playMonopoly', resource: 'wheat' },
      { type: 'maritimeTrade', give: 'wood', receive: 'ore' },
      {
        type: 'offerTrade',
        offer: { wood: 1, brick: 0, sheep: 0, wheat: 0, ore: 0 },
        request: { wood: 0, brick: 0, sheep: 0, wheat: 1, ore: 0 },
      },
      { type: 'respondTrade', offerId: 'trade-1', accept: true },
      { type: 'confirmTrade', offerId: 'trade-1', partnerId: 'p2' },
      { type: 'cancelTrade', offerId: 'trade-1' },
      { type: 'discard', resources: { wood: 1, ore: 2 } },
      { type: 'moveRobber', hexId: 'h:0,0' },
      { type: 'steal', targetPlayerId: 'p2' },
      { type: 'endTurn' },
    ];

    for (const command of commands) {
      expect(gameCommandSchema.safeParse(command).success).toBe(true);
    }
  });

  it('carries "any card" offers and the cards named for them', () => {
    const none = { wood: 0, brick: 0, sheep: 0, wheat: 0, ore: 0 };
    const offer = { type: 'offerTrade', offer: { ...none, wood: 1 }, request: none, any: { side: 'request', count: 1 } };
    const choice = { ...none, ore: 1 };
    for (const command of [
      offer,
      { type: 'respondTrade', offerId: 'trade-1', accept: true, choice },
      { type: 'confirmTrade', offerId: 'trade-1', partnerId: 'p2', choice },
    ]) {
      const message = { type: 'command', commandId: 'c1', command };
      expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
    }
    for (const any of [{ side: 'both', count: 1 }, { side: 'offer', count: 0 }, { side: 'offer', count: 1.5 }, { side: 'offer', count: 100 }, { side: 'offer' }]) {
      expect(gameCommandSchema.safeParse({ ...offer, any }).success).toBe(false);
    }
    expect(gameCommandSchema.safeParse({ type: 'respondTrade', offerId: 't', accept: true, choice: { ore: 1 } }).success).toBe(false);
  });

  it('rejects malformed commands and client messages', () => {
    expect(gameCommandSchema.safeParse({ type: 'rollDice' }).success).toBe(true);
    expect(gameCommandSchema.safeParse({ type: 'rollDice', dice: [1, 2] }).success).toBe(true);
    expect(gameCommandSchema.safeParse({ type: 'playMonopoly', resource: 'gold' }).success).toBe(
      false,
    );
    expect(gameCommandSchema.safeParse({ type: 'discard', resources: { wood: -1 } }).success).toBe(
      false,
    );
    expect(parseClientMessage('not json')).toBeNull();
    expect(parseClientMessage('{"type":"nope"}')).toBeNull();
  });

  it('validates pause votes and withdrawals for both game states', () => {
    for (const paused of [true, false]) {
      for (const vote of [true, false]) {
        const message = { type: 'pauseVote', paused, vote };
        expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
      }
    }
    expect(parseClientMessage('{"type":"pauseVote","vote":true}')).toBeNull();
    expect(parseClientMessage('{"type":"pauseVote","paused":false,"vote":"true"}')).toBeNull();
  });

  it('normalizes names and room codes', () => {
    const parsed = parseClientMessage(
      JSON.stringify({ type: 'joinRoom', roomCode: ' abcd2 ', name: '  Ada  ' }),
    );
    expect(parsed).toEqual({ type: 'joinRoom', roomCode: 'ABCD2', name: 'Ada' });
  });

  it('validates map IDs in room configurations', () => {
    const message = { type: 'createRoom', name: 'Host', config: { mapId: 'lagoon' } };
    expect(parseClientMessage(JSON.stringify(message))).toEqual(message);
    expect(parseClientMessage(JSON.stringify({ ...message, config: { mapId: 'unknown' } }))).toBeNull();
  });

  it('parses and serializes server messages', () => {
    const message = { type: 'pong' as const, at: 123 };
    expect(parseServerMessage(serializeMessage(message))).toEqual(message);
    expect(parseServerMessage('{"type":"view"}')).toEqual({ type: 'view' });
    expect(parseServerMessage('[]')).toBeNull();
  });
});
