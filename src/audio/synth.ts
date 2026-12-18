// Sounds made in code (own work, see ASSETS-LICENSES.md): cat noises and short tunes, rendered
// into samples from a few oscillators and filtered noise. Pure, no DOM, so it is unit-tested.
// The tunes are our own; none of them is a copy of an existing song.

export const SYNTH_SOUNDS = [
  'meow',
  'meow-high',
  'meow-low',
  'purr',
  'hiss',
  'growl',
  'lap',
  'munch',
  'snore',
  'toot',
  'blow',
  'party-tune',
  'harp-1',
  'harp-2',
  'harp-3',
  'harp-solo',
  'band-intro',
  'band-loop',
  'blues-song',
] as const

export type SynthSound = (typeof SYNTH_SOUNDS)[number]

/** Synth sounds a child can pick in the sound block (the others belong to model blocks). */
export const PICKER_SYNTH: readonly SynthSound[] = ['meow', 'purr', 'hiss', 'toot']

export const isSynthSound = (id: string): id is SynthSound =>
  (SYNTH_SOUNDS as readonly string[]).includes(id)

type Wave = 'sine' | 'saw' | 'square' | 'tri'

interface VoiceOpts {
  wave: Wave
  vol: number
  attack?: number
  release?: number
  /** Low-pass cutoff in Hz over the note's normalised time u (0..1). */
  cutoff?: (u: number) => number
  /** Filter damping: lower rings more (0.2..1.4). */
  q?: number
  vibrato?: { rate: number; depth: number }
  /** Amplitude pulsing (a purr, a growl): rate in Hz and depth 0..1. */
  am?: { rate: number; depth: number }
}

interface NoiseOpts {
  vol: number
  attack?: number
  release?: number
  /** Low-pass cutoff in Hz over u. */
  lp?: (u: number) => number
  /** Keep only what is above this cutoff (a hiss). */
  hp?: number
  am?: { rate: number; depth: number }
}

/** A tiny deterministic random source, so every render is the same. */
function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

class Track {
  readonly buf: Float32Array
  readonly rate: number
  private readonly rand: () => number
  constructor(rate: number, seconds: number, seed: number) {
    this.rate = rate
    this.buf = new Float32Array(Math.max(1, Math.ceil(seconds * rate)))
    this.rand = rng(seed)
  }

  private env(t: number, dur: number, attack: number, release: number) {
    const a = attack > 0 ? Math.min(1, t / attack) : 1
    const r = release > 0 ? Math.min(1, (dur - t) / release) : 1
    return Math.max(0, Math.min(a, r))
  }

  /** The filter coefficient for a cutoff, kept stable at any sample rate. */
  private coef(hz: number) {
    const fc = Math.min(Math.max(20, hz), this.rate * 0.2)
    return 2 * Math.sin((Math.PI * fc) / this.rate)
  }

  /** An oscillator with a pitch curve `hz(u)`, mixed into the track. */
  voice(t0: number, dur: number, hz: (u: number) => number, o: VoiceOpts) {
    const start = Math.floor(t0 * this.rate)
    const n = Math.floor(dur * this.rate)
    let phase = 0
    let low = 0
    let band = 0
    const q = o.q ?? 0.7
    for (let i = 0; i < n && start + i < this.buf.length; i++) {
      const t = i / this.rate
      const u = t / dur
      let f = hz(u)
      if (o.vibrato) f *= 1 + o.vibrato.depth * Math.sin(2 * Math.PI * o.vibrato.rate * t)
      phase = (phase + f / this.rate) % 1
      let s: number
      switch (o.wave) {
        case 'sine':
          s = Math.sin(2 * Math.PI * phase)
          break
        case 'saw':
          s = 2 * phase - 1
          break
        case 'square':
          s = phase < 0.5 ? 1 : -1
          break
        default:
          s = 1 - 4 * Math.abs(phase - 0.5)
      }
      if (o.cutoff) {
        const k = this.coef(o.cutoff(u))
        low += k * band
        const high = s - low - q * band
        band += k * high
        s = low
      }
      let g = o.vol * this.env(t, dur, o.attack ?? 0.01, o.release ?? 0.05)
      if (o.am) g *= 1 - o.am.depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * o.am.rate * t))
      this.buf[start + i]! += s * g
    }
  }

  /** Filtered white noise, mixed into the track. */
  noise(t0: number, dur: number, o: NoiseOpts) {
    const start = Math.floor(t0 * this.rate)
    const n = Math.floor(dur * this.rate)
    let low = 0
    let band = 0
    let hl = 0
    let hb = 0
    for (let i = 0; i < n && start + i < this.buf.length; i++) {
      const t = i / this.rate
      const u = t / dur
      let s = this.rand() * 2 - 1
      if (o.hp) {
        const k = this.coef(o.hp)
        hl += k * hb
        const high = s - hl - 0.7 * hb
        hb += k * high
        s = high
      }
      if (o.lp) {
        const k = this.coef(o.lp(u))
        low += k * band
        const high = s - low - 0.7 * band
        band += k * high
        s = low
      }
      let g = o.vol * this.env(t, dur, o.attack ?? 0.005, o.release ?? 0.05)
      if (o.am) g *= 1 - o.am.depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * o.am.rate * t))
      this.buf[start + i]! += s * g
    }
  }

  /** Scales the track so its loudest sample is `peak`. */
  normalise(peak = 0.8): Float32Array {
    let max = 0
    for (const v of this.buf) max = Math.max(max, Math.abs(v))
    if (max > 0) {
      const k = peak / max
      for (let i = 0; i < this.buf.length; i++) this.buf[i]! *= k
    }
    return this.buf
  }
}

// --- building blocks ---------------------------------------------------------------------------

/** "Mi-a-ow": the pitch rises then falls, and the mouth (filter) opens then closes. */
function meow(tr: Track, t0: number, dur: number, base: number, vol = 0.6) {
  tr.voice(t0, dur, (u) => base * (1 + 0.35 * Math.sin(Math.PI * Math.min(1, u * 1.25))), {
    wave: 'saw',
    vol,
    attack: 0.04,
    release: dur * 0.35,
    cutoff: (u) => 500 + 2600 * Math.sin(Math.PI * Math.min(1, u * 1.1)),
    q: 0.35,
    vibrato: { rate: 6, depth: 0.012 },
  })
}

function kick(tr: Track, t0: number, vol = 0.9) {
  tr.voice(t0, 0.28, (u) => 45 + 85 * Math.exp(-u * 8), {
    wave: 'sine',
    vol,
    attack: 0.002,
    release: 0.22,
  })
}

function snare(tr: Track, t0: number, vol = 0.45) {
  tr.noise(t0, 0.16, { vol, lp: () => 6000, release: 0.14 })
  tr.voice(t0, 0.1, () => 190, { wave: 'tri', vol: vol * 0.6, release: 0.08 })
}

function hat(tr: Track, t0: number, vol = 0.15) {
  tr.noise(t0, 0.045, { vol, hp: 6500, release: 0.04 })
}

/** A plucked bass note. */
function bass(tr: Track, t0: number, dur: number, midi: number, vol = 0.5) {
  tr.voice(t0, dur, () => midiHz(midi), {
    wave: 'saw',
    vol,
    attack: 0.005,
    release: dur * 0.5,
    cutoff: (u) => 300 + 900 * Math.exp(-u * 5),
    q: 0.6,
  })
}

/** A mouth-organ note: reedy, with vibrato and a little bend up into the note. */
function harpNote(tr: Track, t0: number, dur: number, midi: number, vol = 0.45) {
  const f = midiHz(midi)
  tr.voice(t0, dur, (u) => f * (1 - 0.04 * Math.pow(Math.max(0, 1 - u * 4), 2)), {
    wave: 'saw',
    vol,
    attack: 0.03,
    release: Math.min(0.12, dur * 0.4),
    cutoff: () => 1900,
    q: 0.5,
    vibrato: { rate: 5.5, depth: 0.012 },
  })
  tr.voice(t0, dur, () => f * 2, {
    wave: 'square',
    vol: vol * 0.12,
    attack: 0.03,
    release: Math.min(0.12, dur * 0.4),
    cutoff: () => 2600,
  })
}

/** Notes as [midi, beats]; 0 is a rest. Returns the time after the last note. */
type Notes = readonly (readonly [number, number])[]
type NoteFn = (t: number, dur: number, midi: number) => void
function play(t0: number, beat: number, notes: Notes, note: NoteFn) {
  let t = t0
  for (const [m, beats] of notes) {
    if (m > 0) note(t, beats * beat * 0.95, m)
    t += beats * beat
  }
  return t
}

// Our own little blues riffs in A (A, C, D, E♭, E, G).
const RIFFS: Record<1 | 2 | 3, Notes> = {
  1: [
    [69, 0.5],
    [72, 0.5],
    [74, 0.5],
    [75, 0.5],
    [76, 1.5],
  ],
  2: [
    [81, 0.75],
    [79, 0.25],
    [76, 0.5],
    [74, 0.5],
    [72, 0.5],
    [69, 1],
  ],
  3: [
    [69, 0.5],
    [69, 0.5],
    [72, 0.75],
    [69, 0.25],
    [76, 0.5],
    [75, 0.5],
    [74, 0.5],
    [69, 1],
  ],
}
const BLUES_BEAT = 60 / 112

/** One bar of a swung shuffle: kick, snare, hats and a walking bass line. */
function shuffleBar(tr: Track, t0: number, beat: number, root: number) {
  const walk = [0, 4, 7, 9, 10, 9, 7, 4]
  for (let i = 0; i < 8; i++) {
    const t = t0 + Math.floor(i / 2) * beat + (i % 2 ? beat * 0.66 : 0)
    bass(tr, t, beat * (i % 2 ? 0.3 : 0.6), root + walk[i]!)
    hat(tr, t)
  }
  for (let b = 0; b < 4; b++) {
    if (b % 2 === 0) kick(tr, t0 + b * beat)
    else snare(tr, t0 + b * beat)
  }
}

// --- the sounds ----------------------------------------------------------------------------------

function render(id: SynthSound, rate: number): Float32Array {
  switch (id) {
    case 'meow': {
      const tr = new Track(rate, 0.8, 1)
      meow(tr, 0, 0.75, 520)
      return tr.normalise()
    }
    case 'meow-high': {
      const tr = new Track(rate, 0.6, 2)
      meow(tr, 0, 0.5, 780)
      return tr.normalise()
    }
    case 'meow-low': {
      const tr = new Track(rate, 1.2, 3)
      meow(tr, 0, 1.1, 330)
      return tr.normalise(0.65)
    }
    case 'purr': {
      const tr = new Track(rate, 2.1, 4)
      for (const [t0, v] of [
        [0, 0.6],
        [1.05, 0.8],
      ] as const) {
        tr.noise(t0, 0.95, {
          vol: v,
          lp: () => 320,
          attack: 0.25,
          release: 0.3,
          am: { rate: 26, depth: 0.85 },
        })
        tr.voice(t0, 0.95, () => 52, {
          wave: 'saw',
          vol: v * 0.5,
          attack: 0.25,
          release: 0.3,
          cutoff: () => 220,
          am: { rate: 26, depth: 0.9 },
        })
      }
      return tr.normalise(0.7)
    }
    case 'hiss': {
      const tr = new Track(rate, 1, 5)
      tr.noise(0, 0.95, { vol: 0.6, hp: 3200, attack: 0.04, release: 0.45 })
      return tr.normalise(0.6)
    }
    case 'growl': {
      const tr = new Track(rate, 0.9, 6)
      tr.voice(0, 0.85, (u) => 95 - 15 * u, {
        wave: 'saw',
        vol: 0.7,
        attack: 0.08,
        release: 0.2,
        cutoff: () => 650,
        am: { rate: 31, depth: 0.6 },
      })
      tr.noise(0, 0.85, { vol: 0.15, lp: () => 900, attack: 0.08, release: 0.2 })
      return tr.normalise()
    }
    case 'lap': {
      const tr = new Track(rate, 0.4, 7)
      for (const t0 of [0, 0.18])
        tr.noise(t0, 0.09, { vol: 0.7, lp: (u) => 2400 - 1900 * u, release: 0.05 })
      return tr.normalise(0.6)
    }
    case 'munch': {
      const tr = new Track(rate, 0.45, 8)
      for (const t0 of [0, 0.2]) {
        tr.noise(t0, 0.12, { vol: 0.7, lp: () => 900, release: 0.08 })
        tr.voice(t0, 0.06, () => 140, { wave: 'tri', vol: 0.3 })
      }
      return tr.normalise(0.6)
    }
    case 'snore': {
      const tr = new Track(rate, 2.1, 9)
      tr.noise(0, 1.2, { vol: 0.4, lp: () => 450, attack: 0.6, release: 0.2 })
      tr.voice(0, 1.2, () => 70, {
        wave: 'saw',
        vol: 0.5,
        attack: 0.6,
        release: 0.2,
        cutoff: () => 280,
        am: { rate: 22, depth: 0.7 },
      })
      tr.noise(1.3, 0.7, { vol: 0.25, lp: () => 1300, attack: 0.1, release: 0.45 })
      return tr.normalise(0.6)
    }
    case 'toot': {
      const tr = new Track(rate, 0.8, 10)
      tr.voice(0, 0.7, (u) => 115 - 30 * u, {
        wave: 'square',
        vol: 0.6,
        attack: 0.02,
        release: 0.15,
        cutoff: () => 850,
        am: { rate: 34, depth: 0.7 },
      })
      return tr.normalise(0.7)
    }
    case 'blow': {
      const tr = new Track(rate, 1.1, 11)
      tr.noise(0, 1.05, {
        vol: 0.6,
        lp: (u) => 900 + 900 * Math.sin(Math.PI * u),
        hp: 250,
        attack: 0.15,
        release: 0.35,
      })
      return tr.normalise(0.6)
    }
    case 'party-tune': {
      // Our own cheerful tune in C (not a known song).
      const beat = 60 / 150
      const tr = new Track(rate, 16 * beat + 0.4, 14)
      const tune: Notes = [
        [67, 0.5],
        [72, 0.5],
        [76, 0.5],
        [79, 1],
        [76, 0.5],
        [77, 0.5],
        [81, 1],
        [79, 0.5],
        [77, 0.5],
        [76, 0.5],
        [74, 0.5],
        [76, 1],
        [72, 0.5],
        [74, 0.5],
        [71, 0.5],
        [72, 2.5],
      ]
      play(0, beat, tune, (t, d, m) =>
        tr.voice(t, d, () => midiHz(m), {
          wave: 'square',
          vol: 0.25,
          attack: 0.01,
          release: d * 0.3,
          cutoff: () => 3000,
        }),
      )
      const roots = [48, 53, 55, 48]
      roots.forEach((r, i) => {
        for (let k = 0; k < 4; k++) bass(tr, (i * 4 + k) * beat, beat * 0.5, r + (k % 2 ? 7 : 0))
      })
      return tr.normalise()
    }
    case 'harp-1':
    case 'harp-2':
    case 'harp-3': {
      const riff = RIFFS[Number(id.slice(-1)) as 1 | 2 | 3]
      const beats = riff.reduce((s, [, b]) => s + b, 0)
      const tr = new Track(rate, beats * BLUES_BEAT + 0.3, 15)
      play(0, BLUES_BEAT, riff, (t, d, m) => harpNote(tr, t, d, m))
      return tr.normalise()
    }
    case 'harp-solo': {
      const parts = [RIFFS[1], RIFFS[3], RIFFS[2]]
      const beats = parts.flat().reduce((s, [, b]) => s + b, 0) + 2
      const tr = new Track(rate, beats * BLUES_BEAT + 0.3, 16)
      let t = 0
      for (const p of parts) t = play(t, BLUES_BEAT, p, (a, d, m) => harpNote(tr, a, d, m))
      harpNote(tr, t, BLUES_BEAT * 2, 69, 0.35)
      harpNote(tr, t, BLUES_BEAT * 2, 76, 0.3)
      return tr.normalise()
    }
    case 'band-intro': {
      // Four count-in clicks, then a snare roll into the groove.
      const beat = 60 / 112
      const tr = new Track(rate, 4 * beat + 0.2, 17)
      for (let b = 0; b < 3; b++) tr.voice(b * beat, 0.05, () => 1500, { wave: 'sine', vol: 0.4 })
      for (let i = 0; i < 4; i++) snare(tr, 3 * beat + (i * beat) / 4, 0.25 + i * 0.08)
      return tr.normalise(0.7)
    }
    case 'band-loop': {
      const tr = new Track(rate, 8 * BLUES_BEAT, 18)
      shuffleBar(tr, 0, BLUES_BEAT, 45)
      shuffleBar(tr, 4 * BLUES_BEAT, BLUES_BEAT, 50)
      return tr.normalise(0.75)
    }
    case 'blues-song': {
      // Meows sung on the blues notes over the shuffle.
      const tr = new Track(rate, 8 * BLUES_BEAT + 0.4, 19)
      shuffleBar(tr, 0, BLUES_BEAT, 45)
      shuffleBar(tr, 4 * BLUES_BEAT, BLUES_BEAT, 45)
      const line: Notes = [
        [69, 1],
        [72, 1],
        [69, 0.5],
        [76, 1.5],
        [74, 1],
        [72, 1],
        [69, 2],
      ]
      play(0, BLUES_BEAT, line, (t, d, m) => meow(tr, t, d, midiHz(m) * 0.75, 0.9))
      return tr.normalise()
    }
  }
}

/** Renders a synth sound at the given sample rate (mono, peak about 0.8). */
export function renderSynth(id: SynthSound, sampleRate: number): Float32Array {
  return render(id, sampleRate)
}
