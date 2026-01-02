import React, {
  useImperativeHandle,
  useState,
  forwardRef,
  createRef,
} from "react";
import {
  render,
  screen,
  cleanup,
  waitFor,
  fireEvent,
} from "@testing-library/react";
import GraphCanvas from "../GraphCanvas";
import type { Adventure, EdgeT } from "../../types";

(window as any).PointerEvent = class PointerEventMock extends MouseEvent {
  pointerId?: number;
  pointerType?: string;
  isPrimary?: boolean;
  private _clientX: number;
  private _clientY: number;
  constructor(type: string, params: PointerEventInit = {}) {
    super(type, params);
    this.pointerId = params.pointerId ?? 1;
    this.pointerType = params.pointerType ?? "mouse";
    this.isPrimary = params.isPrimary ?? true;
    this._clientX = params.clientX ?? 0;
    this._clientY = params.clientY ?? 0;
  }
  get clientX() {
    return this._clientX;
  }
  get clientY() {
    return this._clientY;
  }
} as any;

type HarnessHandle = {
  getAdventure: () => Adventure;
  getEdge: (id: string) => EdgeT | undefined;
};

const baseAdventure: Adventure = {
  name: "Drag Test",
  nodes: [
    { id: "na", x: 100, y: 100, page: "1" },
    { id: "nb", x: 300, y: 100, page: "2" },
  ],
  edges: [{ id: "e-ab", sourceId: "na", targetId: "nb" }],
  view: { scale: 3, tx: 0, ty: 0, lod: 4 },
};

const scale = baseAdventure.view!.scale;

const GraphHarness = forwardRef<HarnessHandle>((_, ref) => {
  const [adventure, setAdventure] = useState<Adventure>(baseAdventure);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(
    new Set(),
  );
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      getAdventure: () => adventure,
      getEdge: (id: string) =>
        adventure.edges.find((edge) => edge.id === id),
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
      keyboardEnabled={false}
    />
  );
});

describe("GraphCanvas tablet drag interactions", () => {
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
  });

  afterEach(() => {
    cleanup();
  });

  afterAll(() => {
    rectSpy.mockRestore();
    if (originalSetPointerCapture) {
      Element.prototype.setPointerCapture = originalSetPointerCapture;
    } else {
      delete (Element.prototype as any).setPointerCapture;
    }
    if (originalReleasePointerCapture) {
      Element.prototype.releasePointerCapture = originalReleasePointerCapture;
    } else {
      delete (Element.prototype as any).releasePointerCapture;
    }
  });

  it("supports tap-select followed by drag for nodes", async () => {
    const ref = createRef<HarnessHandle>();
    render(<GraphHarness ref={ref} />);

    const node = screen.getAllByTestId("graph-node")[0];
    const start = { x: 100, y: 100 };
    const target = { x: 180, y: 150 };
    const scale = baseAdventure.view!.scale;
    fireEvent.pointerDown(node, {
      pointerId: 1,
      buttons: 1,
      clientX: start.x,
      clientY: start.y,
    });

    const svg = node.closest("svg");
    if (!svg) throw new Error("SVG not found");

    fireEvent.pointerMove(svg, {
      pointerId: 1,
      buttons: 1,
      clientX: target.x,
      clientY: target.y,
    });
    fireEvent.pointerUp(svg, { pointerId: 1 });

    await waitFor(() => {
      const adv = ref.current?.getAdventure();
      const nodeA = adv?.nodes.find((n) => n.id === "na");
      expect(nodeA?.x).toBeCloseTo(
        start.x + (target.x - start.x) / scale,
        1,
      );
      expect(nodeA?.y).toBeCloseTo(
        start.y + (target.y - start.y) / scale,
        1,
      );
    });
  });

  it("allows dragging an entire edge path after selection to create a bend", async () => {
    const ref = createRef<HarnessHandle>();
    render(<GraphHarness ref={ref} />);

    const svg = screen.getAllByTestId("graph-node")[0]?.closest("svg");
    if (!svg) throw new Error("SVG not found");

    const hitPath = svg.querySelector('path[stroke-opacity]');
    if (!hitPath) throw new Error("Edge hit path missing");

    fireEvent.click(hitPath);

    const start = { x: 200, y: 110 };
    const target = { x: 220, y: 180 };
    fireEvent.pointerDown(hitPath, { pointerId: 2, buttons: 1, ...start });
    fireEvent.pointerMove(svg, {
      pointerId: 2,
      buttons: 1,
      clientX: target.x,
      clientY: target.y,
    });
    fireEvent.pointerUp(svg, { pointerId: 2 });

    await waitFor(() => {
      const bend = ref.current?.getEdge("e-ab")?.bend;
      expect(bend).toBeDefined();
      expect(bend?.x).toBeCloseTo(target.x / scale, 1);
      expect(bend?.y).toBeCloseTo(target.y / scale, 1);
    });
  });

  it("keeps the bend handle draggable once the edge is selected", async () => {
    const ref = createRef<HarnessHandle>();
    render(<GraphHarness ref={ref} />);

    const svg = screen.getAllByTestId("graph-node")[0]?.closest("svg");
    if (!svg) throw new Error("SVG not found");
    const hitPath = svg.querySelector('path[stroke-opacity]');
    if (!hitPath) throw new Error("Edge hit path missing");

    fireEvent.click(hitPath);

    const handle = await waitFor(() =>
      svg.querySelector("circle.cursor-grab"),
    );
    if (!handle) throw new Error("Handle missing");

    const start = { x: 200, y: 110 };
    const target = { x: 200, y: 160 };
    fireEvent.pointerDown(handle, {
      pointerId: 3,
      buttons: 1,
      clientX: start.x,
      clientY: start.y,
    });
    fireEvent.pointerMove(svg, {
      pointerId: 3,
      buttons: 1,
      clientX: target.x,
      clientY: target.y,
    });
    fireEvent.pointerUp(svg, { pointerId: 3 });

    await waitFor(() => {
      const bend = ref.current?.getEdge("e-ab")?.bend;
      const expected =
        100 + (target.y - start.y) / scale; // midpoint y plus delta
      expect(bend?.y).toBeCloseTo(expected, 1);
    });
  });
});
