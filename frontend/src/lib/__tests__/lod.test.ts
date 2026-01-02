import { computeLodTier, projectAdventureForTier } from "../lod";
import type { Adventure } from "../../types";

const sampleAdventure: Adventure = {
  name: "Test",
  nodes: Array.from({ length: 9 }).map((_, idx) => {
    const row = Math.floor(idx / 3);
    const col = idx % 3;
    return {
      id: `n${idx}`,
      x: col * 120,
      y: row * 120,
      page: String(idx + 1),
    };
  }),
  edges: Array.from({ length: 8 }).map((_, idx) => ({
    id: `e${idx}`,
    sourceId: `n${idx}`,
    targetId: `n${idx + 1}`,
  })),
};

describe("computeLodTier", () => {
  it("maps zoom scales to the expected tier buckets", () => {
    expect(computeLodTier(0.1)).toBe(0);
    expect(computeLodTier(0.5)).toBe(1);
    expect(computeLodTier(0.9)).toBe(2);
    expect(computeLodTier(1.8)).toBe(3);
    expect(computeLodTier(3.2)).toBe(4);
  });
});

describe("projectAdventureForTier", () => {
  it("collapses nodes and edges when using a coarse tier", () => {
    const projection = projectAdventureForTier(sampleAdventure, 1);
    expect(projection.tier).toBe(1);
    expect(projection.nodes.length).toBeLessThan(sampleAdventure.nodes.length);
    expect(projection.edges.length).toBeLessThan(sampleAdventure.edges.length);
    const totalNodes = projection.nodes.reduce(
      (sum, node) => sum + node.count,
      0,
    );
    expect(totalNodes).toBe(sampleAdventure.nodes.length);
    const flattenedIds = projection.nodes.flatMap((node) => node.nodeIds);
    expect(new Set(flattenedIds)).toEqual(
      new Set(sampleAdventure.nodes.map((n) => n.id)),
    );
    const totalEdges = projection.edges.reduce(
      (sum, edge) => sum + edge.count,
      0,
    );
    expect(totalEdges).toBe(sampleAdventure.edges.length);
  });

  it("preserves original geometry when using the highest tier", () => {
    const projection = projectAdventureForTier(sampleAdventure, 4);
    expect(projection.nodes.length).toBe(sampleAdventure.nodes.length);
    projection.nodes.forEach((node, idx) => {
      expect(node.nodeIds).toEqual([sampleAdventure.nodes[idx].id]);
      expect(node.count).toBe(1);
    });
    expect(projection.edges.length).toBe(sampleAdventure.edges.length);
    projection.edges.forEach((edge, idx) => {
      expect(edge.edgeIds).toEqual([sampleAdventure.edges[idx].id]);
      expect(edge.count).toBe(1);
    });
  });

  it("exposes aggregate metadata needed for clustered rendering", () => {
    const projection = projectAdventureForTier(sampleAdventure, 0);
    projection.nodes.forEach((node) => {
      expect(node.id).toMatch(/^cluster:/);
      expect(node.count).toBeGreaterThan(0);
      expect(node.nodeIds.length).toBe(node.count);
    });
    projection.edges.forEach((edge) => {
      expect(edge.id).toContain("->");
      expect(edge.edgeIds.length).toBe(edge.count);
    });
  });
});
