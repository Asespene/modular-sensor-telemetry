from pathlib import Path
from fastapi.testclient import TestClient

from backend import app as app_module
from tests.test_api import make_payload


def test_ws_broadcast_after_insert_only(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "ws-test.db"
    monkeypatch.setattr(app_module, "DB_PATH", db_file)

    with TestClient(app_module.app) as client:
        with client.websocket_connect("/ws") as ws:
            invalidResponse = client.post("/telemetry", json=make_payload(value=1024))
            assert invalidResponse.status_code == 422

            validResponse = client.post("/telemetry", json=make_payload())
            assert validResponse.status_code == 201

            assert ws.receive_json() == validResponse.json()["accepted_record"]


def test_ws_disconnect_does_not_break_the_other_clients(tmp_path: Path, monkeypatch) -> None:
    db_file = tmp_path / "ws-disconnect.db"
    monkeypatch.setattr(app_module, "DB_PATH", db_file)

    with TestClient(app_module.app) as client:
        with client.websocket_connect("/ws") as ws2:
            
            with client.websocket_connect("/ws") as ws1:
                assert len(app_module.manager.active_connections) == 2

            response = client.post("/telemetry", json=make_payload())
            assert response.status_code == 201
            assert ws2.receive_json() == response.json()["accepted_record"]
