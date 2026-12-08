const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('kurtUpdate', {
  check: () => ipcRenderer.invoke('update:check'),
  install: url => ipcRenderer.invoke('update:install', url),
});
