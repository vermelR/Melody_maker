// Exposed by electron/preload.cjs when running inside the desktop app.
interface MelodyAppBridge {
  dragMidi(bytes: Uint8Array, filename: string): void
}

interface Window {
  melodyApp?: MelodyAppBridge
}
