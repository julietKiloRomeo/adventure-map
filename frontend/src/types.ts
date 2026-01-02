export type ControlPoint = { x: number; y: number };

export type NodeT = {
  id: string;
  x: number;
  y: number;
  page: string;
  title?: string;
  death?: boolean;
  notes?: string;
  treasure?: boolean;
};

export type EdgeT = {
  id: string;
  sourceId: string;
  targetId: string;
  label?: string;
  bend?: ControlPoint | null;
};

export type ViewState = {
  scale: number;
  tx: number;
  ty: number;
  lod: number;
};

export type Adventure = {
  id?: string;
  name: string;
  nodes: NodeT[];
  edges: EdgeT[];
  updatedAt?: string;
  view?: ViewState;
};

export type AdventureSummary = {
  id: string;
  name: string;
  updatedAt: string;
};
