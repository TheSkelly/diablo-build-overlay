const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('overlay', {
  cmd: (name, arg) => ipcRenderer.send('cmd', name, arg),
  onState: fn => ipcRenderer.on('state', (_e, s) => fn(s)),
  onBuild: fn => ipcRenderer.on('build', (_e, b) => fn(b)),
  onTiers: fn => ipcRenderer.on('tiers', (_e, t) => fn(t)),
  onRearm: fn => ipcRenderer.on('rearm', () => fn()),
  onTips: fn => ipcRenderer.on('tips', (_e, t) => fn(t))
});
