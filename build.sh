#!/bin/sh
# Build Carrel for the system you are on. Needs Node 22 and Rust (and on Linux the WebKitGTK 4.1 packages).
set -e
cd "$(dirname "$0")"
(cd pake && npm install --omit=dev --no-audit --no-fund)
case "$(uname -s)" in
  Darwin) icon=icon.png targets=app extra=--hide-title-bar ;;
  Linux) icon=icon.png targets=deb,appimage extra= ;;
  *) icon=icon.ico targets=x64 extra= ;;
esac
mkdir -p out && cd out
node ../pake/dist/cli.js ../web --name Carrel --identifier com.adi.carrel --icon "../$icon" --width 1440 --height 900 --targets "$targets" $extra
