import type { Port, VertexId } from '@catan/game-engine';

export function mapPortVertices<T>(port: Port, lookup: (id: VertexId) => T): [T, T] {
  const [first, second] = port.vertices;
  return [lookup(first), lookup(second)];
}
