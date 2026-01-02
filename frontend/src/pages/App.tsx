import React, { useEffect, useMemo, useState } from "react";
import GraphCanvas from "../components/GraphCanvas";
import Inspector from "../components/Inspector";
import type { Adventure } from "../types";
import { clearDraft, loadDraft, saveDraft } from "../lib/storage";
import {
  getAdventure,
  listAdventures,
  saveAdventure as apiSaveAdventure,
  deleteAdventure as apiDeleteAdventure,
  logEdgeCreate,
} from "../api";

const defaultViewState = () => ({ scale: 1, tx: 0, ty: 0, lod: 4 });
const ensureView = (adv: Adventure): Adventure => ({
  ...adv,
  view: adv.view ?? defaultViewState(),
});

const TIPS_ACK_KEY = "adventure-map/first-run-ack";

const emptyAdventure: Adventure = ensureView({
  name: "Untitled",
  nodes: [],
  edges: [],
});

const hasAcknowledgedTips = () => {
  try {
    return !!localStorage.getItem(TIPS_ACK_KEY);
  } catch {
    return false;
  }
};

export default function App() {
  const [adventure, setAdventure] = useState<Adventure>(() => {
    const draft = loadDraft();
    return ensureView(draft || emptyAdventure);
  });
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [listOpen, setListOpen] = useState(false);
  const [adventuresList, setAdventuresList] = useState<
    { id: string; name: string; updatedAt: string }[]
  >([]);
  const [canvasActive, setCanvasActive] = useState(false);
  const [tipsAcknowledged, setTipsAcknowledged] = useState<boolean>(() =>
    hasAcknowledgedTips(),
  );
  const [showTips, setShowTips] = useState<boolean>(() => !hasAcknowledgedTips());

  useEffect(() => {
    // Sync acknowledgement state if it changes outside React
    const acked = hasAcknowledgedTips();
    setTipsAcknowledged(acked);
    if (acked) setShowTips(false);
  }, []);

  useEffect(() => {
    // autosave draft
    saveDraft(adventure);
  }, [adventure]);

  // no global quick-link typing anymore

  async function doSave(asNew = false) {
    setSaving(true);
    try {
      // Disallow save when duplicate page numbers exist
      const pages = new Map<string, number>();
      for (const n of adventure.nodes) {
        if (!n.page) continue;
        const c = (pages.get(n.page) || 0) + 1;
        pages.set(n.page, c);
      }
      const dupes = Array.from(pages.entries()).filter(([, c]) => c > 1);
      if (dupes.length > 0) {
        setSaveMsg(
          `Cannot save: duplicate page numbers (${dupes.map(([p]) => p).join(", ")})`,
        );
        setTimeout(() => setSaveMsg(null), 2000);
        return;
      }
      const body = asNew ? { ...adventure, id: undefined } : adventure;
      const saved = await apiSaveAdventure(body);
      setAdventure(ensureView(saved));
      setSaveMsg(`Saved ${saved.name}`);
      setTimeout(() => setSaveMsg(null), 1500);
      clearDraft();
    } catch (e: any) {
      setSaveMsg(`Save failed: ${e?.message || e}`);
    } finally {
      setSaving(false);
    }
  }

  async function openList() {
    try {
      setListOpen(true);
      const list = await listAdventures();
      setAdventuresList(list);
    } catch (e) {
      console.error(e);
    }
  }

  async function loadById(id: string) {
    try {
      const doc = await getAdventure(id);
      setAdventure(ensureView(doc));
      setSelectedEdgeId(null);
      setSelectedNodeIds(new Set());
      setListOpen(false);
    } catch (e) {
      console.error(e);
    }
  }

  async function deleteById(id: string) {
    if (!confirm("Delete this adventure?")) return;
    try {
      await apiDeleteAdventure(id);
      const list = await listAdventures();
      setAdventuresList(list);
    } catch (e) {
      console.error(e);
    }
  }

  const onEdgeCreated = (s: string, t: string) => {
    logEdgeCreate(s, t).catch(() => {});
  };

  const status = useMemo(
    () => (saving ? "Saving..." : saveMsg || ""),
    [saving, saveMsg],
  );

  const acknowledgeTips = () => {
    try {
      localStorage.setItem(TIPS_ACK_KEY, "1");
    } catch {}
    setTipsAcknowledged(true);
    setShowTips(false);
  };

  return (
    <div className="h-full flex flex-col">
      {showTips && (
        <div
          className="absolute inset-0 z-30 bg-black/50 flex items-center justify-center"
          data-testid="first-run-tips"
        >
          <div className="bg-slate-800 border border-slate-700 rounded p-4 w-[560px] shadow-lg">
            <div className="flex items-start justify-between mb-2">
              <h3 className="text-lg font-semibold">Quick Tips</h3>
              <button
                className="text-slate-300 hover:text-white px-2 py-1"
                onClick={() => setShowTips(false)}
                aria-label="Close help"
              >
                Close help
              </button>
            </div>
            <ul className="text-sm text-slate-200 list-disc pl-5 space-y-1">
              <li>Press A to add a node at the cursor.</li>
              <li>
                Long‑press a node for a radial menu (Add choice, mark
                death/treasure, delete).
              </li>
              <li>
                After creating an edge, an inline label input appears near it.
              </li>
              <li>Tap the Search button or press / to highlight matches.</li>
              <li>Two‑finger tap to undo the last change.</li>
            </ul>
            <div className="mt-3 text-right">
              <button
                className="px-3 py-1 rounded bg-sky-700 hover:bg-sky-600"
                onClick={acknowledgeTips}
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
      <header className="h-12 flex items-center justify-between px-3 bg-slate-800 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-100">Adventure Map</span>
          <input
            className="ml-3 rounded bg-slate-700 border border-slate-600 px-2 py-1 text-slate-100 w-64"
            value={adventure.name}
            onChange={(e) =>
              setAdventure({ ...adventure, name: e.target.value })
            }
          />
        </div>
        <div className="flex items-center gap-2 text-sm">
          <button
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
            onClick={() => setAdventure(emptyAdventure)}
          >
            New
          </button>
          <button
            className="px-2 py-1 rounded bg-sky-700 hover:bg-sky-600"
            onClick={() => doSave(false)}
          >
            Save
          </button>
          <button
            className="px-2 py-1 rounded bg-sky-700/70 hover:bg-sky-600/70"
            onClick={() => doSave(true)}
          >
            Save As
          </button>
          <button
            className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
            onClick={openList}
          >
            Load…
          </button>
          <button
            className="ml-3 w-9 h-9 rounded-full border border-slate-600 text-slate-100 hover:bg-slate-700 flex items-center justify-center"
            onClick={() => setShowTips(true)}
            aria-label="Help"
            title="Help"
          >
            ?
          </button>
          <span className="ml-3 text-slate-400">{status}</span>
        </div>
      </header>
      <main className="flex-1 flex min-h-0">
        <div className="flex-1 min-w-0">
          <GraphCanvas
            adventure={adventure}
            setAdventure={setAdventure}
            selectedNodeIds={selectedNodeIds}
            setSelectedNodeIds={setSelectedNodeIds}
            selectedEdgeId={selectedEdgeId}
            setSelectedEdgeId={setSelectedEdgeId}
            onEdgeCreated={onEdgeCreated}
            onCanvasInteract={() => setCanvasActive(true)}
            keyboardEnabled={canvasActive}
            onNotify={(m) => {
              setSaveMsg(m);
              setTimeout(() => setSaveMsg(null), 1500);
            }}
          />
        </div>
        <Inspector
          adventure={adventure}
          setAdventure={setAdventure}
          selectedNodeIds={selectedNodeIds}
          setSelectedNodeIds={setSelectedNodeIds}
          selectedEdgeId={selectedEdgeId}
          setSelectedEdgeId={setSelectedEdgeId}
          onAnyInputFocus={() => setCanvasActive(false)}
          onNotify={(m) => {
            setSaveMsg(m);
            setTimeout(() => setSaveMsg(null), 1500);
          }}
        />
      </main>

      {listOpen && (
        <div className="absolute inset-0 bg-black/40 flex items-center justify-center">
          <div className="bg-slate-800 border border-slate-700 rounded w-[600px] max-h-[70vh] overflow-auto">
            <div className="p-3 border-b border-slate-700 flex items-center justify-between">
              <div className="font-semibold">Load Adventure</div>
              <button
                className="px-2 py-1 rounded bg-slate-700"
                onClick={() => setListOpen(false)}
              >
                Close
              </button>
            </div>
            <ul>
              {adventuresList.map((a) => (
                <li
                  key={a.id}
                  className="px-3 py-2 border-b border-slate-700 flex items-center justify-between"
                >
                  <div>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs text-slate-400">
                      {new Date(a.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      className="px-2 py-1 rounded bg-sky-700 hover:bg-sky-600"
                      onClick={() => loadById(a.id)}
                    >
                      Load
                    </button>
                    <button
                      className="px-2 py-1 rounded bg-rose-700 hover:bg-rose-600"
                      onClick={() => deleteById(a.id)}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
              {adventuresList.length === 0 && (
                <li className="p-4 text-slate-400">No adventures saved.</li>
              )}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
