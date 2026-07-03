declare module 'midi-writer-js' {
  export class NoteEvent {
    constructor(fields: {
      pitch: string[]
      duration: string
      wait?: string
      velocity?: number
    })
  }

  export class Track {
    setTempo(bpm: number, tick?: number): Track
    setTimeSignature(
      numerator: number,
      denominator: number,
      midiClocksPerTick?: number,
      notesPerMidiClock?: number
    ): Track
    addTrackName(text: string): Track
    addInstrumentName(text: string): Track
    addEvent(event: NoteEvent | NoteEvent[]): Track
  }

  export class Writer {
    constructor(tracks: Track | Track[])
    buildFile(): Uint8Array
  }

  const MidiWriter: {
    Track: typeof Track
    NoteEvent: typeof NoteEvent
    Writer: typeof Writer
  }
  export default MidiWriter
}
