import type { Adventure } from "../types";

export type LodTier = 0 | 1 | 2 | 3 | 4;

export type LodNode = {
  id: string;
  x: number;
  y: number;
  count: number;
  nodeIds: string[];
};

export type LodEdge = {
  id: string;
  count: number;
  sourceClusterId: string;
  targetClusterId: string;
  edgeIds: string[];
};

export type LodProjection = {
  tier: LodTier;
  nodes: LodNode[];
  edges: LodEdge[];
};

export const LOD_THRESHOLDS: number[] = [0.35, 0.7, 1.4, 2.8];
const CLUSTER_CELL_SIZES: Record<0 | 1 | 2, number> = {
  0: 640,
  1: 320,
  2: 160,
};

export function computeLodTier(scale: number): LodTier {
  const safe = Math.max(scale, 0);
  for (let idx = 0; idx < LOD_THRESHOLDS.length; idx += 1) {
    if (safe < LOD_THRESHOLDS[idx]) return idx as LodTier;
  }
  return 4;
}

export function projectAdventureForTier(
  adventure: Adventure,
  tier: LodTier,
): LodProjection {
  const safeTier = Math.min(Math.max(tier, 0), 4) as LodTier;
  if (safeTier >= 3) {
    return {
      tier: safeTier,
      nodes: adventure.nodes.map((node) => ({
        id: node.id,
        x: node.x,
        y: node.y,
        count: 1,
        nodeIds: [node.id],
      })),
      edges: adventure.edges.map((edge) => ({
        id: edge.id,
        sourceClusterId: edge.sourceId,
        targetClusterId: edge.targetId,
        count: 1,
        edgeIds: [edge.id],
      })),
    };
  }

  const cellSize = CLUSTER_CELL_SIZES[safeTier as 0 | 1 | 2];
  const clusterMap = new Map<
    string,
    {
      sumX: number;
      sumY: number;
      count: number;
      nodeIds: string[];
      xKey: number;
      yKey: number;
    }
  >();
  const membership = new Map<string, string>();

  for (const node of adventure.nodes) {
    const xKey = Math.floor(node.x / cellSize);
    const yKey = Math.floor(node.y / cellSize);
    const key = `${xKey}:${yKey}`;
    const cluster = clusterMap.get(key);
    if (!cluster) {
      clusterMap.set(key, {
        sumX: node.x,
        sumY: node.y,
        count: 1,
        nodeIds: [node.id],
        xKey,
        yKey,
      });
    } else {
      cluster.sumX += node.x;
      cluster.sumY += node.y;
      cluster.count += 1;
      cluster.nodeIds.push(node.id);
    }
    membership.set(node.id, `cluster:${key}`);
  }

  const nodes = Array.from(clusterMap.entries())
    .sort(([, a], [, b]) =>
      a.yKey === b.yKey ? a.xKey - b.xKey : a.yKey - b.yKey,
    )
    .map(([key, cluster]) => ({
      id: `cluster:${key}`,
      x: cluster.sumX / cluster.count,
      y: cluster.sumY / cluster.count,
      count: cluster.count,
      nodeIds: [...cluster.nodeIds].sort(),
    }));

  const edgeMap = new Map<
    string,
    {
      count: number;
      edgeIds: string[];
      sourceClusterId: string;
      targetClusterId: string;
    }
  >();
  for (const edge of adventure.edges) {
    const srcCluster = membership.get(edge.sourceId);
    const tgtCluster = membership.get(edge.targetId);
    if (!srcCluster || !tgtCluster) continue;
    const key = `${srcCluster}->${tgtCluster}`;
    const bucket = edgeMap.get(key);
    if (!bucket) {
      edgeMap.set(key, {
        count: 1,
        edgeIds: [edge.id],
        sourceClusterId: srcCluster,
        targetClusterId: tgtCluster,
      });
    } else {
      bucket.count += 1;
      bucket.edgeIds.push(edge.id);
    }
  }

  const edges = Array.from(edgeMap.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([, bucket]) => ({
      id: `${bucket.sourceClusterId}->${bucket.targetClusterId}`,
      sourceClusterId: bucket.sourceClusterId,
      targetClusterId: bucket.targetClusterId,
      count: bucket.count,
      edgeIds: [...bucket.edgeIds].sort(),
    }));

  return { tier: safeTier, nodes, edges };
}
