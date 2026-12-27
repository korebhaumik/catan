import { getContext, setContext } from 'svelte';

type InterfaceScale = 'compact' | 'standard' | 'large' | 'extra-large';

export function createSettings() {
  const settings = $state({
    sound: true,
    volume: 65,
    ambience: false,
    reduced: false,
    patterns: false,
    scale: 'compact' as InterfaceScale,
    particles: true,
    evening: false,
    isometric: false,
    portrait: 0,
  });
  setContext('catan-ui', settings);
  return settings;
}

export type Settings = ReturnType<typeof createSettings>;
export const getSettings = () => getContext<Settings>('catan-ui');

/** True when either the game setting or the system asks for less motion. */
export const prefersReducedMotion = (settings: Settings) =>
  settings.reduced || matchMedia('(prefers-reduced-motion: reduce)').matches;
