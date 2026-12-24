#!/usr/bin/env bash
set -euo pipefail

# Raspberry Pi Alarm Clock - Minimal Wayland Kiosk Launcher
# Waits for the local FastAPI backend to become healthy, then launches
# Chromium in fullscreen kiosk mode under the `cage` Wayland compositor.

URL="${KIOSK_URL:-http://127.0.0.1:8000}"
HEALTH_URL="${KIOSK_HEALTH_URL:-${URL}/api/health}"
WAIT_SECONDS="${KIOSK_WAIT_SECONDS:-30}"

for _ in $(seq 1 "$WAIT_SECONDS"); do
  if curl -fsS "$HEALTH_URL" >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

CHROMIUM_BIN=""
for candidate in chromium chromium-browser; do
  if command -v "$candidate" >/dev/null 2>&1; then
    CHROMIUM_BIN="$candidate"
    break
  fi
done

if [[ -z "$CHROMIUM_BIN" ]]; then
  echo "Error: Neither 'chromium' nor 'chromium-browser' was found in PATH." >&2
  exit 1
fi

exec cage -s -- "$CHROMIUM_BIN" \
  --kiosk \
  --disable-dev-shm-usage \
  --disable-pinch \
  --ozone-platform=wayland \
  --enable-gpu-rasterization \
  --ignore-gpu-blocklist \
  --noerrdialogs \
  --disable-infobars \
  --disable-session-crashed-bubble \
  --autoplay-policy=no-user-gesture-required \
  --check-for-update-interval=31536000 \
  "$URL"
