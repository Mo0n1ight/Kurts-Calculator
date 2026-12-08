// Checks GitHub Releases for a newer version and installs it over this copy of the app.
// The release zip holds a KurtsCalculator-win32-x64 folder; after the app quits, a small PowerShell script
// unpacks it, copies it over the folder the app runs from, and starts the app again.
const {app, ipcMain} = require('electron');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawn} = require('child_process');

const REPO = 'Mo0n1ight/Kurt-s-Calculator';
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

async function install(url) {
  if (!app.isPackaged) throw new Error('Updates only install in the packaged app.');
  const r = await fetch(url, {headers: {'User-Agent': 'KurtsCalculator'}});
  if (!r.ok) throw new Error(`Download failed: ${r.status}`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kurt-update-'));
  const zip = path.join(dir, 'update.zip');
  fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
  const exe = process.execPath, dest = path.dirname(exe);
  const ps1 = path.join(dir, 'update.ps1');
  fs.writeFileSync(ps1, [
    'param($Zip, $Dest, $Exe, $ProcId)',
    'Wait-Process -Id $ProcId -ErrorAction SilentlyContinue',
    'Start-Sleep -Milliseconds 500',
    '$tmp = Join-Path (Split-Path $Zip) "unpacked"',
    'Expand-Archive -Path $Zip -DestinationPath $tmp -Force',
    '$src = Get-ChildItem $tmp -Directory | Select-Object -First 1',
    'if (-not $src) { $src = Get-Item $tmp }',
    'robocopy $src.FullName $Dest /E /R:5 /W:1 /NFL /NDL /NJH /NJS | Out-Null',
    'Start-Process -FilePath $Exe',
  ].join('\r\n'));
  spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ps1, zip, dest, exe, String(process.pid)],
    {detached: true, stdio: 'ignore'}).unref();
  setTimeout(() => app.quit(), 300);
  return true;
}

function registerUpdater() {
  ipcMain.handle('update:check', () => check().catch(e => ({current: app.getVersion(), available: false, reason: String(e.message || e)})));
  ipcMain.handle('update:install', (_e, url) => install(url));
}
module.exports = {registerUpdater};
