const {app, BrowserWindow, shell, Menu, ipcMain, net} = require('electron');
const path = require('path');
const {registerUpdater} = require('./updater.cjs');
function create() {
  const win = new BrowserWindow({width: 1680, height: 1000, backgroundColor: '#f3ebdd', title: "Kurt's Calculator", icon: path.join(__dirname, '..', 'dist', 'kurt.png'),
    webPreferences: {contextIsolation: true, preload: path.join(__dirname, 'preload.cjs')}});
  Menu.setApplicationMenu(null);
  win.maximize();
  win.webContents.setWindowOpenHandler(({url}) => { shell.openExternal(url); return {action: 'deny'}; });
  if (process.env.VITE_DEV) win.loadURL('http://localhost:5173'); else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
registerUpdater();
// Meta Top 10 and the Builds popup: only Pikalytics' Pokédex pages (AI markdown, or the web page read for its
// nature and spread lists), returned as plain text (never run).
ipcMain.handle('meta:fetch', async (_e, url) => {
  const u = new URL(String(url));
  if (u.protocol !== 'https:' || u.hostname !== 'www.pikalytics.com' || !/^\/(ai\/)?pokedex\//.test(u.pathname)) throw new Error('Not a Pikalytics page');
  const r = await net.fetch(u.toString(), {headers: {Accept: u.pathname.startsWith('/ai/') ? 'text/markdown, text/plain' : 'text/html'}, credentials: 'omit'});
  if (!r.ok) throw new Error('Pikalytics answered ' + r.status);
  return (await r.text()).slice(0, 2_000_000);
});
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
