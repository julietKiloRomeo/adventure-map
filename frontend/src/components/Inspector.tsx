import React from "react";
import type { Adventure } from "../types";

type Props = {
  adventure: Adventure;
  setAdventure: React.Dispatch<React.SetStateAction<Adventure>>;
  selectedNodeIds: Set<string>;
  setSelectedNodeIds: (ids: Set<string>) => void;
  selectedEdgeId: string | null;
  setSelectedEdgeId: (id: string | null) => void;
  onAnyInputFocus?: () => void;
  onNotify?: (msg: string) => void;
};

export default function Inspector({
  adventure,
  setAdventure,
  selectedNodeIds,
  selectedEdgeId,
  onAnyInputFocus,
  onNotify,
}: Props) {
  const oneNodeId =
    selectedNodeIds.size === 1 ? Array.from(selectedNodeIds)[0] : null;
  const node = oneNodeId
    ? adventure.nodes.find((n) => n.id === oneNodeId)
    : null;
  const edge = selectedEdgeId
    ? adventure.edges.find((e) => e.id === selectedEdgeId)
    : null;

  return (
    <div className="h-full w-80 bg-slate-800 border-l border-slate-700 p-3 overflow-auto">
      <h2 className="text-slate-200 font-semibold mb-2">Inspector</h2>
      {!node && !edge && (
        <p className="text-slate-400 text-sm">Select a node or edge.</p>
      )}

      {node && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-slate-300">Page</label>
            <input
              className="mt-1 w-full rounded bg-slate-700 border border-slate-600 px-2 py-1 text-slate-100"
              value={node.page}
              onFocus={onAnyInputFocus}
              onChange={(e) => {
                const val = e.target.value;
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((n) =>
                    n.id === node.id ? { ...n, page: val } : n,
                  ),
                });
              }}
              onBlur={(e) => {
                const val = e.target.value;
                const existing = adventure.nodes.find(
                  (n) => n.page === val && n.id !== node.id,
                );
                if (existing) {
                  onNotify?.("Duplicate page. Consider merging.");
                }
              }}
            />
          </div>
          <div>
            <label className="block text-sm text-slate-300">Title</label>
            <input
              className="mt-1 w-full rounded bg-slate-700 border border-slate-600 px-2 py-1 text-slate-100"
              value={node.title || ""}
              onFocus={onAnyInputFocus}
              onChange={(e) =>
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((n) =>
                    n.id === node.id ? { ...n, title: e.target.value } : n,
                  ),
                })
              }
            />
          </div>
          <div className="flex items-center gap-2">
            <input
              id="death"
              type="checkbox"
              className="h-4 w-4"
              checked={!!node.death}
              onChange={(e) =>
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((n) =>
                    n.id === node.id ? { ...n, death: e.target.checked } : n,
                  ),
                })
              }
            />
            <label htmlFor="death" className="select-none">
              Death node
            </label>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="treasure"
              type="checkbox"
              className="h-4 w-4"
              checked={!!node.treasure}
              onChange={(e) =>
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((n) =>
                    n.id === node.id ? { ...n, treasure: e.target.checked } : n,
                  ),
                })
              }
            />
            <label htmlFor="treasure" className="select-none">
              Treasure node
            </label>
          </div>

          <div>
            <label className="block text-sm text-slate-300">Notes</label>
            <textarea
              rows={6}
              placeholder="Longer notes for this node…"
              className="mt-1 w-full rounded bg-slate-700 border border-slate-600 px-2 py-1 text-slate-100 resize-y"
              value={node.notes || ""}
              onFocus={onAnyInputFocus}
              onChange={(e) =>
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((n) =>
                    n.id === node.id ? { ...n, notes: e.target.value } : n,
                  ),
                })
              }
            />
          </div>
        </div>
      )}

      {edge && (
        <div className="space-y-3">
          <div>
            <label className="block text-sm text-slate-300">Edge label</label>
            <input
              className="mt-1 w-full rounded bg-slate-700 border border-slate-600 px-2 py-1 text-slate-100"
              value={edge.label || ""}
              onFocus={onAnyInputFocus}
              onChange={(e) =>
                setAdventure({
                  ...adventure,
                  edges: adventure.edges.map((ed) =>
                    ed.id === edge.id ? { ...ed, label: e.target.value } : ed,
                  ),
                })
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
