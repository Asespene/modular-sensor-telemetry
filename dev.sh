#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

BACKEND_CMD=".venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload"
FRONTEND_CMD="npm --prefix frontend run dev"
BRIDGE_CMD=".venv/bin/python -m tools.serial_bridge || echo 'No microcontroller detected. Plug one in and re-run: .venv/bin/python -m tools.serial_bridge'"

if command -v tmux >/dev/null 2>&1; then
  if [[ -n "${TMUX:-}" ]]; then
    WIN_ID="$(tmux new-window -P -F '#{window_id}' -n telemetry -c "$ROOT_DIR" "$BACKEND_CMD")"
    tmux split-window -h -t "$WIN_ID" -c "$ROOT_DIR" "$FRONTEND_CMD"
    tmux split-window -v -t "$WIN_ID" -c "$ROOT_DIR" "sleep 2 && $BRIDGE_CMD"
    tmux select-layout -t "$WIN_ID" main-vertical
  else
    SESSION="telemetry"
    tmux kill-session -t "$SESSION" 2>/dev/null || true
    tmux new-session -d -s "$SESSION" -n telemetry -c "$ROOT_DIR" "$BACKEND_CMD"
    tmux split-window -h -t "$SESSION:telemetry" -c "$ROOT_DIR" "$FRONTEND_CMD"
    tmux split-window -v -t "$SESSION:telemetry" -c "$ROOT_DIR" "sleep 2 && $BRIDGE_CMD"
    tmux select-layout -t "$SESSION:telemetry" main-vertical
    tmux attach-session -t "$SESSION"
  fi
  exit 0
fi

# Fallback if tmux is not installed: send noisy logs to /tmp so Vite URLs stay visible.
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

$BACKEND_CMD >/tmp/telemetry-backend.log 2>&1 &
PIDS+=($!)

sleep 2
if SERIAL_PORT="$(.venv/bin/python -c "from tools.serial_bridge import find_serial_port; print(find_serial_port() or '')")" && [[ -n "$SERIAL_PORT" ]]; then
  echo "Serial bridge running on $SERIAL_PORT (logs: /tmp/telemetry-bridge.log)"
  .venv/bin/python -m tools.serial_bridge --port "$SERIAL_PORT" >/tmp/telemetry-bridge.log 2>&1 &
  PIDS+=($!)
else
  echo "No microcontroller detected on /dev/ttyACM* or /dev/ttyUSB*."
fi

echo "Backend logs: /tmp/telemetry-backend.log"
$FRONTEND_CMD
