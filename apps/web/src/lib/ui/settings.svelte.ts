import { getContext, setContext } from 'svelte';

export function createSettings() {
  const settings = $state({
    sound: true,
    volume: 65,
    ambience: false,
    reduced: false,
    patterns: false,
    scale: 1,
    particles: true,
    evening: false,
    portrait: 0,
  });
  setContext('catan-ui', settings);
  return settings;
}

export type Settings = ReturnType<typeof createSettings>;
export const getSettings = () => getContext<Settings>('catan-ui');
