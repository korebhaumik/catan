import { shuffle } from '../rng';
import type {
  BoardState,
  Edge,
  EdgeId,
  Hex,
  HexId,
  Port,
  PortId,
  Resource,
  RngState,
  Terrain,
  Vertex,
  VertexId,
} from '../model/types';

const HEX_DIRECTIONS: Array<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

const TERRAIN_COUNTS: Record<Terrain, number> = {
  forest: 4,
  hill: 3,
  pasture: 4,
  field: 4,
  mountain: 3,
  desert: 1,
};

const NUMBER_TOKENS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];

const PORT_TYPES: Array<{ ratio: 2 | 3; resource?: Resource }> = [
  { ratio: 3 },
  { ratio: 3 },
  { ratio: 3 },
  { ratio: 3 },
  { ratio: 2, resource: 'wood' },
  { ratio: 2, resource: 'brick' },
  { ratio: 2, resource: 'sheep' },
  { ratio: 2, resource: 'wheat' },
  { ratio: 2, resource: 'ore' },
];

export const TERRAIN_RESOURCE: Record<Exclude<Terrain, 'desert'>, Resource> = {
  forest: 'wood',
  hill: 'brick',
  pasture: 'sheep',
  field: 'wheat',
  mountain: 'ore',
};

function hexId(q: number, r: number): HexId {
  return `h:${q},${r}`;
}

function roundKey(value: number): string {
  return (Math.round(value * 1_000_000) / 1_000_000).toFixed(6);
}

function vertexKey(x: number, y: number): string {
  return `v:${roundKey(x)},${roundKey(y)}`;
}

function edgeKey(a: VertexId, b: VertexId): string {
  return a < b ? `e:${a}|${b}` : `e:${b}|${a}`;
}

function buildBaseTopology(): {
  hexes: Hex[];
  vertices: Vertex[];
  edges: Edge[];
} {
  const hexes: Hex[] = [];
  const vertexByKey = new Map<string, { x: number; y: number; hexes: Set<HexId> }>();
  const edgeByKey = new Map<string, { v1: VertexId; v2: VertexId; hexes: Set<HexId> }>();
  const cornerVertexKeys = new Map<HexId, string[]>();

  for (let q = -2; q <= 2; q += 1) {
    for (let r = -2; r <= 2; r += 1) {
      if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > 2) continue;
      const id = hexId(q, r);
      const x = Math.sqrt(3) * (q + r / 2);
      const y = 1.5 * r;
      hexes.push({ id, q, r, x, y, terrain: 'desert', token: null });

      const cornerKeys: string[] = [];
      for (let corner = 0; corner < 6; corner += 1) {
        const angle = (Math.PI / 180) * (60 * corner + 30);
        const cornerX = x + Math.cos(angle);
        const cornerY = y + Math.sin(angle);
        const key = vertexKey(cornerX, cornerY);
        cornerKeys.push(key);
        const existing = vertexByKey.get(key);
        if (existing) {
          existing.hexes.add(id);
        } else {
          vertexByKey.set(key, { x: cornerX, y: cornerY, hexes: new Set([id]) });
        }
      }
      cornerVertexKeys.set(id, cornerKeys);
    }
  }

  const sortedVertexKeys = [...vertexByKey.keys()].sort((left, right) => {
    const a = vertexByKey.get(left);
    const b = vertexByKey.get(right);
    if (!a || !b) return 0;
    if (a.y !== b.y) return a.y - b.y;
    return a.x - b.x;
  });

  const vertexIdByKey = new Map<string, VertexId>();
  const vertices: Vertex[] = [];
  sortedVertexKeys.forEach((key, index) => {
    const value = vertexByKey.get(key);
    if (!value) return;
    const id = `v${index}`;
    vertexIdByKey.set(key, id);
    vertices.push({
      id,
      x: value.x,
      y: value.y,
      hexes: [...value.hexes],
      edges: [],
    });
  });

  for (const hex of hexes) {
    const corners = cornerVertexKeys.get(hex.id);
    if (!corners) continue;
    for (let index = 0; index < 6; index += 1) {
      const a = vertexIdByKey.get(corners[index] as string);
      const b = vertexIdByKey.get(corners[(index + 1) % 6] as string);
      if (!a || !b) continue;
      const key = edgeKey(a, b);
      const existing = edgeByKey.get(key);
      if (existing) {
        existing.hexes.add(hex.id);
      } else {
        edgeByKey.set(key, { v1: a, v2: b, hexes: new Set([hex.id]) });
      }
    }
  }

  const sortedEdgeKeys = [...edgeByKey.keys()].sort((left, right) => {
    const a = edgeByKey.get(left);
    const b = edgeByKey.get(right);
    if (!a || !b) return 0;
    const a1 = Number(a.v1.slice(1));
    const a2 = Number(a.v2.slice(1));
    const b1 = Number(b.v1.slice(1));
    const b2 = Number(b.v2.slice(1));
    const aMin = Math.min(a1, a2);
    const bMin = Math.min(b1, b2);
    if (aMin !== bMin) return aMin - bMin;
    return Math.max(a1, a2) - Math.max(b1, b2);
  });

  const edges: Edge[] = [];
  sortedEdgeKeys.forEach((key, index) => {
    const value = edgeByKey.get(key);
    if (!value) return;
    const id = `e${index}`;
    edges.push({ id, v1: value.v1, v2: value.v2, hexes: [...value.hexes] });
    const v1 = vertices.find((vertex) => vertex.id === value.v1);
    const v2 = vertices.find((vertex) => vertex.id === value.v2);
    v1?.edges.push(id);
    v2?.edges.push(id);
  });

  return { hexes, vertices, edges };
}

function hexNeighbors(hexes: Hex[]): Map<HexId, HexId[]> {
  const byCoord = new Map<string, HexId>();
  for (const hex of hexes) byCoord.set(`${hex.q},${hex.r}`, hex.id);
  const result = new Map<HexId, HexId[]>();
  for (const hex of hexes) {
    const neighbors: HexId[] = [];
    for (const [dq, dr] of HEX_DIRECTIONS) {
      const neighbor = byCoord.get(`${hex.q + dq},${hex.r + dr}`);
      if (neighbor) neighbors.push(neighbor);
    }
    result.set(hex.id, neighbors);
  }
  return result;
}

function hasAdjacentRedNumbers(hexes: Hex[]): boolean {
  const byId = new Map(hexes.map((hex) => [hex.id, hex]));
  const neighbors = hexNeighbors(hexes);
  for (const hex of hexes) {
    if (hex.token !== 6 && hex.token !== 8) continue;
    for (const neighborId of neighbors.get(hex.id) ?? []) {
      const neighbor = byId.get(neighborId);
      if (neighbor && (neighbor.token === 6 || neighbor.token === 8)) return true;
    }
  }
  return false;
}

function assignTerrain(rng: RngState, hexes: Hex[]): void {
  const terrains: Terrain[] = [];
  for (const [terrain, count] of Object.entries(TERRAIN_COUNTS) as Array<[Terrain, number]>) {
    for (let index = 0; index < count; index += 1) terrains.push(terrain);
  }
  const shuffled = shuffle(rng, terrains);
  hexes.forEach((hex, index) => {
    hex.terrain = shuffled[index] as Terrain;
  });
}

function assignNumbers(rng: RngState, hexes: Hex[]): void {
  const nonDesert = hexes.filter((hex) => hex.terrain !== 'desert');
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const tokens = shuffle(rng, NUMBER_TOKENS);
    nonDesert.forEach((hex, index) => {
      hex.token = tokens[index] ?? null;
    });
    if (!hasAdjacentRedNumbers(hexes)) return;
  }
  // The fallback is deterministic and still valid for the rare pathological seed.
  nonDesert.forEach((hex, index) => {
    hex.token = NUMBER_TOKENS[index] ?? null;
  });
}

function coastalEdges(edges: Edge[]): Edge[] {
  return edges.filter((edge) => edge.hexes.length === 1);
}

function assignPorts(rng: RngState, hexes: Hex[], vertices: Vertex[], edges: Edge[]): Record<PortId, Port> {
  const coast = coastalEdges(edges);
  const midpoint = (edge: Edge): { x: number; y: number } => {
    const v1 = vertices.find((vertex) => vertex.id === edge.v1);
    const v2 = vertices.find((vertex) => vertex.id === edge.v2);
    if (!v1 || !v2) return { x: 0, y: 0 };
    return { x: (v1.x + v2.x) / 2, y: (v1.y + v2.y) / 2 };
  };
  const sortedCoast = [...coast].sort((left, right) => {
    const a = midpoint(left);
    const b = midpoint(right);
    return Math.atan2(a.y, a.x) - Math.atan2(b.y, b.x);
  });
  const selected = Array.from({ length: 9 }, (_, index) => {
    const coastIndex = Math.floor((index * sortedCoast.length) / 9);
    return sortedCoast[coastIndex];
  }).filter((edge): edge is Edge => Boolean(edge));

  const portTypes = shuffle(rng, PORT_TYPES);
  const ports: Record<PortId, Port> = {};
  selected.forEach((edge, index) => {
    const type = portTypes[index];
    if (!type) return;
    const mid = midpoint(edge);
    const port: Port = {
      id: `p${index}`,
      edgeId: edge.id,
      vertices: [edge.v1, edge.v2],
      ratio: type.ratio,
      x: mid.x,
      y: mid.y,
    };
    if (type.resource) port.resource = type.resource;
    ports[port.id] = port;
  });
  return ports;
}

export function createBoard(rng: RngState): BoardState {
  const { hexes, vertices, edges } = buildBaseTopology();
  assignTerrain(rng, hexes);
  assignNumbers(rng, hexes);
  const ports = assignPorts(rng, hexes, vertices, edges);

  const hexesById: Record<HexId, Hex> = {};
  for (const hex of hexes) hexesById[hex.id] = hex;
  const verticesById: Record<VertexId, Vertex> = {};
  for (const vertex of vertices) verticesById[vertex.id] = vertex;
  const edgesById: Record<EdgeId, Edge> = {};
  for (const edge of edges) edgesById[edge.id] = edge;

  const desert = hexes.find((hex) => hex.terrain === 'desert') ?? hexes[0];
  if (!desert) throw new Error('Board generation produced no hexes');

  return {
    hexes: hexesById,
    vertices: verticesById,
    edges: edgesById,
    ports,
    buildings: {},
    roads: {},
    robberHex: desert.id,
  };
}

export function getHexNeighbors(hexes: Record<HexId, Hex>): Map<HexId, HexId[]> {
  return hexNeighbors(Object.values(hexes));
}
