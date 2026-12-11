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
  // Windows installs the update itself; the Mac build points to the release page (the new app is dragged into Applications).
  const mac = process.platform === 'darwin';
  const zip = (rel.assets || []).find(a => (mac ? /darwin-arm64\.zip$/i : /win32-x64\.zip$/i).test(a.name));
  return {current: app.getVersion(), latest: rel.tag_name, notes: rel.body || '', page: rel.html_url, manual: mac,
    available: !!zip && newer(parse(rel.tag_name), parse(app.getVersion())), url: zip && zip.browser_download_url, packaged: app.isPackaged};
}

// Updating, so that a failure shows in the app instead of leaving it closed:
//  1. Download the zip and unpack it with Windows' own tar.exe, and check the new app is there.
//  2. Copy the new app code (resources/app) over this one while the app is still open: those files aren't locked.
//  3. If Electron's own files (the .exe, .dll, .pak ...) are unchanged, which is the usual case, just relaunch.
//     Only when they changed does a batch script finish the copy after the app closes (that one shows a console window).
// Every step is logged to update-log.txt next to KurtsCalculator.exe.
const crypto = require('crypto');
const same = (a, b) => {
  try {
    const sa = fs.statSync(a), sb = fs.statSync(b);
    if (sa.size !== sb.size) return false;
    const h = f => crypto.createHash('sha1').update(fs.readFileSync(f)).digest('hex');
    return h(a) === h(b);
  } catch { return false; }
};
function listFiles(root, skip) {
  const out = [];
  const walk = rel => {
    for (const d of fs.readdirSync(path.join(root, rel), {withFileTypes: true})) {
      const r = path.join(rel, d.name);
      if (skip(r)) continue;
      if (d.isDirectory()) walk(r); else out.push(r);
    }
  };
  walk('');
  return out;
}

async function install(url, progress) {
  if (!app.isPackaged) throw new Error('Updates only install in the packaged app.');
  const exe = process.execPath, dest = path.dirname(exe), name = path.basename(exe);
  const logFile = path.join(dest, 'update-log.txt');
  const log = msg => { try { fs.appendFileSync(logFile, `${new Date().toISOString()} ${msg}\r\n`); } catch { /* read-only */ } };
  try { fs.writeFileSync(logFile, ''); } catch { /* read-only */ }
  log(`Updating from ${app.getVersion()} using ${url}`);
  progress('Downloading…');
  const r = await fetch(url, {headers: {'User-Agent': 'KurtsCalculator'}});
  if (!r.ok) throw new Error(`Download failed: GitHub answered ${r.status}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kurt-update-'));
  const zip = path.join(dir, 'update.zip');
  fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  log(`Downloaded ${fs.statSync(zip).size} bytes to ${zip}`);
  progress('Unpacking…');
  const out = path.join(dir, 'unpacked');
  fs.mkdirSync(out);
  const tar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  const res = spawnSync(fs.existsSync(tar) ? tar : 'tar', ['-xf', zip, '-C', out], {windowsHide: true});
  if (res.status !== 0) { log(`tar failed: ${res.stderr || res.error}`); throw new Error(`Couldn't unpack the update (${String(res.stderr || res.error || res.status).trim().slice(0, 200)}).`); }
  const inner = fs.readdirSync(out, {withFileTypes: true}).find(d => d.isDirectory());
  const src = inner && fs.existsSync(path.join(out, inner.name, name)) ? path.join(out, inner.name) : out;
  if (!fs.existsSync(path.join(src, name))) throw new Error(`The update doesn't contain ${name}.`);
  log(`Unpacked to ${src}`);

  progress('Installing…');
  const appDir = path.join('resources', 'app');
  fs.cpSync(path.join(src, appDir), path.join(dest, appDir), {recursive: true, force: true});
  log('Copied the new app code');
  // The .exe carries the app's version number, so it differs every release even when Electron didn't change:
  // Electron's own version file decides, and the old .exe keeps running the new app code.
  const sameElectron = same(path.join(src, 'version'), path.join(dest, 'version'));
  const changed = listFiles(src, r => r === appDir).filter(f => !same(path.join(src, f), path.join(dest, f)));
  if (sameElectron || !changed.length) {
    log('Electron files unchanged: relaunching');
    progress('Restarting…');
    app.relaunch();
    setTimeout(() => app.quit(), 300);
    return true;
  }
  // Electron itself changed: copy the rest after the app closes. robocopy retries while Windows still holds the files.
  log(`Electron files changed (${changed.slice(0, 5).join(', ')}${changed.length > 5 ? ' ...' : ''}): copying after the app closes`);
  const sys = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  const cmd = path.join(dir, 'update.cmd');
  fs.writeFileSync(cmd, [
    '@echo off',
    'title Updating Kurt\'s Calculator',
    `"${sys}\\PING.EXE" -n 4 127.0.0.1 >nul`,
    `echo %date% %time% copying the new version>> "${logFile}"`,
    `"${sys}\\Robocopy.exe" "${src}" "${dest}" /E /IS /IT /R:60 /W:1 /NP /NFL /NDL >> "${logFile}"`,
    `echo %date% %time% robocopy finished with code %errorlevel% (below 8 is success)>> "${logFile}"`,
    `start "" "${exe}"`,
  ].join('\r\n'));
  progress('Restarting…');
  // Started through Windows Script Host with a hidden window (style 0): the script and the programs it runs show no console.
  const vbs = path.join(dir, 'update.vbs');
  const q = s => '""' + s + '""'; // a quote inside a VBScript string
  fs.writeFileSync(vbs, `CreateObject("WScript.Shell").Run "${q(path.join(sys, 'cmd.exe'))} /d /c ${q(cmd)}", 0, False\r\n`);
  spawn(path.join(sys, 'wscript.exe'), ['//B', '//Nologo', vbs], {detached: true, stdio: 'ignore', windowsHide: true}).unref();
  setTimeout(() => app.quit(), 500);
  return true;
}

function registerUpdater() {
  ipcMain.handle('update:check', () => check().catch(e => ({current: app.getVersion(), available: false, reason: String(e.message || e)})));
  ipcMain.handle('update:install', (e, url) => install(url, msg => { try { e.sender.send('update:progress', msg); } catch { /* closed */ } }));
}
module.exports = {registerUpdater};
