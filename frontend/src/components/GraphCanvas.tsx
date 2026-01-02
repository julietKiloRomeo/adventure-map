import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Adventure, EdgeT, NodeT, ViewState } from "../types";
import {
  patchGeometry,
  type EdgeGeometryUpdate,
  type NodeGeometryUpdate,
} from "../api";
import {
  bendFromRelative,
  bendToRelative,
  midpoint,
  pathForEdgeTrimmed,
  screenToWorld,
  trimEdgePoints,
  worldToScreen,
  type Transform,
} from "../lib/geometry";
import {
  computeLodTier,
  projectAdventureForTier,
  type LodProjection,
  type LodTier,
  type LodNode,
  LOD_THRESHOLDS,
} from "../lib/lod";
import { CanvasToolbar } from "./graph/CanvasToolbar";
import { InlineEdgeLabel } from "./graph/InlineEdgeLabel";
import { useCanvasSearch } from "./graph/useCanvasSearch";

type Props = {
  adventure: Adventure;
  setAdventure: React.Dispatch<React.SetStateAction<Adventure>>;
  selectedNodeIds: Set<string>;
  setSelectedNodeIds: (ids: Set<string>) => void;
  selectedEdgeId: string | null;
  setSelectedEdgeId: (id: string | null) => void;
  onEdgeCreated?: (sourceId: string, targetId: string) => void;
  onCanvasInteract?: () => void;
  keyboardEnabled?: boolean;
  onNotify?: (msg: string) => void;
  onUndo?: () => void;
};

const NODE_R = 22;
const MIN_SCALE = 0.05;
const MAX_SCALE = 12;

const clampScale = (k: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, k));

const tierCenterScale = (tier: LodTier) => {
  const lower = tier === 0 ? MIN_SCALE : LOD_THRESHOLDS[tier - 1];
  const upper = tier === 4 ? MAX_SCALE : LOD_THRESHOLDS[tier];
  return (lower + upper) / 2;
};

const snapScaleForDirection = (tier: LodTier, direction: 1 | -1) => {
  const next =
    direction > 0
      ? Math.min(4, (tier + 1) as LodTier)
      : Math.max(0, (tier - 1) as LodTier);
  return tierCenterScale(next);
};
const createDefaultViewState = (): ViewState => ({
  scale: 1,
  tx: 0,
  ty: 0,
  lod: 4,
});
const viewToTransform = (view?: ViewState): Transform => {
  const v = view ?? createDefaultViewState();
  return { k: clampScale(v.scale), tx: v.tx, ty: v.ty };
};
const transformsClose = (a: Transform, b: Transform) =>
  Math.abs(a.k - b.k) < 1e-4 &&
  Math.abs(a.tx - b.tx) < 0.5 &&
  Math.abs(a.ty - b.ty) < 0.5;

export default function GraphCanvas({
  adventure,
  setAdventure,
  selectedNodeIds,
  setSelectedNodeIds,
  selectedEdgeId,
  setSelectedEdgeId,
  onEdgeCreated,
  onCanvasInteract,
  keyboardEnabled = true,
  onNotify,
  onUndo,
}: Props) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [transform, setTransform] = useState<Transform>(() =>
    viewToTransform(adventure.view),
  );
  const [panning, setPanning] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState<null | {
    ids: string[];
    start: { x: number; y: number };
    orig: Map<string, { x: number; y: number }>;
    bendRel: Map<string, { u: number; v: number }>;
  }>(null);
  const [hoveredEdgeId, setHoveredEdgeId] = useState<string | null>(null);
  const [edgeBendDrag, setEdgeBendDrag] = useState<{
    id: string;
    offset: { x: number; y: number };
    pointerId?: number;
  } | null>(null);
  const [dragReadyNodes, setDragReadyNodes] = useState<Set<string>>(
    new Set(),
  );
  const [dragReadyEdgeId, setDragReadyEdgeId] = useState<string | null>(null);
  const [isSpace, setIsSpace] = useState(false);
  const [isShift, setIsShift] = useState(false);
  const [ghostPos, setGhostPos] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [boxJustSelected, setBoxJustSelected] = useState(false);
  const [boxSel, setBoxSel] = useState<null | {
    startX: number;
    startY: number;
    x: number;
    y: number;
    additive: boolean;
  }>(null);
  const [pageEdit, setPageEdit] = useState<{
    nodeId: string;
    buf: string;
  } | null>(null);
  // Touch-friendly add mode: arm a one-shot add that places a node at next touch,
  // and optionally links from single selected node
  const [addArmed, setAddArmed] = useState(false);
  const [addFromId, setAddFromId] = useState<string | null>(null);
  // Track last known pointer position in world coordinates
  const [lastWorldPos, setLastWorldPos] = useState<{
    x: number;
    y: number;
  } | null>(null);
  // Radial menu for long-press on node
  const [radialMenu, setRadialMenu] = useState<{ nodeId: string } | null>(null);
  const pressRef = useRef<null | {
    ids: string[];
    start: { x: number; y: number };
    orig: Map<string, { x: number; y: number }>;
    bendRel: Map<string, { u: number; v: number }>;
    target: Element | null;
    timer: number | null;
  }>(null);
  const edgeDragChangedRef = useRef(false);
  // Inline edge label input state
  const [inlineLabelEdgeId, setInlineLabelEdgeId] = useState<string | null>(
    null,
  );
  const [inlineLabelValue, setInlineLabelValue] = useState<string>("");
  const inlineLabelInputRef = useRef<HTMLInputElement | null>(null);
  // Multi-touch tracking for pinch-to-zoom
  const touchesRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<null | {
    startDist: number;
    startK: number;
    anchorWorld: { x: number; y: number };
  }>(null);
  const twoFingerTapRef = useRef<null | {
    startedAt: number;
    a: { x: number; y: number };
    b: { x: number; y: number };
  }>(null);
  const historyRef = useRef<Adventure[]>([]);
  const activeTier = computeLodTier(transform.k);
  const isDetailTier = activeTier >= 3;
  const coarseProjection = useMemo<LodProjection | null>(
    () =>
      isDetailTier ? null : projectAdventureForTier(adventure, activeTier),
    [adventure, activeTier, isDetailTier],
  );
  const clusterNodeById = useMemo(() => {
    if (!coarseProjection) return new Map<string, LodNode>();
    return new Map(
      coarseProjection.nodes.map((node) => [node.id, node] as const),
    );
  }, [coarseProjection]);
  const isTouchLikePointer = (pointerType?: string) =>
    pointerType === "touch" || pointerType === "pen";
  const vibrateTouch = useCallback(() => {
    if (typeof window === "undefined") return;
    const nav = window.navigator as Navigator & {
      vibrate?: (pattern: number | number[]) => void;
    };
    try {
      nav?.vibrate?.(15);
    } catch {
      /* no-op */
    }
  }, []);
  const persistGeometry = useCallback(
    async (update: {
      nodes?: NodeGeometryUpdate[];
      edges?: EdgeGeometryUpdate[];
    }) => {
      if (!adventure.id) return;
      const nodeCount = update.nodes?.length ?? 0;
      const edgeCount = update.edges?.length ?? 0;
      if (nodeCount === 0 && edgeCount === 0) return;
      try {
        await patchGeometry(adventure.id, update);
      } catch (err) {
        console.error("Failed to persist geometry", err);
      }
    },
    [adventure.id],
  );
  const syncViewFromTransform = useCallback(
    (next: Transform) => {
      setAdventure((prev) => {
        const baseView = prev.view ?? createDefaultViewState();
        if (
          Math.abs(baseView.scale - next.k) < 1e-4 &&
          Math.abs(baseView.tx - next.tx) < 0.1 &&
          Math.abs(baseView.ty - next.ty) < 0.1
        ) {
          if (baseView.lod === computeLodTier(next.k)) {
            return prev;
          }
        }
        const view: ViewState = {
          ...baseView,
          scale: next.k,
          tx: next.tx,
          ty: next.ty,
          lod: computeLodTier(next.k),
        };
        if (prev.view === view) return prev;
        return { ...prev, view };
      });
    },
    [setAdventure],
  );
  const updateTransform = useCallback(
    (resolver: Transform | ((prev: Transform) => Transform)) => {
      setTransform((prev) => {
        const next =
          typeof resolver === "function"
            ? (resolver as (t: Transform) => Transform)(prev)
            : resolver;
        if (transformsClose(prev, next)) return prev;
        syncViewFromTransform(next);
        return next;
      });
    },
    [syncViewFromTransform],
  );
  useEffect(() => {
    const next = viewToTransform(adventure.view);
    setTransform((prev) => (transformsClose(prev, next) ? prev : next));
  }, [adventure.view?.scale, adventure.view?.tx, adventure.view?.ty]);

  function pushHistory() {
    historyRef.current.push(adventure);
  }
  function undoLocal() {
    const prev = historyRef.current.pop();
    if (prev) {
      setAdventure(prev);
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(null);
      setPageEdit(null);
      onNotify?.("Undone");
    }
  }
  const {
    searchOpen,
    searchQuery,
    setSearchQuery,
    matchedNodeIds,
    matchedEdgeIds,
    searchInputRef,
    openSearch,
    closeSearch,
    clearSearch,
  } = useCanvasSearch(adventure);
  // Duplicate page merge prompt
  const [mergePrompt, setMergePrompt] = useState<null | {
    nodeId: string;
    existingId: string;
    page: string;
  }>(null);

  const nodeById = useMemo(
    () => new Map(adventure.nodes.map((n) => [n.id, n])),
    [adventure.nodes],
  );
  const outCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of adventure.edges) {
      m.set(e.sourceId, (m.get(e.sourceId) || 0) + 1);
    }
    return m;
  }, [adventure.edges]);

  useEffect(() => {
    if (isDetailTier) return;
    if (selectedNodeIds.size > 0) setSelectedNodeIds(new Set());
    if (selectedEdgeId) setSelectedEdgeId(null);
    if (radialMenu) setRadialMenu(null);
    if (inlineLabelEdgeId) {
      setInlineLabelEdgeId(null);
      setInlineLabelValue("");
    }
  }, [
    inlineLabelEdgeId,
    isDetailTier,
    radialMenu,
    selectedEdgeId,
    selectedNodeIds,
    setSelectedEdgeId,
    setSelectedNodeIds,
  ]);

  useEffect(() => {
    if (selectedNodeIds.size === 0 && dragReadyNodes.size > 0) {
      setDragReadyNodes(new Set());
    }
  }, [selectedNodeIds, dragReadyNodes]);

  useEffect(() => {
    if (!selectedEdgeId && dragReadyEdgeId) {
      setDragReadyEdgeId(null);
    }
  }, [selectedEdgeId, dragReadyEdgeId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isEditable = (el: EventTarget | null) => {
        const n = el as HTMLElement | null;
        if (!n) return false;
        const tag = n.tagName?.toLowerCase();
        return tag === "input" || tag === "textarea" || n.isContentEditable;
      };
      const editable = isEditable(e.target);

      // Deselect or close/clear search with Escape
      if (e.key === "Escape") {
        e.preventDefault();
        if (searchOpen) {
          closeSearch();
          return;
        }
        if (searchQuery) {
          clearSearch();
          return;
        }
        setPageEdit(null);
        setSelectedNodeIds(new Set());
        setSelectedEdgeId(null);
        return;
      }

      // Open search with '/'
      if (keyboardEnabled && e.key === "/") {
        e.preventDefault();
        openSearch();
        return;
      }

      // Undo with Ctrl+Z
      if (keyboardEnabled && e.ctrlKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (onUndo) onUndo();
        else undoLocal();
        return;
      }

      // Press Enter to finish page edit and handle duplicates
      if (keyboardEnabled && e.key === "Enter") {
        const singleNodeSelected =
          selectedNodeIds.size === 1 && !selectedEdgeId;
        if (singleNodeSelected) {
          const nodeId = Array.from(selectedNodeIds)[0];
          const buf =
            pageEdit && pageEdit.nodeId === nodeId
              ? pageEdit.buf
              : adventure.nodes.find((n) => n.id === nodeId)?.page || "";
          const other = adventure.nodes.find(
            (n) => n.page === buf && n.id !== nodeId,
          );
          if (other) {
            e.preventDefault();
            setMergePrompt({ nodeId, existingId: other.id, page: buf });
            return;
          }
          setPageEdit(null);
        }
      }

      // While a node or edge is selected, free-typing edits labels/pages. No shortcuts.
      const singleNodeSelected = selectedNodeIds.size === 1 && !selectedEdgeId;
      const edgeSelected = !!selectedEdgeId;
      const isPrintable =
        e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (!editable && (singleNodeSelected || edgeSelected)) {
        // Node page edit: digits/backspace update the page number string
        if (
          singleNodeSelected &&
          (/^[0-9]$/.test(e.key) || e.key === "Backspace")
        ) {
          e.preventDefault();
          const nodeId = Array.from(selectedNodeIds)[0];
          let buf = pageEdit && pageEdit.nodeId === nodeId ? pageEdit.buf : "";
          if (e.key === "Backspace") buf = buf.slice(0, -1);
          else buf = buf + e.key;
          setPageEdit({ nodeId, buf });
          setAdventure((prev) => ({
            ...prev,
            nodes: prev.nodes.map((n) =>
              n.id === nodeId ? { ...n, page: buf || "" } : n,
            ),
          }));
          return;
        }
        // Edge label typing and Node title typing
        if (isPrintable || e.key === "Backspace" || e.key === " ") {
          e.preventDefault();
          if (edgeSelected) {
            const id = selectedEdgeId!;
            setAdventure((prev) => {
              const cur = prev.edges.find((x) => x.id === id);
              const curLabel = cur?.label || "";
              const next =
                e.key === "Backspace"
                  ? curLabel.slice(0, -1)
                  : curLabel + (e.key === " " ? " " : e.key);
              return {
                ...prev,
                edges: prev.edges.map((x) =>
                  x.id === id ? { ...x, label: next } : x,
                ),
              };
            });
            return;
          }
          if (singleNodeSelected) {
            const id = Array.from(selectedNodeIds)[0];
            setAdventure((prev) => {
              const nd = prev.nodes.find((n) => n.id === id);
              const curTitle = nd?.title || "";
              const next =
                e.key === "Backspace"
                  ? curTitle.slice(0, -1)
                  : curTitle + (e.key === " " ? " " : e.key);
              return {
                ...prev,
                nodes: prev.nodes.map((n) =>
                  n.id === id ? { ...n, title: next } : n,
                ),
              };
            });
            return;
          }
        }
        // Block common shortcuts while editing labels/pages
        if (
          e.key.toLowerCase() === "a" ||
          e.key.toLowerCase() === "c" ||
          e.key === "Delete"
        ) {
          e.preventDefault();
          return;
        }
      }

      // Shortcuts (only when not editing labels and only when keyboardEnabled)
      if (keyboardEnabled) {
        if (e.key === " ") setIsSpace(true);
        if (e.key === "Shift") setIsShift(true);
        if (e.key.toLowerCase() === "a") {
          e.preventDefault();
          const pos = lastWorldPos || centerWorld();
          addNodeAt(pos.x, pos.y);
        } else if (e.key.toLowerCase() === "c") {
          e.preventDefault();
          centerView();
        } else if (e.key === "Delete") {
          e.preventDefault();
          deleteSelection();
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === " ") setIsSpace(false);
      if (e.key === "Shift") {
        setIsShift(false);
        setGhostPos(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("keyup", onKeyUp, { capture: true });
    return () => {
      window.removeEventListener("keydown", onKeyDown, {
        capture: true,
      } as any);
      window.removeEventListener("keyup", onKeyUp, { capture: true } as any);
    };
  }, [
    selectedNodeIds,
    selectedEdgeId,
    keyboardEnabled,
    pageEdit,
    searchOpen,
    searchQuery,
    closeSearch,
    clearSearch,
    openSearch,
  ]);

  function centerView() {
    updateTransform({ k: 1, tx: 0, ty: 0 });
  }

  function centerWorld() {
    const rect = svgRef.current?.getBoundingClientRect();
    const cx = (rect?.width || 0) / 2;
    const cy = (rect?.height || 0) / 2;
    return screenToWorld(transform, cx, cy);
  }

  const zoomAroundScreenPoint = useCallback(
    (targetScale: number, screen: { x: number; y: number }) => {
      updateTransform((prev) => {
        const wx = (screen.x - prev.tx) / prev.k;
        const wy = (screen.y - prev.ty) / prev.k;
        const k2 = clampScale(targetScale);
        const tx2 = screen.x - wx * k2;
        const ty2 = screen.y - wy * k2;
        return { k: k2, tx: tx2, ty: ty2 };
      });
    },
    [updateTransform],
  );
  const activateCluster = useCallback(
    (cluster: LodNode) => {
      const screen = worldToScreen(transform, cluster.x, cluster.y);
      const nextTier = Math.min(4, (activeTier + 1) as LodTier);
      zoomAroundScreenPoint(tierCenterScale(nextTier), {
        x: screen.sx,
        y: screen.sy,
      });
    },
    [
      activeTier,
      transform.k,
      transform.tx,
      transform.ty,
      zoomAroundScreenPoint,
    ],
  );

  // Find a free position near the preferred point (avoid nodes and edges)
  function findFreePosition(px: number, py: number) {
    const NODE_CLEAR = NODE_R * 2 + 12;
    const EDGE_CLEAR = NODE_R + 8;
    const dist = (ax: number, ay: number, bx: number, by: number) =>
      Math.hypot(ax - bx, ay - by);
    const dot = (ax: number, ay: number, bx: number, by: number) =>
      ax * bx + ay * by;
    const distPointToSeg = (
      px: number,
      py: number,
      x1: number,
      y1: number,
      x2: number,
      y2: number,
    ) => {
      const vx = x2 - x1,
        vy = y2 - y1;
      const wx = px - x1,
        wy = py - y1;
      const c1 = dot(wx, wy, vx, vy);
      if (c1 <= 0) return dist(px, py, x1, y1);
      const c2 = dot(vx, vy, vx, vy);
      if (c2 <= c1) return dist(px, py, x2, y2);
      const b = c1 / c2;
      const bx = x1 + b * vx,
        by = y1 + b * vy;
      return dist(px, py, bx, by);
    };
    const isFree = (x: number, y: number) => {
      for (const n of adventure.nodes)
        if (dist(x, y, n.x, n.y) < NODE_CLEAR) return false;
      for (const e of adventure.edges) {
        const s = nodeById.get(e.sourceId);
        const t = nodeById.get(e.targetId);
        if (!s || !t) continue;
        if (distPointToSeg(x, y, s.x, s.y, t.x, t.y) < EDGE_CLEAR) return false;
      }
      return true;
    };
    if (isFree(px, py)) return { x: px, y: py };
    const STEP = 60,
      RINGS = 14;
    for (let r = 1; r <= RINGS; r++) {
      const rad = r * STEP;
      for (let k = 0; k < 16; k++) {
        const ang = (k / 16) * Math.PI * 2;
        const x = px + rad * Math.cos(ang);
        const y = py + rad * Math.sin(ang);
        if (isFree(x, y)) return { x, y };
      }
    }
    return { x: px, y: py };
  }

  function addNodeAt(x: number, y: number) {
    const pos = findFreePosition(x, y);
    const id = String(Date.now()) + Math.random().toString(16).slice(2);
    const page = String(findNextPageNumber());
    const newNode: NodeT = { id, x: pos.x, y: pos.y, page };
    setAdventure({ ...adventure, nodes: [...adventure.nodes, newNode] });
    setSelectedNodeIds(new Set([id]));
    setSelectedEdgeId(null);
  }

  function findNextPageNumber(): number {
    const nums = adventure.nodes
      .map((n) => parseInt(n.page, 10))
      .filter((n) => !isNaN(n));
    const max = nums.length ? Math.max(...nums) : 0;
    return max + 1;
  }

  function onBgPointerDown(e: React.PointerEvent<SVGRectElement>) {
    onCanvasInteract?.();
    const isMiddle = e.button === 1;
    const isTouch = (e as any).pointerType === "touch";
    // Track last world position
    const rectForBg = svgRef.current!.getBoundingClientRect();
    setLastWorldPos(
      screenToWorld(
        transform,
        e.clientX - rectForBg.left,
        e.clientY - rectForBg.top,
      ),
    );
    if (addArmed) {
      // Let svg-level handler place the node and stop propagation
      return;
    }
    const wantsPan = isSpace || isMiddle || isTouch || !isDetailTier;
    if (wantsPan) {
      (e.target as Element).setPointerCapture(e.pointerId);
      setPanning({ x: e.clientX, y: e.clientY });
    } else {
      // Start box selection
      (e.target as Element).setPointerCapture(e.pointerId);
      const rect = svgRef.current!.getBoundingClientRect();
      setBoxSel({
        startX: e.clientX - rect.left,
        startY: e.clientY - rect.top,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        additive: e.ctrlKey || e.metaKey,
      });
      // Do not clear selection yet; it will be decided on pointer up
    }
  }

  function onBgPointerMove(e: React.PointerEvent<SVGRectElement>) {
    if (panning) {
      const dx = e.clientX - panning.x;
      const dy = e.clientY - panning.y;
      setPanning({ x: e.clientX, y: e.clientY });
      updateTransform((t) => ({ ...t, tx: t.tx + dx, ty: t.ty + dy }));
    } else if (boxSel) {
      const rect = svgRef.current!.getBoundingClientRect();
      setBoxSel({
        ...boxSel,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  }

  function onBgPointerUp(e: React.PointerEvent<SVGRectElement>) {
    if (panning) {
      (e.target as Element).releasePointerCapture(e.pointerId);
      setPanning(null);
    } else if (boxSel) {
      (e.target as Element).releasePointerCapture(e.pointerId);
      // Compute selection rectangle in world coords
      const rectSvg = svgRef.current!.getBoundingClientRect();
      const x1s = boxSel.startX;
      const y1s = boxSel.startY;
      const x2s = boxSel.x;
      const ys2 = boxSel.y;
      const minSx = Math.min(x1s, x2s);
      const maxSx = Math.max(x1s, x2s);
      const minSy = Math.min(y1s, ys2);
      const maxSy = Math.max(y1s, ys2);
      const p1 = screenToWorld(transform, minSx, minSy);
      const p2 = screenToWorld(transform, maxSx, maxSy);
      const minX = Math.min(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y);
      const maxX = Math.max(p1.x, p2.x);
      const maxY = Math.max(p1.y, p2.y);
      const newly = new Set(
        adventure.nodes
          .filter(
            (n) => n.x >= minX && n.x <= maxX && n.y >= minY && n.y <= maxY,
          )
          .map((n) => n.id),
      );
      let nextSel: Set<string>;
      if (boxSel.additive) {
        nextSel = new Set(selectedNodeIds);
        newly.forEach((id) => nextSel.add(id));
      } else {
        nextSel = newly;
      }
      setSelectedNodeIds(nextSel);
      setSelectedEdgeId(null);
      setBoxSel(null);
      setBoxJustSelected(true);
      setTimeout(() => setBoxJustSelected(false), 0);
    }
  }

  function onWheel(e: React.WheelEvent<SVGSVGElement>) {
    e.preventDefault();
    const factor = Math.exp(-e.deltaY * 0.001);
    const { left, top } = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - left;
    const my = e.clientY - top;
    updateTransform((t) => {
      const k2 = clampScale(t.k * factor);
      const wx = (mx - t.tx) / t.k;
      const wy = (my - t.ty) / t.k;
      const tx2 = mx - wx * k2;
      const ty2 = my - wy * k2;
      return { k: k2, tx: tx2, ty: ty2 };
    });
  }

  function nodePointerDown(n: NodeT, e: React.PointerEvent) {
    e.stopPropagation();
    onCanvasInteract?.();
    // Track last world position
    const rectNode = svgRef.current!.getBoundingClientRect();
    setLastWorldPos(
      screenToWorld(
        transform,
        e.clientX - rectNode.left,
        e.clientY - rectNode.top,
      ),
    );
    // If add is armed with a source, clicking another node creates an edge
    if (addArmed && addFromId) {
      if (n.id !== addFromId) {
        pushHistory();
        const newEdge: EdgeT = {
          id: "e" + Math.random().toString(16).slice(2),
          sourceId: addFromId,
          targetId: n.id,
        };
        setAdventure({ ...adventure, edges: [...adventure.edges, newEdge] });
        onEdgeCreated?.(addFromId, n.id);
        setInlineLabelEdgeId(newEdge.id);
        setInlineLabelValue("");
        setAddArmed(false);
        setAddFromId(null);
        setSelectedNodeIds(new Set([n.id]));
        setSelectedEdgeId(null);
      }
      return;
    }
    // Ctrl/Cmd click toggles selection membership
    if (e.ctrlKey || (e as any).metaKey) {
      const next = new Set(selectedNodeIds);
      if (next.has(n.id)) next.delete(n.id);
      else next.add(n.id);
      setSelectedNodeIds(next);
      setSelectedEdgeId(null);
      return;
    }
    // Shift+Click: create edge from currently selected node to this node
    if (
      e.shiftKey &&
      selectedNodeIds.size === 1 &&
      !selectedNodeIds.has(n.id)
    ) {
      const srcId = Array.from(selectedNodeIds)[0];
      const exists = adventure.edges.some(
        (edge) => edge.sourceId === srcId && edge.targetId === n.id,
      );
      if (!exists) {
        pushHistory();
        const edge: EdgeT = {
          id: "e" + Math.random().toString(16).slice(2),
          sourceId: srcId,
          targetId: n.id,
        };
        setAdventure({ ...adventure, edges: [...adventure.edges, edge] });
        onEdgeCreated?.(srcId, n.id);
        setInlineLabelEdgeId(edge.id);
        setInlineLabelValue("");
      }
      return; // do not start drag or change selection
    }

    const ids = selectedNodeIds.has(n.id)
      ? Array.from(selectedNodeIds)
      : [n.id];
    setDragReadyNodes(new Set(ids));
    setDragReadyEdgeId(null);
    if (isTouchLikePointer(e.pointerType)) vibrateTouch();
    const orig = new Map(
      ids.map((id) => {
        const nn = nodeById.get(id)!;
        return [id, { x: nn.x, y: nn.y }];
      }),
    );
    // Capture relative bend params for edges touched by this drag (source or target in set)
    const selSet = new Set(ids);
    const bendRel = new Map<string, { u: number; v: number }>();
    for (const ed of adventure.edges) {
      if (!ed.bend) continue;
      if (selSet.has(ed.sourceId) || selSet.has(ed.targetId)) {
        const s = nodeById.get(ed.sourceId)!;
        const t = nodeById.get(ed.targetId)!;
        const { u, v } = bendToRelative(
          s.x,
          s.y,
          t.x,
          t.y,
          ed.bend.x,
          ed.bend.y,
        );
        bendRel.set(ed.id, { u, v });
      }
    }
    (e.target as Element).setPointerCapture(e.pointerId);
    setSelectedNodeIds(new Set(ids));
    setSelectedEdgeId(null);
    // Prepare drag on movement; otherwise long-press opens radial menu
    const targetEl = e.target as Element;
    const timer = window.setTimeout(() => {
      setRadialMenu({ nodeId: n.id });
      // release capture so menu remains usable
      try {
        (targetEl as any).releasePointerCapture?.((e as any).pointerId);
      } catch {}
      pressRef.current = null;
    }, 600);
    pressRef.current = {
      ids,
      start: { x: e.clientX, y: e.clientY },
      orig,
      bendRel,
      target: targetEl,
      timer,
    };
  }

  function nodePointerMove(e: React.PointerEvent) {
    let activeDrag = dragging;
    // If we have a pending press and movement exceeds threshold, start drag
    if (!activeDrag && pressRef.current) {
      const dxp = Math.abs(e.clientX - pressRef.current.start.x);
      const dyp = Math.abs(e.clientY - pressRef.current.start.y);
      if (dxp + dyp > 4) {
        if (pressRef.current.timer) window.clearTimeout(pressRef.current.timer);
        const nextDrag = {
          ids: pressRef.current.ids,
          start: pressRef.current.start,
          orig: pressRef.current.orig,
          bendRel: pressRef.current.bendRel,
        };
        pushHistory();
        setDragging(nextDrag);
        activeDrag = nextDrag;
        pressRef.current = null;
      }
    }
    if (!activeDrag) return;
    const dx = (e.clientX - activeDrag.start.x) / transform.k;
    const dy = (e.clientY - activeDrag.start.y) / transform.k;
    const moved = new Set(activeDrag.ids);
    const nodes = adventure.nodes.map((n) =>
      moved.has(n.id)
        ? {
            ...n,
            x: activeDrag.orig.get(n.id)!.x + dx,
            y: activeDrag.orig.get(n.id)!.y + dy,
          }
        : n,
    );
    const newNodeById = new Map(nodes.map((n) => [n.id, n] as const));
    const edges = adventure.edges.map((ed) => {
      const rel = activeDrag.bendRel.get(ed.id);
      if (rel) {
        const s2 = newNodeById.get(ed.sourceId)!;
        const t2 = newNodeById.get(ed.targetId)!;
        const b = bendFromRelative(s2.x, s2.y, t2.x, t2.y, rel.u, rel.v);
        return { ...ed, bend: b };
      }
      return ed;
    });
    setAdventure({ ...adventure, nodes, edges });
  }

  function nodePointerUp(e?: React.PointerEvent) {
    const currentDrag = dragging;
    if (currentDrag) {
      try {
        (e?.target as Element | undefined)?.releasePointerCapture?.(
          (e as any).pointerId,
        );
      } catch {}
      setDragging(null);
      const movedNodes = currentDrag.ids
        .map((id) => {
          const node = nodeById.get(id);
          if (!node) return null;
          return { id: node.id, x: node.x, y: node.y };
        })
        .filter((node): node is NodeGeometryUpdate => !!node);
      if (movedNodes.length > 0) persistGeometry({ nodes: movedNodes });
    }
    if (pressRef.current) {
      if (pressRef.current.timer) window.clearTimeout(pressRef.current.timer);
      pressRef.current = null;
    }
    setDragReadyNodes(new Set());
  }

  function onSvgDoubleClick(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const direction: 1 | -1 = e.shiftKey || e.altKey ? -1 : 1;
    const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    const targetScale = snapScaleForDirection(activeTier, direction);
    zoomAroundScreenPoint(targetScale, anchor);
  }

  function mergeSelectedInto(existingId: string) {
    if (!mergePrompt) return;
    const fromId = mergePrompt.nodeId;
    // rewire edges
    const rewired = adventure.edges.map((ed) => {
      const s = ed.sourceId === fromId ? existingId : ed.sourceId;
      const t = ed.targetId === fromId ? existingId : ed.targetId;
      return { ...ed, sourceId: s, targetId: t };
    });
    const seen = new Set<string>();
    const edges = [] as EdgeT[];
    for (const ed of rewired) {
      if (ed.sourceId === ed.targetId) continue; // drop self-loops after merge
      const key = `${ed.sourceId}>${ed.targetId}`;
      if (seen.has(key)) continue; // drop duplicates
      seen.add(key);
      edges.push(ed);
    }
    const nodes = adventure.nodes.filter((n) => n.id !== fromId);
    setAdventure({ ...adventure, nodes, edges });
    setSelectedNodeIds(new Set([existingId]));
    setSelectedEdgeId(null);
    setMergePrompt(null);
    setPageEdit(null);
    onNotify?.("Merged pages");
  }

  function bgClick() {
    if (boxSel || boxJustSelected) return; // box selection will handle selection
    setPageEdit(null);
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(null);
    setRadialMenu(null);
    setDragReadyNodes(new Set());
    setDragReadyEdgeId(null);
  }

  function nodeClick(n: NodeT, e: React.MouseEvent) {
    e.stopPropagation();
    if (e.ctrlKey || (e as any).metaKey) return;
    // If Shift+Click was handled in pointer down, this will be a no-op.
    if (!e.shiftKey) {
      setSelectedNodeIds(new Set([n.id]));
      setSelectedEdgeId(null);
      setRadialMenu(null);
    }
  }

  function edgeClick(edge: EdgeT, e: React.MouseEvent) {
    e.stopPropagation();
    setSelectedNodeIds(new Set());
    setSelectedEdgeId(edge.id);
    setDragReadyNodes(new Set());
    setDragReadyEdgeId(edge.id);
  }

  function deleteSelection() {
    if (selectedNodeIds.size > 0) {
      const ids = new Set(selectedNodeIds);
      pushHistory();
      setAdventure({
        ...adventure,
        nodes: adventure.nodes.filter((n) => !ids.has(n.id)),
        edges: adventure.edges.filter(
          (e) => !ids.has(e.sourceId) && !ids.has(e.targetId),
        ),
      });
      setSelectedNodeIds(new Set());
    } else if (selectedEdgeId) {
      pushHistory();
      setAdventure({
        ...adventure,
        edges: adventure.edges.filter((e) => e.id !== selectedEdgeId),
      });
      setSelectedEdgeId(null);
    }
    setDragReadyNodes(new Set());
    setDragReadyEdgeId(null);
  }

  function onEdgeHandleDown(edge: EdgeT, e: React.PointerEvent) {
    e.stopPropagation();
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const m = screenToWorld(transform, e.clientX - rect.left, e.clientY - rect.top);
    const mid = midpoint(
      nodeById.get(edge.sourceId)!.x,
      nodeById.get(edge.sourceId)!.y,
      nodeById.get(edge.targetId)!.x,
      nodeById.get(edge.targetId)!.y,
      edge.bend || undefined,
    );
    edgeDragChangedRef.current = false;
    setEdgeBendDrag({
      id: edge.id,
      offset: { x: mid.x - m.x, y: mid.y - m.y },
      pointerId: e.pointerId,
    });
    setDragReadyNodes(new Set());
    setDragReadyEdgeId(edge.id);
    if (isTouchLikePointer(e.pointerType)) vibrateTouch();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pushHistory();
  }

  function onEdgePathPointerDown(edge: EdgeT, e: React.PointerEvent) {
    if (!svgRef.current) return;
    if (selectedEdgeId !== edge.id) {
      setSelectedNodeIds(new Set());
      setSelectedEdgeId(edge.id);
    }
    e.stopPropagation();
    const rect = svgRef.current.getBoundingClientRect();
    const pointerId = e.pointerId;
    const m = screenToWorld(transform, e.clientX - rect.left, e.clientY - rect.top);
    const existing = edge.bend ?? m;
    edgeDragChangedRef.current = false;
    setEdgeBendDrag({
      id: edge.id,
      offset: { x: existing.x - m.x, y: existing.y - m.y },
      pointerId,
    });
    setDragReadyNodes(new Set());
    setDragReadyEdgeId(edge.id);
    if (isTouchLikePointer(e.pointerType)) vibrateTouch();
    (e.target as Element).setPointerCapture?.(pointerId);
    pushHistory();
  }

  function onSvgPointerMove(e: React.PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current!.getBoundingClientRect();
    const isTouch = (e as any).pointerType === "touch";
    const pid = (e as any).pointerId as number | undefined;
    if (isTouch && pid !== undefined) {
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      touchesRef.current.set(pid, { x: sx, y: sy });
      if (touchesRef.current.size >= 2 && twoFingerTapRef.current) {
        const [a, b] = Array.from(touchesRef.current.values());
        const dxA = Math.abs(a.x - twoFingerTapRef.current.a.x);
        const dyA = Math.abs(a.y - twoFingerTapRef.current.a.y);
        const dxB = Math.abs(b.x - twoFingerTapRef.current.b.x);
        const dyB = Math.abs(b.y - twoFingerTapRef.current.b.y);
        if (dxA + dyA + dxB + dyB > 20) twoFingerTapRef.current = null;
      }
      if (touchesRef.current.size >= 2 && pinchRef.current) {
        const [a, b] = Array.from(touchesRef.current.values());
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        const factor = dist / pinchRef.current.startDist;
        const k2 = clampScale(pinchRef.current.startK * factor);
        const anchorScreen = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const wx = pinchRef.current.anchorWorld.x;
        const wy = pinchRef.current.anchorWorld.y;
        const tx2 = anchorScreen.x - wx * k2;
        const ty2 = anchorScreen.y - wy * k2;
        updateTransform({ k: k2, tx: tx2, ty: ty2 });
        return; // suppress other move handlers while pinching
      }
    }
    nodePointerMove(e);
    // Track last world position for 'A' add at cursor
    const wp = screenToWorld(
      transform,
      e.clientX - rect.left,
      e.clientY - rect.top,
    );
    setLastWorldPos(wp);
    if (edgeBendDrag) {
      const pid = (e as any).pointerId as number | undefined;
      if (
        edgeBendDrag.pointerId === undefined ||
        pid === undefined ||
        edgeBendDrag.pointerId === pid
      ) {
        const m = screenToWorld(
          transform,
          e.clientX - rect.left,
          e.clientY - rect.top,
        );
        const bend = {
          x: m.x + edgeBendDrag.offset.x,
          y: m.y + edgeBendDrag.offset.y,
        };
        edgeDragChangedRef.current = true;
        setAdventure({
          ...adventure,
          edges: adventure.edges.map((ed) =>
            ed.id === edgeBendDrag.id ? { ...ed, bend } : ed,
          ),
        });
      }
    }
    // Ghost follows mouse when Shift is held and one node selected
    const m2 = screenToWorld(
      transform,
      e.clientX - rect.left,
      e.clientY - rect.top,
    );
    if (isShift && selectedNodeIds.size === 1) {
      setGhostPos({ x: m2.x, y: m2.y });
    } else if (ghostPos) {
      setGhostPos(null);
    }
  }

  function onSvgPointerUp(e: React.PointerEvent<SVGSVGElement>) {
    nodePointerUp(e);
    const pointerId = (e as any).pointerId as number | undefined;
    const currentEdgeDrag = edgeBendDrag;
    const shouldEndEdgeDrag =
      currentEdgeDrag &&
      (currentEdgeDrag.pointerId === undefined ||
        pointerId === undefined ||
        currentEdgeDrag.pointerId === pointerId);
    if (shouldEndEdgeDrag) {
      if (pointerId !== undefined) {
        try {
          (e.target as Element | undefined)?.releasePointerCapture?.(
            pointerId,
          );
        } catch {}
      }
      setEdgeBendDrag(null);
      if (edgeDragChangedRef.current) {
        const targetEdge = adventure.edges.find(
          (ed) => ed.id === currentEdgeDrag.id,
        );
        if (targetEdge) {
          const payloadBend = targetEdge.bend ? { ...targetEdge.bend } : null;
          persistGeometry({
            edges: [{ id: targetEdge.id, bend: payloadBend }],
          });
        }
      }
      edgeDragChangedRef.current = false;
      setDragReadyEdgeId(null);
    }
    if (pointerId !== undefined) {
      touchesRef.current.delete(pointerId);
      if (touchesRef.current.size < 2) {
        // Two-finger tap detection (quick, minimal movement)
        if (twoFingerTapRef.current) {
          const dur = Date.now() - twoFingerTapRef.current.startedAt;
          if (dur < 300) {
            if (onUndo) onUndo();
            else undoLocal();
          }
          twoFingerTapRef.current = null;
        }
        pinchRef.current = null;
      }
    }
  }

  function onSvgPointerDown(e: React.PointerEvent<SVGSVGElement>) {
    const rect = svgRef.current!.getBoundingClientRect();
    const isTouch = (e as any).pointerType === "touch";
    const pid = (e as any).pointerId as number | undefined;
    if (isTouch && pid !== undefined) {
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      touchesRef.current.set(pid, { x: sx, y: sy });
      if (touchesRef.current.size === 2) {
        const [a, b] = Array.from(touchesRef.current.values());
        const startDist = Math.hypot(a.x - b.x, a.y - b.y);
        const anchorScreen = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        const anchorWorld = screenToWorld(
          transform,
          anchorScreen.x,
          anchorScreen.y,
        );
        pinchRef.current = { startDist, startK: transform.k, anchorWorld };
        twoFingerTapRef.current = { startedAt: Date.now(), a, b };
      }
    }
    if (!addArmed || !isTouch) return;
    e.stopPropagation();
    e.preventDefault();
    const m = screenToWorld(
      transform,
      e.clientX - rect.left,
      e.clientY - rect.top,
    );
    const pos = findFreePosition(m.x, m.y);
    const newId = "n" + Math.random().toString(16).slice(2);
    const page = String(findNextPageNumber());
    const newNode: NodeT = { id: newId, x: pos.x, y: pos.y, page };
    const createdEdge = addFromId
      ? {
          id: "e" + Math.random().toString(16).slice(2),
          sourceId: addFromId,
          targetId: newId,
        }
      : null;
    pushHistory();
    setAdventure({
      ...adventure,
      nodes: [...adventure.nodes, newNode],
      edges: createdEdge ? [...adventure.edges, createdEdge] : adventure.edges,
    });
    setSelectedNodeIds(new Set([newId]));
    setSelectedEdgeId(null);
    if (createdEdge) onEdgeCreated?.(addFromId!, newId);
    setAddArmed(false);
    setAddFromId(null);
  }

  function onEdgeDoubleClick(edge: EdgeT, e: React.MouseEvent) {
    e.stopPropagation();
    // reset bend
    pushHistory();
    setAdventure({
      ...adventure,
      edges: adventure.edges.map((ed) =>
        ed.id === edge.id ? { ...ed, bend: null } : ed,
      ),
    });
  }

  // Inline edge label helpers
  function inlineLabelScreenPos(): { sx: number; sy: number } | null {
    if (!inlineLabelEdgeId) return null;
    const edge = adventure.edges.find((e) => e.id === inlineLabelEdgeId);
    if (!edge) return null;
    const s = nodeById.get(edge.sourceId);
    const t = nodeById.get(edge.targetId);
    if (!s || !t) return null;
    const MARGIN_START = NODE_R + 8;
    const MARGIN_END = NODE_R + 8;
    const tp = trimEdgePoints(
      s.x,
      s.y,
      t.x,
      t.y,
      edge.bend || undefined,
      MARGIN_START,
      MARGIN_END,
    );
    const labelX = tp.sx * 0.6 + tp.tx * 0.4;
    const labelY = tp.sy * 0.6 + tp.ty * 0.4 - 14;
    const { sx, sy } = worldToScreen(transform, labelX, labelY);
    return { sx, sy };
  }

  useEffect(() => {
    if (inlineLabelEdgeId) {
      setTimeout(() => inlineLabelInputRef.current?.focus(), 0);
    }
  }, [inlineLabelEdgeId]);

  function commitInlineLabel() {
    if (!inlineLabelEdgeId) return;
    const text = inlineLabelValue.trim();
    setAdventure((prev) => ({
      ...prev,
      edges: prev.edges.map((ed) =>
        ed.id === inlineLabelEdgeId ? { ...ed, label: text || undefined } : ed,
      ),
    }));
    setInlineLabelEdgeId(null);
    setInlineLabelValue("");
  }
  function cancelInlineLabel() {
    setInlineLabelEdgeId(null);
    setInlineLabelValue("");
  }

  const addPrompt = addArmed
    ? addFromId
      ? "Tap to place node + edge"
      : "Tap to place node"
    : null;
  const showDeleteButton = selectedNodeIds.size > 0 || !!selectedEdgeId;

  function handleToolbarAdd() {
    if (!isDetailTier) {
      onNotify?.("Zoom in closer to add nodes");
      return;
    }
    setAddArmed(true);
    const sel = Array.from(selectedNodeIds);
    setAddFromId(sel.length === 1 ? sel[0] : null);
  }

  function handleSearchButton() {
    if (searchOpen) {
      closeSearch();
      clearSearch();
    } else {
      openSearch();
    }
  }

  function handleSearchInputKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      closeSearch();
    } else if (e.key === "Escape") {
      closeSearch();
      clearSearch();
    }
  }

  // ghostPos is kept in state to follow the pointer

  const inlineLabelPoint = inlineLabelScreenPos();
  const inlineLabelPosition = inlineLabelPoint
    ? { left: inlineLabelPoint.sx - 80, top: inlineLabelPoint.sy - 18 }
    : null;

  return (
    <div className="relative h-full">
      <CanvasToolbar
        addArmed={addArmed}
        isDetailTier={isDetailTier}
        showDelete={showDeleteButton}
        addPrompt={addPrompt}
        onAddClick={handleToolbarAdd}
        onSearchButtonClick={handleSearchButton}
        onDeleteClick={deleteSelection}
        searchOpen={searchOpen}
        searchQuery={searchQuery}
        onSearchInputChange={(value) => setSearchQuery(value)}
        onSearchInputKeyDown={handleSearchInputKeyDown}
        searchInputRef={searchInputRef}
      />
      {/* Merge duplicate page prompt */}
      {mergePrompt && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20">
          <div className="rounded bg-slate-800 border border-slate-600 px-3 py-2 text-slate-100 shadow flex items-center gap-3">
            <span>
              Page {mergePrompt.page} already exists. Merge and delete this
              node?
            </span>
            <button
              className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-600"
              onClick={() => mergeSelectedInto(mergePrompt.existingId)}
              data-testid="merge-pages-btn"
            >
              Merge pages
            </button>
            <button
              className="px-2 py-1 rounded bg-slate-700 hover:bg-slate-600"
              onClick={() => setMergePrompt(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      <InlineEdgeLabel
        visible={isDetailTier && !!inlineLabelEdgeId && !!inlineLabelPosition}
        position={inlineLabelPosition}
        value={inlineLabelValue}
        inputRef={inlineLabelInputRef}
        onChange={setInlineLabelValue}
        onSubmit={commitInlineLabel}
        onCancel={cancelInlineLabel}
      />
      <svg
        ref={svgRef}
        className="w-full h-full cursor-[inherit] select-none"
        onWheel={onWheel}
        onPointerDown={onSvgPointerDown}
        onPointerMove={onSvgPointerMove}
        onPointerUp={onSvgPointerUp}
        onDoubleClick={onSvgDoubleClick}
      >
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0f172a" />
            <stop offset="100%" stopColor="#111827" />
          </linearGradient>
          <filter id="shadow" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow dx="0" dy="2" stdDeviation="2" floodOpacity="0.4" />
          </filter>
          {/* Green glow for search highlights */}
          <filter id="glow-green" x="-50%" y="-50%" width="200%" height="200%">
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="3"
              floodColor="#22c55e"
              floodOpacity="0.9"
            />
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="6"
              floodColor="#22c55e"
              floodOpacity="0.6"
            />
            <feDropShadow
              dx="0"
              dy="0"
              stdDeviation="9"
              floodColor="#22c55e"
              floodOpacity="0.35"
            />
          </filter>
          <marker
            id="edge-arrow"
            viewBox="0 0 12 6"
            refX={12}
            refY={3}
            markerUnits="userSpaceOnUse"
            markerWidth={12}
            markerHeight={6}
            orient="auto"
          >
            <path d="M0,0 L12,3 L0,6 Z" fill="#0ea5e9" />
          </marker>
          <marker
            id="edge-arrow-green"
            viewBox="0 0 12 6"
            refX={12}
            refY={3}
            markerUnits="userSpaceOnUse"
            markerWidth={12}
            markerHeight={6}
            orient="auto"
          >
            <path d="M0,0 L12,3 L0,6 Z" fill="#22c55e" />
          </marker>
        </defs>
        <rect
          x={0}
          y={0}
          width="100%"
          height="100%"
          fill="url(#bg)"
          onPointerDown={onBgPointerDown}
          onPointerMove={onBgPointerMove}
          onPointerUp={onBgPointerUp}
          onClick={bgClick}
        />
        {/* Box selection overlay (screen coordinates, not transformed) */}
        {boxSel && isDetailTier && (
          <rect
            x={Math.min(boxSel.startX, boxSel.x)}
            y={Math.min(boxSel.startY, boxSel.y)}
            width={Math.abs(boxSel.x - boxSel.startX)}
            height={Math.abs(boxSel.y - boxSel.startY)}
            fill="rgba(59,130,246,0.15)"
            stroke="#38bdf8"
            strokeDasharray="6 4"
          />
        )}
        <g
          transform={`translate(${transform.tx},${transform.ty}) scale(${transform.k})`}
        >
          {/* Grid */}
          <g className="pointer-events-none" opacity={0.15}>
            {Array.from({ length: 200 }, (_, i) => (
              <line
                key={i}
                x1={-2000}
                x2={2000}
                y1={i * 20 - 2000}
                y2={i * 20 - 2000}
                stroke="#64748b"
                strokeWidth={0.5}
              />
            ))}
            {Array.from({ length: 200 }, (_, i) => (
              <line
                key={"v" + i}
                y1={-2000}
                y2={2000}
                x1={i * 20 - 2000}
                x2={i * 20 - 2000}
                stroke="#64748b"
                strokeWidth={0.5}
              />
            ))}
          </g>
          {/* Edges */}
          {isDetailTier
            ? adventure.edges.map((edge) => {
                const s = nodeById.get(edge.sourceId);
                const t = nodeById.get(edge.targetId);
                if (!s || !t) return null;
                const MARGIN_START = NODE_R + 8;
                const MARGIN_END = NODE_R + 8;
                const d = pathForEdgeTrimmed(
                  s.x,
                  s.y,
                  t.x,
                  t.y,
                  edge.bend || undefined,
                  MARGIN_START,
                  MARGIN_END,
                );
                const tp = trimEdgePoints(
                  s.x,
                  s.y,
                  t.x,
                  t.y,
                  edge.bend || undefined,
                  MARGIN_START,
                  MARGIN_END,
                );
                const mid = midpoint(
                  tp.sx,
                  tp.sy,
                  tp.tx,
                  tp.ty,
                  edge.bend || undefined,
                );
                // bias label towards source to avoid arrow overlap
                const labelX = tp.sx * 0.6 + tp.tx * 0.4;
                const labelY = tp.sy * 0.6 + tp.ty * 0.4;
                const isSel = selectedEdgeId === edge.id;
                const showHandle = isSel || hoveredEdgeId === edge.id;
                const isMatch = matchedEdgeIds.has(edge.id);
                const edgeDragReady =
                  dragReadyEdgeId === edge.id ||
                  edgeBendDrag?.id === edge.id;
                return (
                  <g
                    key={edge.id}
                    onMouseEnter={() => setHoveredEdgeId(edge.id)}
                    onMouseLeave={() =>
                      setHoveredEdgeId((id) => (id === edge.id ? null : id))
                    }
                    onClick={(e) => edgeClick(edge, e)}
                  >
                    <path
                      d={d}
                      stroke="#0ea5e9"
                      strokeWidth={isSel ? 3 : 2}
                      fill="none"
                      opacity={0.9}
                      markerEnd="url(#edge-arrow)"
                    />
                    {/* Hit path */}
                    <path
                      d={d}
                      stroke="#000"
                      strokeOpacity={0.001 as any}
                      strokeWidth={14}
                      fill="none"
                      pointerEvents="stroke"
                      onClick={(e) => edgeClick(edge, e)}
                      onDoubleClick={(e) => onEdgeDoubleClick(edge, e)}
                      onPointerDown={(e) => onEdgePathPointerDown(edge, e)}
                    />
                    {edgeDragReady && (
                      <path
                        d={d}
                        stroke="#38bdf8"
                        strokeWidth={isSel ? 5 : 4}
                        fill="none"
                        opacity={0.7}
                        className="animate-pulse"
                        pointerEvents="none"
                      />
                    )}
                    {/* Search match glow overlay */}
                    {isMatch && (
                      <path
                        d={d}
                        stroke="#22c55e"
                        strokeWidth={isSel ? 5 : 4}
                        fill="none"
                        opacity={0.9}
                        markerEnd="url(#edge-arrow-green)"
                        filter="url(#glow-green)"
                        className="pulse-green"
                        pointerEvents="none"
                      />
                    )}
                    {/* Label */}
                    {edge.label && (
                      <text
                        x={labelX}
                        y={labelY - 10}
                        textAnchor="middle"
                        className="fill-slate-200 text-xs select-none"
                      >
                        {edge.label}
                      </text>
                    )}
                    {/* Bend handle */}
                    {showHandle && (
                      <circle
                        cx={mid.x}
                        cy={mid.y}
                        r={6}
                        className={
                          edgeDragReady
                            ? "fill-fuchsia-400 cursor-grab animate-pulse"
                            : "fill-fuchsia-400 cursor-grab"
                        }
                        onPointerDown={(e) => onEdgeHandleDown(edge, e)}
                      />
                    )}
                  </g>
                );
              })
            : coarseProjection?.edges.map((edge) => {
                const s = clusterNodeById.get(edge.sourceClusterId);
                const t = clusterNodeById.get(edge.targetClusterId);
                if (!s || !t) return null;
                const d = `M ${s.x} ${s.y} L ${t.x} ${t.y}`;
                const strokeWidth = Math.min(
                  6,
                  1.5 + Math.log2(edge.count + 1),
                );
                const isMatch = edge.edgeIds.some((id) =>
                  matchedEdgeIds.has(id),
                );
                return (
                  <g
                    key={edge.id}
                    opacity={0.85}
                    className="pointer-events-none"
                  >
                    <path
                      d={d}
                      stroke="#475569"
                      strokeWidth={strokeWidth}
                      fill="none"
                      markerEnd="url(#edge-arrow)"
                    />
                    {isMatch && (
                      <path
                        d={d}
                        stroke="#22c55e"
                        strokeWidth={strokeWidth + 1.5}
                        fill="none"
                        markerEnd="url(#edge-arrow-green)"
                        filter="url(#glow-green)"
                      />
                    )}
                    <text
                      x={(s.x + t.x) / 2}
                      y={(s.y + t.y) / 2 - 6}
                      textAnchor="middle"
                      className="fill-slate-300 text-[10px] select-none"
                    >
                      {edge.count}
                    </text>
                  </g>
                );
              })}
          {/* Ghost add node (Shift + single selection) */}
          {ghostPos && (
            <g
              transform={`translate(${ghostPos.x},${ghostPos.y})`}
              className="cursor-copy opacity-90"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (!isShift) return;
                const srcId = Array.from(selectedNodeIds)[0];
                if (!srcId) return;
                const pos = findFreePosition(ghostPos.x, ghostPos.y);
                const newId = "n" + Math.random().toString(16).slice(2);
                const page = String(findNextPageNumber());
                const newNode: NodeT = { id: newId, x: pos.x, y: pos.y, page };
                const newEdgeId = "e" + Math.random().toString(16).slice(2);
                setAdventure({
                  ...adventure,
                  nodes: [...adventure.nodes, newNode],
                  edges: [
                    ...adventure.edges,
                    { id: newEdgeId, sourceId: srcId, targetId: newId },
                  ],
                });
                setSelectedNodeIds(new Set([newId]));
                setSelectedEdgeId(null);
                onEdgeCreated?.(srcId, newId);
                // Open inline label prompt for the new edge
                setInlineLabelEdgeId(newEdgeId);
                setInlineLabelValue("");
              }}
            >
              <circle
                r={NODE_R}
                fill="none"
                stroke="#38bdf8"
                strokeWidth={2}
                strokeDasharray="5 4"
              />
              <line
                x1={-6}
                y1={0}
                x2={6}
                y2={0}
                stroke="#38bdf8"
                strokeWidth={2}
              />
              <line
                x1={0}
                y1={-6}
                x2={0}
                y2={6}
                stroke="#38bdf8"
                strokeWidth={2}
              />
            </g>
          )}
          {/* Nodes */}
          {isDetailTier
            ? adventure.nodes.map((n) => {
                const isSel = selectedNodeIds.has(n.id);
                const isDeath = !!n.death;
                const isTreasure = !!n.treasure;
                const isEnd = !isDeath && (outCounts.get(n.id) || 0) === 0;
                const strokeSel = isSel ? "#38bdf8" : undefined;
                const nodeMatched = matchedNodeIds.has(n.id);
                const dragReady = dragReadyNodes.has(n.id);
                return (
                  <g
                    key={n.id}
                    transform={`translate(${n.x},${n.y})`}
                    className="cursor-pointer"
                    onPointerDown={(e) => nodePointerDown(n, e as any)}
                    onClick={(e) => nodeClick(n, e)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setRadialMenu({ nodeId: n.id });
                    }}
                    data-testid="graph-node"
                    data-node-id={n.id}
                  >
                    {/* Hit target to keep pointer interactions reliable */}
                    <circle r={NODE_R} fill="transparent" />
                    {dragReady && (
                      <circle
                        r={NODE_R + 6}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth={2}
                        className="animate-pulse"
                        opacity={0.8}
                        pointerEvents="none"
                      />
                    )}

                    {/* End-node ring indicator (non-death) */}
                    {isEnd && (
                      <circle
                        r={NODE_R + 5}
                        fill="none"
                        stroke="#fbbf24"
                        strokeWidth={2}
                        opacity={0.9}
                        pointerEvents="none"
                      />
                    )}

                    {/* Shape */}
                    {!isDeath && !isTreasure && (
                      <circle
                        r={NODE_R}
                        className={isSel ? "fill-sky-600" : "fill-slate-700"}
                        filter="url(#shadow)"
                      />
                    )}

                    {isDeath && (
                      <g>
                        {/* Flat skull: head + jaw filled */}
                        <circle
                          r={NODE_R - 1}
                          className={isSel ? "fill-sky-600" : "fill-rose-700"}
                        />
                        <rect
                          x={-NODE_R * 0.7}
                          y={NODE_R * 0.3}
                          width={NODE_R * 1.4}
                          height={NODE_R * 0.9}
                          rx={4}
                          ry={4}
                          className={isSel ? "fill-sky-600" : "fill-rose-700"}
                        />
                        {/* Cutouts (eyes, nose, teeth) using background color for flat look */}
                        <circle cx={-7} cy={-4} r={3.5} fill="#0f172a" />
                        <circle cx={7} cy={-4} r={3.5} fill="#0f172a" />
                        <path d="M -2 -1 L 0 -5 L 2 -1 Z" fill="#0f172a" />
                        <rect
                          x={-8}
                          y={8}
                          width={16}
                          height={3}
                          fill="#0f172a"
                        />
                        <rect
                          x={-4}
                          y={11}
                          width={2}
                          height={3}
                          fill="#0f172a"
                        />
                        <rect
                          x={-1}
                          y={11}
                          width={2}
                          height={3}
                          fill="#0f172a"
                        />
                        <rect
                          x={2}
                          y={11}
                          width={2}
                          height={3}
                          fill="#0f172a"
                        />
                      </g>
                    )}

                    {isTreasure && !isDeath && (
                      <g>
                        {/* Flat filled diamond */}
                        <polygon
                          points={`0,${-NODE_R} ${NODE_R * 0.8},0 0,${NODE_R} ${-NODE_R * 0.8},0`}
                          className={isSel ? "fill-sky-600" : "fill-amber-400"}
                        />
                      </g>
                    )}

                    {/* Page label */}
                    <text
                      y={4}
                      textAnchor="middle"
                      className="fill-white font-semibold select-none"
                    >
                      {n.page}
                    </text>
                    {n.title && (
                      <text
                        y={NODE_R + 14}
                        textAnchor="middle"
                        className="fill-slate-300 text-xs select-none"
                      >
                        {n.title}
                      </text>
                    )}
                    {/* Search match glow overlay for node */}
                    {nodeMatched && (
                      <g
                        className="pulse-green"
                        pointerEvents="none"
                        filter="url(#glow-green)"
                      >
                        <circle
                          r={NODE_R + 7}
                          fill="none"
                          stroke="#22c55e"
                          strokeWidth={3}
                        />
                      </g>
                    )}
                  </g>
                );
              })
            : coarseProjection?.nodes.map((node) => {
                const matched = node.nodeIds.some((id) =>
                  matchedNodeIds.has(id),
                );
                const radius = Math.min(80, NODE_R + Math.sqrt(node.count) * 6);
                return (
                  <g
                    key={node.id}
                    transform={`translate(${node.x},${node.y})`}
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      activateCluster(node);
                    }}
                    data-testid="lod-cluster-node"
                    data-count={node.count}
                  >
                    <circle
                      r={radius}
                      fill="#1e293b"
                      stroke="#0ea5e9"
                      strokeWidth={2}
                      opacity={0.9}
                    />
                    <text
                      y={4}
                      textAnchor="middle"
                      className="fill-slate-100 font-semibold select-none"
                    >
                      {node.count}
                    </text>
                    {matched && (
                      <g
                        className="pulse-green"
                        pointerEvents="none"
                        filter="url(#glow-green)"
                      >
                        <circle
                          r={radius + 6}
                          fill="none"
                          stroke="#22c55e"
                          strokeWidth={3}
                        />
                      </g>
                    )}
                  </g>
                );
              })}
        </g>
      </svg>
      {/* Radial menu overlay */}
      {isDetailTier &&
        radialMenu &&
        (() => {
          const node = nodeById.get(radialMenu.nodeId);
          if (!node) return null;
          const { sx, sy } = worldToScreen(transform, node.x, node.y);
          const items = [
            {
              label: "Add choice",
              action: () => {
                setAddArmed(true);
                setAddFromId(node.id);
                setRadialMenu(null);
              },
            },
            {
              label: node.death ? "Unmark death" : "Mark death",
              action: () => {
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((nd) =>
                    nd.id === node.id ? { ...nd, death: !nd.death } : nd,
                  ),
                });
                setRadialMenu(null);
              },
            },
            {
              label: node.treasure ? "Unmark treasure" : "Mark treasure",
              action: () => {
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.map((nd) =>
                    nd.id === node.id ? { ...nd, treasure: !nd.treasure } : nd,
                  ),
                });
                setRadialMenu(null);
              },
            },
            {
              label: "Delete",
              action: () => {
                setAdventure({
                  ...adventure,
                  nodes: adventure.nodes.filter((nd) => nd.id !== node.id),
                  edges: adventure.edges.filter(
                    (e) => e.sourceId !== node.id && e.targetId !== node.id,
                  ),
                });
                setRadialMenu(null);
              },
            },
          ];
          const R = 70;
          return (
            <div
              className="absolute z-20"
              style={{ left: sx - R, top: sy - R }}
            >
              <div className="relative w-[140px] h-[140px]">
                {items.map((it, idx) => {
                  const ang = (idx / items.length) * Math.PI * 2 - Math.PI / 2;
                  const x = R + Math.cos(ang) * (R - 22);
                  const y = R + Math.sin(ang) * (R - 22);
                  return (
                    <button
                      key={it.label}
                      className="absolute -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded bg-slate-800 border border-slate-600 text-xs shadow flex items-center gap-1"
                      style={{ left: x, top: y }}
                      onClick={it.action}
                      data-testid={`radial-${it.label.replace(/\s+/g, "-")}`}
                    >
                      {it.label === "Add choice" && (
                        <svg
                          viewBox="0 0 20 20"
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        >
                          <rect
                            x="4"
                            y="9"
                            width="12"
                            height="2"
                            rx="1"
                            fill="#93c5fd"
                          />
                          <rect
                            x="9"
                            y="4"
                            width="2"
                            height="12"
                            rx="1"
                            fill="#93c5fd"
                          />
                        </svg>
                      )}
                      {it.label.includes("death") && (
                        <svg
                          viewBox="0 0 20 20"
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        >
                          <circle cx="10" cy="8" r="6" fill="#fca5a5" />
                          <rect
                            x="5"
                            y="11"
                            width="10"
                            height="5"
                            rx="2"
                            fill="#fca5a5"
                          />
                        </svg>
                      )}
                      {it.label.includes("treasure") && (
                        <svg
                          viewBox="0 0 20 20"
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        >
                          <polygon
                            points="10,2 16,10 10,18 4,10"
                            fill="#fbbf24"
                          />
                        </svg>
                      )}
                      {it.label === "Delete" && (
                        <svg
                          viewBox="0 0 20 20"
                          className="w-3.5 h-3.5"
                          aria-hidden="true"
                        >
                          <path
                            d="M7 3h6l1 2h4v2H4V5h4l1-2zm-1 6h2v9H6V9zm6 0h2v9h-2V9z"
                            fill="#fca5a5"
                          />
                        </svg>
                      )}
                      <span>{it.label}</span>
                    </button>
                  );
                })}
                <button
                  className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-2 py-1 rounded bg-slate-700 text-xs"
                  onClick={() => setRadialMenu(null)}
                >
                  Close
                </button>
              </div>
            </div>
          );
        })()}
    </div>
  );
}
