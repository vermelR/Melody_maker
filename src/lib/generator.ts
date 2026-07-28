import {
  buildScalePitches,
  chordTonePitchClasses,
  NOTE_NAMES,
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
  density: number // 0-1, how busy the rhythm is
  octave: number // centre octave for the melody (typical 4 or 5)
  seed?: number
}

interface MoodProfile {
  /** one-bar rhythmic figures, in beats. Real patterns, not random subdivision. */
  sparse: number[][]
  busy: number[][]
  /** closing figures: end on a long note so the phrase can breathe */
  cadence: number[][]
  /** largest interval the line will leap, in scale steps */
  maxLeap: number
  /** how often the answering bar is transposed to a new chord tone */
  sequenceChance: number
  velocityRange: [number, number]
  /** 0-1 triplet swing applied to offbeat eighths */
  swing: number
}

const MOOD_PROFILES: Record<Mood, MoodProfile> = {
  pop: {
    sparse: [[1, 1, 1, 1], [1, 1, 2], [2, 1, 1], [1, 0.5, 0.5, 2]],
    busy: [
      [0.5, 0.5, 1, 1, 1],
      [1, 0.5, 0.5, 1, 1],
      [0.5, 0.5, 0.5, 0.5, 1, 1],
      [0.5, 0.5, 1, 0.5, 0.5, 1],
    ],
    cadence: [[1, 3], [2, 2], [1, 1, 2]],
    maxLeap: 4,
    sequenceChance: 0.7,
    velocityRange: [0.62, 0.9],
    swing: 0,
  },
  lofi: {
    sparse: [[2, 2], [1, 1, 2], [2, 1, 1], [1.5, 0.5, 2]],
    busy: [[1, 0.5, 0.5, 2], [0.5, 0.5, 1, 2], [1, 1, 0.5, 0.5, 1]],
    cadence: [[4], [2, 2], [1, 3]],
    maxLeap: 3,
    sequenceChance: 0.6,
    velocityRange: [0.42, 0.7],
    swing: 0.6,
  },
  edm: {
    sparse: [[1, 1, 1, 1], [0.5, 0.5, 1, 1, 1], [1, 1, 2]],
    busy: [
      [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5],
      [0.5, 0.5, 1, 0.5, 0.5, 1],
      [0.25, 0.25, 0.5, 0.5, 0.5, 1, 1],
      [0.5, 0.5, 0.5, 0.5, 1, 1],
    ],
    cadence: [[0.5, 0.5, 1, 2], [1, 1, 2], [2, 2]],
    maxLeap: 4,
    sequenceChance: 0.75,
    velocityRange: [0.72, 1.0],
    swing: 0,
  },
  cinematic: {
    // no whole-bar figure here: one note per bar leaves the line with nothing
    // to say. A sustained note is a way to *end* a phrase, so it lives in
    // `cadence` instead.
    sparse: [[2, 2], [3, 1], [2, 1, 1]],
    busy: [[2, 1, 1], [1.5, 1.5, 1], [1, 1, 2], [1, 1, 1, 1]],
    cadence: [[4], [3, 1], [2, 2]],
    maxLeap: 5,
    sequenceChance: 0.5,
    velocityRange: [0.45, 0.85],
    swing: 0,
  },
  jazz: {
    sparse: [[1, 1, 2], [1.5, 0.5, 2], [2, 1, 1]],
    busy: [
      [0.5, 0.5, 1, 0.5, 1.5],
      [1, 0.5, 0.5, 1, 1],
      [0.5, 1, 0.5, 1, 1],
      [0.5, 0.5, 0.5, 0.5, 1, 1],
    ],
    cadence: [[1, 3], [2, 2], [0.5, 0.5, 3]],
    maxLeap: 5,
    sequenceChance: 0.65,
    velocityRange: [0.5, 0.88],
    swing: 0.62,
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

function pick<T>(rand: () => number, items: T[]): T {
  return items[Math.floor(rand() * items.length)]
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

/** Trim or pad a stored figure so it fills exactly one bar. */
function fitRhythm(pattern: number[], beatsPerBar: number): number[] {
  const out: number[] = []
  let total = 0
  for (const d of pattern) {
    if (total + d > beatsPerBar - 1e-6) break
    out.push(d)
    total += d
  }
  const remainder = Math.round((beatsPerBar - total) * 1000) / 1000
  if (remainder > 1e-6) out.push(remainder)
  return out.length ? out : [beatsPerBar]
}

type Shape = 'arch' | 'ascend' | 'descend' | 'wave'

function shapeDirection(shape: Shape, i: number, length: number, rand: () => number): number {
  const t = i / Math.max(1, length - 1)
  switch (shape) {
    case 'ascend':
      return rand() < 0.78 ? 1 : -1
    case 'descend':
      return rand() < 0.78 ? -1 : 1
    case 'arch':
      return t < 0.5 ? (rand() < 0.75 ? 1 : -1) : rand() < 0.75 ? -1 : 1
    default:
      return rand() < 0.5 ? 1 : -1
  }
}

/**
 * A motif's shape, as scale-step offsets from whatever note it starts on.
 * Storing the figure as relative offsets is what lets the same idea be
 * restated on a different chord tone later — that restatement is what makes
 * a line sound composed rather than wandered.
 */
function buildContour(
  rand: () => number,
  length: number,
  profile: MoodProfile,
  scaleLen: number
): number[] {
  if (length <= 0) return []
  const shape = pick(rand, ['arch', 'ascend', 'descend', 'wave'] as Shape[])
  const contour: number[] = [0]
  let cur = 0
  let gapFill = 0

  for (let i = 1; i < length; i++) {
    let dir: number
    if (gapFill !== 0) {
      // after a leap, step back the other way — singers and horn players do
      // this instinctively and its absence is a big part of "sounds robotic"
      dir = gapFill
      gapFill = 0
    } else {
      dir = shapeDirection(shape, i, length, rand)
    }
    const isLeap = rand() < 0.18
    const size = isLeap
      ? 2 + Math.floor(rand() * Math.max(1, profile.maxLeap - 1))
      : rand() < 0.75
        ? 1
        : 2
    let next = cur + dir * size
    if (Math.abs(next) > scaleLen) next = cur - dir * size
    if (isLeap && size >= 3) gapFill = -Math.sign(dir)
    cur = next
    contour.push(cur)
  }
  return contour
}

/** Nearest index whose pitch class is in `pcs`, searching outward from `from`. */
function snapTo(
  scalePitches: number[],
  from: number,
  pcs: Set<number>,
  lo: number,
  hi: number
): number {
  const start = clamp(from, lo, hi)
  if (pcs.size === 0) return start
  for (let d = 0; d <= hi - lo; d++) {
    for (const cand of d === 0 ? [start] : [start - d, start + d]) {
      if (cand < lo || cand > hi) continue
      const pc = ((scalePitches[cand] % 12) + 12) % 12
      if (pcs.has(pc)) return cand
    }
  }
  return start
}

/**
 * Build a melody as a small set of figures arranged into 4-bar phrases:
 * statement, answering restatement (sequenced onto a new chord tone),
 * contrast, cadence. Repetition of a recognisable figure is what separates a
 * melody from a scale-constrained random walk.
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
  // One octave either side of the chosen octave, so it reads as the centre of
  // the melody rather than its floor.
  const scalePitches = buildScalePitches(root, scale, octave - 1, 3)
  const scaleLen: number = SCALES[scale].length
  const centerIdx = scaleLen
  const lowBound = Math.max(0, centerIdx - scaleLen)
  const highBound = Math.min(scalePitches.length - 1, centerIdx + scaleLen)
  const rootPC = NOTE_NAMES.indexOf(root)
  const progression = PROGRESSIONS[progressionName] ?? []

  // The melodic material: two one-bar figures plus a closing figure. Density
  // biases each pick toward the busier or sparser pool.
  const poolFor = () => (rand() < density ? profile.busy : profile.sparse)
  const rhythmA = fitRhythm(pick(rand, poolFor()), beatsPerBar)
  const rhythmB = fitRhythm(pick(rand, poolFor()), beatsPerBar)
  const rhythmCad = fitRhythm(pick(rand, profile.cadence), beatsPerBar)

  const contourA = buildContour(rand, rhythmA.length, profile, scaleLen)
  const contourB = buildContour(rand, rhythmB.length, profile, scaleLen)
  const contourCad = buildContour(rand, rhythmCad.length, profile, scaleLen)

  // A second, slower arc across the four bars of the phrase. Without this a
  // figure of only one or two notes has nowhere to move and the line sits on
  // one pitch for the whole section.
  const phraseArc = pick(rand, [
    [0, 2, 3, 1],
    [0, 1, 2, 0],
    [2, 1, 0, 1],
    [0, 3, 1, 0],
    [0, -1, -2, 0],
    [0, 2, -1, 0],
  ])

  const notes: GeneratedNote[] = []
  let statementAnchor = centerIdx

  for (let bar = 0; bar < bars; bar++) {
    const role = bar % 4
    const isFinalBar = bar === bars - 1
    const isCadence = role === 3 || isFinalBar
    const period = Math.floor(bar / 4)

    let rhythm: number[]
    let contour: number[]
    if (isCadence) {
      rhythm = rhythmCad
      contour = contourCad
    } else if (role === 2) {
      rhythm = rhythmB
      // invert the contrast bar on later periods so a long melody still moves
      contour = period % 2 === 1 ? contourB.map((v) => -v) : contourB
    } else {
      rhythm = rhythmA
      contour = contourA
    }

    const chordDegree = progression.length ? progression[bar % progression.length] : null
    const chordPCs =
      chordDegree !== null ? chordTonePitchClasses(root, scale, chordDegree) : new Set<number>()

    // Where this bar's figure starts: the phrase arc sets the register, then
    // it settles onto a chord tone of the bar's harmony.
    const base = centerIdx + phraseArc[role]
    let anchor: number
    if (role === 0) {
      anchor = snapTo(scalePitches, base, chordPCs, lowBound, highBound)
      statementAnchor = anchor
    } else if (role === 1) {
      // the answer: same figure, restated a third up or down (diatonic sequence)
      const shift = rand() < profile.sequenceChance ? (rand() < 0.6 ? 2 : -2) : 0
      anchor = snapTo(scalePitches, statementAnchor + shift, chordPCs, lowBound, highBound)
    } else {
      anchor = snapTo(scalePitches, base, chordPCs, lowBound, highBound)
    }

    let beat = bar * beatsPerBar
    rhythm.forEach((dur, i) => {
      const posInBar = beat - bar * beatsPerBar
      const isDownbeat = Math.abs(posInBar) < 1e-6
      const isStrong = Math.abs(posInBar % 2) < 1e-6
      const isLast = i === rhythm.length - 1

      let idx = clamp(anchor + (contour[i] ?? 0), lowBound, highBound)
      // consonance where it counts: strong beats and phrase endings land on
      // chord tones, everything between is free to be a passing tone
      if (isStrong || (isCadence && isLast)) {
        idx = snapTo(scalePitches, idx, chordPCs, lowBound, highBound)
      }
      if (isFinalBar && isLast) {
        idx = snapTo(scalePitches, idx, new Set([rootPC]), lowBound, highBound)
      }

      // triplet swing on offbeat eighths
      const isOffbeatEighth = Math.abs((beat % 1) - 0.5) < 1e-6
      const swingOffset = profile.swing > 0 && isOffbeatEighth ? profile.swing / 6 : 0

      let duration = dur * 0.95 - swingOffset
      if (isCadence && isLast) duration = dur * 0.7 // leave air before the next phrase
      duration = Math.max(0.08, duration)

      const [vMin, vMax] = profile.velocityRange
      const arc = Math.sin((Math.PI * (role + posInBar / beatsPerBar)) / 4)
      let velocity = vMin + (vMax - vMin) * (0.55 + 0.45 * arc)
      if (isDownbeat) velocity += 0.06
      velocity += (rand() - 0.5) * 0.06

      notes.push({
        midi: scalePitches[idx],
        start: beat + swingOffset,
        duration,
        velocity: clamp(velocity, 0.05, 1),
      })

      beat += dur
    })
  }

  return notes.sort((a, b) => a.start - b.start)
}
