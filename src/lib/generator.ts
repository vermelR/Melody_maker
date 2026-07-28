import {
  buildScalePitches,
  chordTonePitchClasses,
  PROGRESSIONS,
  SCALES,
  type NoteName,
  type ScaleName,
} from './theory'

export interface GeneratedNote {
  /** absolute MIDI pitch */
  midi: number
  /** start time in beats (quarter notes) from the top of the piece */
  start: number
  /** duration in beats */
  duration: number
  /** 0-1 */
  velocity: number
}

export type Mood = 'pop' | 'lofi' | 'edm' | 'cinematic' | 'jazz'

export interface GenerateOptions {
  root: NoteName
  scale: ScaleName
  bars: number
  beatsPerBar: number
  mood: Mood
  progressionName: string
  density: number // 0-1, note density / how busy the rhythm is
  octave: number // base octave for the melody (typical 4 or 5)
  seed?: number
}

interface MoodProfile {
  /** chance a beat subdivides further (rhythmic activity) */
  subdivisionChance: number
  /** chance of a rest instead of a note on a given rhythmic slot */
  restChance: number
  /** chance of choosing a chord tone vs a scalar passing tone on strong beats */
  chordToneBias: number
  /** max step size (in scale degrees) for melodic motion, larger = more leaps */
  maxLeap: number
  /** chance of syncopation (offbeat emphasis) */
  syncopation: number
  /** velocity range */
  velocityRange: [number, number]
  /** allowed note durations (in beats), used as rhythmic cell building blocks */
  durations: number[]
}

const MOOD_PROFILES: Record<Mood, MoodProfile> = {
  pop: {
    subdivisionChance: 0.5,
    restChance: 0.15,
    chordToneBias: 0.7,
    maxLeap: 3,
    syncopation: 0.2,
    velocityRange: [0.65, 0.95],
    durations: [1, 0.5, 0.5, 0.25],
  },
  lofi: {
    subdivisionChance: 0.3,
    restChance: 0.35,
    chordToneBias: 0.6,
    maxLeap: 2,
    syncopation: 0.35,
    velocityRange: [0.4, 0.7],
    durations: [1, 1, 0.5, 0.75],
  },
  edm: {
    subdivisionChance: 0.7,
    restChance: 0.1,
    chordToneBias: 0.55,
    maxLeap: 4,
    syncopation: 0.3,
    velocityRange: [0.75, 1.0],
    durations: [0.5, 0.25, 0.25, 0.5],
  },
  cinematic: {
    subdivisionChance: 0.2,
    restChance: 0.25,
    chordToneBias: 0.8,
    maxLeap: 5,
    syncopation: 0.1,
    velocityRange: [0.5, 0.9],
    durations: [2, 1, 1.5],
  },
  jazz: {
    subdivisionChance: 0.6,
    restChance: 0.2,
    chordToneBias: 0.45,
    maxLeap: 4,
    syncopation: 0.5,
    velocityRange: [0.55, 0.9],
    durations: [0.5, 0.75, 0.25, 1],
  },
}

export const MOOD_LABELS: Record<Mood, string> = {
  pop: 'Pop / Catchy',
  lofi: 'Lo-fi / Chill',
  edm: 'EDM / Energetic',
  cinematic: 'Cinematic / Ambient',
  jazz: 'Jazz / Experimental',
}

/** Deterministic PRNG (mulberry32) so a seed reproduces the same melody. */
function mulberry32(seed: number) {
  let a = seed
  return function rand() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function weightedChoice<T>(rand: () => number, items: T[], weights: number[]): T {
  const total = weights.reduce((a, b) => a + b, 0)
  let r = rand() * total
  for (let i = 0; i < items.length; i++) {
    r -= weights[i]
    if (r <= 0) return items[i]
  }
  return items[items.length - 1]
}

/** Build a rhythmic cell for one bar: a list of (duration) slots summing to beatsPerBar. */
function buildRhythmCell(
  rand: () => number,
  beatsPerBar: number,
  profile: MoodProfile,
  density: number
): number[] {
  const cell: number[] = []
  let remaining = beatsPerBar
  const sortedDurations = [...profile.durations].sort((a, b) => b - a)
  while (remaining > 0.001) {
    // bias toward shorter notes as density increases
    const candidates = sortedDurations.filter((d) => d <= remaining + 1e-6)
    if (candidates.length === 0) {
      cell.push(remaining)
      break
    }
    const weights = candidates.map((d) => {
      const shortness = 1 / d
      return density * shortness + (1 - density) * d
    })
    const chosen = weightedChoice(rand, candidates, weights)
    cell.push(chosen)
    remaining = Math.round((remaining - chosen) * 1000) / 1000
  }
  return cell
}

function degreeIndexFromChordTones(
  rand: () => number,
  scalePitches: number[],
  currentIdx: number,
  chordTonePCs: Set<number>,
  profile: MoodProfile,
  preferChordTone: boolean,
  centerIdx: number,
  scaleLen: number
): number {
  // Hold the melody to one octave either side of centre. The raw pitch array
  // extends further above than below, so without an explicit symmetric window
  // some seeds wander into a 2.5-octave span that no longer reads as a melody.
  const lowBound = Math.max(0, centerIdx - scaleLen)
  const highBound = Math.min(scalePitches.length - 1, centerIdx + scaleLen)
  const candidates: number[] = []
  const weights: number[] = []
  for (let leap = -profile.maxLeap; leap <= profile.maxLeap; leap++) {
    const idx = currentIdx + leap
    if (idx < lowBound || idx > highBound) continue
    const pc = ((scalePitches[idx] % 12) + 12) % 12
    const isChordTone = chordTonePCs.has(pc)
    const stepWeight = leap === 0 ? 0.5 : 1 / Math.abs(leap)
    const toneWeight = isChordTone
      ? preferChordTone
        ? 1 + profile.chordToneBias * 2
        : 1
      : preferChordTone
        ? 0.3
        : 1
    // Tonal gravity: without a restoring force the walk drifts off over a long
    // phrase and sits in an unusably high register. Falls off with the square
    // of the distance (in octaves) from the melody's centre.
    const octavesOut = Math.abs(idx - centerIdx) / scaleLen
    const gravity = 1 / (1 + octavesOut * octavesOut * 3)
    candidates.push(idx)
    weights.push(stepWeight * toneWeight * gravity)
  }
  if (candidates.length === 0) return Math.max(lowBound, Math.min(highBound, currentIdx))
  return weightedChoice(rand, candidates, weights)
}

/**
 * Generate a melody using scale/chord-constrained probabilistic walk with a
 * 2-bar phrase generated then varied/repeated across the requested length,
 * which is how a lot of hooky, memorable melodies are actually built.
 */
export function generateMelody(opts: GenerateOptions): GeneratedNote[] {
  const {
    root,
    scale,
    bars,
    beatsPerBar,
    mood,
    progressionName,
    density,
    octave,
    seed = Date.now() & 0xffffffff,
  } = opts

  const rand = mulberry32(seed)
  const profile = MOOD_PROFILES[mood]
  // Span one octave either side of the chosen octave so it reads as the centre
  // of the melody, not its floor — otherwise the walk starts ~1.5 octaves above
  // what was picked and can run off the top of the MIDI range.
  const scalePitches = buildScalePitches(root, scale, octave - 1, 3)

  const progression = PROGRESSIONS[progressionName] ?? []
  const notes: GeneratedNote[] = []

  // Start on the root of the chosen octave (the middle band of the three),
  // leaving room to move an octave in either direction. This is also the
  // centre the melody is pulled back toward as it wanders.
  const scaleLen: number = SCALES[scale].length
  const centerIdx = scaleLen
  let currentIdx: number = centerIdx

  const phraseBars = Math.min(2, bars)
  const totalPhrases = Math.ceil(bars / phraseBars)

  for (let phrase = 0; phrase < totalPhrases; phrase++) {
    const isVariation = phrase % 2 === 1
    for (let barInPhrase = 0; barInPhrase < phraseBars; barInPhrase++) {
      const barIdx = phrase * phraseBars + barInPhrase
      if (barIdx >= bars) break

      const chordDegree = progression.length
        ? progression[barIdx % progression.length]
        : null
      const chordTonePCs =
        chordDegree !== null
          ? chordTonePitchClasses(root, scale, chordDegree)
          : new Set<number>()

      const rhythm = buildRhythmCell(rand, beatsPerBar, profile, density)
      let beatCursor = barIdx * beatsPerBar

      rhythm.forEach((dur, slotIdx) => {
        const isStrongBeat = Math.abs(beatCursor % beatsPerBar) < 0.01
        const isRest = rand() < profile.restChance * (isStrongBeat ? 0.4 : 1)

        if (!isRest) {
          // occasional small variation on the repeat phrase for interest
          const jitter = isVariation && rand() < 0.3 ? (rand() < 0.5 ? -1 : 1) : 0
          currentIdx = degreeIndexFromChordTones(
            rand,
            scalePitches,
            currentIdx + jitter,
            chordTonePCs,
            profile,
            isStrongBeat || slotIdx === 0,
            centerIdx,
            scaleLen
          )

          const [vMin, vMax] = profile.velocityRange
          const accentBoost = isStrongBeat ? 0.08 : 0
          const velocity = Math.min(1, vMin + rand() * (vMax - vMin) + accentBoost)

          // syncopation: occasionally push the note slightly ahead of the grid
          const offset =
            rand() < profile.syncopation ? -Math.min(0.125, dur / 4) : 0

          notes.push({
            midi: scalePitches[currentIdx],
            start: Math.max(barIdx * beatsPerBar, beatCursor + offset),
            duration: dur * 0.92, // slight gap between notes for articulation
            velocity,
          })
        }

        beatCursor += dur
      })
    }
  }

  return notes.sort((a, b) => a.start - b.start)
}
