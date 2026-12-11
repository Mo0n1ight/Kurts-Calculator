const {contextBridge, ipcRenderer} = require('electron');
contextBridge.exposeInMainWorld('kurtUpdate', {
  check: () => ipcRenderer.invoke('update:check'),
  install: url => ipcRenderer.invoke('update:install', url),
  onProgress: cb => ipcRenderer.on('update:progress', (_e, msg) => cb(msg)),
});
// Text of a Pikalytics page, fetched by the main process (pages can't fetch it themselves because of CORS).
contextBridge.exposeInMainWorld('kurtMeta', {fetch: url => ipcRenderer.invoke('meta:fetch', url)});
