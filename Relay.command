#!/bin/zsh -l
# Local macOS launcher for the unzipped project
set -e
cd -- "${0:A:h}"
url="http://127.0.0.1:${PORT:-4173}"
relay_is_ready() {
  /usr/bin/curl -fsS --max-time 1 "$url/" 2>/dev/null | /usr/bin/grep -q '<title>Relay'
}
open_relay() {
  if [[ "${1:-}" != "--no-open" ]]; then /usr/bin/open "$url/"; fi
}
if relay_is_ready; then
  echo "Relay is already running at $url"
  open_relay "${1:-}"
  exit 0
fi
if [[ ! -x node_modules/.bin/node || ! -f node_modules/openclaw/openclaw.mjs ]]; then
  if ! command -v npm >/dev/null; then
    echo "Install Node.js 26.15.1 with npm, then open Relay.command again."
    exit 1
  fi
  npm ci
fi
export PATH="$PWD/node_modules/.bin:$PATH"
node node_modules/vite/bin/vite.js build
(
  for attempt in {1..70}; do
    if relay_is_ready; then open_relay "${1:-}"; exit 0; fi
    sleep 1
  done
) &
echo "Keep this window open while you use Relay. Press Control+C to stop."
exec node scripts/start.mjs
