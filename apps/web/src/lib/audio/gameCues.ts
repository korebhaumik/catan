import type { GameEvent, PlayerId, ResourceMap } from '@catan/game-engine';
import { DICE_SETTLE_MS } from '$lib/effects/flights';
import { playCues, type CueStep } from './mixer';
import type { Cue } from './sounds';

const eventCues: Partial<Record<GameEvent['type'], Cue>> = {
  setupRoadPlaced: 'road',
  roadBuilt: 'road',
  setupSettlementPlaced: 'settlement',
  settlementBuilt: 'settlement',
  cityBuilt: 'city',
  tradeOffered: 'offer',
  tradeAccepted: 'offer',
  tradeCompleted: 'trade',
  maritimeTrade: 'trade',
  tradeDeclined: 'decline',
  tradeCancelled: 'decline',
  devCardBought: 'card',
  devCardPlayed: 'develop',
  knightPlayed: 'develop',
  roadBuildingStarted: 'develop',
  yearOfPlentyUsed: 'develop',
  monopolyUsed: 'develop',
  resourcesDiscarded: 'discard',
  resourceStolen: 'steal',
};

export function playGameCues(events: GameEvent[], viewerId: PlayerId | null) {
  const steps: CueStep[] = [];
  for (const event of events) {
    const own = event.playerId === viewerId;
    const level = own ? 1 : .68;
    const add = (cue: Cue, gap = .16, volume = level) => steps.push({ cue, gap, level: volume });

    switch (event.type) {
      case 'turnStarted':
        add(own ? 'myTurn' : 'otherTurn', .24);
        break;
      case 'diceRolled':
        add('roll', DICE_SETTLE_MS / 1000);
        if (event.data?.total === 7) add('seven', .36, .85);
        break;
      case 'resourcesProduced': {
        const production = event.data?.production as Record<PlayerId, ResourceMap> | undefined;
        if (!production) break;
        const gained = (hand: ResourceMap) => Object.values(hand).some((amount) => amount > 0);
        const ownHand = viewerId ? production[viewerId] : undefined;
        if (ownHand && gained(ownHand)) add('harvest', .27, 1);
        else if (Object.values(production).some(gained)) add('harvest', .27, .45);
        break;
      }
      case 'robberMoved':
        // The engine also logs a follow-up event when nobody can be robbed.
        if (!event.data?.candidates) add('robber', .22);
        break;
      case 'longestRoadChanged':
      case 'largestArmyChanged':
        if (event.data?.holder) add('award', .38);
        break;
      case 'gameWon':
        add(own ? 'win' : 'rivalWin', .7, 1);
        break;
      default: {
        const cue = eventCues[event.type];
        if (cue) add(cue, cue === 'city' || cue === 'develop' ? .29 : .16);
      }
    }
  }
  playCues(steps);
}
