import json
from pathlib import Path

import httpx
from fastapi.testclient import TestClient

from backend import app as app_module
from tools.serial_bridge import forward_record, parse_serial_line


# Build a valid 10-field contract payload (matching what main.cpp emits over Serial),
# with optional overrides so each test only specifies the field it wants to vary.
def make_payload(**override) -> dict:
    base = {
        "schema_version": 1,
        "device_id": "node-01",
        "sequence": 0,
        "uptime_ms": 1500,
        "sensor_id": "pot-01",
        "sensor_type": "potentiometer",
        "metric": "raw_adc",
        "unit": "count",
        "quality": "ok",
        "value": 331,
    }
    base.update(override)
    return base


def test_parse_serial_line_blank_and_timeout() -> None:
    """Blank lines and timeout reads (b"") must return None so open_bridge skips them."""
    # In open_bridge, ser.readline() returns b"" on timeout or "\n" between lines.
    # parse_serial_line strips whitespace and returns None so forward_record is never called.
    assert parse_serial_line("") is None
    assert parse_serial_line("   \r\n") is None
    assert parse_serial_line(b"") is None
    assert parse_serial_line(b"   \n") is None


def test_parse_serial_line_invalid_inputs() -> None:
    """Corrupt bytes, truncated JSON, and non-object JSON must return None without crashing."""
    # Non-UTF-8 noise from Uno DTR reset triggers UnicodeDecodeError -> None.
    assert parse_serial_line(b"\xff\xfe") is None

    # Half-written lines from serial startup trigger json.JSONDecodeError -> None.
    assert parse_serial_line('{"value": ') is None
    assert parse_serial_line(b"{bad") is None

    # Valid JSON that isn't a JSON object (dict) fails the isinstance(data, dict) guard -> None.
    assert parse_serial_line("123") is None
    assert parse_serial_line("[1, 2, 3]") is None
    assert parse_serial_line('"hello"') is None


def test_parse_serial_line_valid_str_and_bytes() -> None:
    """Valid JSON object lines (str or bytes with CRLF) parse into the matching dict."""
    payload = make_payload()
    line = json.dumps(payload)

    # Unit tests can pass str directly, while ser.readline() in open_bridge passes bytes ending in \r\n.
    assert parse_serial_line(line) == payload
    assert parse_serial_line((line + "\r\n").encode("utf-8")) == payload


def test_forward_record_201_and_422(tmp_path: Path, monkeypatch) -> None:
    """forward_record returns True on 201 (and stores the row) and False on 422 (without storing)."""
    # Point the FastAPI app at a temporary SQLite DB so tests never touch telemetry.db.
    db_file = tmp_path / "bridge-test.db"
    monkeypatch.setattr(app_module, "DB_PATH", db_file)

    # Inject FastAPI's TestClient into forward_record (dependency injection) —
    # TestClient exposes the same .post(url, json=...) interface as httpx.Client in open_bridge.
    with TestClient(app_module.app) as client:
        valid_record = make_payload(sequence=1, value=512)
        assert forward_record(valid_record, client) is True

        # Confirm the accepted record actually reached SQLite via POST /telemetry.
        latest = client.get("/devices/node-01/sensors/pot-01/latest")
        assert latest.status_code == 200
        assert latest.json()["value"] == 512

        # Contract violation (value > 1023) -> backend returns 422 -> forward_record returns False.
        invalid_record = make_payload(sequence=2, value=1024)
        assert forward_record(invalid_record, client) is False

        # Rejected record must not overwrite the latest stored reading.
        latest_after = client.get("/devices/node-01/sensors/pot-01/latest")
        assert latest_after.json()["value"] == 512


def test_forward_record_connection_error() -> None:
    """If the backend is down (httpx.RequestError), forward_record logs and returns False instead of crashing."""

    # Mimics the httpx.Client.post interface when the network/server is unreachable.
    class FailingClient:
        def post(self, url: str, json: dict) -> httpx.Response:
            request = httpx.Request("POST", f"http://127.0.0.1:8000{url}")
            raise httpx.ConnectError("Backend unreachable", request=request)

    # open_bridge relies on forward_record returning False here so the serial loop keeps running.
    assert forward_record(make_payload(), FailingClient()) is False
