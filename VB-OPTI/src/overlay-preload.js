const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('vbo', { on: (cb) => ipcRenderer.on('ov', (e, d) => cb(d)) });
