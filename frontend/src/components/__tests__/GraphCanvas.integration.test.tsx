import React, {
  forwardRef,
  useImperativeHandle,
  useState,
  createRef,
} from "react";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import GraphCanvas from "../GraphCanvas";
import type { Adventure } from "../../types";

const baseAdventure: Adventure = {
  name: "Integration",
  nodes: [
    { id: "na", x: 100, y: 120, page: "1" },
    { id: "nb", x: 260, y: 120, page: "2" },
  ],
  edges: [{ id: "e-ab", sourceId: "na", targetId: "nb" }],
  view: { scale: 3, tx: 0, ty: 0, lod: 4 },
};

type HarnessHandle = {
  getAdventure: () => Adventure;
};

const GraphHarness = forwardRef<HarnessHandle>((_, ref) => {
  const [adventure, setAdventure] = useState<Adventure>(baseAdventure);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      getAdventure: () => adventure,
    }),
    [adventure],
  );

  return (
    <GraphCanvas
      adventure={adventure}
      setAdventure={setAdventure}
      selectedNodeIds={selectedNodeIds}
      setSelectedNodeIds={setSelectedNodeIds}
      selectedEdgeId={selectedEdgeId}
      setSelectedEdgeId={setSelectedEdgeId}
    />
  );
});

const rect = {
  width: 1200,
  height: 900,
  left: 0,
  top: 0,
  right: 1200,
  bottom: 900,
} as DOMRect;

let rectSpy: jest.SpyInstance<DOMRect, []>;
const originalSetPointerCapture = Element.prototype.setPointerCapture;
const originalReleasePointerCapture = Element.prototype.releasePointerCapture;

beforeAll(() => {
  rectSpy = jest
    .spyOn(SVGElement.prototype, "getBoundingClientRect")
    .mockReturnValue(rect);
  (Element.prototype as any).setPointerCapture = jest.fn();
  (Element.prototype as any).releasePointerCapture = jest.fn();
  Object.defineProperty(window, "PointerEvent", {
    writable: true,
    value: class PointerEventMock extends MouseEvent {
      pointerId?: number;
      pointerType?: string;
      isPrimary?: boolean;
      constructor(type: string, params: PointerEventInit = {}) {
        super(type, params);
        this.pointerId = params.pointerId ?? 1;
        this.pointerType = params.pointerType ?? "mouse";
        this.isPrimary = params.isPrimary ?? true;
      }
    },
  });
  Object.defineProperty(navigator, "vibrate", {
    writable: true,
    value: jest.fn(),
  });
});

afterEach(() => {
  cleanup();
});

afterAll(() => {
  rectSpy.mockRestore();
  if (originalSetPointerCapture) {
    Element.prototype.setPointerCapture = originalSetPointerCapture;
  }
  if (originalReleasePointerCapture) {
    Element.prototype.releasePointerCapture = originalReleasePointerCapture;
  }
});

describe("GraphCanvas integration", () => {
  it("toggles the search overlay from the toolbar", () => {
    render(<GraphHarness />);

    const searchButton = screen.getByTitle(/search/i);
    fireEvent.click(searchButton);

    const input = screen.getByPlaceholderText(/search pages/i);
    expect(input).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByPlaceholderText(/search pages/i)).not.toBeInTheDocument();
  });

  it("deletes selected nodes via the toolbar", async () => {
    const ref = createRef<HarnessHandle>();
    render(<GraphHarness ref={ref} />);

    const node = screen.getAllByTestId("graph-node")[0];
    fireEvent.click(node);

    const deleteBtn = await screen.findByTitle(/delete selected/i);
    fireEvent.click(deleteBtn);

    await waitFor(() => {
      const adv = ref.current?.getAdventure();
      expect(adv?.nodes).toHaveLength(baseAdventure.nodes.length - 1);
      expect(adv?.nodes.some((n) => n.id === "na")).toBe(false);
      expect(adv?.edges.every((e) => e.sourceId !== "na" && e.targetId !== "na")).toBe(
        true,
      );
    });
  });
});
