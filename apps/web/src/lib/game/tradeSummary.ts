import { canBackOffer, isTradeResponder, type GameView, type PublicPlayer, type TradeOffer } from '@catan/game-engine';

export type TradeTone = 'waiting' | 'accepted' | 'declined' | 'unable' | 'answer';

export interface TradeSummary {
  viewerId: string | null;
  own: boolean;
  proposer: PublicPlayer | undefined;
  responders: PublicPlayer[];
  /** Settlers the viewer can close this deal with right now. */
  partners: PublicPlayer[];
  /** The viewer may accept or decline. */
  canRespond: boolean;
  response: 'accepted' | 'declined' | undefined;
  /** The viewer's own offer, but the cards behind it are gone. Nobody else is told. */
  unpayable: boolean;
  /** The table is waiting for the viewer: an unanswered offer, or a partner to confirm. */
  needsViewer: boolean;
  status: { label: string; tone: TradeTone };
}

/** What one open offer means to the viewer. Uses only public data and the viewer's own hand. */
export function summarizeTrade(view: GameView, trade: TradeOffer): TradeSummary {
  const own = trade.proposer === view.viewerId;
  const responders = view.players.filter((player) => isTradeResponder(view, trade, player.id));
  const response = view.viewerId ? trade.responses[view.viewerId] : undefined;
  const partners = responders.filter((player) => view.legal.commands.some((command) =>
    command.type === 'confirmTrade' && command.offerId === trade.id && command.partnerId === player.id));
  const canRespond = view.phase.kind === 'turn' && responders.some((player) => player.id === view.viewerId);
  const unpayable = own && !!view.me && !canBackOffer(view.me.resources, trade.offer, trade.any);
  const accepted = responders.filter((player) => trade.responses[player.id] === 'accepted').length;

  function status(): TradeSummary['status'] {
    if (own) {
      if (unpayable) return { label: 'Can’t pay', tone: 'unable' };
      if (partners.length) return { label: `${partners.length} accepted`, tone: 'accepted' };
      // Somebody accepted, but asked for a card the viewer does not hold.
      if (accepted) return { label: 'Can’t pay', tone: 'unable' };
      return responders.length && responders.every((player) => trade.responses[player.id] === 'declined')
        ? { label: 'Declined', tone: 'declined' } : { label: 'Waiting', tone: 'waiting' };
    }
    if (response === 'accepted') return { label: 'Accepted', tone: 'accepted' };
    if (response === 'declined') return { label: 'Declined', tone: 'declined' };
    if (canRespond) return { label: 'Your answer', tone: 'answer' };
    return { label: accepted ? `${accepted} accepted` : 'Waiting', tone: accepted ? 'accepted' : 'waiting' };
  }

  const needsViewer = own ? partners.length > 0 : canRespond && response === undefined;
  return {
    viewerId: view.viewerId, own, responders, partners, canRespond, response, unpayable,
    proposer: view.players.find((player) => player.id === trade.proposer),
    needsViewer,
    status: status(),
  };
}

export interface OpenTrade {
  id: string | null;
  /** The viewer chose this state, so only something that needs them may change it. */
  chosen: boolean;
}

/**
 * Which offer shows its details. One at a time keeps the map visible, and an offer the viewer is
 * acting on is never swapped for another one under their finger.
 */
export function nextOpenTrade(current: OpenTrade, ids: readonly string[], needy: readonly string[], seenNeedy: readonly string[]): OpenTrade {
  const present = current.id !== null && ids.includes(current.id);
  if (present && needy.includes(current.id!)) return current;
  const fresh = needy.find((id) => !seenNeedy.includes(id));
  if (fresh) return { id: fresh, chosen: false };
  if (current.chosen && (present || current.id === null)) return current;
  return { id: needy[0] ?? (ids.length === 1 ? ids[0]! : null), chosen: false };
}
