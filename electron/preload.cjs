const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('melodyApp', {
  /**
   * Start a native OS drag carrying a freshly written .mid file, so the user
   * can drop the melody straight onto a DAW track.
   * @param {Uint8Array} bytes
   * @param {string} filename
   */
  dragMidi(bytes, filename) {
    ipcRenderer.send('drag-midi', { bytes, filename })
  },
})
