import { app, BrowserWindow, ipcMain, nativeImage } from 'electron'
import { writeFileSync, mkdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Small blue music-note badge shown under the cursor while dragging a MIDI
// clip out of the window (macOS requires a non-empty drag icon).
const DRAG_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAYAAADgdz34AAAAVUlEQVR42mNgwAGsm779JwUzEANINZQky6hlOFZLqG04hiWDzgJcAKsF5LiMWAvAlgx6CwjGw6gFoxbQxwJ8YGhbQHSBRysLhlF9QPMqky6VPq2aLQAoZs2mTVwZIQAAAABJRU5ErkJggg=='

function createWindow() {
  const win = new BrowserWindow({
    width: 1160,
    height: 860,
    minWidth: 760,
    minHeight: 600,
    title: 'AI Melody Maker',
    backgroundColor: '#0f1115',
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
    },
  })

  win.removeMenu?.()
  win.loadFile(join(__dirname, '..', 'dist', 'index.html'))
}

// Renderer sends MIDI bytes; we stage them as a temp file and start a native
// OS drag so the user can drop the clip directly onto a DAW track.
ipcMain.on('drag-midi', (event, { bytes, filename }) => {
  const dir = join(app.getPath('temp'), 'ai-melody-maker')
  mkdirSync(dir, { recursive: true })
  const filePath = join(dir, filename)
  writeFileSync(filePath, Buffer.from(bytes))

  let icon = nativeImage.createFromDataURL(DRAG_ICON_DATA_URL)
  if (icon.isEmpty()) {
    icon = nativeImage.createEmpty()
  }
  event.sender.startDrag({ file: filePath, icon })
})

app.whenReady().then(() => {
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
