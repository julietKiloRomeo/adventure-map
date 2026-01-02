import React from "react";
import { render, screen, cleanup } from "@testing-library/react";
import GraphCanvas from "../GraphCanvas";
import type { Adventure } from "../../types";

const scaleByTier = [0.2, 0.5, 1.0, 2.0, 3.5];

const baseAdventure: Adventure = {
  name: "Test",
  nodes: [
    { id: "n1", x: 0, y: 0, page: "1" },
    { id: "n2", x: 200, y: 0, page: "2" },
    { id: "n3", x: 0, y: 200, page: "3" },
    { id: "n4", x: 200, y: 200, page: "4" },
  ],
  edges: [
    { id: "e1", sourceId: "n1", targetId: "n2" },
    { id: "e2", sourceId: "n2", targetId: "n3" },
  ],
  view: { scale: 1, tx: 0, ty: 0, lod: 4 },
};

const noop = () => {};

const rect = {
  width: 1200,
  height: 900,
  left: 0,
  top: 0,
  right: 1200,
  bottom: 900,
} as DOMRect;

let rectSpy: jest.SpyInstance<DOMRect, []>;

beforeAll(() => {
  rectSpy = jest
    .spyOn(SVGElement.prototype, "getBoundingClientRect")
    .mockReturnValue(rect);
});

afterEach(() => {
  cleanup();
});

afterAll(() => {
  rectSpy.mockRestore();
});

function renderCanvas(tier: number) {
  const adv: Adventure = {
    ...baseAdventure,
    view: { scale: scaleByTier[tier], tx: 0, ty: 0, lod: tier },
  };
  return render(
    <GraphCanvas
      adventure={adv}
      setAdventure={noop as any}
      selectedNodeIds={new Set()}
      setSelectedNodeIds={noop as any}
      selectedEdgeId={null}
      setSelectedEdgeId={noop as any}
    />,
  );
}

describe("GraphCanvas LOD rendering", () => {
  it("renders cluster approximations on coarse tiers", () => {
    renderCanvas(1);
    expect(screen.getAllByTestId("lod-cluster-node").length).toBeGreaterThan(0);
  });

  it("renders actual nodes on detail tiers", () => {
    renderCanvas(4);
    expect(screen.getAllByTestId("graph-node").length).toBe(
      baseAdventure.nodes.length,
    );
  });
});
