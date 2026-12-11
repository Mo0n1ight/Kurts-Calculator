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
// Meta Top 10: only Pikalytics' AI markdown pages, returned as plain text (never run).
ipcMain.handle('meta:fetch', async (_e, url) => {
  const u = new URL(String(url));
  if (u.protocol !== 'https:' || u.hostname !== 'www.pikalytics.com' || !u.pathname.startsWith('/ai/pokedex/')) throw new Error('Not a Pikalytics page');
  const r = await net.fetch(u.toString(), {headers: {Accept: 'text/markdown, text/plain'}});
  if (!r.ok) throw new Error('Pikalytics answered ' + r.status);
  return (await r.text()).slice(0, 2_000_000);
});
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
