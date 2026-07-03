import { useMemo, useState } from 'react'
import './App.css'
import PianoRoll from './components/PianoRoll'
import { generateMelody, MOOD_LABELS, type GeneratedNote, type Mood } from './lib/generator'
import { buildMidiFile, downloadMidiFile } from './lib/midi'
import { playMelody, stopMelody } from './lib/playback'
import { NOTE_NAMES, PROGRESSIONS, SCALE_LABELS, type NoteName, type ScaleName } from './lib/theory'

const BAR_OPTIONS = [4, 8, 16]

function App() {
  const [root, setRoot] = useState<NoteName>('C')
  const [scale, setScale] = useState<ScaleName>('minor')
  const [mood, setMood] = useState<Mood>('pop')
  const [progressionName, setProgressionName] = useState<string>('I - V - vi - IV')
  const [bars, setBars] = useState(8)
  const [bpm, setBpm] = useState(120)
  const [density, setDensity] = useState(0.55)
  const [octave, setOctave] = useState(5)
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9))
  const [notes, setNotes] = useState<GeneratedNote[]>([])
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)

  const beatsPerBar = 4

  const options = useMemo(
    () => ({ root, scale, bars, beatsPerBar, mood, progressionName, density, octave, seed }),
    [root, scale, bars, mood, progressionName, density, octave, seed]
  )

  function handleGenerate(newSeed?: number) {
    const nextSeed = newSeed ?? Math.floor(Math.random() * 1e9)
    setSeed(nextSeed)
    const generated = generateMelody({ ...options, seed: nextSeed })
    setNotes(generated)
    stopMelody()
    setIsPlaying(false)
    setActiveIndex(null)
  }

  async function handlePlay() {
    if (notes.length === 0) return
    if (isPlaying) {
      stopMelody()
      setIsPlaying(false)
      setActiveIndex(null)
      return
    }
    setIsPlaying(true)
    await playMelody(notes, bpm, (idx) => {
      setActiveIndex(idx)
      if (idx === null) setIsPlaying(false)
    })
  }

  function handleDownload() {
    if (notes.length === 0) return
    const filename = `melody-${root}${scale}-${bpm}bpm-${mood}`
    downloadMidiFile(notes, bpm, filename)
  }

  const isDesktopApp = typeof window !== 'undefined' && !!window.melodyApp

  function handleDragStart(e: React.DragEvent) {
    if (!window.melodyApp || notes.length === 0) return
    // hand the drag over to the OS via Electron: it carries a real .mid file
    e.preventDefault()
    const bytes = buildMidiFile(notes, bpm)
    window.melodyApp.dragMidi(bytes, `melody-${root}${scale}-${bpm}bpm-${mood}.mid`)
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>AI Melody Maker</h1>
        <p>Generate a melody, preview it, then drag the exported .mid straight into Ableton or Serato.</p>
      </header>

      <main className="layout">
        <section className="controls">
          <div className="control-row">
            <label>
              Key
              <select value={root} onChange={(e) => setRoot(e.target.value as NoteName)}>
                {NOTE_NAMES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Scale
              <select value={scale} onChange={(e) => setScale(e.target.value as ScaleName)}>
                {Object.entries(SCALE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="control-row">
            <label>
              Mood
              <select value={mood} onChange={(e) => setMood(e.target.value as Mood)}>
                {Object.entries(MOOD_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Chord progression
              <select value={progressionName} onChange={(e) => setProgressionName(e.target.value)}>
                {Object.keys(PROGRESSIONS).map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="control-row">
            <label>
              Length
              <select value={bars} onChange={(e) => setBars(Number(e.target.value))}>
                {BAR_OPTIONS.map((b) => (
                  <option key={b} value={b}>
                    {b} bars
                  </option>
                ))}
              </select>
            </label>

            <label>
              Octave
              <select value={octave} onChange={(e) => setOctave(Number(e.target.value))}>
                {[3, 4, 5, 6].map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="control-row">
            <label>
              Tempo: {bpm} BPM
              <input
                type="range"
                min={60}
                max={180}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
              />
            </label>

            <label>
              Density: {Math.round(density * 100)}%
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(density * 100)}
                onChange={(e) => setDensity(Number(e.target.value) / 100)}
              />
            </label>
          </div>

          <div className="button-row">
            <button className="primary" onClick={() => handleGenerate()}>
              Generate melody
            </button>
            <button onClick={() => handleGenerate(seed)} disabled={notes.length === 0}>
              Regenerate (same seed)
            </button>
          </div>

          <div className="button-row">
            <button onClick={handlePlay} disabled={notes.length === 0}>
              {isPlaying ? 'Stop' : 'Play preview'}
            </button>
            <button className="accent" onClick={handleDownload} disabled={notes.length === 0}>
              Download .mid
            </button>
          </div>

          {isDesktopApp && notes.length > 0 && (
            <div className="drag-chip" draggable onDragStart={handleDragStart}>
              <span className="drag-grip">⠿</span> Drag this MIDI clip into your DAW
            </div>
          )}
        </section>

        <section className="preview">
          <PianoRoll notes={notes} bars={bars} beatsPerBar={beatsPerBar} activeIndex={activeIndex} />
          {notes.length === 0 && <p className="empty-hint">Hit &quot;Generate melody&quot; to get started.</p>}
        </section>
      </main>

      <footer className="app-footer">
        <p>
          Exports a standard .mid file — drag it into your DAW&apos;s track (Ableton Session/Arrangement view) or a
          Serato Sample slot to build on top of it.
        </p>
      </footer>
    </div>
  )
}

export default App
