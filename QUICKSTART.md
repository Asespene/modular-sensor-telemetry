# Arduino Telemetry Quickstart

Use this procedure to connect an Arduino Uno and view live sensor data on your computer or phone.

## Prerequisites

- Python virtual environment (`.venv`) with `websockets` installed.
- Node.js and installed `frontend/` dependencies.
- PlatformIO (`pio`) installed.
- Arduino Uno connected by USB cable.

## 1. Upload the Firmware

Warning: Close any Serial Monitor before you upload or start the bridge. Only one program can use the serial port at a time.

1. Connect the Arduino Uno to your computer with a USB cable.
2. Open a terminal in the repository root.
3. Upload the firmware from `firmware/`:

```bash
cd firmware && pio run -t upload
```

4. Return to the repository root:

```bash
cd ..
```

## 2. Start the Application

1. Run the launcher script from the repository root:

```bash
./dev.sh
```

The script starts three services:

- FastAPI backend (`uvicorn`) on port `8000`.
- Vite dashboard (`frontend/`) on port `5173`.
- Serial bridge (`tools/serial_bridge.py`), which detects `/dev/ttyACM*` or `/dev/ttyUSB*` automatically.

If `tmux` is installed, the script opens three panes. If `tmux` is not installed, backend and bridge logs write to `/tmp/telemetry-backend.log` and `/tmp/telemetry-bridge.log`.

## 3. Open the Dashboard

### On Your Computer

1. Open `http://localhost:5173` in a web browser.
2. Confirm the top-right status shows `LIVE`.
3. Confirm your sensor card appears under `Live sensors`.
4. Click any sensor card to pin it in a tab at the top.

### On Your Phone (PWA)

1. Connect your phone to the same Wi-Fi network as your computer.
2. Find the `Network: http://<computer-ip>:5173` URL printed in the Vite pane.
3. Open that URL in Safari (iOS) or Chrome (Android).
4. Tap **Share -> Add to Home Screen** (iOS) or **Menu -> Install app** (Android) to use it full-screen.

## 4. Stop the Application

- Inside `tmux`: press `Ctrl+C` in each pane, or run:

```bash
tmux kill-session -t telemetry
```

- Without `tmux`: press `Ctrl+C` in the terminal that runs `./dev.sh`.

## Manual Commands (Optional)

Run these commands in three separate terminals from the repository root if you do not use `./dev.sh`.

Terminal 1 (backend):

```bash
.venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload
```

Terminal 2 (frontend):

```bash
cd frontend && npm run dev
```

Terminal 3 (serial bridge):

```bash
.venv/bin/python -m tools.serial_bridge
```

## Troubleshooting

- **Symptom:** Backend logs show `No supported WebSocket library detected` and `/ws` returns `404`.
- **Action:** Install `websockets` into `.venv` and restart `uvicorn`:

```bash
.venv/bin/python -m pip install websockets
```

- **Symptom:** Bridge prints `No microcontroller detected`.
- **Action:** Check the USB cable and list active serial ports:

```bash
ls /dev/ttyACM* /dev/ttyUSB*
```

- **Symptom:** Serial port open fails with `Permission denied` or `Device or resource busy`.
- **Action:** Close Arduino IDE Serial Monitor and PlatformIO Serial Monitor, and confirm your Linux user is in the `dialout` group.
