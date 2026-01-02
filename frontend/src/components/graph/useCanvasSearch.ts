import { useCallback, useMemo, useRef, useState } from "react";
import type { Adventure } from "../../types";

const normalize = (value?: string | null) => (value || "").toLowerCase();

export function useCanvasSearch(adventure: Adventure) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const q = searchQuery.trim().toLowerCase();

  const matchedNodeIds = useMemo(() => {
    if (!q) return new Set<string>();
    const matches = new Set<string>();
    for (const node of adventure.nodes) {
      if (
        normalize(node.title).includes(q) ||
        normalize(node.page).includes(q) ||
        normalize(node.notes).includes(q)
      ) {
        matches.add(node.id);
      }
    }
    return matches;
  }, [adventure.nodes, q]);

  const matchedEdgeIds = useMemo(() => {
    if (!q) return new Set<string>();
    const matches = new Set<string>();
    for (const edge of adventure.edges) {
      const byLabel = normalize(edge.label).includes(q);
      const byIncident =
        matchedNodeIds.has(edge.sourceId) || matchedNodeIds.has(edge.targetId);
      if (byLabel || byIncident) matches.add(edge.id);
    }
    return matches;
  }, [adventure.edges, matchedNodeIds, q]);

  const openSearch = useCallback(() => {
    setSearchOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 0);
  }, []);

  const closeSearch = useCallback(() => {
    setSearchOpen(false);
  }, []);

  const clearSearch = useCallback(() => {
    setSearchQuery("");
  }, []);

  return {
    searchOpen,
    searchQuery,
    setSearchQuery,
    matchedNodeIds,
    matchedEdgeIds,
    searchInputRef,
    openSearch,
    closeSearch,
    clearSearch,
  };
}
