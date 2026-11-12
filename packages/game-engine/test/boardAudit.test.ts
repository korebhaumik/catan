import { describe, expect, it } from 'vitest';
import { BOARD_MAP_IDS, createBoard, createRng, getHexNeighbors, supportsBoardMap } from '../src';

describe('independent geometric topology audit', () => {
  const layouts = BOARD_MAP_IDS.flatMap((mapId) =>
    [2, 3, 4, 5, 6].filter((seats) => supportsBoardMap(mapId, seats)).map((seats) => ({ mapId, seats })),
  );

  it.each(layouts)('matches physical hex corners and center-distance neighbors for $mapId/$seats', ({ mapId, seats }) => {
    const board = createBoard(createRng(`geometry-${mapId}-${seats}`), mapId, seats);
    const hexes = Object.values(board.hexes);
    const vertices = Object.values(board.vertices);
    const edges = Object.values(board.edges);
    const neighbors = getHexNeighbors(board.hexes);
    const close = (a: number, b: number) => Math.abs(a - b) < 1e-6;

    for (const hex of hexes) {
      // This oracle uses physical distances, independently of the axial neighbor table.
      const expectedNeighbors = hexes.filter((other) =>
        other.id !== hex.id && close(Math.hypot(other.x - hex.x, other.y - hex.y), Math.sqrt(3)),
      ).map((other) => other.id).sort();
      expect([...(neighbors.get(hex.id) ?? [])].sort()).toEqual(expectedNeighbors);
      const corners = vertices.filter((vertex) => vertex.hexes.includes(hex.id));
      expect(corners).toHaveLength(6);
      expect(vertices.filter((vertex) => close(Math.hypot(vertex.x - hex.x, vertex.y - hex.y), 1))
        .map((vertex) => vertex.id).sort()).toEqual(corners.map((vertex) => vertex.id).sort());
      const boundary = edges.filter((edge) => edge.hexes.includes(hex.id));
      expect(boundary).toHaveLength(6);
      for (const other of expectedNeighbors) {
        expect(boundary.filter((edge) => edge.hexes.includes(other))).toHaveLength(1);
      }
    }
    const pairs = edges.map((edge) => [edge.v1, edge.v2].sort().join('/'));
    expect(new Set(pairs).size).toBe(edges.length);
    for (const edge of edges) {
      const a = board.vertices[edge.v1]!;
      const b = board.vertices[edge.v2]!;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(1, 10);
      expect(a.edges).toContain(edge.id);
      expect(b.edges).toContain(edge.id);
      expect(edge.hexes.length).toBeGreaterThanOrEqual(1);
      expect(edge.hexes.length).toBeLessThanOrEqual(2);
    }
    for (const vertex of vertices) {
      expect(vertex.edges.length).toBeGreaterThanOrEqual(2);
      expect(vertex.edges.length).toBeLessThanOrEqual(3);
      expect(new Set(vertex.edges).size).toBe(vertex.edges.length);
    }
    for (const port of Object.values(board.ports)) {
      expect(board.edges[port.edgeId]!.hexes).toHaveLength(1);
      expect([board.edges[port.edgeId]!.v1, board.edges[port.edgeId]!.v2]).toEqual(port.vertices);
    }
  });
});
