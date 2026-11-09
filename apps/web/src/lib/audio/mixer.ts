import { sounds, type Cue, type Voice } from './sounds';

export interface AudioOptions {
  sound: boolean;
  volume: number;
  ambience: boolean;
}

interface Mix {
  context: AudioContext;
  master: GainNode;
  noise: AudioBuffer;
  nextCueAt: number;
}

export interface CueStep {
  cue: Cue;
  gap: number;
  level: number;
}

let options: AudioOptions = { sound: false, volume: 65, ambience: false };
let mix: Mix | undefined;
let resuming: Promise<void> | undefined;
let releaseAmbience: (() => void) | undefined;
let generation = 0;
const effects = new Set<() => void>();

export function configureAudio({ sound, volume, ambience }: AudioOptions) {
  options = { sound, volume, ambience };
  syncMix();
}

function audible() {
  return options.sound && options.volume > 0 && !document.hidden;
}

function syncMix() {
  if (!mix) return;
  const { context, master } = mix;
  const enabled = audible();
  const volume = enabled ? options.volume / 100 : 0;
  master.gain.setTargetAtTime(volume, context.currentTime, .025);
  if (!enabled) stopEffects();
  if (enabled && options.ambience && context.state === 'running') {
    releaseAmbience ??= startAmbience(mix);
  } else if (releaseAmbience) {
    releaseAmbience();
    releaseAmbience = undefined;
  }
}

function makeMix(): Mix {
  const context = new AudioContext();
  const master = context.createGain();
  master.gain.value = options.volume / 100;
  const output = context.createDynamicsCompressor();
  output.threshold.value = -18;
  output.ratio.value = 4;
  master.connect(output).connect(context.destination);

  const noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate);
  const samples = noise.getChannelData(0);
  // A separate noise generator keeps sound playback independent of game randomness.
  let seed = 72189;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    samples[i] = seed / 2147483648 - 1;
  }
  context.addEventListener('statechange', syncMix);
  return { context, master, noise, nextCueAt: 0 };
}

/** Called synchronously from a pointer or keyboard gesture for Safari autoplay. */
export function unlockAudio() {
  if (!audible() || typeof AudioContext === 'undefined') return;
  try {
    mix ??= makeMix();
    const { context } = mix;
    if (context.state === 'running') {
      syncMix();
      return;
    }
    if (!resuming) {
      resuming = context.resume()
        .then(syncMix)
        .catch(() => {})
        .finally(() => { resuming = undefined; });
    }
  } catch {
    // Leave the game playable on devices without Web Audio.
  }
}

export function bindAudioGestures() {
  function unlock(event: Event) {
    if (event.isTrusted) unlockAudio();
  }
  window.addEventListener('pointerup', unlock, true);
  window.addEventListener('click', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('visibilitychange', syncMix);
  return () => {
    window.removeEventListener('pointerup', unlock, true);
    window.removeEventListener('click', unlock, true);
    window.removeEventListener('keydown', unlock, true);
    document.removeEventListener('visibilitychange', syncMix);
    configureAudio({ ...options, sound: false });
  };
}

export function stopEffects() {
  generation++;
  if (mix) mix.nextCueAt = 0;
  for (const stop of effects) stop();
  effects.clear();
}

export function playCue(cue: Cue) {
  playCues([{ cue, gap: .12, level: 1 }]);
}

export function playCues(steps: CueStep[]) {
  if (!mix || !audible() || steps.length === 0) return;
  const current = mix;
  if (current.context.state === 'running') {
    schedule(current, steps);
    return;
  }

  // Keep a cue from the unlocking click, while dropping events from a suspended tab.
  const epoch = generation;
  const requestedAt = performance.now();
  void resuming?.then(() => {
    if (generation === epoch && current.context.state === 'running' && audible() &&
      performance.now() - requestedAt < 500) {
      schedule(current, steps);
    }
  });
}

function schedule(current: Mix, steps: CueStep[]) {
  const now = current.context.currentTime;
  let start = Math.max(now + .012, Math.min(current.nextCueAt, now + .55));
  for (const { cue, gap, level } of steps) {
    for (const voice of sounds[cue]) playVoice(current, voice, start + voice.at, level);
    start += gap;
  }
  current.nextCueAt = start;
}

function playVoice({ context, master, noise }: Mix, voice: Voice, start: number, level: number) {
  const envelope = context.createGain();
  const end = start + voice.duration;
  envelope.gain.setValueAtTime(.0001, start);
  envelope.gain.exponentialRampToValueAtTime(voice.level * level, start + .008);
  envelope.gain.exponentialRampToValueAtTime(.0001, end);
  envelope.connect(master);

  let source: AudioScheduledSourceNode;
  let filter: BiquadFilterNode | undefined;
  if ('band' in voice) {
    const burst = context.createBufferSource();
    burst.buffer = noise;
    filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = voice.band;
    filter.Q.value = .85;
    burst.connect(filter).connect(envelope);
    source = burst;
    burst.start(start, (start * 3.31) % (noise.duration - 1));
  } else {
    const oscillator = context.createOscillator();
    oscillator.type = voice.wave;
    oscillator.frequency.setValueAtTime(voice.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(voice.to, end);
    oscillator.connect(envelope);
    source = oscillator;
    oscillator.start(start);
  }

  function stop() { source.stop(); }
  source.onended = () => {
    effects.delete(stop);
    source.disconnect();
    filter?.disconnect();
    envelope.disconnect();
  };
  effects.add(stop);
  source.stop(end + .015);
}

function startAmbience({ context, master, noise }: Mix) {
  const surf = context.createBufferSource();
  surf.buffer = noise;
  surf.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 440;
  filter.Q.value = .4;
  const tide = context.createGain();
  tide.gain.value = .055;
  const swell = context.createOscillator();
  swell.type = 'sine';
  swell.frequency.value = .16;
  const depth = context.createGain();
  depth.gain.value = .043;
  const fade = context.createGain();
  const now = context.currentTime;
  fade.gain.setValueAtTime(0, now);
  fade.gain.linearRampToValueAtTime(1, now + .6);
  surf.connect(filter).connect(tide).connect(fade).connect(master);
  swell.connect(depth).connect(tide.gain);
  surf.start();
  swell.start();

  return () => {
    const now = context.currentTime;
    fade.gain.cancelScheduledValues(now);
    fade.gain.setTargetAtTime(0, now, .045);
    surf.stop(now + .2);
    swell.stop(now + .2);
    surf.onended = () => {
      surf.disconnect();
      swell.disconnect();
      filter.disconnect();
      depth.disconnect();
      tide.disconnect();
      fade.disconnect();
    };
  };
}
