// Instrument sounds made in code (own work, see ASSETS-LICENSES.md): plucked strings, a bowed
// violin, a silly horn, drums, a cheering crowd, animal noises and short backing grooves. Pure, no DOM, so it is
// unit-tested. Strings use the Karplus-Strong method (a noise burst in a short delay line that
// is averaged as it loops). The chords and grooves are plain building blocks, not songs.
import { midiHz } from './synth'

export const INSTRUMENTS = [
  'acoustic',
  'electric',
  'power',
  'bass',
  'banjo',
  'ukulele',
  'horn',
  // Added after the others: render seeds use the list position, so new ones go at the end.
  'violin',
] as const
export type Instrument = (typeof INSTRUMENTS)[number]

/**
 * How the chord is played: one strum, a strum pattern, picked notes one by one, a galloping
 * pattern, the chord and then a step up or down, or (the violin) one bow stroke: a slow soft
 * one, a middle one or a fast loud one.
 */
export const STYLES = [
  'strum',
  'rhythm',
  'pick',
  'gallop',
  'slideUp',
  'slideDown',
  'bowSoft',
  'bowMid',
  'bowLoud',
] as const
export type Style = (typeof STYLES)[number]

/** Chords by number (0..4), and the open strings (-1) when no chord is chosen. */
const CHORDS: readonly (readonly number[])[] = [
  [48, 52, 55, 60, 64], // C
  [43, 47, 50, 55, 59, 67], // G
  [45, 52, 57, 60, 64], // A minor
  [41, 48, 53, 57, 60, 65], // F
  [40, 47, 52, 55, 59, 64], // E minor
]
const OPEN = [40, 45, 50, 55, 59, 64]
export const CHORD_COUNT = CHORDS.length

/** Fixed sounds of the guitar's blocks. */
export const MADE_SOUNDS = [
  'drum-big',
  'drum-snare',
  'drum-cymbal',
  'drum-buzz',
  'cheer',
  'woof',
  'quack',
  'moo',
  'baa',
  'scratch',
  'groove-1',
  'groove-2',
  'groove-3',
] as const
export type MadeSound = (typeof MADE_SOUNDS)[number]

/** The sound id of an instrument playing a chord (0..4) or the open strings (null). */
export const instrumentId = (inst: Instrument, style: Style, chord: number | null) =>
  `inst:${inst}:${style}:${chord === null ? 'open' : Math.max(0, Math.min(CHORD_COUNT - 1, chord))}`

export function parseInstrumentId(
  id: string,
): { inst: Instrument; style: Style; chord: number | null } | null {
  const m = /^inst:([a-z]+):([a-zA-Z]+):(open|\d)$/.exec(id)
  if (!m) return null
  const inst = m[1] as Instrument
  const style = m[2] as Style
  if (!INSTRUMENTS.includes(inst) || !STYLES.includes(style)) return null
  const chord = m[3] === 'open' ? null : Number(m[3])
  if (chord !== null && chord >= CHORD_COUNT) return null
  return { inst, style, chord }
}

/** True for every sound this module makes. */
export const isMadeSound = (id: string): boolean =>
  (MADE_SOUNDS as readonly string[]).includes(id) || parseInstrumentId(id) !== null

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

class Buf {
  readonly s: Float32Array
  readonly rate: number
  readonly rand: () => number
  constructor(rate: number, seconds: number, seed: number) {
    this.rate = rate
    this.s = new Float32Array(Math.max(1, Math.ceil(seconds * rate)))
    this.rand = rng(seed)
  }

  /**
   * A plucked string. `damp` 0..0.5: how much each loop is smoothed (more is darker and
   * shorter); `decay` close to 1 rings longer; `mute` cuts the note after that many seconds.
   */
  pluck(t0: number, midi: number, vol: number, o: { damp: number; decay: number; mute?: number }) {
    const n0 = Math.floor(t0 * this.rate)
    const len = Math.max(2, Math.round(this.rate / midiHz(midi)))
    const line = new Float32Array(len)
    // A softened noise burst: brighter strings keep more of the high end.
    let prev = 0
    for (let i = 0; i < len; i++) {
      const r = this.rand() * 2 - 1
      prev = prev + (r - prev) * (1 - o.damp)
      line[i] = prev
    }
    const end = o.mute !== undefined ? Math.floor(o.mute * this.rate) : this.s.length
    const fade = Math.floor(0.02 * this.rate)
    let idx = 0
    for (let i = 0; n0 + i < this.s.length && i < end + fade; i++) {
      const cur = line[idx]!
      const next = line[(idx + 1) % len]!
      line[idx] = o.decay * ((1 - o.damp) * cur + o.damp * next)
      idx = (idx + 1) % len
      const g = i < end ? 1 : 1 - (i - end) / fade
      this.s[n0 + i]! += cur * vol * g
    }
  }

  /** An oscillator note with a pitch curve and a low-pass filter (the horn, animals). */
  tone(
    t0: number,
    dur: number,
    hz: (u: number) => number,
    o: {
      vol: number
      wave: 'saw' | 'square' | 'sine'
      cutoff?: (u: number) => number
      attack?: number
      release?: number
      am?: { rate: number; depth: number }
    },
  ) {
    const n0 = Math.floor(t0 * this.rate)
    const n = Math.floor(dur * this.rate)
    let phase = 0
    let low = 0
    let band = 0
    const attack = o.attack ?? 0.01
    const release = o.release ?? 0.05
    for (let i = 0; i < n && n0 + i < this.s.length; i++) {
      const t = i / this.rate
      const u = t / dur
      phase = (phase + hz(u) / this.rate) % 1
      let v = o.wave === 'saw' ? 2 * phase - 1 : o.wave === 'square' ? (phase < 0.5 ? 1 : -1) : 0
      if (o.wave === 'sine') v = Math.sin(2 * Math.PI * phase)
      if (o.cutoff) {
        const k = coef(o.cutoff(u), this.rate)
        low += k * band
        band += k * (v - low - 0.6 * band)
        v = low
      }
      let g = Math.min(1, t / attack, (dur - t) / release)
      if (o.am) g *= 1 - o.am.depth * (0.5 + 0.5 * Math.sin(2 * Math.PI * o.am.rate * t))
      this.s[n0 + i]! += v * o.vol * Math.max(0, g)
    }
  }

  /** Filtered noise: `lp` low-pass and `hp` high-pass cutoffs over the note's time u. */
  noise(
    t0: number,
    dur: number,
    o: { vol: number; lp?: (u: number) => number; hp?: number; attack?: number; release?: number },
  ) {
    const n0 = Math.floor(t0 * this.rate)
    const n = Math.floor(dur * this.rate)
    let low = 0
    let band = 0
    let hl = 0
    let hb = 0
    const attack = o.attack ?? 0.002
    const release = o.release ?? dur * 0.8
    for (let i = 0; i < n && n0 + i < this.s.length; i++) {
      const t = i / this.rate
      const u = t / dur
      let v = this.rand() * 2 - 1
      if (o.hp) {
        const k = coef(o.hp, this.rate)
        hl += k * hb
        const high = v - hl - 0.7 * hb
        hb += k * high
        v = high
      }
      if (o.lp) {
        const k = coef(o.lp(u), this.rate)
        low += k * band
        band += k * (v - low - 0.7 * band)
        v = low
      }
      const g = Math.min(1, t / attack, (dur - t) / release)
      this.s[n0 + i]! += v * o.vol * Math.max(0, g)
    }
  }

  /** Soft clipping, for the electric and the overdriven power chords. */
  drive(gain: number) {
    for (let i = 0; i < this.s.length; i++) this.s[i] = Math.tanh(this.s[i]! * gain)
  }

  /** Scales so the loudest sample is `peak`. */
  normalise(peak = 0.8): Float32Array {
    let max = 0
    for (const v of this.s) max = Math.max(max, Math.abs(v))
    if (max > 0) for (let i = 0; i < this.s.length; i++) this.s[i]! *= peak / max
    return this.s
  }
}

const coef = (hz: number, rate: number) =>
  2 * Math.sin((Math.PI * Math.min(Math.max(20, hz), rate * 0.2)) / rate)

// --- instruments -------------------------------------------------------------------------------

interface Voice {
  /** Semitones added to the chord. */
  shift: number
  /** Which chord notes it plays (a bass plays only the lowest ones). */
  pick(notes: readonly number[]): number[]
  string: { damp: number; decay: number }
  drive?: number
}

const all = (n: readonly number[]) => [...n]
const VOICES: Record<Exclude<Instrument, 'horn' | 'violin'>, Voice> = {
  acoustic: { shift: 0, pick: all, string: { damp: 0.5, decay: 0.997 } },
  electric: { shift: 0, pick: all, string: { damp: 0.42, decay: 0.9985 }, drive: 1.8 },
  // A power chord: the root, its fifth and the octave, overdriven.
  power: {
    shift: 0,
    pick: (n) => {
      const r = n[0]!
      return [r, r + 7, r + 12]
    },
    string: { damp: 0.45, decay: 0.999 },
    drive: 6,
  },
  bass: {
    shift: -12,
    pick: (n) => [n[0]!, n[0]! + 7],
    string: { damp: 0.5, decay: 0.998 },
  },
  banjo: { shift: 12, pick: (n) => n.slice(-4), string: { damp: 0.28, decay: 0.992 } },
  ukulele: { shift: 12, pick: (n) => n.slice(-4), string: { damp: 0.55, decay: 0.995 } },
}

/** A silly horn note: a buzzy low brass blat that bends up a little. */
function horn(b: Buf, t0: number, dur: number, midi: number, vol: number) {
  const f = midiHz(midi)
  b.tone(t0, dur, (u) => f * (0.94 + 0.06 * Math.min(1, u * 6)), {
    vol,
    wave: 'saw',
    cutoff: (u) => 250 + 900 * Math.sin(Math.PI * Math.min(1, u * 1.2)),
    attack: 0.03,
    release: Math.min(0.15, dur * 0.4),
    am: { rate: 23, depth: 0.5 },
  })
}

/** How each bow stroke sounds: length (s), loudness and how quickly it starts (s). */
export const BOW_STROKES = {
  bowSoft: { dur: 1.1, vol: 0.35, attack: 0.25 },
  bowMid: { dur: 0.8, vol: 0.5, attack: 0.12 },
  bowLoud: { dur: 0.55, vol: 0.7, attack: 0.04 },
} as const
type Stroke = { dur: number; vol: number; attack: number }

/**
 * A bowed violin note: a bright saw wave with a gentle vibrato that grows in, through a filter
 * that opens and closes with the stroke, plus a little bow hiss.
 */
function bowNote(b: Buf, t0: number, midi: number, st: Stroke) {
  const f = midiHz(midi)
  const dur = st.dur
  b.tone(
    t0,
    dur,
    (u) => {
      const t = u * dur
      return f * (1 + 0.007 * Math.sin(2 * Math.PI * 5.5 * t) * Math.min(1, t * 3))
    },
    {
      vol: st.vol,
      wave: 'saw',
      cutoff: (u) => 1500 + 2200 * Math.sin(Math.PI * Math.min(1, u * 1.1)),
      attack: st.attack,
      release: Math.min(0.25, dur * 0.35),
    },
  )
  b.noise(t0, dur, { vol: st.vol * 0.04, hp: 3000, attack: st.attack, release: dur * 0.5 })
}

/** The violin plays the chord's two highest notes together (a double stop) in one stroke. */
const violinNotes = (notes: readonly number[]) => notes.slice(-2)

/** Plays the chord's notes low to high (down) or high to low (up), `gap` seconds apart. */
function strum(
  b: Buf,
  inst: Instrument,
  notes: readonly number[],
  t0: number,
  o: { up?: boolean; vol?: number; mute?: number; gap?: number } = {},
) {
  const vol = o.vol ?? 0.5
  if (inst === 'violin') {
    const st = { ...BOW_STROKES.bowMid, ...(o.mute ? { dur: Math.max(0.12, o.mute) } : {}) }
    for (const m of violinNotes(notes)) bowNote(b, t0, m, { ...st, vol: st.vol * (vol / 0.5) })
    return
  }
  if (inst === 'horn') {
    const low = notes[0]! - 12
    horn(b, t0, o.mute ?? 0.6, low, vol)
    horn(b, t0, o.mute ?? 0.6, low + 7, vol * 0.6)
    return
  }
  const v = VOICES[inst]
  const list = v.pick(notes).map((m) => m + v.shift)
  if (o.up) list.reverse()
  const gap = o.gap ?? 0.018
  list.forEach((m, i) =>
    b.pluck(t0 + i * gap, m, vol, { ...v.string, ...(o.mute ? { mute: o.mute } : {}) }),
  )
}

function renderInstrument(
  inst: Instrument,
  style: Style,
  chord: number | null,
  rate: number,
): Float32Array {
  const notes = chord === null ? OPEN : CHORDS[chord]!
  const seed = 7 + INSTRUMENTS.indexOf(inst) * 31 + STYLES.indexOf(style) * 7 + (chord ?? 5)
  const b = new Buf(rate, style === 'strum' ? 1.6 : 1.8, seed)
  const step = (k: number) => notes.map((m) => m + k)
  switch (style) {
    case 'bowSoft':
    case 'bowMid':
    case 'bowLoud':
      // Any instrument can take a bow stroke; only the violin's blocks use one.
      if (inst === 'violin')
        for (const m of violinNotes(notes)) bowNote(b, 0, m, BOW_STROKES[style])
      else strum(b, inst, notes, 0, { vol: BOW_STROKES[style].vol })
      break
    case 'strum':
      strum(b, inst, notes, 0)
      break
    case 'rhythm':
      // Down, down-up, down: fits in one beat (0.5 s), so an every-beat strip does not overlap.
      strum(b, inst, notes, 0, { mute: 0.18 })
      strum(b, inst, notes, 0.2, { mute: 0.09 })
      strum(b, inst, notes, 0.3, { up: true, vol: 0.35, mute: 0.09 })
      strum(b, inst, notes, 0.4)
      break
    case 'pick': {
      const list = inst === 'horn' ? notes.map((m) => m - 12) : notes
      const order = [0, 2, 1, 3, 2, 4].map((i) => list[i % list.length]!)
      order.forEach((m, i) => strum(b, inst, [m], i * 0.16, { vol: 0.55, gap: 0 }))
      break
    }
    case 'gallop':
      // Da-da-dum, twice, with the strings muted short.
      for (const t of [0, 0.08, 0.16, 0.25, 0.33, 0.41])
        strum(b, inst, notes, t, { mute: 0.07, gap: 0.006 })
      break
    case 'slideUp':
      strum(b, inst, notes, 0, { mute: 0.22 })
      strum(b, inst, step(2), 0.25)
      break
    case 'slideDown':
      strum(b, inst, notes, 0, { mute: 0.22 })
      strum(b, inst, step(-2), 0.25)
      break
  }
  if (inst !== 'horn' && inst !== 'violin' && VOICES[inst].drive) b.drive(VOICES[inst].drive)
  return b.normalise(0.8)
}

// --- drums, crowd, animals, grooves ----------------------------------------------------------

function kick(b: Buf, t0: number, vol = 0.9) {
  b.tone(t0, 0.3, (u) => 45 + 90 * Math.exp(-u * 9), { vol, wave: 'sine', release: 0.25 })
}
function snare(b: Buf, t0: number, vol = 0.5) {
  b.noise(t0, 0.18, { vol, lp: () => 7000, hp: 900 })
  b.tone(t0, 0.09, () => 200, { vol: vol * 0.7, wave: 'sine', release: 0.08 })
}
function cymbal(b: Buf, t0: number, dur = 0.7, vol = 0.35) {
  b.noise(t0, dur, { vol, hp: 6000 })
}
function hat(b: Buf, t0: number, vol = 0.18) {
  b.noise(t0, 0.05, { vol, hp: 7000 })
}

/** One bar of a straight rock beat with a bass line and, if asked, power chords. */
function grooveBar(b: Buf, t0: number, beat: number, root: number, chords: boolean, busy: boolean) {
  for (let i = 0; i < 8; i++) hat(b, t0 + (i * beat) / 2)
  kick(b, t0)
  kick(b, t0 + 2.5 * beat)
  if (busy) kick(b, t0 + 1.5 * beat, 0.6)
  snare(b, t0 + beat)
  snare(b, t0 + 3 * beat)
  for (let i = 0; i < 8; i++)
    b.pluck(t0 + (i * beat) / 2, root - 12, 0.5, { damp: 0.5, decay: 0.998, mute: beat * 0.45 })
  if (chords)
    for (const t of [0, 1.5, 2.5])
      for (const m of [root, root + 7, root + 12])
        b.pluck(t0 + t * beat, m, 0.18, { damp: 0.45, decay: 0.999, mute: beat * 0.9 })
}

const GROOVE_BEAT = 0.5

function renderMade(id: MadeSound, rate: number): Float32Array {
  switch (id) {
    case 'drum-big': {
      const b = new Buf(rate, 0.4, 1)
      kick(b, 0)
      return b.normalise()
    }
    case 'drum-snare': {
      const b = new Buf(rate, 0.25, 2)
      snare(b, 0)
      return b.normalise()
    }
    case 'drum-cymbal': {
      const b = new Buf(rate, 0.8, 3)
      cymbal(b, 0)
      return b.normalise()
    }
    case 'drum-buzz': {
      // A short electric buzz that falls in pitch.
      const b = new Buf(rate, 0.3, 4)
      b.tone(0, 0.28, (u) => 520 - 380 * u, {
        vol: 0.6,
        wave: 'square',
        cutoff: () => 2500,
        am: { rate: 60, depth: 0.7 },
      })
      return b.normalise()
    }
    case 'cheer': {
      // Many voices (filtered noise swelling and fading), whistles and claps.
      const b = new Buf(rate, 2.4, 5)
      b.noise(0, 2.3, {
        vol: 0.5,
        lp: (u) => 1400 + 900 * Math.sin(Math.PI * u),
        hp: 250,
        attack: 0.3,
        release: 0.9,
      })
      for (let i = 0; i < 24; i++) snare(b, 0.1 + b.rand() * 1.9, 0.12 + b.rand() * 0.1)
      b.tone(0.3, 0.5, (u) => 1800 + 900 * u, { vol: 0.12, wave: 'sine', attack: 0.05 })
      b.tone(1.1, 0.45, (u) => 2300 - 500 * u, { vol: 0.1, wave: 'sine', attack: 0.05 })
      return b.normalise(0.75)
    }
    case 'woof': {
      const b = new Buf(rate, 0.75, 6)
      for (const t of [0, 0.36])
        b.tone(t, 0.22, (u) => 330 - 140 * u, {
          vol: 0.7,
          wave: 'saw',
          cutoff: (u) => 1500 - 1000 * u,
          attack: 0.01,
          release: 0.1,
        })
      return b.normalise()
    }
    case 'quack': {
      const b = new Buf(rate, 0.6, 7)
      for (const t of [0, 0.28])
        b.tone(t, 0.2, (u) => 300 - 60 * u, {
          vol: 0.6,
          wave: 'square',
          cutoff: (u) => 2400 - 1200 * u,
          release: 0.06,
          am: { rate: 40, depth: 0.3 },
        })
      return b.normalise()
    }
    case 'moo': {
      const b = new Buf(rate, 1.4, 8)
      b.tone(0, 1.35, (u) => 110 + 25 * Math.sin(Math.PI * Math.min(1, u * 1.4)), {
        vol: 0.7,
        wave: 'saw',
        cutoff: (u) => 300 + 900 * Math.sin(Math.PI * u),
        attack: 0.15,
        release: 0.35,
      })
      return b.normalise()
    }
    case 'baa': {
      const b = new Buf(rate, 0.9, 9)
      b.tone(0, 0.85, () => 330, {
        vol: 0.7,
        wave: 'saw',
        cutoff: (u) => 900 + 1200 * Math.sin(Math.PI * Math.min(1, u * 1.5)),
        attack: 0.04,
        release: 0.25,
        am: { rate: 18, depth: 0.6 },
      })
      return b.normalise()
    }
    case 'scratch': {
      // A record pushed back and forth: noise with a filter sweeping up and down.
      const b = new Buf(rate, 0.75, 10)
      b.noise(0, 0.3, { vol: 0.8, lp: (u) => 400 + 3200 * u, hp: 200, release: 0.05 })
      b.noise(0.32, 0.38, { vol: 0.8, lp: (u) => 3600 - 3200 * u, hp: 200, release: 0.08 })
      return b.normalise()
    }
    case 'groove-1': {
      // The count-in: four cymbal taps and a big hit.
      const b = new Buf(rate, 8 * GROOVE_BEAT + 0.8, 11)
      for (let i = 0; i < 4; i++) hat(b, i * GROOVE_BEAT, 0.4)
      grooveBar(b, 4 * GROOVE_BEAT, GROOVE_BEAT, 45, true, false)
      cymbal(b, 8 * GROOVE_BEAT - 0.05)
      return b.normalise(0.75)
    }
    case 'groove-2': {
      const b = new Buf(rate, 8 * GROOVE_BEAT + 0.1, 12)
      grooveBar(b, 0, GROOVE_BEAT, 45, false, false)
      grooveBar(b, 4 * GROOVE_BEAT, GROOVE_BEAT, 43, false, false)
      return b.normalise(0.75)
    }
    case 'groove-3': {
      const b = new Buf(rate, 8 * GROOVE_BEAT + 0.6, 13)
      grooveBar(b, 0, GROOVE_BEAT, 45, true, true)
      grooveBar(b, 4 * GROOVE_BEAT, GROOVE_BEAT, 41, true, true)
      cymbal(b, 0)
      return b.normalise(0.75)
    }
  }
}

/** Renders any sound of this module at the given sample rate (mono), or null for other ids. */
export function renderMadeSound(id: string, rate: number): Float32Array | null {
  const inst = parseInstrumentId(id)
  if (inst) return renderInstrument(inst.inst, inst.style, inst.chord, rate)
  if ((MADE_SOUNDS as readonly string[]).includes(id)) return renderMade(id as MadeSound, rate)
  return null
}
