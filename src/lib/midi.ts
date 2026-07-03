import MidiWriter from 'midi-writer-js'
import type { GeneratedNote } from './generator'
import { midiToNoteName } from './theory'

const TICKS_PER_BEAT = 128

function beatsToTicks(beats: number): number {
  return Math.max(0, Math.round(beats * TICKS_PER_BEAT))
}

/** Serialize a monophonic note sequence into a standard MIDI file (.mid) byte buffer. */
export function buildMidiFile(notes: GeneratedNote[], bpm: number): Uint8Array {
  const track = new MidiWriter.Track()
  track.setTempo(bpm)
  track.setTimeSignature(4, 4, 24, 8)
  track.addTrackName('AI Melody')
  track.addInstrumentName('Synth Lead')

  let cursorBeats = 0
  for (const note of notes) {
    const waitBeats = Math.max(0, note.start - cursorBeats)
    const waitTicks = beatsToTicks(waitBeats)
    const durationTicks = Math.max(1, beatsToTicks(note.duration))

    track.addEvent(
      new MidiWriter.NoteEvent({
        pitch: [midiToNoteName(note.midi)],
        duration: `T${durationTicks}`,
        wait: waitTicks > 0 ? `T${waitTicks}` : '0',
        velocity: Math.round(Math.min(1, Math.max(0, note.velocity)) * 100),
      })
    )
    cursorBeats = note.start + note.duration
  }

  const writer = new MidiWriter.Writer(track)
  return writer.buildFile()
}

export function downloadMidiFile(notes: GeneratedNote[], bpm: number, filename: string): void {
  const bytes = buildMidiFile(notes, bpm)
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/midi' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename.endsWith('.mid') ? filename : `${filename}.mid`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
