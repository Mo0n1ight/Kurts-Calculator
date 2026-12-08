const {app, BrowserWindow, shell, Menu} = require('electron');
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
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
