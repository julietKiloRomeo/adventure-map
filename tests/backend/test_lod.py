from __future__ import annotations

from fastapi.testclient import TestClient

from backend.app.lod import compute_lod_tier, summarize_for_lod
from backend.app.main import create_app
from backend.app.models import Adventure, Edge, Node


def test_compute_lod_tier_thresholds() -> None:
    assert compute_lod_tier(0.1) == 0
    assert compute_lod_tier(0.5) == 1
    assert compute_lod_tier(0.9) == 2
    assert compute_lod_tier(1.8) == 3
    assert compute_lod_tier(3.2) == 4


def test_view_state_persisted_with_tier(tmp_path, monkeypatch) -> None:
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    client = TestClient(create_app())

    payload = {
        "name": "Tablet zoom doc",
        "nodes": [{"id": "n1", "x": 0, "y": 0, "page": "1"}],
        "edges": [],
        "view": {"scale": 0.42, "tx": 10, "ty": -5},
    }
    resp = client.post("/api/adventures", json=payload)
    assert resp.status_code == 200
    saved = resp.json()
    assert saved["view"]["scale"] == payload["view"]["scale"]
    assert saved["view"]["lod"] == 1

    adv_id = saved["id"]
    fetched = client.get(f"/api/adventures/{adv_id}")
    assert fetched.status_code == 200
    assert fetched.json()["view"] == saved["view"]


def test_projection_clusters_nodes_and_edges() -> None:
    nodes = [
        Node(id=f"n{idx}", x=(idx % 3) * 100.0, y=(idx // 3) * 100.0, page=str(idx + 1))
        for idx in range(9)
    ]
    edges = [
        Edge(id=f"e{idx}", sourceId=f"n{idx}", targetId=f"n{idx + 1}")
        for idx in range(8)
    ]
    adventure = Adventure(name="Grid", nodes=nodes, edges=edges)

    coarse = summarize_for_lod(adventure, tier=1)
    assert coarse["tier"] == 1
    assert len(coarse["nodes"]) < len(nodes)
    assert sum(node["count"] for node in coarse["nodes"]) == len(nodes)
    flattened = [nid for node in coarse["nodes"] for nid in node["nodeIds"]]
    assert sorted(flattened) == sorted(n.id for n in nodes)
    assert sum(edge["count"] for edge in coarse["edges"]) == len(edges)

    detail = summarize_for_lod(adventure, tier=4)
    assert len(detail["nodes"]) == len(nodes)
    assert all(node["nodeIds"] == [n.id] for node, n in zip(detail["nodes"], nodes))
    assert len(detail["edges"]) == len(edges)
    assert all(edge["edgeIds"] == [e.id] for edge, e in zip(detail["edges"], edges))
