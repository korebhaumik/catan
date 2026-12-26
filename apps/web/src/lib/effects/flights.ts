import { RESOURCES, TERRAIN_RESOURCE, type GameEvent, type GameView, type PlayerId, type Resource, type ResourceMap } from '@catan/game-engine';

/** A place on screen a card can leave from or land on. Elements opt in with `data-anchor`. */
export type Anchor = `hex:${string}` | `hand:${Resource}` | `player:${PlayerId}` | 'dev-hand' | 'bank';

export interface Flight {
  face: Resource | 'back' | 'devBack';
  from: Anchor;
  to: Anchor;
  /** Milliseconds after the snapshot arrives. */
  delay: number;
  /** Cards this flight stands for. Large transfers are drawn as a few cards. */
  amount: number;
}

/** Time from a roll to its settled dice. Production waits for it. */
export const DICE_SETTLE_MS = 620;
export const FLIGHT_MS = 620;
const STAGGER_MS = 85;
const MAX_CARDS = 4;

type Counted = Partial<Record<Resource, number>>;

/**
 * Turn the events between two snapshots into card flights. Only public counts and the viewer's own
 * cards are used, so a rival's hidden card always travels face down.
 */
export function planFlights(events: readonly GameEvent[], before: GameView, after: GameView): Flight[] {
  const flights: Flight[] = [];
  const viewer = after.viewerId;
  const rolled = events.some((event) => event.type === 'diceRolled');
  let wait = 0;

  const hold = (player: PlayerId, resource: Resource): Anchor => player === viewer ? `hand:${resource}` : `player:${player}`;
  function send(face: Flight['face'], count: number, from: Anchor, to: Anchor) {
    const cards = Math.min(count, MAX_CARDS);
    for (let index = 0; index < cards; index++) {
      flights.push({ face, from, to, delay: wait, amount: index === cards - 1 ? count - index : 1 });
      wait += STAGGER_MS;
    }
  }
  function sendAll(resources: Counted, from: (resource: Resource) => Anchor, to: (resource: Resource) => Anchor) {
    for (const resource of RESOURCES) send(resource, resources[resource] ?? 0, from(resource), to(resource));
  }
  const change = (player: PlayerId) =>
    (after.players.find(({ id }) => id === player)?.resourceCount ?? 0)
    - (before.players.find(({ id }) => id === player)?.resourceCount ?? 0);

  for (const event of events) {
    const actor = event.playerId;
    if (!actor) continue;
    switch (event.type) {
      case 'resourcesProduced': {
        wait = Math.max(wait, rolled ? DICE_SETTLE_MS + 120 : 0);
        sendProduction(event);
        break;
      }
      case 'setupSettlementPlaced': {
        const granted = event.data?.granted as Counted | undefined;
        const vertex = after.board.vertices[String(event.data?.vertexId)];
        if (!granted || !vertex) break;
        const left = { ...granted };
        wait = Math.max(wait, 420);
        for (const id of vertex.hexes) {
          const terrain = after.board.hexes[id]?.terrain;
          const resource = terrain && terrain !== 'desert' ? TERRAIN_RESOURCE[terrain] : undefined;
          if (!resource || !left[resource]) continue;
          left[resource] -= 1;
          send(resource, 1, `hex:${id}`, hold(actor, resource));
        }
        break;
      }
      case 'resourceStolen': {
        const known = event.data as { victimId?: PlayerId; resource?: Resource } | undefined;
        // Bystanders are not told who lost the card in data, but hand sizes are public.
        const victim = known?.victimId ?? after.players.find(({ id }) => id !== actor && change(id) === -1)?.id;
        if (!victim) break;
        const resource = known?.resource;
        if (resource) send(resource, 1, hold(victim, resource), hold(actor, resource));
        else send('back', 1, `player:${victim}`, `player:${actor}`);
        break;
      }
      case 'resourcesDiscarded': {
        if (actor === viewer && before.me && after.me) {
          const held = before.me.resources, kept = after.me.resources;
          sendAll(Object.fromEntries(RESOURCES.map((resource) => [resource, Math.max(0, held[resource] - kept[resource])])),
            (resource) => hold(actor, resource), () => 'bank');
        } else send('back', Number(event.data?.count ?? 0), `player:${actor}`, 'bank');
        break;
      }
      // Cards move when the proposer picks a partner; the event belongs to that partner.
      case 'tradeCompleted': {
        const trade = before.trades.find(({ id }) => id === event.data?.tradeId);
        if (!trade) break;
        // The event names the cards that really moved; the offer may have left some of them open.
        const { offer = trade.offer, request = trade.request } = (event.data ?? {}) as { offer?: ResourceMap; request?: ResourceMap };
        sendAll(offer, (resource) => hold(trade.proposer, resource), (resource) => hold(actor, resource));
        sendAll(request, (resource) => hold(actor, resource), (resource) => hold(trade.proposer, resource));
        break;
      }
      case 'maritimeTrade': {
        const { give, receive, ratio } = event.data as { give: Resource; receive: Resource; ratio: number };
        send(give, ratio, hold(actor, give), 'bank');
        wait += STAGGER_MS * 2;
        send(receive, 1, 'bank', hold(actor, receive));
        break;
      }
      case 'yearOfPlentyUsed': {
        for (const resource of (event.data?.resources ?? []) as Resource[]) send(resource, 1, 'bank', hold(actor, resource));
        break;
      }
      case 'monopolyUsed': {
        const resource = event.data?.resource as Resource | undefined;
        if (!resource) break;
        for (const { id } of after.players) {
          if (id !== actor) send(resource, Math.max(0, -change(id)), hold(id, resource), hold(actor, resource));
        }
        break;
      }
      case 'devCardBought':
        send('devBack', 1, 'bank', actor === viewer ? 'dev-hand' : `player:${actor}`);
        break;
    }
  }
  return flights;

  function sendProduction(event: GameEvent) {
    const production = event.data?.production as Record<PlayerId, ResourceMap> | undefined;
    const dice = event.data?.dice as [number, number] | undefined;
    if (!production || !dice) return;
    const left = structuredClone(production);
    for (const hex of Object.values(after.board.hexes)) {
      if (hex.token !== dice[0] + dice[1] || hex.terrain === 'desert' || hex.id === before.board.robberHex) continue;
      const resource = TERRAIN_RESOURCE[hex.terrain];
      for (const [id, building] of Object.entries(before.board.buildings)) {
        if (!after.board.vertices[id]?.hexes.includes(hex.id)) continue;
        const hand = left[building.playerId];
        // A short bank can pay out less than the board promises.
        const count = Math.min(hand?.[resource] ?? 0, building.kind === 'city' ? 2 : 1);
        if (!hand || !count) continue;
        hand[resource] -= count;
        send(resource, count, `hex:${hex.id}`, hold(building.playerId, resource));
      }
    }
  }
}
