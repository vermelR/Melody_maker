import * as Tone from 'tone'
import type { GeneratedNote } from './generator'
import { midiToNoteName } from './theory'

let synth: Tone.PolySynth | null = null
let scheduledIds: number[] = []

function getSynth(): Tone.PolySynth {
  if (!synth) {
    synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.01, decay: 0.15, sustain: 0.3, release: 0.4 },
    }).toDestination()
  }
  return synth
}

export async function playMelody(
  notes: GeneratedNote[],
  bpm: number,
  onNoteIndex: (index: number | null) => void
): Promise<void> {
  await Tone.start()
  stopMelody()
  Tone.getTransport().bpm.value = bpm
  const s = getSynth()

  notes.forEach((note, i) => {
    const timeSeconds = (note.start / bpm) * 60
    const durationSeconds = (note.duration / bpm) * 60
    const id = window.setTimeout(() => {
      s.triggerAttackRelease(midiToNoteName(note.midi), durationSeconds, undefined, note.velocity)
      onNoteIndex(i)
    }, timeSeconds * 1000)
    scheduledIds.push(id)
  })

  const lastNote = notes[notes.length - 1]
  const totalMs = lastNote ? ((lastNote.start + lastNote.duration) / bpm) * 60 * 1000 : 0
  const endId = window.setTimeout(() => onNoteIndex(null), totalMs + 50)
  scheduledIds.push(endId)
}

export function stopMelody(): void {
  scheduledIds.forEach((id) => window.clearTimeout(id))
  scheduledIds = []
  synth?.releaseAll()
}
