// Core music-theory primitives: notes, scales, chords, progressions.

export const NOTE_NAMES = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B',
] as const

export type NoteName = (typeof NOTE_NAMES)[number]

// Semitone interval patterns from the root, one octave.
export const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
  blues: [0, 3, 5, 6, 7, 10],
} as const

export type ScaleName = keyof typeof SCALES

export const SCALE_LABELS: Record<ScaleName, string> = {
  major: 'Major (Ionian)',
  minor: 'Natural Minor (Aeolian)',
  dorian: 'Dorian',
  phrygian: 'Phrygian',
  lydian: 'Lydian',
  mixolydian: 'Mixolydian',
  locrian: 'Locrian',
  harmonicMinor: 'Harmonic Minor',
  melodicMinor: 'Melodic Minor',
  majorPentatonic: 'Major Pentatonic',
  minorPentatonic: 'Minor Pentatonic',
  blues: 'Blues',
}

// Scale-degree triads used to build chord progressions, expressed as
// diatonic degree indices (0-based) stacked in thirds relative to the scale.
// Quality is derived at build time from the scale's own intervals so this
// works correctly across modes.
export interface ChordDef {
  /** roman numeral label for UI */
  label: string
  /** 0-based scale degree the chord is built on */
  degree: number
}

// A generic set of triads built on each scale degree (I..VII); the actual
// quality (maj/min/dim) comes from the scale intervals, not hard-coded here.
export const DIATONIC_DEGREES: ChordDef[] = [
  { label: 'I', degree: 0 },
  { label: 'II', degree: 1 },
  { label: 'III', degree: 2 },
  { label: 'IV', degree: 3 },
  { label: 'V', degree: 4 },
  { label: 'VI', degree: 5 },
  { label: 'VII', degree: 6 },
]

export const PROGRESSIONS: Record<string, number[]> = {
  'I - V - vi - IV': [0, 4, 5, 3],
  'vi - IV - I - V': [5, 3, 0, 4],
  'I - IV - V - IV': [0, 3, 4, 3],
  'ii - V - I - I': [1, 4, 0, 0],
  'I - vi - IV - V': [0, 5, 3, 4],
  'i - VI - III - VII': [0, 5, 2, 6],
  'i - iv - v - i': [0, 3, 4, 0],
  'I - I - IV - V': [0, 0, 3, 4],
  'None (free melody)': [],
}

export function noteNameToMidi(name: NoteName, octave: number): number {
  const idx = NOTE_NAMES.indexOf(name)
  return (octave + 1) * 12 + idx
}

export function midiToNoteName(midi: number): string {
  const idx = ((midi % 12) + 12) % 12
  const octave = Math.floor(midi / 12) - 1
  return `${NOTE_NAMES[idx]}${octave}`
}

/** Build the absolute MIDI pitches of a scale spanning several octaves. */
export function buildScalePitches(
  root: NoteName,
  scale: ScaleName,
  baseOctave: number,
  octaveSpan: number
): number[] {
  const rootMidi = noteNameToMidi(root, baseOctave)
  const intervals = SCALES[scale]
  const pitches: number[] = []
  for (let o = 0; o < octaveSpan; o++) {
    for (const interval of intervals) {
      pitches.push(rootMidi + o * 12 + interval)
    }
  }
  return pitches
}

/** Build the diatonic triad (as scale-degree indices into the scale array) for a given degree. */
export function buildDiatonicTriad(scaleLen: number, degree: number): number[] {
  return [degree % scaleLen, (degree + 2) % scaleLen, (degree + 4) % scaleLen]
}

/**
 * Chord tones expressed as pitch classes (0-11) relative to root, for a given
 * scale + degree. Used to weight melody notes toward consonance.
 */
export function chordTonePitchClasses(
  root: NoteName,
  scale: ScaleName,
  degree: number
): Set<number> {
  const rootIdx = NOTE_NAMES.indexOf(root)
  const intervals = SCALES[scale]
  const triadDegrees = buildDiatonicTriad(intervals.length, degree)
  const pcs = new Set<number>()
  for (const d of triadDegrees) {
    const pc = (rootIdx + intervals[d]) % 12
    pcs.add(pc)
  }
  return pcs
}
