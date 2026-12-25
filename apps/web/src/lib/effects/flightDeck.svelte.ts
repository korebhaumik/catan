import type { PlayerId, Resource } from '@catan/game-engine';
import { FLIGHT_MS, type Anchor, type Flight } from './flights';

export interface LiveFlight extends Flight {
  id: number;
  start: { x: number; y: number };
  end: { x: number; y: number };
}

/** Centre of the first visible element for an anchor, in the layout pixels of `layer`. */
export function locate(anchor: string, layer: HTMLElement): { x: number; y: number } | null {
  const frame = layer.getBoundingClientRect();
  // Rects include the interface zoom; the layer is positioned in layout pixels.
  const zoom = frame.width / (layer.offsetWidth || 1) || 1;
  for (const element of document.querySelectorAll(`[data-anchor="${CSS.escape(anchor)}"]`)) {
    const rect = element.getBoundingClientRect();
    if (rect.width && rect.height) {
      return { x: (rect.x + rect.width / 2 - frame.x) / zoom, y: (rect.y + rect.height / 2 - frame.y) / zoom };
    }
  }
  return null;
}

/** Cards in the air, and how many each destination is still waiting for. */
export class FlightDeck {
  live = $state.raw<LiveFlight[]>([]);
  private pending = $state<Partial<Record<Anchor, number>>>({});
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private nextId = 0;

  launch(flights: Flight[], layer: HTMLElement): void {
    const launched: LiveFlight[] = [];
    for (const flight of flights) {
      const start = locate(flight.from, layer);
      const end = locate(flight.to, layer);
      if (!start || !end) continue;
      const live = { ...flight, id: this.nextId++, start, end };
      launched.push(live);
      this.pending[flight.to] = (this.pending[flight.to] ?? 0) + flight.amount;
      const timer = setTimeout(() => {
        this.timers.delete(timer);
        this.pending[flight.to] = Math.max(0, (this.pending[flight.to] ?? 0) - flight.amount);
        this.live = this.live.filter(({ id }) => id !== live.id);
      }, flight.delay + FLIGHT_MS);
      this.timers.add(timer);
    }
    if (launched.length) this.live = [...this.live, ...launched];
  }

  /** Cards already owned but still flying. Displays subtract these until they land. */
  incoming(resource: Resource): number { return this.pending[`hand:${resource}`] ?? 0; }
  incomingFor(player: PlayerId): number { return this.pending[`player:${player}`] ?? 0; }

  incomingDevCards(): number { return this.pending['dev-hand'] ?? 0; }

  clear(): void {
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.live = [];
    this.pending = {};
  }
}
