const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('kurtUpdate', {
  check: () => ipcRenderer.invoke('update:check'),
  install: url => ipcRenderer.invoke('update:install', url),
  onProgress: cb => ipcRenderer.on('update:progress', (_e, msg) => cb(msg)),
});
