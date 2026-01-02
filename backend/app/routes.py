from __future__ import annotations

from fastapi import APIRouter, HTTPException

from .models import Adventure, AdventureSummary, EdgeLogEvent, GeometryPatch
from .storage import append_log, delete_adventure, list_adventures, load_adventure, save_adventure


api = APIRouter(prefix="/api")


@api.get("/adventures", response_model=list[AdventureSummary])
def get_adventures() -> list[AdventureSummary]:
    return list_adventures()


@api.get("/adventures/{adventure_id}", response_model=Adventure)
def get_adventure(adventure_id: str) -> Adventure:
    adv = load_adventure(adventure_id)
    if not adv:
        raise HTTPException(status_code=404, detail="Adventure not found")
    return adv


@api.post("/adventures", response_model=Adventure)
def post_adventure(doc: Adventure) -> Adventure:
    saved = save_adventure(doc)
    return saved


@api.delete("/adventures/{adventure_id}")
def delete_adventure_route(adventure_id: str) -> dict:
    ok = delete_adventure(adventure_id)
    if not ok:
        raise HTTPException(status_code=404, detail="Adventure not found")
    return {"ok": True}


@api.post("/edge-log")
def post_edge_log(event: EdgeLogEvent) -> dict:
    append_log({"event": "edge_created", "sourceId": event.sourceId, "targetId": event.targetId, "createdAt": event.createdAt.isoformat()})
    return {"ok": True}


@api.patch("/adventures/{adventure_id}/geometry")
def patch_adventure_geometry(adventure_id: str, patch: GeometryPatch) -> dict:
    adv = load_adventure(adventure_id)
    if not adv:
        raise HTTPException(status_code=404, detail="Adventure not found")

    node_by_id = {node.id: node for node in adv.nodes}
    edge_by_id = {edge.id: edge for edge in adv.edges}

    updated_nodes = []
    updated_edges = []

    for node_patch in patch.nodes:
        node = node_by_id.get(node_patch.id)
        if not node:
            raise HTTPException(status_code=400, detail=f"Node {node_patch.id} not found")
        node.x = node_patch.x
        node.y = node_patch.y
        updated_nodes.append(node)

    for edge_patch in patch.edges:
        edge = edge_by_id.get(edge_patch.id)
        if not edge:
            raise HTTPException(status_code=400, detail=f"Edge {edge_patch.id} not found")
        edge.bend = edge_patch.bend
        updated_edges.append(edge)

    save_adventure(adv)
    return {
        "nodes": [node.model_dump(mode="json") for node in updated_nodes],
        "edges": [edge.model_dump(mode="json") for edge in updated_edges],
    }
