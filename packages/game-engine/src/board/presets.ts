import { DEFAULT_TABLE_SIZE, TABLE_SIZES, type BoardMapId } from '../model/types';

// Columns in each row use odd-row offset coordinates. Dots leave water between land hexes.
export const BOARD_MAPS = {
  classic: { name: 'Classic', seats: [3, 4], rows: null, expandedRows: null },
  expanded: { name: 'Expanded', seats: [5, 6], rows: null, expandedRows: null },
  lagoon: {
    name: 'Lagoon', seats: TABLE_SIZES,
    rows: ['######', '##.##.', '##..##', '##.##.', '######'],
    expandedRows: ['#######', '###.###', '##...##', '###.###', '#######'],
  },
  'long-coast': {
    name: 'Long Coast', seats: TABLE_SIZES,
    rows: ['#####.', '#####.', '.#####', '.#####'],
    expandedRows: ['######..', '######..', '.######.', '.######.', '..######'],
  },
  peninsula: {
    name: 'Peninsula', seats: TABLE_SIZES,
    rows: ['######..', '.#####..', '.#####.#', '.####.#.', '.###....'],
    expandedRows: ['#######..', '.######..', '.######.#', '.#####.#.', '.####....'],
  },
  highlands: {
    name: 'Highlands', seats: TABLE_SIZES,
    rows: ['....##', '.#####', '.#####', '#####.', '.####.', '.###..'],
    expandedRows: ['....###', '.######', '.######', '######.', '.#####.', '.####..'],
  },
} satisfies Record<BoardMapId, {
  name: string;
  seats: readonly number[];
  rows: string[] | null;
  expandedRows: string[] | null;
}>;

export function defaultBoardMap(playerCount: number): BoardMapId {
  return playerCount > DEFAULT_TABLE_SIZE ? 'expanded' : 'classic';
}

export function supportsBoardMap(mapId: BoardMapId, playerCount: number): boolean {
  // The engine has always accepted a two-player Classic game for simulations and replays.
  return (mapId === 'classic' && playerCount === 2) || BOARD_MAPS[mapId]?.seats.some((seats) => seats === playerCount) === true;
}
