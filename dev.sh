#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

PIDS=()

cleanup() {
  echo ""
  echo "Stopping services..."
  for pid in "${PIDS[@]:-}"; do
    if kill -0 "$pid" 2>/dev/null; then
      kill "$pid" 2>/dev/null || true
    fi
  done
  wait 2>/dev/null || true
}

trap cleanup EXIT INT TERM

.venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload &
PIDS+=($!)

npm --prefix frontend run dev &
PIDS+=($!)

sleep 2

if SERIAL_PORT="$(.venv/bin/python -c "from tools.serial_bridge import find_serial_port; print(find_serial_port() or '')")" && [[ -n "$SERIAL_PORT" ]]; then
  echo "Detected microcontroller on $SERIAL_PORT. Starting serial bridge..."
  .venv/bin/python -m tools.serial_bridge --port "$SERIAL_PORT" &
  PIDS+=($!)
else
  echo "No microcontroller detected on /dev/ttyACM* or /dev/ttyUSB*. Running backend and frontend only."
fi

wait
