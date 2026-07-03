# AI Melody Maker

A browser-based melody generator for producers. Pick a key, scale, mood, tempo,
and chord progression; the generator writes a melody using scale/chord-aware
probabilistic composition rules (chord tones on strong beats, stepwise motion
elsewhere, mood-specific rhythm and syncopation, 2-bar phrase repetition with
variation). Preview it in-browser, then export a standard `.mid` file to drag
straight into Ableton Live or a Serato Sample slot.

## Download the Mac app (no terminal needed)

Every push to this repo builds an unsigned macOS desktop app via GitHub
Actions:

1. Go to the repo's **Actions** tab → **Build macOS app** → open the latest
   green run.
2. Download the **AI-Melody-Maker-mac** artifact (contains a `.dmg`).
3. Open the DMG and drag **AI Melody Maker** into Applications.
4. First launch only — the app is unsigned, so macOS will block it:
   open **System Settings → Privacy & Security**, scroll down, and click
   **Open Anyway** next to the AI Melody Maker message (on older macOS you
   can just right-click the app → **Open** instead).

The desktop app has an extra trick the browser can't do: a
**"Drag this MIDI clip into your DAW"** handle that drops the melody
directly onto an Ableton track or Serato Sample slot — no download step.

## Run the web version

```bash
npm install
npm run dev
```

Open the printed local URL, dial in your settings, hit **Generate melody**,
preview with **Play preview**, then **Download .mid**.

Since the production build is a single self-contained `index.html`
(`npm run build` → `dist/index.html`), you can also just double-click that
file to run the whole app in a browser with no server.

## Build the Mac app locally (on a Mac)

```bash
npm install
npm run app:build   # outputs release/AI Melody Maker-*.dmg
```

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
- `electron/` — desktop shell: window setup plus the native drag-out IPC
  that stages a temp `.mid` and hands it to the OS drag (so you can drop
  it straight onto a DAW track).

## Build

```bash
npm run build
```
