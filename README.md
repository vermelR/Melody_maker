# AI Melody Maker

A browser-based melody generator for producers. Pick a key, scale, mood, tempo,
and chord progression; the generator writes a melody using scale/chord-aware
probabilistic composition rules (chord tones on strong beats, stepwise motion
elsewhere, mood-specific rhythm and syncopation, 2-bar phrase repetition with
variation). Preview it in-browser, then export a standard `.mid` file to drag
straight into Ableton Live or a Serato Sample slot.

## Getting started

```bash
npm install
npm run dev
```

Open the printed local URL, dial in your settings, hit **Generate melody**,
preview with **Play preview**, then **Download .mid**.

## How it works

- `src/lib/theory.ts` — scales, diatonic chords, and common progressions.
- `src/lib/generator.ts` — the generative engine: a seeded, weighted random
  walk across scale degrees, biased toward chord tones on strong beats,
  with mood presets (pop, lo-fi, EDM, cinematic, jazz) controlling rhythm
  density, syncopation, leap size, and velocity.
- `src/lib/midi.ts` — serializes the generated notes into a real Standard
  MIDI File (via `midi-writer-js`).
- `src/lib/playback.ts` — in-browser audio preview via Tone.js.
- `src/components/PianoRoll.tsx` — canvas piano-roll visualization.

## Build

```bash
npm run build
```
