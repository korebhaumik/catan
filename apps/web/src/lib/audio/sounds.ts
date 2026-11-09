export type Voice =
  | { at: number; duration: number; level: number; wave: OscillatorType; from: number; to: number }
  | { at: number; duration: number; level: number; band: number };

function tone(at: number, duration: number, from: number, level = .14, wave: OscillatorType = 'triangle', to = from): Voice {
  return { at, duration, level, wave, from, to };
}

function noise(at: number, duration: number, band: number, level = .16): Voice {
  return { at, duration, band, level };
}

function notes(pitches: number[], step = .082, level = .13): Voice[] {
  return pitches.map((pitch, index) => tone(index * step, .17, pitch, level));
}

export const sounds = {
  launch: notes([261.63, 392, 523.25], .09),
  ready: notes([392, 587.33, 783.99], .068),
  myTurn: [...notes([392, 523.25, 659.25], .07), tone(.145, .23, 261.63, .075, 'sine')],
  otherTurn: notes([329.63, 440], .09, .095),
  clock: [tone(0, .07, 622.25, .1, 'sine'), tone(.15, .08, 622.25, .1, 'sine')],

  roll: [
    ...[0, .048, .093, .136, .175, .214, .252].flatMap((at, index) => [
      noise(at, .042, 760 + (index % 3) * 520, .18),
      tone(at, .044, 230 + (index % 2) * 115, .11, 'sine', 140),
    ]),
    noise(.305, .07, 490, .22), tone(.305, .105, 190, .17, 'triangle', 92),
    noise(.34, .045, 840, .14),
  ],
  harvest: notes([523.25, 659.25, 783.99, 1046.5], .061, .11),
  road: [noise(0, .064, 620), tone(.005, .1, 193, .18, 'triangle', 96), noise(.085, .065, 1180)],
  settlement: [
    noise(0, .08, 720), tone(0, .12, 220, .19, 'triangle', 116),
    noise(.087, .055, 1160), tone(.11, .16, 349.23), tone(.18, .22, 523.25),
  ],
  city: [
    noise(0, .1, 460, .24), tone(0, .21, 155, .22, 'triangle', 78),
    tone(.1, .26, 261.63), tone(.17, .25, 392), tone(.22, .34, 523.25),
  ],

  offer: [noise(0, .083, 2100, .13), ...notes([440, 659.25], .085, .09)],
  trade: [
    ...notes([587.33, 739.99, 987.77], .063),
    tone(.14, .22, 1567.98, .05, 'sine'), tone(.14, .22, 293.66, .06, 'sine'),
  ],
  decline: notes([293.66, 220], .08, .095),
  card: [noise(0, .13, 2350, .19), noise(.087, .075, 1100, .14), tone(.095, .17, 493.88, .1)],
  develop: notes([293.66, 440, 587.33, 739.99], .08, .11),

  seven: [tone(0, .32, 174.61, .14), tone(.065, .36, 233.08, .11, 'triangle', 207.65)],
  robber: [noise(0, .13, 520, .19), tone(.025, .24, 246.94, .13, 'triangle', 123.47)],
  discard: [noise(0, .12, 1520, .16), noise(.09, .09, 940, .12), tone(.1, .12, 207.65, .085, 'sine')],
  steal: [noise(0, .12, 1860, .16), tone(.015, .24, 392, .12, 'triangle', 164.81)],
  award: [...notes([392, 523.25, 659.25, 783.99], .075), tone(.21, .31, 261.63, .09, 'sine')],
  win: [
    ...notes([392, 523.25, 659.25, 783.99, 659.25, 1046.5], .115),
    tone(.1, .4, 130.81, .1), tone(.45, .48, 261.63, .1),
    tone(.58, .55, 523.25, .085), tone(.58, .55, 659.25, .085),
  ],
  rivalWin: notes([261.63, 349.23, 392, 523.25], .15, .1),
  error: [tone(0, .13, 158, .1, 'triangle', 108), tone(.11, .1, 117, .09, 'triangle', 83)],
} satisfies Record<string, Voice[]>;

export type Cue = keyof typeof sounds;
