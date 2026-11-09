import { createGame } from '@catan/game-engine';
import { expect, it } from 'vitest';
import { mapPortVertices } from './portVertices';

it('maps each harbor to the two vertices of its coastal edge', () => {
  for (const seed of ['fixed-harbor', 'another-coast', 'island-42']) {
    const { board } = createGame({
      seed,
      players: [
        { id: 'one', name: 'Ada', color: 'red', isBot: false },
        { id: 'two', name: 'Boris', color: 'blue', isBot: true },
      ],
    });
    expect(Object.values(board.ports)).toHaveLength(9);
    for (const port of Object.values(board.ports)) {
      const edge = board.edges[port.edgeId];
      const [first, second] = mapPortVertices(port, (id) => board.vertices[id]);
      expect(edge.hexes).toHaveLength(1);
      expect(first.id).not.toBe(second.id);
      expect([first.id, second.id].sort()).toEqual([edge.v1, edge.v2].sort());
      expect(first.hexes).toContain(edge.hexes[0]);
      expect(second.hexes).toContain(edge.hexes[0]);
    }
  }
});
