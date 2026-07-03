import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Everything is inlined into one index.html so the build loads over file://
// (Electron loadFile, or double-clicking the file in a browser).
export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile()],
})
