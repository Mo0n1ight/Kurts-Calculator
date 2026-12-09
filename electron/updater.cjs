// Checks GitHub Releases for a newer version and installs it over this copy of the app.
// The release zip holds a KurtsCalculator-win32-x64 folder (see install below).
const {app, ipcMain} = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawn, spawnSync} = require('child_process');

const REPO = 'Mo0n1ight/Kurts-Calculator';
const parse = v => (String(v).match(/(\d+)\.(\d+)/) || [0, 0, 0]).slice(1).map(Number); // "v0.02" or "0.2.0" -> [0, 2]
const newer = (a, b) => a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1];

async function check() {
  const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {headers: {'User-Agent': 'KurtsCalculator', Accept: 'application/vnd.github+json'}});
  if (!r.ok) return {current: app.getVersion(), available: false, reason: `GitHub answered ${r.status}`};
  const rel = await r.json();
  const zip = (rel.assets || []).find(a => /win32-x64\.zip$/i.test(a.name));
  return {current: app.getVersion(), latest: rel.tag_name, notes: rel.body || '', page: rel.html_url,
    available: !!zip && newer(parse(rel.tag_name), parse(app.getVersion())), url: zip && zip.browser_download_url, packaged: app.isPackaged};
}

// Updating in two steps, so a failure shows in the app instead of leaving it closed:
//  1. While the app is open: download the zip and unpack it with Windows' own tar.exe, and check the new app is there.
//  2. After the app quits: a small batch script waits for every KurtsCalculator.exe to close, copies the new files over
//     the app folder (robocopy, retrying while files are still locked), writes update-log.txt next to the app, and
//     starts the app again. A batch file is used rather than a hidden PowerShell script, which antivirus tends to block.
async function install(url, progress) {
  if (!app.isPackaged) throw new Error('Updates only install in the packaged app.');
  progress('Downloading…');
  const r = await fetch(url, {headers: {'User-Agent': 'KurtsCalculator'}});
  if (!r.ok) throw new Error(`Download failed: GitHub answered ${r.status}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kurt-update-'));
  const zip = path.join(dir, 'update.zip');
  fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  progress('Unpacking…');
  const out = path.join(dir, 'unpacked');
  fs.mkdirSync(out);
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  const res = spawnSync(fs.existsSync(tar) ? tar : 'tar', ['-xf', zip, '-C', out], {windowsHide: true});
  if (res.status !== 0) throw new Error(`Couldn't unpack the update (${String(res.stderr || res.error || res.status).trim().slice(0, 200)}).`);
  const exe = process.execPath, dest = path.dirname(exe), name = path.basename(exe);
  const inner = fs.readdirSync(out, {withFileTypes: true}).find(d => d.isDirectory());
  const src = inner && fs.existsSync(path.join(out, inner.name, name)) ? path.join(out, inner.name) : out;
  if (!fs.existsSync(path.join(src, name))) throw new Error(`The update doesn't contain ${name}.`);
  const log = path.join(dest, 'update-log.txt');
  const cmd = path.join(dir, 'update.cmd');
  fs.writeFileSync(cmd, [
    '@echo off',
    `set "LOG=${log}"`,
    'echo %date% %time% waiting for the app to close> "%LOG%"',
    'set /a n=0',
    ':wait',
    `tasklist /FI "IMAGENAME eq ${name}" 2>nul | find /I "${name}" >nul`,
    'if errorlevel 1 goto copy',
    'set /a n+=1',
    'if %n% geq 60 goto copy',
    'ping -n 2 127.0.0.1 >nul', // a one-second pause (timeout.exe needs a console, which this script doesn't have)
    'goto wait',
    ':copy',
    'echo %date% %time% copying the new version>> "%LOG%"',
    `robocopy "${src}" "${dest}" /E /IS /IT /R:30 /W:1 /NP /NFL /NDL >> "%LOG%"`,
    'echo %date% %time% robocopy finished with code %errorlevel% (below 8 is success)>> "%LOG%"',
    `start "" "${exe}"`,
  ].join('\r\n'));
  progress('Restarting…');
  spawn(process.env.ComSpec || 'cmd.exe', ['/d', '/c', cmd], {detached: true, stdio: 'ignore', windowsHide: true}).unref();
  setTimeout(() => app.quit(), 500);
  return true;
}

function registerUpdater() {
  ipcMain.handle('update:check', () => check().catch(e => ({current: app.getVersion(), available: false, reason: String(e.message || e)})));
  ipcMain.handle('update:install', (e, url) => install(url, msg => { try { e.sender.send('update:progress', msg); } catch { /* closed */ } }));
}
module.exports = {registerUpdater};
