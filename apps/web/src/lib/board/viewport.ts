type Point = { x: number; y: number };
type Size = { width: number; height: number };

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

export function boardViewBox(board: Size, viewport: Size | undefined, zoom: number, pan: Point): string {
  const { width, height } = viewport ?? { width: 0, height: 0 };
  if (!width || !height) return `${-board.width / 2} ${-board.height / 2} ${board.width} ${board.height}`;

  // Pan is measured in layout pixels; the SVG keeps its centered fit at any aspect ratio.
  const scale = Math.min(width / board.width, height / board.height) * zoom;
  return `${(-width / 2 - pan.x) / scale} ${(-height / 2 - pan.y) / scale} ${width / scale} ${height / scale}`;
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
