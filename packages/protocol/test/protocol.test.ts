import { describe, expect, it } from 'vitest';
import {
  gameCommandSchema,
  parseClientMessage,
  parseServerMessage,
  serializeMessage,
} from '../src';

describe('protocol validation', () => {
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

  it('normalizes names and room codes', () => {
    const parsed = parseClientMessage(
      JSON.stringify({ type: 'joinRoom', roomCode: ' abcd2 ', name: '  Ada  ' }),
    );
    expect(parsed).toEqual({ type: 'joinRoom', roomCode: 'ABCD2', name: 'Ada' });
  });

  it('parses and serializes server messages', () => {
    const message = { type: 'pong' as const, at: 123 };
    expect(parseServerMessage(serializeMessage(message))).toEqual(message);
    expect(parseServerMessage('{"type":"view"}')).toEqual({ type: 'view' });
    expect(parseServerMessage('[]')).toBeNull();
  });
});
