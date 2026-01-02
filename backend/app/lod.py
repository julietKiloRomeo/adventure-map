from __future__ import annotations

from collections import defaultdict
from math import floor
from typing import Any, Dict, List, Tuple

from .models import Adventure


LOD_THRESHOLDS = (0.35, 0.7, 1.4, 2.8)
CLUSTER_CELL_SIZES = {
    0: 640.0,
    1: 320.0,
    2: 160.0,
}
MAX_TIER = 4


def compute_lod_tier(scale: float) -> int:
    safe_scale = max(scale, 0.0)
    for idx, cutoff in enumerate(LOD_THRESHOLDS):
        if safe_scale < cutoff:
            return idx
    return MAX_TIER


def summarize_for_lod(adventure: Adventure, tier: int) -> Dict[str, Any]:
    tier = min(max(0, tier), MAX_TIER)
    if tier >= 3:
        return _passthrough_projection(adventure, tier)
    cell_size = CLUSTER_CELL_SIZES.get(tier, CLUSTER_CELL_SIZES[2])
    cluster_map: Dict[Tuple[int, int], Dict[str, Any]] = {}
    membership: Dict[str, str] = {}
    for node in adventure.nodes:
        key = _cluster_key(node.x, node.y, cell_size)
        cluster = cluster_map.setdefault(
            key,
            {
                "id": f"cluster:{key[0]}:{key[1]}",
                "sum_x": 0.0,
                "sum_y": 0.0,
                "count": 0,
                "nodeIds": [],
            },
        )
        cluster["sum_x"] += node.x
        cluster["sum_y"] += node.y
        cluster["count"] += 1
        cluster["nodeIds"].append(node.id)
        membership[node.id] = cluster["id"]

    node_summaries: List[Dict[str, Any]] = []
    for key in sorted(cluster_map.keys()):
        cluster = cluster_map[key]
        count = cluster["count"] or 1
        node_summaries.append(
            {
                "id": cluster["id"],
                "x": cluster["sum_x"] / count,
                "y": cluster["sum_y"] / count,
                "count": count,
                "nodeIds": sorted(cluster["nodeIds"]),
            }
        )

    edge_clusters: Dict[Tuple[str, str], Dict[str, Any]] = defaultdict(lambda: {"count": 0, "edgeIds": []})
    for edge in adventure.edges:
        src_cluster = membership.get(edge.sourceId)
        tgt_cluster = membership.get(edge.targetId)
        if not src_cluster or not tgt_cluster:
            continue
        key = (src_cluster, tgt_cluster)
        bucket = edge_clusters[key]
        bucket["count"] += 1
        bucket["edgeIds"].append(edge.id)

    edge_summaries: List[Dict[str, Any]] = []
    for (src_id, tgt_id), data in sorted(edge_clusters.items()):
        edge_summaries.append(
            {
                "id": f"{src_id}->{tgt_id}",
                "sourceClusterId": src_id,
                "targetClusterId": tgt_id,
                "count": data["count"],
                "edgeIds": sorted(data["edgeIds"]),
            }
        )

    return {
        "tier": tier,
        "nodes": node_summaries,
        "edges": edge_summaries,
    }


def _passthrough_projection(adventure: Adventure, tier: int) -> Dict[str, Any]:
    return {
        "tier": tier,
        "nodes": [
            {
                "id": node.id,
                "x": node.x,
                "y": node.y,
                "count": 1,
                "nodeIds": [node.id],
            }
            for node in adventure.nodes
        ],
        "edges": [
            {
                "id": edge.id,
                "sourceClusterId": edge.sourceId,
                "targetClusterId": edge.targetId,
                "count": 1,
                "edgeIds": [edge.id],
            }
            for edge in adventure.edges
        ],
    }


def _cluster_key(x: float, y: float, cell: float) -> Tuple[int, int]:
    if cell <= 0:
        return (0, 0)
    return (floor(x / cell), floor(y / cell))

