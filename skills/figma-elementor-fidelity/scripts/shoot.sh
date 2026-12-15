#!/usr/bin/env bash
# Headless Chrome screenshots at the reference widths — the renderer of record
# (browser panes/emulators can be stuck at a wrong width or zoom).
# Usage: shoot.sh <out-dir> <url> [width[xheight]...]   default: 1440x3000 360x3000
# Captures the window, not the full page: raise the height for long pages.
set -euo pipefail
out="${1:?usage: shoot.sh <out-dir> <url> [WxH...]}"; url="${2:?url}"; shift 2
[ $# -gt 0 ] || set -- 1440x3000 360x3000
chrome="${CHROME:-}"
for c in google-chrome chromium chromium-browser \
         "/c/Program Files/Google/Chrome/Application/chrome.exe" \
         "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; do
  [ -n "$chrome" ] && break
  command -v "$c" >/dev/null 2>&1 && chrome="$c"
done
[ -n "$chrome" ] || { echo "Chrome not found; set CHROME=/path/to/chrome" >&2; exit 1; }
mkdir -p "$out"
slug=$(printf '%s' "$url" | sed -E 's#^https?://##; s#[^A-Za-z0-9]+#-#g; s#-+$##')
for size in "$@"; do
  w="${size%x*}"; h="${size#*x}"; [ "$h" = "$size" ] && h=3000
  file="$out/$slug-$w.png"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --ignore-certificate-errors \
    --window-size="$w,$h" --screenshot="$file" "$url" >/dev/null 2>&1
  [ -s "$file" ] && echo "✅ $file" || echo "❌ $file"
done
