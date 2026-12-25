type Point = { x: number; y: number };
type Size = { width: number; height: number };
/** Layout pixels covered by floating UI on each side of the map. */
export type Insets = { top: number; right: number; bottom: number; left: number };

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export const BOARD_RADIUS = 62;
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 3.5;
const PAN_LIMIT = .48;

export function boardDimensions(vertices: readonly Point[]): Size {
  return {
    width: Math.max(724, 2 * Math.ceil(BOARD_RADIUS * Math.max(...vertices.map(({ x }) => Math.abs(x)))) + 186),
    height: Math.max(660, 2 * Math.ceil(BOARD_RADIUS * Math.max(...vertices.map(({ y }) => Math.abs(y)))) + 164),
  };
}

/** Centre of the uncovered part of the map, measured from the viewport centre. */
export function safeCenter(insets: Insets): Point {
  return { x: (insets.left - insets.right) / 2, y: (insets.top - insets.bottom) / 2 };
}

export function boardViewBox(board: Size, viewport: Size | undefined, zoom: number, pan: Point, insets: Insets = NO_INSETS): string {
  const { width, height } = viewport ?? { width: 0, height: 0 };
  if (!width || !height) return `${-board.width / 2} ${-board.height / 2} ${board.width} ${board.height}`;

  // The map covers the whole viewport, but the board is fitted to the part the floating UI leaves free.
  // Pan is measured in layout pixels. Never let the UI squeeze the board below a third of the viewport.
  const freeWidth = Math.max(width / 3, width - insets.left - insets.right);
  const freeHeight = Math.max(height / 3, height - insets.top - insets.bottom);
  const scale = Math.min(freeWidth / board.width, freeHeight / board.height) * zoom;
  const center = safeCenter(insets);
  return `${(-width / 2 - center.x - pan.x) / scale} ${(-height / 2 - center.y - pan.y) / scale} ${width / scale} ${height / scale}`;
}

export function constrainPan(pan: Point, viewport: Size, zoom: number): Point {
  const limitX = viewport.width * zoom * PAN_LIMIT;
  const limitY = viewport.height * zoom * PAN_LIMIT;
  return {
    x: Math.max(-limitX, Math.min(pan.x, limitX)),
    y: Math.max(-limitY, Math.min(pan.y, limitY)),
  };
}

export function zoomAt(zoom: number, next: number, pan: Point, anchor: Point): { zoom: number; pan: Point } {
  const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, next));
  const ratio = clamped / zoom;
  return {
    zoom: clamped,
    pan: {
      x: anchor.x + (pan.x - anchor.x) * ratio,
      y: anchor.y + (pan.y - anchor.y) * ratio,
    },
  };
}
