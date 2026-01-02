export type Transform = { k: number; tx: number; ty: number };

export function screenToWorld(t: Transform, sx: number, sy: number) {
  return { x: (sx - t.tx) / t.k, y: (sy - t.ty) / t.k };
}

export function worldToScreen(t: Transform, x: number, y: number) {
  return { sx: x * t.k + t.tx, sy: y * t.k + t.ty };
}

export function pathForEdge(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bend?: { x: number; y: number } | null,
) {
  if (!bend) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  return `M ${x1} ${y1} Q ${bend.x} ${bend.y} ${x2} ${y2}`;
}

export function midpoint(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bend?: { x: number; y: number } | null,
) {
  if (!bend) return { x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  // Quadratic Bezier midpoint at t=0.5
  const x = (x1 + 2 * bend.x + x2) / 4;
  const y = (y1 + 2 * bend.y + y2) / 4;
  return { x, y };
}

export function edgeFrame(x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const L = Math.hypot(dx, dy) || 1;
  const ex = { x: dx / L, y: dy / L };
  const ey = { x: -ex.y, y: ex.x };
  return { ex, ey, L };
}

export function bendToRelative(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bx: number,
  by: number,
) {
  const { ex, ey, L } = edgeFrame(x1, y1, x2, y2);
  const dx = bx - x1;
  const dy = by - y1;
  const alpha = dx * ex.x + dy * ex.y;
  const beta = dx * ey.x + dy * ey.y;
  const u = alpha / L; // along-edge fraction
  const v = beta / L; // perpendicular in units of edge length
  return { u, v };
}

export function bendFromRelative(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  u: number,
  v: number,
) {
  const { ex, ey, L } = edgeFrame(x1, y1, x2, y2);
  const bx = x1 + ex.x * (u * L) + ey.x * (v * L);
  const by = y1 + ex.y * (u * L) + ey.y * (v * L);
  return { x: bx, y: by };
}

function normalize(x: number, y: number) {
  const m = Math.hypot(x, y) || 1;
  return { x: x / m, y: y / m };
}

export function trimEdgePoints(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bend: { x: number; y: number } | null | undefined,
  mStart: number,
  mEnd: number,
) {
  // Ensure margins do not exceed the chord length; otherwise start/end can cross and flip orientation.
  // Use straight-line chord length as a conservative clamp for both straight and curved edges.
  const { L } = edgeFrame(x1, y1, x2, y2);
  const EPS = 1e-3;
  if (mStart + mEnd >= L - EPS) {
    const f = Math.max(EPS, L - EPS) / Math.max(EPS, mStart + mEnd);
    mStart *= f;
    mEnd *= f;
  }
  if (!bend) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const cs = Math.cos(ang),
      sn = Math.sin(ang);
    return {
      sx: x1 + mStart * cs,
      sy: y1 + mStart * sn,
      tx: x2 - mEnd * cs,
      ty: y2 - mEnd * sn,
    };
  }
  // Trim along start/end tangents of quadratic curve
  const v0 = normalize(bend.x - x1, bend.y - y1);
  const v1 = normalize(x2 - bend.x, y2 - bend.y);
  return {
    sx: x1 + v0.x * mStart,
    sy: y1 + v0.y * mStart,
    tx: x2 - v1.x * mEnd,
    ty: y2 - v1.y * mEnd,
  };
}

export function pathForEdgeTrimmed(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  bend: { x: number; y: number } | null | undefined,
  mStart: number,
  mEnd: number,
) {
  const { sx, sy, tx, ty } = trimEdgePoints(
    x1,
    y1,
    x2,
    y2,
    bend || undefined,
    mStart,
    mEnd,
  );
  return pathForEdge(sx, sy, tx, ty, bend || undefined);
}
