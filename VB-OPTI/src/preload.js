const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('vb', { api: (n, a) => ipcRenderer.invoke('api', n, a), onDl: (cb) => ipcRenderer.on('dl', (e, d) => cb(d)), onJeu: (cb) => ipcRenderer.on('jeu', (e, d) => cb(d)), onMaj: (cb) => ipcRenderer.on('maj', (e, d) => cb(d)) });
