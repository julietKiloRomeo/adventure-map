from __future__ import annotations

from fastapi.testclient import TestClient

from backend.app.main import create_app


def _create_sample_adventure(client: TestClient) -> dict:
    payload = {
        "name": "Geometry Doc",
        "nodes": [
            {"id": "na", "x": 10.0, "y": 20.0, "page": "1"},
            {"id": "nb", "x": 110.0, "y": 20.0, "page": "2"},
        ],
        "edges": [{"id": "e-ab", "sourceId": "na", "targetId": "nb"}],
        "view": {"scale": 1.0, "tx": 0.0, "ty": 0.0},
    }
    resp = client.post("/api/adventures", json=payload)
    assert resp.status_code == 200
    return resp.json()


def test_patch_geometry_updates_nodes_and_edges(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    client = TestClient(create_app())

    saved = _create_sample_adventure(client)
    adv_id = saved["id"]

    patch = {
        "nodes": [{"id": "na", "x": 400.5, "y": 260.25}],
        "edges": [{"id": "e-ab", "bend": {"x": 250.0, "y": 120.0}}],
    }
    resp = client.patch(f"/api/adventures/{adv_id}/geometry", json=patch)
    assert resp.status_code == 200
    body = resp.json()
    assert body["nodes"][0]["x"] == patch["nodes"][0]["x"]
    assert body["nodes"][0]["y"] == patch["nodes"][0]["y"]
    assert body["edges"][0]["bend"] == patch["edges"][0]["bend"]

    fetched = client.get(f"/api/adventures/{adv_id}")
    assert fetched.status_code == 200
    doc = fetched.json()
    assert doc["nodes"][0]["x"] == patch["nodes"][0]["x"]
    assert doc["edges"][0]["bend"] == patch["edges"][0]["bend"]


def test_patch_geometry_rejects_unknown_ids(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    client = TestClient(create_app())

    saved = _create_sample_adventure(client)
    adv_id = saved["id"]

    resp = client.patch(
        f"/api/adventures/{adv_id}/geometry",
        json={"nodes": [{"id": "missing", "x": 1, "y": 2}]},
    )
    assert resp.status_code == 400

    # Original coords remain untouched
    fetched = client.get(f"/api/adventures/{adv_id}")
    doc = fetched.json()
    first_node = next(node for node in doc["nodes"] if node["id"] == "na")
    assert first_node["x"] == saved["nodes"][0]["x"]
