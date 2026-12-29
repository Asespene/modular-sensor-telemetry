# Modular Sensor Telemetry Platform

This project is an end-to-end embedded telemetry system.
It connects microcontroller sensors to a Python backend and a live React web dashboard.

The architecture separates five layers:

1. **Sensor acquisition** (`SensorReading`) in `firmware/src/main.cpp`
2. **JSON serialization** (`transformToJson`) over USB Serial
3. **Contract validation** (`validate_record`) in `backend/validation.py`
4. **Data storage** (`telemetry.db`) in `backend/storage.py`
5. **Live visualization** in `frontend/`

---

## Architecture

```text
Physical Sensors (Potentiometer, Motion PIR, Rain Drop Module)
      │
      ▼
Firmware Sensor Adapters (firmware/src/main.cpp — Arduino Uno / PlatformIO)
      ├── readPotentiometer() / readMotionSensor() / readRainSensor() -> SensorReading
      ├── Envelope assembly (device_id, sensor_id, sequence, uptime_ms, quality)
      └── transformToJson() -> 1 NDJSON line/sec over USB Serial
      │
      ▼
Serial-to-HTTP Bridge (tools/serial_bridge.py)
      ├── Detects /dev/ttyACM* or /dev/ttyUSB*
      ├── Parses NDJSON lines and sends POST /telemetry
      └── Logs errors without stopping on bad lines
      │
      ▼
Backend Server (backend/)
      ├── Shared contract rules: backend/validation.py
      ├── FastAPI REST + WebSocket server: backend/app.py (port 8000)
      ├── SQLite database: backend/storage.py (telemetry.db)
      └── WebSocket manager: backend/ws_manager.py (WS /ws)
      │
      ▼
Web Dashboard (frontend/ — React + TypeScript + Vite on port 5173)
      ├── Loads initial data from REST (/api/sensors/latest and /history)
      ├── Receives live updates from WebSocket (/ws)
      └── Shows sensor cards, sparklines, filters, and pinned tabs
```

---

## Repository Structure

```text
.
├── dev.sh                          # One-command launcher (backend, frontend, serial bridge)
├── QUICKSTART.md                   # Arduino and browser setup guide
├── PLATFORMIO_SETUP_GUIDE.md       # PlatformIO setup guide
├── requirements.txt                # Python packages
├── backend/
│   ├── app.py                      # FastAPI routes (REST and WebSocket /ws)
│   ├── storage.py                  # SQLite schema and queries
│   ├── validation.py               # Telemetry contract validator
│   └── ws_manager.py               # WebSocket connection manager
├── firmware/
│   ├── platformio.ini              # Board environments (uno, nano, mega, esp32)
│   ├── lib/proximity/              # Portable C distance classifier
│   └── src/main.cpp                # Sensor adapters and Serial JSON output
├── frontend/
│   ├── vite.config.ts              # Dev server (port 5173) and proxy to port 8000
│   └── src/                        # React dashboard source code
├── tools/
│   ├── serial_bridge.py            # USB Serial to HTTP forwarder
│   └── validate_telemetry.py       # Offline CLI validator
├── tests/
│   ├── db/test_db.py               # SQLite tests
│   ├── fixtures/                   # Valid, invalid, and live NDJSON captures
│   ├── test_api.py                 # API endpoint tests
│   ├── test_serial_bridge.py       # Serial bridge tests
│   └── test_ws.py                  # WebSocket tests
└── c-prac/distance-classifier/     # Standalone C module and unit tests
```

---

## Telemetry Contract (Schema v1)

Every telemetry record contains 10 required fields (see [docs/telemetry-contract.md](docs/telemetry-contract.md)):

```json
{
  "schema_version": 1,
  "device_id": "node-01",
  "sequence": 15,
  "uptime_ms": 18391,
  "sensor_id": "pot-01",
  "sensor_type": "potentiometer",
  "metric": "raw_adc",
  "value": 289,
  "unit": "count",
  "quality": "ok"
}
```

When `POST /telemetry` accepts a record, the backend adds a UTC timestamp:

```json
{
  "received_at": "2026-11-24T19:54:15.269864+00:00"
}
```

### Supported Sensors

| `sensor_type` | `metric` | `unit` | Valid `value` range (`quality: "ok"`) |
| :--- | :--- | :--- | :--- |
| `potentiometer` | `raw_adc` | `count` | `0` – `1023` |
| `motion` | `motion_detected` | `state` | `0` – `1` |
| `rain` | `rain_detected` | `state` | `0` – `1` (active-low inverted in firmware) |

### Contract Rules

- `schema_version` (`1`), `sequence` (`>= 0`), and `uptime_ms` (`>= 0`) must be integers. Booleans are rejected.
- `device_id` and `sensor_id` must be non-empty strings.
- When `quality` is `"ok"`, `value` must be a number in the valid range for that sensor.
- When `quality` is `"unavailable"`, `value` must be `null`.
- The backend never writes invalid records (`400` or `422`) to SQLite.

---

## Prerequisites

- Python 3.11 or newer
- Node.js and npm
- PlatformIO (`pio`)
- Optional: `tmux` (if absent, `./dev.sh` writes logs to `/tmp`)

---

## Installation

### 1. Create the Python Environment

1. Create a virtual environment in `.venv`:

```bash
python3 -m venv .venv
```

2. Activate the virtual environment:

```bash
source .venv/bin/activate
```

3. Install the Python packages and WebSocket support:

```bash
pip install -r requirements.txt && pip install websockets
```

### 2. Install Frontend Packages

1. Install the Node packages for `frontend/`:

```bash
npm --prefix frontend install
```

### 3. Upload the Firmware

Warning: Close any Serial Monitor before you upload firmware. Only one program can use the serial port at a time.

1. Open `firmware/src/main.cpp` and uncomment the sensors that you wired inside `loop()`.
2. Connect the Arduino Uno to your computer with a USB cable.
3. Compile and upload the firmware:

```bash
pio run -d firmware -t upload
```

---

## Start the Application

### Option A: Use the Launcher Script

1. Run the launcher script from the repository root:

```bash
./dev.sh
```

The script starts the backend on port `8000`, the frontend on port `5173`, and the serial bridge.

2. Open `http://localhost:5173` in a browser to view the dashboard.
3. Open `http://localhost:8000/docs` in a browser to view the API documentation.

### Option B: Start Each Service Manually

1. Start the backend in terminal 1:

```bash
.venv/bin/python -m uvicorn backend.app:app --host 0.0.0.0 --port 8000 --reload
```

2. Start the frontend in terminal 2:

```bash
npm --prefix frontend run dev
```

3. Start the serial bridge in terminal 3:

```bash
.venv/bin/python -m tools.serial_bridge
```

---

## Reconnect the Arduino Without Restarting

If you unplug and replug the Arduino USB cable, the serial bridge exits.
The backend and frontend continue to run.
You do not need to rerun `./dev.sh`.

1. Plug the Arduino USB cable back in.
2. Run the serial bridge command in the repository root:

```bash
.venv/bin/python -m tools.serial_bridge
```

If `(.venv)` is already active in your terminal, you can run:

```bash
python -m tools.serial_bridge
```

To select a specific serial port, run:

```bash
.venv/bin/python -m tools.serial_bridge --port /dev/ttyACM0
```

---

## API Endpoints

| Method and Path | Function |
| :--- | :--- |
| `GET /health` | Returns `{"status": "ok"}`. |
| `POST /telemetry` | Validates and stores one record, then sends it to `/ws`. |
| `GET /sensors/latest` | Returns the latest record for each `(device_id, sensor_id)`. |
| `GET /devices/{device_id}/sensors/{sensor_id}/latest` | Returns the latest record for one sensor. |
| `GET /devices/{device_id}/sensors/{sensor_id}/history?limit=50` | Returns recent records newest first (`1 <= limit <= 500`). |
| `WS /ws` | Streams accepted telemetry records in real time. |

---

## Test and Verify Commands

Run the full automated test suite:

```bash
.venv/bin/python -m pytest -v
```

Validate offline NDJSON capture files:

```bash
.venv/bin/python tools/validate_telemetry.py tests/fixtures/potentiometer-valid.ndjson
```

```bash
.venv/bin/python tools/validate_telemetry.py tests/fixtures/telemetry-invalid.ndjson
```

```bash
.venv/bin/python tools/validate_telemetry.py tests/fixtures/uno-live-capture.ndjson
```

Send a test record without hardware (while the backend is running):

```bash
curl -X POST http://127.0.0.1:8000/telemetry \
  -H "Content-Type: application/json" \
  -d '{"schema_version":1,"device_id":"node-01","sequence":0,"uptime_ms":1000,"sensor_id":"pot-01","sensor_type":"potentiometer","metric":"raw_adc","value":512,"unit":"count","quality":"ok"}'
```

Type-check and build the frontend:

```bash
npm --prefix frontend run build
```

Compile the firmware without uploading:

```bash
pio run -d firmware
```

Run the C distance classifier unit tests:

```bash
cd c-prac/distance-classifier && gcc -Wall -Wextra -std=c11 proximity.c test_proximity.c -o test && ./test
```

---

## Debug and Troubleshoot

### View Logs

- With `tmux`: `./dev.sh` opens three panes that show live output. Press `Ctrl+C` in each pane or run `tmux kill-session -t telemetry` to stop.
- Without `tmux`: Run these commands to watch the log files:

```bash
tail -f /tmp/telemetry-backend.log
```

```bash
tail -f /tmp/telemetry-bridge.log
```

### Common Problems

| Problem | Cause | Action |
| :--- | :--- | :--- |
| `/ws` returns `404` | `websockets` is missing from `.venv`. | Run `.venv/bin/python -m pip install websockets` and restart `uvicorn`. |
| `No microcontroller detected` | The board is unplugged or uses another port. | Run `ls /dev/ttyACM* /dev/ttyUSB*` and pass `--port`. |
| `Permission denied` or `Device or resource busy` | Another Serial Monitor is open, or user lacks `dialout`. | Close all Serial Monitors. On Linux, run `sudo usermod -aG dialout $USER` and log in again. |
| `422 Validation Failed` | The record fails contract rules in `backend/validation.py`. | Check the `errors` array in the HTTP response. |
| Dashboard shows no cards | The backend is stopped or has no records. | Open `http://localhost:8000/sensors/latest` and check browser DevTools. |

---

## Milestones

- [x] **Milestone A:** Portable C classifier (`proximity.c` and `proximity.h`) and desktop unit tests.
- [x] **Milestone B:** Telemetry contract v1 (`docs/telemetry-contract.md`).
- [x] **Milestone C:** Modular firmware adapters (`potentiometer`, `motion`, `rain`) in `firmware/src/main.cpp`.
- [x] **Milestone D:** Offline CLI validator (`tools/validate_telemetry.py`) and live Uno captures.
- [x] **Milestone E/F:** FastAPI backend, SQLite storage, history endpoint, and `pytest` CI.
- [x] **Milestone G:** Serial-to-HTTP bridge (`tools/serial_bridge.py`) and `./dev.sh` launcher.
- [x] **Milestone H:** React and TypeScript dashboard with WebSocket live updates.
- [ ] **Milestone I:** Direct ESP32 Wi-Fi telemetry and cloud deployment.
