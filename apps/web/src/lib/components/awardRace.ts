export interface AwardRace {
  mine: number;
  target: number;
  held: boolean;
  note: string;
}

/**
 * Progress toward Longest Road or Largest Army. The holder keeps the award on a tie,
 * so a challenger needs one more than the holder, or the award minimum when unclaimed.
 */
export function awardRace(mine: number, holder: { name: string; value: number; isViewer: boolean } | null, minimum: number): AwardRace {
  if (holder?.isViewer) return { mine, target: mine, held: true, note: 'Yours · +2 VP' };
  const target = holder ? holder.value + 1 : minimum;
  const short = Math.max(0, target - mine);
  return {
    mine,
    target,
    held: false,
    note: holder ? `${holder.name} has ${holder.value} · ${short} to take` : `${short} to claim`,
  };
}
