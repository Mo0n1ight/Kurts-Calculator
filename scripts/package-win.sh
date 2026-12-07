#!/usr/bin/env bash
# Builds a portable Windows folder without Wine. On Windows itself, `npm run package` works too.
set -euo pipefail
cd "$(dirname "$0")/.."
VER=$(node -p "require('electron/package.json').version")
ZIP=$(find ~/.cache/electron -name "electron-v$VER-win32-x64.zip" | head -1)
OUT=release/Champions10v10Calc-win32-x64
npm run build
rm -rf "$OUT" && mkdir -p "$OUT"
unzip -q "$ZIP" -d "$OUT"
mv "$OUT/electron.exe" "$OUT/Champions10v10Calc.exe"
rm -f "$OUT/resources/default_app.asar"
APP="$OUT/resources/app"; mkdir -p "$APP/electron"
cp -r dist "$APP/dist"; cp electron/main.cjs "$APP/electron/"
node -e "const p=require('./package.json');require('fs').writeFileSync('$APP/package.json',JSON.stringify({name:p.name,version:p.version,main:p.main},null,2))"
(cd release && rm -f Champions10v10Calc-win32-x64.zip && zip -qr Champions10v10Calc-win32-x64.zip Champions10v10Calc-win32-x64)
ls -la release
