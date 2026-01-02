import type {
  Adventure,
  AdventureSummary,
  EdgeT,
  NodeT,
  ControlPoint,
} from "./types";

const JSON_HEADERS = { "Content-Type": "application/json" };

export async function health(): Promise<string> {
  const r = await fetch("/healthz");
  return r.text();
}

export async function listAdventures(): Promise<AdventureSummary[]> {
  const r = await fetch("/api/adventures");
  if (!r.ok) throw new Error("Failed to list adventures");
  return r.json();
}

export async function getAdventure(id: string): Promise<Adventure> {
  const r = await fetch(`/api/adventures/${id}`);
  if (!r.ok) throw new Error("Adventure not found");
  return r.json();
}

export async function saveAdventure(doc: Adventure): Promise<Adventure> {
  const r = await fetch("/api/adventures", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify(doc),
  });
  if (!r.ok) throw new Error("Failed to save");
  return r.json();
}

export async function deleteAdventure(id: string): Promise<void> {
  const r = await fetch(`/api/adventures/${id}`, { method: "DELETE" });
  if (!r.ok) throw new Error("Failed to delete");
}

export async function logEdgeCreate(
  sourceId: string,
  targetId: string,
): Promise<void> {
  await fetch("/api/edge-log", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ sourceId, targetId }),
  });
}

export type NodeGeometryUpdate = Pick<NodeT, "id" | "x" | "y">;
export type EdgeGeometryUpdate = Pick<EdgeT, "id"> & {
  bend: ControlPoint | null;
};
export type GeometryPatchResponse = {
  nodes: NodeT[];
  edges: EdgeT[];
};

export async function patchGeometry(
  adventureId: string,
  payload: {
    nodes?: NodeGeometryUpdate[];
    edges?: EdgeGeometryUpdate[];
  },
): Promise<GeometryPatchResponse | void> {
  const nodes = payload.nodes?.filter(Boolean) ?? [];
  const edges = payload.edges?.filter(Boolean) ?? [];
  if (nodes.length === 0 && edges.length === 0) return;
  const r = await fetch(`/api/adventures/${adventureId}/geometry`, {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({ nodes, edges }),
  });
  if (!r.ok) throw new Error("Failed to update geometry");
  return r.json();
}
