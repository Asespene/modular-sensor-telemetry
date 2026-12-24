ROADMAP.md: modular-sensor-telemetry
Status date: 2026-12-14. Versions were checked against public release pages on that date. Re-check before pinning.

1. Goal and constraints
Goal. A modular telemetry system. Sensor nodes (Arduino Uno now, ESP32 later) emit contract-shaped JSON. A local FastAPI backend validates and stores accepted records in SQLite. A React dashboard shows the latest and recent readings per (device_id, sensor_id).

Stack. Firmware: C/C++ (Arduino framework) with portable core modules. Backend and tools: Python. Storage: SQLite, with Postgres as a possible later step. Frontend: React + TypeScript (last milestone).

Constraints.

All code is written by hand to learn. This file holds no implementation code.

One validation path (backend/validation.py) is shared by the CLI and the API.

Only accepted records are stored. Syntax errors return 400. Contract violations return 422.

"Latest" means last inserted (autoincrement id), not highest sequence or uptime_ms, because both reset on device reboot.

received_at is stamped by the server in UTC. The device never supplies it.

No uniqueness constraint on (device_id, sequence).

Core logic must be testable in CI without hardware.

Done so far. Uno potentiometer, Serial JSON contract, 25-record capture validated, FastAPI ingestion, SQLite storage, storage and API tests, CI on GitHub Actions (PR #15), Serial-to-HTTP bridge and tests (PR #16–#17), and history query and endpoint (PR #18–#19).

2. Library choices
Purpose	Choice	Version (checked 2026-12-14)	Why this over alternatives
API framework	FastAPI	0.168.0	Built-in routing, automatic docs, and a first-party TestClient. Flask needs extra pieces for async and WebSockets. Django is too heavy for a small ingest service. Pin it, because FastAPI is still 0.x and its docs say any release can break.
ASGI server	uvicorn	0.56.0	The default server in FastAPI's docs, with reload for development. Hypercorn adds HTTP/2 you don't need. Gunicorn is for multi-process production.
HTTP client	httpx	0.29.0 (stable; 1.0 is still dev)	FastAPI's TestClient is built on it, so one client serves both the bridge and the tests. requests is fine but would add a second HTTP library. Pin the stable line and avoid 1.0 dev builds.
Serial	pyserial	3.5	The de facto standard, with a stable API that has not changed in years. pyserial-asyncio adds complexity a one-line-per-second bridge doesn't need.
Storage	sqlite3 (standard library)	bundled with Python	Zero dependencies, and the SQL is visible, which helps learning. SQLAlchemy is worth it only once you move to Postgres or need migrations.
Tests	pytest	9.x (pin whatever your install resolves)	tmp_path fixtures give each test a fresh database file. unittest is more verbose.
Python	3.11 or newer	not verified for your machine	uvicorn 0.55 dropped Python 3.10 support. Match your CI matrix to your local version.
Distance sensor	Pololu VL53L1X Arduino library	1.3.1 (2022-02-18)	Simple I2C API with ROI and multi-sensor examples. ST's full API is larger and meant for production tuning.
ESP32 core	arduino-esp32	4.0.0 (2026-11-19, ESP-IDF 6.1.1)	A new major version. The prior stable line is 3.3.12. Choose one and record it. Expect library compatibility bumps on 4.0.0.
CI	GitHub Actions	n/a	Already in use.
Frontend	React + TypeScript + Vite	not verified; pin at milestone 6	Matches your plan. Check current versions when you start.
3. File and folder structure
text
modular-sensor-telemetry/
  ROADMAP.md
  README.md
  requirements.txt            # pinned runtime + test deps
  .gitignore                  # *.db, *.sqlite3, virtualenv, caches
  .github/workflows/ci.yml
  docs/
    telemetry-contract.md     # fields, types, quality values, error codes
    capture-procedure.md
  firmware/
    uno_potentiometer/        # sketch: SensorReading -> TelemetryRecord -> JSON line
    core/                     # portable C modules (no Arduino headers)
    esp32_node/               # later
  backend/
    app.py                    # routes, lifespan, error mapping
    validation.py             # validate_record(record) -> list of errors
    storage.py                # init_db, insert_telemetry, get_latest_record, (later) get_history
    ws_manager.py             # later
  tools/
    validate_telemetry.py     # CLI over validation.py
    serial_bridge.py          # parse_serial_line, forward_record, run_bridge
  data/
    uno-live-capture.ndjson
  tests/
    test_validation.py
    test_storage.py
    test_api.py
    test_serial_bridge.py
  frontend/                   # later
4. Milestones
M1: Serial-to-HTTP bridge (done)
Data flow. Open serial port, wait for the Uno reset, clear the input buffer, read one line at a time, parse it, POST it to /telemetry, log the outcome, and repeat. On any failure, log it and continue.

Standard pattern. Split I/O from logic: a pure parser, a forwarder that takes an injected HTTP client, and a thin loop that wires them together.

Why standard. Pure functions can be unit-tested in CI with fake lines and the FastAPI TestClient. Only the loop needs hardware.

Tradeoff. The bridge is a separate process that must be started and supervised. In return, the firmware stays unchanged and the same backend endpoint serves the later ESP32.

Done when.

Parser tests cover blank lines, truncated JSON and valid lines.

Forwarder tests cover 201, 422 and a connection error without crashing.

With the backend running, turning the potentiometer changes the /latest response within a couple of seconds.

Records stored from the bridge match what the validator accepts offline.

M2: Backend hardening and history (done)
Data flow. Add a history query: filter by (device_id, sensor_id), order by id descending, apply a limit, and return rows newest first. Add the supporting index on (device_id, sensor_id, id DESC).

Standard pattern. Append-only event table with an index matched to the read query, and a bounded limit on every list endpoint.

Why standard. Telemetry is write-heavy and read by recency. An index matched to that access path keeps reads fast as rows grow.

Tradeoff. Unbounded retention grows the database forever. Decide on a retention rule (for example, delete rows older than N days) or accept growth for now.

Done when.

History returns the expected rows in order, with a default and a maximum limit.

Unknown pair returns an empty list or 404, as documented in the contract file.

Tests cover ordering after a simulated reboot, where sequence goes backward.

M3: Second and third sensors (VL53L1X, rain module) (current)
Data flow. Each sensor driver returns a SensorReading (value plus validity). The record builder adds identity and metadata. The serializer emits one JSON line per reading.

Standard pattern. Hardware abstraction through one small reading type, so adding a sensor adds a driver and not a new pipeline.

Why standard. The backend and dashboard group by (device_id, sensor_id) and never need to know sensor internals.

Tradeoff. A shared contract can hide sensor-specific detail, such as ranging status. Capture detail only if the dashboard needs it. Otherwise map failures to quality and a null value.

Done when.

Each new sensor has a documented sensor_type, metric and unit in the contract file.

A capture from each sensor passes the validator and the bridge.

A sensor that is unplugged produces unavailable records with a null value, and the sketch keeps running.

M4: ESP32 direct Wi-Fi POST
Data flow. Connect to Wi-Fi, build the same record, POST it as JSON to /telemetry, and handle failures by retrying with a delay.

Standard pattern. The device pushes to a stable HTTP endpoint, with local buffering or drop-and-continue on failure.

Why standard. HTTP is simple to debug, and the same contract works over Serial and Wi-Fi.

Tradeoff. Plain HTTP on a local network is easy but unencrypted. HTTPS on a microcontroller adds certificate handling. Decide based on where the backend runs.

Done when.

The ESP32 posts records that the backend accepts, with no bridge in the path.

Wi-Fi drops and backend restarts do not reboot the device or flood the server.

device_id is unique per node and documented.

M5: Live push (WebSocket)
Data flow. After a successful insert, broadcast the stored record to connected clients. On connect, clients fetch the current state through REST first, then listen.

Standard pattern. Initial load over REST, then incremental updates over a socket.

Why standard. REST gives a consistent snapshot, and the socket removes the need for polling.

Tradeoff. Connection tracking adds state to the server. Polling /latest every second is simpler and may be enough for a single-user local dashboard.

Done when.

A rejected record produces no broadcast.

A client that disconnects is removed without errors for other clients.

Tests cover broadcast after insert only.

M6: Dashboard (React + TypeScript)
Data flow. Load latest values over REST. Group records by (device_id, sensor_id). Render one card per active sensor with the reading, the quality badge, a freshness state and a rolling chart.

Standard pattern. A typed API client, state keyed by sensor pair, and a generic card component.

Why standard. New sensors appear automatically without UI changes.

Tradeoff. Freshness computed in the browser depends on the browser clock. Computing it from the server's received_at and a server-supplied "now" avoids skew, at the cost of an extra field.

Done when.

A new sensor appears in the UI without code changes.

null values show as "Unavailable".

ONLINE, STALE and OFFLINE thresholds are documented and tied to the send interval.

5. Edge cases and API gotchas
Uno resets when the port opens (DTR). Wait about 2 seconds and clear stale input after opening. Partial first lines are normal. See the pySerial API.

One owner of the port. Close the Arduino IDE Serial Monitor before running the bridge. On Linux, your user may need the dialout group.

Read timeouts. Without a timeout, a blocking read can hang forever. A timeout lets the loop handle shutdown cleanly.

Sequence and uptime reset on reboot. Never use them to define "latest". See SQLite AUTOINCREMENT.

SQLite type affinity. A REAL column returns 331.0 for an ADC reading of 331. Decide and test the response shape. See SQLite datatypes.

Connections and transactions. with sqlite3.connect(...) commits or rolls back but does not close the connection. Close it explicitly. See the sqlite3 docs.

Parameterized queries only. Never format values into SQL strings.

Database path. Anchor it to the repo root, not the working directory. Tests must pass a temporary path. See pytest tmp_path.

Startup and restart tests. Create the database in the app's lifespan handler. Simulate a restart by creating a fresh TestClient on the same database file. See FastAPI lifespan events and testing.

FastAPI is pre-1.0. Pin the version and read release notes before upgrading. See 
About FastAPI versions
.

httpx 1.0 is still in dev. Pin the stable 0.29 line. See the httpx docs.

Error code split. 400 means the body is not parseable JSON. 422 means the JSON fails the contract. Keep this consistent in the validator, API and bridge logging.

Timestamps. Store UTC with a consistent text format. See datetime.

WebSockets. Handle disconnects when broadcasting. See FastAPI WebSockets.

VL53L1X. Follow the 
Pololu library README
 for init, timing budget and timeouts.

ESP32 core 4.0.0 is new. Check the Arduino-ESP32 docs and release notes for library compatibility.

CI cannot see hardware. Keep Serial and sensor code behind testable boundaries. See GitHub Actions docs.
