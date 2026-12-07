const {app, BrowserWindow, shell, Menu} = require('electron');
const path = require('path');
function create() {
  const win = new BrowserWindow({width: 1680, height: 1000, backgroundColor: '#f4f6f9', title: 'Champions 10v10 Calc',
    webPreferences: {contextIsolation: true}});
  Menu.setApplicationMenu(null);
  win.webContents.setWindowOpenHandler(({url}) => { shell.openExternal(url); return {action: 'deny'}; });
  if (process.env.VITE_DEV) win.loadURL('http://localhost:5173'); else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
