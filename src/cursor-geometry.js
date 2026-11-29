// Parametric vector cursor geometry engine for Windows 11 ergonomic cursors.
// Pure dependency-free ES module operating in a 32x32 logical viewBox.

export const VIEWBOX_SIZE = 32;
export const DEFAULT_HOTSPOT = { x: 4, y: 4 };

export const THEMES = {
  dark: {
    id: "dark",
    label: "Dark core",
    fill: "#141414",
    stroke: "#FFFFFF",
    detail: "rgba(255,255,255,0.28)",
    accent: "#38BDF8",
    track: "#3A3A3A",
    danger: "#D13438",
    shadowColor: "#000000"
  },
  light: {
    id: "light",
    label: "Light core",
    fill: "#FFFFFF",
    stroke: "#141414",
    detail: "rgba(20,20,20,0.26)",
    accent: "#0078D4",
    track: "#D8D8D8",
    danger: "#D13438",
    shadowColor: "#000000"
  }
};

export const PRESETS = {
  "hidpi-optimum": {
    id: "hidpi-optimum",
    label: "HiDPI optimum",
    mode: "symmetric",
    axisAngle: 24,
    apexAngle: 38,
    flankLength: 17.8,
    notchInset: 1.8,
    stemLength: 6.6,
    stemWidthTop: 3.1,
    stemWidthBottom: 3.6,
    rearRadius: 1.15,
    outlineWidth: 1.35,
    shadowOpacity: 0.22,
    strokeJoin: "round",
    mirror: false
  },
  "hybrid-100": {
    id: "hybrid-100",
    label: "100% DPI hybrid",
    mode: "hybrid-vertical",
    axisAngle: 19,
    apexAngle: 38,
    flankLength: 17.8,
    notchInset: 1.8,
    stemLength: 6.6,
    stemWidthTop: 3.1,
    stemWidthBottom: 3.6,
    rearRadius: 1.15,
    outlineWidth: 1.0,
    shadowOpacity: 0.22,
    strokeJoin: "round",
    mirror: false
  },
  "legacy-classic": {
    id: "legacy-classic",
    label: "Windows legacy reference",
    mode: "legacy",
    axisAngle: 22.5,
    apexAngle: 45,
    flankLength: 17.0,
    notchInset: 0,
    stemLength: 6.5,
    stemWidthTop: 3.0,
    stemWidthBottom: 3.0,
    rearRadius: 0,
    outlineWidth: 1.1,
    shadowOpacity: 0.2,
    strokeJoin: "miter",
    mirror: false
  }
};

// Ordered in exact Windows 11 [Scheme.Reg] INF sequence.
export const CURSOR_ROLES = [
  { id: "arrow", regKey: "Arrow", file: "normal.cur", animated: false, label: "Normal select", hotspot: { x: 4, y: 4 } },
  { id: "help", regKey: "Help", file: "help.cur", animated: false, label: "Help select", hotspot: { x: 4, y: 4 } },
  { id: "app-starting", regKey: "AppStarting", file: "working.ani", animated: true, frames: 30, jiffies: 2, label: "Working in background", hotspot: { x: 4, y: 4 } },
  { id: "wait", regKey: "Wait", file: "busy.ani", animated: true, frames: 30, jiffies: 2, label: "Busy", hotspot: { x: 16, y: 16 } },
  { id: "crosshair", regKey: "Crosshair", file: "precision.cur", animated: false, label: "Precision select", hotspot: { x: 16, y: 16 } },
  { id: "ibeam", regKey: "IBeam", file: "text.cur", animated: false, label: "Text select", hotspot: { x: 16, y: 16 } },
  { id: "nwpen", regKey: "NWPen", file: "handwriting.cur", animated: false, label: "Handwriting", hotspot: { x: 4, y: 4 } },
  { id: "no", regKey: "No", file: "unavailable.cur", animated: false, label: "Unavailable", hotspot: { x: 16, y: 16 } },
  { id: "size-ns", regKey: "SizeNS", file: "size_ns.cur", animated: false, label: "Vertical resize", hotspot: { x: 16, y: 16 } },
  { id: "size-we", regKey: "SizeWE", file: "size_we.cur", animated: false, label: "Horizontal resize", hotspot: { x: 16, y: 16 } },
  { id: "size-nwse", regKey: "SizeNWSE", file: "size_nwse.cur", animated: false, label: "Diagonal resize 1", hotspot: { x: 16, y: 16 } },
  { id: "size-nesw", regKey: "SizeNESW", file: "size_nesw.cur", animated: false, label: "Diagonal resize 2", hotspot: { x: 16, y: 16 } },
  { id: "size-all", regKey: "SizeAll", file: "move.cur", animated: false, label: "Move", hotspot: { x: 16, y: 16 } },
  { id: "up-arrow", regKey: "UpArrow", file: "alternate.cur", animated: false, label: "Alternate select", hotspot: { x: 16, y: 4 } },
  { id: "hand-ergonomic", regKey: "Hand", file: "link.cur", animated: false, label: "Link select", hotspot: { x: 4, y: 4 } },
  { id: "pin", regKey: "Pin", file: "location.cur", animated: false, label: "Location select", hotspot: { x: 4, y: 4 } },
  { id: "person", regKey: "Person", file: "person.cur", animated: false, label: "Person select", hotspot: { x: 4, y: 4 } }
];

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

// Direction unit vector measured clockwise from +Y (straight down).
export function unitDown(deg) {
  const r = degToRad(deg);
  return { x: Math.sin(r), y: Math.cos(r) };
}

// Right-hand perpendicular normal vector for clockwise-from-+Y angles.
export function normalRight(deg) {
  const r = degToRad(deg);
  return { x: Math.cos(r), y: -Math.sin(r) };
}

function addVec(a, b) {
  return { x: a.x + b.x, y: a.y + b.y };
}

function scaleVec(v, s) {
  return { x: v.x * s, y: v.y * s };
}

function subVec(a, b) {
  return { x: a.x - b.x, y: a.y - b.y };
}

function vecLength(v) {
  return Math.hypot(v.x, v.y);
}

function fmt(n) {
  return Number(n.toFixed(3)).toString();
}

export function normalizeParams(rawParams = {}) {
  const base = PRESETS[rawParams.id] || PRESETS["hidpi-optimum"];
  const p = { ...base, ...rawParams };

  if (p.mode === "hybrid-vertical") {
    p.axisAngle = p.apexAngle / 2;
  }
  return p;
}

function maybeMirrorPoint(pt, mirror) {
  if (!mirror) return pt;
  return { x: VIEWBOX_SIZE - pt.x, y: pt.y };
}

export function resolveArrowAngles(params) {
  const p = normalizeParams(params);
  if (p.mode === "hybrid-vertical") {
    return {
      leftAngle: 0,
      rightAngle: p.apexAngle,
      axisAngle: p.apexAngle / 2,
      apexAngle: p.apexAngle
    };
  }
  if (p.mode === "legacy") {
    return {
      leftAngle: 0,
      rightAngle: 45,
      axisAngle: 26.565,
      apexAngle: 45
    };
  }
  return {
    leftAngle: p.axisAngle - p.apexAngle / 2,
    rightAngle: p.axisAngle + p.apexAngle / 2,
    axisAngle: p.axisAngle,
    apexAngle: p.apexAngle
  };
}

export function buildArrowPoints(rawParams) {
  const p = normalizeParams(rawParams);
  const hx = DEFAULT_HOTSPOT.x;
  const hy = DEFAULT_HOTSPOT.y;

  let localPoints;
  const angles = resolveArrowAngles(p);

  if (p.mode === "legacy") {
    localPoints = [
      { x: 0, y: 0 },
      { x: 0, y: 17.0 },
      { x: 4.6, y: 13.4 },
      { x: 7.3, y: 19.3 },
      { x: 10.0, y: 18.0 },
      { x: 7.1, y: 12.0 },
      { x: 12.0, y: 12.0 }
    ];
  } else {
    const uLeft = unitDown(angles.leftAngle);
    const uRight = unitDown(angles.rightAngle);
    const uAxis = unitDown(angles.axisAngle);
    const nAxis = normalRight(angles.axisAngle);

    const tip = { x: 0, y: 0 };
    const leftWing = scaleVec(uLeft, p.flankLength);
    const rightWing = scaleVec(uRight, p.flankLength);

    const chordDist = p.flankLength * Math.cos(degToRad(angles.apexAngle / 2));
    const notchDist = chordDist - p.notchInset;
    const tailDist = notchDist + p.stemLength;

    const notchCenter = scaleVec(uAxis, notchDist);
    const tailCenter = scaleVec(uAxis, tailDist);

    const leftNotch = subVec(notchCenter, scaleVec(nAxis, p.stemWidthTop / 2));
    const rightNotch = addVec(notchCenter, scaleVec(nAxis, p.stemWidthTop / 2));
    const leftTail = subVec(tailCenter, scaleVec(nAxis, p.stemWidthBottom / 2));
    const rightTail = addVec(tailCenter, scaleVec(nAxis, p.stemWidthBottom / 2));

    localPoints = [tip, leftWing, leftNotch, leftTail, rightTail, rightNotch, rightWing];
  }

  const translated = localPoints.map((pt) =>
    maybeMirrorPoint({ x: pt.x + hx, y: pt.y + hy }, Boolean(p.mirror))
  );

  const hotspot = maybeMirrorPoint({ x: hx, y: hy }, Boolean(p.mirror));
  return { points: translated, hotspot, angles, params: p };
}

export function buildRoundedPolygonPath(points, radii = []) {
  const n = points.length;
  if (n < 3) return "";

  const cmds = [];
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const vPrev = subVec(prev, curr);
    const vNext = subVec(next, curr);
    const lenPrev = vecLength(vPrev);
    const lenNext = vecLength(vNext);
    const rRequested = radii[i] === undefined ? 0 : Math.max(0, radii[i]);
    const maxR = 0.45 * Math.min(lenPrev, lenNext);
    const r = Math.min(rRequested, maxR);

    if (r <= 1e-4 || lenPrev <= 1e-6 || lenNext <= 1e-6) {
      cmds.push(`${i === 0 ? "M" : "L"} ${fmt(curr.x)} ${fmt(curr.y)}`);
    } else {
      const pIn = addVec(curr, scaleVec(vPrev, r / lenPrev));
      const pOut = addVec(curr, scaleVec(vNext, r / lenNext));
      cmds.push(`${i === 0 ? "M" : "L"} ${fmt(pIn.x)} ${fmt(pIn.y)}`);
      cmds.push(`Q ${fmt(curr.x)} ${fmt(curr.y)} ${fmt(pOut.x)} ${fmt(pOut.y)}`);
    }
  }
  cmds.push("Z");
  return cmds.join(" ");
}

export function computePolygonCentroid(points) {
  const n = points.length;
  if (n === 0) return { x: 0, y: 0 };

  let twiceArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < n; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    const cross = p0.x * p1.y - p1.x * p0.y;
    twiceArea += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }

  if (Math.abs(twiceArea) < 1e-9) {
    const sum = points.reduce((acc, pt) => ({ x: acc.x + pt.x, y: acc.y + pt.y }), { x: 0, y: 0 });
    return { x: sum.x / n, y: sum.y / n };
  }

  return {
    x: cx / (3 * twiceArea),
    y: cy / (3 * twiceArea)
  };
}

function cubicPoint(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: mt2 * mt * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t2 * t * p3.x,
    y: mt2 * mt * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t2 * t * p3.y
  };
}

function quadPoint(p0, p1, p2, t) {
  const mt = 1 - t;
  return {
    x: mt * mt * p0.x + 2 * mt * t * p1.x + t * t * p2.x,
    y: mt * mt * p0.y + 2 * mt * t * p1.y + t * t * p2.y
  };
}

function sampleSegments(segments, steps = 10) {
  const pts = [];
  for (const seg of segments) {
    if (seg.type === "M" || seg.type === "L") {
      pts.push(seg.p);
    } else if (seg.type === "C") {
      const prev = pts[pts.length - 1];
      for (let s = 1; s <= steps; s++) {
        pts.push(cubicPoint(prev, seg.c1, seg.c2, seg.p, s / steps));
      }
    } else if (seg.type === "Q") {
      const prev = pts[pts.length - 1];
      for (let s = 1; s <= steps; s++) {
        pts.push(quadPoint(prev, seg.c, seg.p, s / steps));
      }
    }
  }
  return pts;
}

function segmentsToPath(segments) {
  const parts = [];
  for (const seg of segments) {
    if (seg.type === "M") {
      parts.push(`M ${fmt(seg.p.x)} ${fmt(seg.p.y)}`);
    } else if (seg.type === "L") {
      parts.push(`L ${fmt(seg.p.x)} ${fmt(seg.p.y)}`);
    } else if (seg.type === "C") {
      parts.push(
        `C ${fmt(seg.c1.x)} ${fmt(seg.c1.y)} ${fmt(seg.c2.x)} ${fmt(seg.c2.y)} ${fmt(seg.p.x)} ${fmt(seg.p.y)}`
      );
    } else if (seg.type === "Q") {
      parts.push(`Q ${fmt(seg.c.x)} ${fmt(seg.c.y)} ${fmt(seg.p.x)} ${fmt(seg.p.y)}`);
    } else if (seg.type === "Z") {
      parts.push("Z");
    }
  }
  return parts.join(" ");
}

function transformLocalSegments(localSegments, origin, angleDeg, mirror, scale = 1) {
  const u = unitDown(angleDeg);
  const n = normalRight(angleDeg);

  const mapPt = (lx, ly) => {
    const sx = lx * scale;
    const sy = ly * scale;
    const wx = origin.x + sy * u.x + sx * n.x;
    const wy = origin.y + sy * u.y + sx * n.y;
    return maybeMirrorPoint({ x: wx, y: wy }, mirror);
  };

  return localSegments.map((seg) => {
    if (seg.type === "M" || seg.type === "L") {
      return { type: seg.type, p: mapPt(seg.x, seg.y) };
    }
    if (seg.type === "C") {
      return {
        type: "C",
        c1: mapPt(seg.x1, seg.y1),
        c2: mapPt(seg.x2, seg.y2),
        p: mapPt(seg.x, seg.y)
      };
    }
    if (seg.type === "Q") {
      return {
        type: "Q",
        c: mapPt(seg.cx, seg.cy),
        p: mapPt(seg.x, seg.y)
      };
    }
    return { type: "Z" };
  });
}

export function buildHandSpec(kind, rawParams = {}, scale = 1) {
  const p = normalizeParams(rawParams);
  const mirror = Boolean(p.mirror);

  const localOutline = [
    { type: "M", x: 0, y: 0 },
    { type: "C", x1: 0.85, y1: 0.0, x2: 1.8, y2: 0.55, x: 2.15, y: 1.55 },
    { type: "L", x: 2.35, y: 8.1 },
    { type: "C", x1: 2.7, y1: 7.35, x2: 4.25, y2: 7.35, x: 4.55, y: 8.65 },
    { type: "L", x: 4.55, y: 9.55 },
    { type: "C", x1: 4.9, y1: 8.45, x2: 6.4, y2: 8.6, x: 6.6, y: 9.85 },
    { type: "L", x: 6.6, y: 10.65 },
    { type: "C", x1: 6.9, y1: 9.8, x2: 8.0, y2: 10.1, x: 8.0, y: 11.45 },
    { type: "L", x: 7.8, y: 14.25 },
    { type: "C", x1: 7.65, y1: 17.2, x2: 5.8, y2: 19.6, x: 3.0, y: 19.8 },
    { type: "C", x1: 0.9, y1: 19.9, x2: -0.65, y2: 18.9, x: -1.35, y: 17.05 },
    { type: "C", x1: -2.4, y1: 14.8, x2: -2.6, y2: 12.6, x: -2.05, y: 11.45 },
    { type: "C", x1: -1.55, y1: 10.55, x2: -0.65, y2: 10.6, x: -0.2, y: 11.35 },
    { type: "L", x: -0.1, y: 12.25 },
    { type: "L", x: -0.1, y: 1.65 },
    { type: "C", x1: -0.15, y1: 0.9, x2: -0.12, y2: 0.35, x: 0, y: 0 },
    { type: "Z" }
  ];

  const crease1Local = [
    { type: "M", x: 2.35, y: 8.1 },
    { type: "L", x: 2.35, y: 11.1 }
  ];
  const crease2Local = [
    { type: "M", x: 4.55, y: 9.4 },
    { type: "L", x: 4.55, y: 11.6 }
  ];

  const isErgonomic = kind === "ergonomic" || kind === "hand-ergonomic";
  const angleDeg = isErgonomic ? 20 : 0;
  const origin = isErgonomic ? { x: 4, y: 4 } : { x: 11.5, y: 4 };

  const worldSegments = transformLocalSegments(localOutline, origin, angleDeg, mirror, scale);
  const crease1 = transformLocalSegments(crease1Local, origin, angleDeg, mirror, scale);
  const crease2 = transformLocalSegments(crease2Local, origin, angleDeg, mirror, scale);

  const sampled = sampleSegments(worldSegments, 12);
  const centroid = computePolygonCentroid(sampled);
  const hotspot = maybeMirrorPoint(origin, mirror);

  return {
    path: segmentsToPath(worldSegments),
    detailPaths: [segmentsToPath(crease1), segmentsToPath(crease2)],
    sampledPoints: sampled,
    hotspot,
    centroid,
    angleDeg,
    params: p
  };
}

export function computeBounds(points) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const pt of points) {
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  return { minX, minY, maxX, maxY };
}

function buildDoubleArrowPath(angleDeg, halfSpan, rearRadius) {
  const cx = 16;
  const cy = 16;
  const rad = degToRad(angleDeg);
  // Axis along up/down rotated clockwise by angleDeg.
  const u = { x: Math.sin(rad), y: -Math.cos(rad) };
  const n = { x: Math.cos(rad), y: Math.sin(rad) };
  const headLen = 4.6;
  const headHalfW = 3.9;
  const shaftHalfW = 1.05;
  const barbD = halfSpan - headLen;

  const pt = (along, perp) => ({
    x: cx + along * u.x + perp * n.x,
    y: cy + along * u.y + perp * n.y
  });

  // Vertices ordered around perimeter; index 0 and index 7 are the two sharp arrow tips.
  const pts = [
    pt(halfSpan, 0),
    pt(barbD, headHalfW),
    pt(barbD, shaftHalfW),
    pt(-barbD, shaftHalfW),
    pt(-barbD, headHalfW),
    pt(-halfSpan, 0),
    pt(-barbD, -headHalfW),
    pt(-barbD, -shaftHalfW),
    pt(barbD, -shaftHalfW),
    pt(barbD, -headHalfW)
  ];

  const r = Math.min(0.65, rearRadius * 0.6);
  const radii = [0, r, r * 0.7, r * 0.7, r, 0, r, r * 0.7, r * 0.7, r];
  return {
    path: buildRoundedPolygonPath(pts, radii),
    points: pts
  };
}

function buildFourWayArrowPath(rearRadius) {
  const cx = 16;
  const cy = 16;
  const tipDist = 11.5;
  const headLen = 4.3;
  const headHalfW = 3.5;
  const shaftHalfW = 1.05;
  const barb = tipDist - headLen;

  const qPts = [];
  const qRadii = [];
  const r = Math.min(0.55, rearRadius * 0.5);
  const armTemplate = [
    { x: 0, y: -tipDist, r: 0 },
    { x: headHalfW, y: -barb, r: r },
    { x: shaftHalfW, y: -barb, r: r * 0.65 },
    { x: shaftHalfW, y: -shaftHalfW, r: r * 0.65 },
    { x: barb, y: -shaftHalfW, r: r * 0.65 },
    { x: barb, y: -headHalfW, r: r }
  ];
  for (let rot = 0; rot < 4; rot++) {
    const a = (rot * Math.PI) / 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    for (const t of armTemplate) {
      qPts.push({ x: cx + t.x * ca - t.y * sa, y: cy + t.x * sa + t.y * ca });
      qRadii.push(t.r);
    }
  }
  return {
    path: buildRoundedPolygonPath(qPts, qRadii),
    points: qPts
  };
}

function buildIbeamSpec() {
  const cx = 16;
  const topY = 6.5;
  const botY = 25.5;
  const serifHalf = 3.4;
  const serifThick = 1.45;
  const stemHalf = 0.85;
  const flareY = 2.0;

  const segs = [
    { type: "M", p: { x: cx - serifHalf, y: topY } },
    { type: "L", p: { x: cx + serifHalf, y: topY } },
    { type: "L", p: { x: cx + serifHalf, y: topY + serifThick } },
    {
      type: "C",
      c1: { x: cx + stemHalf + 1.1, y: topY + serifThick },
      c2: { x: cx + stemHalf, y: topY + serifThick + 0.6 },
      p: { x: cx + stemHalf, y: topY + serifThick + flareY }
    },
    { type: "L", p: { x: cx + stemHalf, y: botY - serifThick - flareY } },
    {
      type: "C",
      c1: { x: cx + stemHalf, y: botY - serifThick - 0.6 },
      c2: { x: cx + stemHalf + 1.1, y: botY - serifThick },
      p: { x: cx + serifHalf, y: botY - serifThick }
    },
    { type: "L", p: { x: cx + serifHalf, y: botY } },
    { type: "L", p: { x: cx - serifHalf, y: botY } },
    { type: "L", p: { x: cx - serifHalf, y: botY - serifThick } },
    {
      type: "C",
      c1: { x: cx - stemHalf - 1.1, y: botY - serifThick },
      c2: { x: cx - stemHalf, y: botY - serifThick - 0.6 },
      p: { x: cx - stemHalf, y: botY - serifThick - flareY }
    },
    { type: "L", p: { x: cx - stemHalf, y: topY + serifThick + flareY } },
    {
      type: "C",
      c1: { x: cx - stemHalf, y: topY + serifThick + 0.6 },
      c2: { x: cx - stemHalf - 1.1, y: topY + serifThick },
      p: { x: cx - serifHalf, y: topY + serifThick }
    },
    { type: "Z" }
  ];

  const sampled = sampleSegments(segs, 8);
  return {
    path: segmentsToPath(segs),
    points: sampled,
    hotspot: { x: cx, y: 16 },
    centroid: { x: cx, y: 16 }
  };
}

function buildCrosshairSpec() {
  const cx = 16;
  const cy = 16;
  const rInner = 2.6;
  const rOuter = 11.8;
  const halfW = 0.8;

  const rects = [
    { x1: cx - halfW, y1: cy - rOuter, x2: cx + halfW, y2: cy - rInner },
    { x1: cx - halfW, y1: cy + rInner, x2: cx + halfW, y2: cy + rOuter },
    { x1: cx - rOuter, y1: cy - halfW, x2: cx - rInner, y2: cy + halfW },
    { x1: cx + rInner, y1: cy - halfW, x2: cx + rOuter, y2: cy + halfW }
  ];

  const paths = rects.map((rc) => {
    const r = 0.55;
    return (
      `M ${fmt(rc.x1 + r)} ${fmt(rc.y1)} ` +
      `L ${fmt(rc.x2 - r)} ${fmt(rc.y1)} Q ${fmt(rc.x2)} ${fmt(rc.y1)} ${fmt(rc.x2)} ${fmt(rc.y1 + r)} ` +
      `L ${fmt(rc.x2)} ${fmt(rc.y2 - r)} Q ${fmt(rc.x2)} ${fmt(rc.y2)} ${fmt(rc.x2 - r)} ${fmt(rc.y2)} ` +
      `L ${fmt(rc.x1 + r)} ${fmt(rc.y2)} Q ${fmt(rc.x1)} ${fmt(rc.y2)} ${fmt(rc.x1)} ${fmt(rc.y2 - r)} ` +
      `L ${fmt(rc.x1)} ${fmt(rc.y1 + r)} Q ${fmt(rc.x1)} ${fmt(rc.y1)} ${fmt(rc.x1 + r)} ${fmt(rc.y1)} Z`
    );
  });

  const pts = [
    { x: cx - rOuter, y: cy - rOuter },
    { x: cx + rOuter, y: cy + rOuter }
  ];
  return {
    path: paths.join(" "),
    points: pts,
    hotspot: { x: cx, y: cy },
    centroid: { x: cx, y: cy }
  };
}

function buildUpArrowSpec(p) {
  const tipX = 16;
  const tipY = 4;
  const pts = [
    { x: tipX, y: tipY },
    { x: tipX + 4.5, y: tipY + 7.2 },
    { x: tipX + 1.2, y: tipY + 6.2 },
    { x: tipX + 1.2, y: tipY + 22.8 },
    { x: tipX - 1.2, y: tipY + 22.8 },
    { x: tipX - 1.2, y: tipY + 6.2 },
    { x: tipX - 4.5, y: tipY + 7.2 }
  ];
  const r = p.rearRadius;
  const radii = [0, r, r * 0.75, r, r, r * 0.75, r];
  return {
    path: buildRoundedPolygonPath(pts, radii),
    points: pts,
    hotspot: { x: tipX, y: tipY },
    centroid: computePolygonCentroid(pts)
  };
}

function buildNwPenSpec(p) {
  const mirror = Boolean(p.mirror);
  const origin = { x: 4, y: 4 };
  const angleDeg = 42;
  const u = unitDown(angleDeg);
  const n = normalRight(angleDeg);

  const mapPt = (lx, ly) =>
    maybeMirrorPoint(
      { x: origin.x + ly * u.x + lx * n.x, y: origin.y + ly * u.y + lx * n.y },
      mirror
    );

  const pts = [
    mapPt(0, 0),
    mapPt(-1.85, 5.5),
    mapPt(-1.85, 20.8),
    mapPt(0, 22.4),
    mapPt(1.85, 20.8),
    mapPt(1.85, 5.5)
  ];
  const radii = [0, 0.55, 1.35, 1.35, 1.35, 0.55];
  const collar1 = [mapPt(-1.6, 5.5), mapPt(1.6, 5.5)];
  const collar2 = [mapPt(-1.6, 17.6), mapPt(1.6, 17.6)];

  return {
    path: buildRoundedPolygonPath(pts, radii),
    detailPaths: [
      `M ${fmt(collar1[0].x)} ${fmt(collar1[0].y)} L ${fmt(collar1[1].x)} ${fmt(collar1[1].y)}`,
      `M ${fmt(collar2[0].x)} ${fmt(collar2[0].y)} L ${fmt(collar2[1].x)} ${fmt(collar2[1].y)}`
    ],
    points: pts,
    hotspot: maybeMirrorPoint(origin, mirror),
    centroid: computePolygonCentroid(pts),
    angleDeg
  };
}

function buildNoSpec() {
  const cx = 16;
  const cy = 16;
  const R = 8.8;
  const r = 6.4;
  const w = 1.2;
  const s = Math.sqrt(r * r - w * w);

  const invSqrt2 = Math.SQRT1_2;
  // Slash from top-left to bottom-right: u = (invSqrt2, invSqrt2), n = (invSqrt2, -invSqrt2).
  const pt = (along, perp) => ({
    x: cx + along * invSqrt2 + perp * invSqrt2,
    y: cy + along * invSqrt2 - perp * invSqrt2
  });

  const outerCircle =
    `M ${fmt(cx)} ${fmt(cy - R)} ` +
    `A ${fmt(R)} ${fmt(R)} 0 1 1 ${fmt(cx)} ${fmt(cy + R)} ` +
    `A ${fmt(R)} ${fmt(R)} 0 1 1 ${fmt(cx)} ${fmt(cy - R)} Z`;

  const p1 = pt(-s, w);
  const p2 = pt(s, w);
  const cutoutTopRight =
    `M ${fmt(p1.x)} ${fmt(p1.y)} L ${fmt(p2.x)} ${fmt(p2.y)} ` +
    `A ${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(p1.x)} ${fmt(p1.y)} Z`;

  const q1 = pt(s, -w);
  const q2 = pt(-s, -w);
  const cutoutBotLeft =
    `M ${fmt(q1.x)} ${fmt(q1.y)} L ${fmt(q2.x)} ${fmt(q2.y)} ` +
    `A ${fmt(r)} ${fmt(r)} 0 0 0 ${fmt(q1.x)} ${fmt(q1.y)} Z`;

  return {
    path: `${outerCircle} ${cutoutTopRight} ${cutoutBotLeft}`,
    points: [
      { x: cx - R, y: cy - R },
      { x: cx + R, y: cy + R }
    ],
    hotspot: { x: cx, y: cy },
    centroid: { x: cx, y: cy }
  };
}

function buildSpinnerArcPath(cx, cy, radius, frameIndex, frameCount) {
  const count = Math.max(1, frameCount || 30);
  const idx = ((frameIndex % count) + count) % count;
  const phase = idx / count;
  const twoPi = Math.PI * 2;
  const startDeg = phase * 360 - 90 + 35 * Math.sin(twoPi * phase);
  const sweepDeg = 135 + 75 * (0.5 - 0.5 * Math.cos(twoPi * phase));
  const endDeg = startDeg + sweepDeg;

  const sRad = degToRad(startDeg);
  const eRad = degToRad(endDeg);
  const sx = cx + radius * Math.cos(sRad);
  const sy = cy + radius * Math.sin(sRad);
  const ex = cx + radius * Math.cos(eRad);
  const ey = cy + radius * Math.sin(eRad);
  const largeArc = sweepDeg > 180 ? 1 : 0;

  return `M ${fmt(sx)} ${fmt(sy)} A ${fmt(radius)} ${fmt(radius)} 0 ${largeArc} 1 ${fmt(ex)} ${fmt(ey)}`;
}

function buildBadgeHelpMarkup(p, theme) {
  const bx = p.mirror ? 9.5 : 22.5;
  const by = 18.0;
  const hook =
    `M ${fmt(bx - 2.6)} ${fmt(by + 0.4)} ` +
    `C ${fmt(bx - 2.6)} ${fmt(by - 2.0)} ${fmt(bx - 1.1)} ${fmt(by - 3.1)} ${fmt(bx + 0.3)} ${fmt(by - 3.1)} ` +
    `C ${fmt(bx + 2.0)} ${fmt(by - 3.1)} ${fmt(bx + 3.1)} ${fmt(by - 2.0)} ${fmt(bx + 3.1)} ${fmt(by - 0.4)} ` +
    `C ${fmt(bx + 3.1)} ${fmt(by + 1.2)} ${fmt(bx + 1.5)} ${fmt(by + 1.9)} ${fmt(bx + 0.4)} ${fmt(by + 2.9)} ` +
    `C ${fmt(bx)} ${fmt(by + 3.3)} ${fmt(bx)} ${fmt(by + 3.9)} ${fmt(bx)} ${fmt(by + 4.5)}`;
  const dotY = by + 7.4;
  const strokeW = p.outlineWidth * 1.9;
  const bodyW = 2.1;

  return {
    markup:
      `<path d="${hook}" fill="none" stroke="${theme.stroke}" stroke-width="${fmt(bodyW + strokeW)}" stroke-linecap="round"/>` +
      `<circle cx="${fmt(bx)}" cy="${fmt(dotY)}" r="${fmt(1.15 + p.outlineWidth * 0.95)}" fill="${theme.stroke}"/>` +
      `<path d="${hook}" fill="none" stroke="${theme.fill}" stroke-width="${fmt(bodyW)}" stroke-linecap="round"/>` +
      `<circle cx="${fmt(bx)}" cy="${fmt(dotY)}" r="1.15" fill="${theme.fill}"/>`,
    points: [
      { x: bx - 2.6, y: by - 3.1 },
      { x: bx + 3.1, y: dotY + 1.15 }
    ]
  };
}

function buildBadgePinMarkup(p, theme) {
  const cx = p.mirror ? 9.0 : 23.0;
  const cy = 19.6;
  const R = 3.5;
  const tipY = 26.8;
  const rHole = 1.35;

  const pinOuter =
    `M ${fmt(cx)} ${fmt(tipY)} ` +
    `C ${fmt(cx - 2.2)} ${fmt(cy + 3.4)} ${fmt(cx - R)} ${fmt(cy + 1.6)} ${fmt(cx - R)} ${fmt(cy)} ` +
    `A ${fmt(R)} ${fmt(R)} 0 1 1 ${fmt(cx + R)} ${fmt(cy)} ` +
    `C ${fmt(cx + R)} ${fmt(cy + 1.6)} ${fmt(cx + 2.2)} ${fmt(cy + 3.4)} ${fmt(cx)} ${fmt(tipY)} Z`;
  const hole =
    `M ${fmt(cx)} ${fmt(cy - rHole)} ` +
    `A ${fmt(rHole)} ${fmt(rHole)} 0 1 0 ${fmt(cx)} ${fmt(cy + rHole)} ` +
    `A ${fmt(rHole)} ${fmt(rHole)} 0 1 0 ${fmt(cx)} ${fmt(cy - rHole)} Z`;

  return {
    markup:
      `<path d="${pinOuter} ${hole}" fill="${theme.fill}" fill-rule="evenodd" stroke="${theme.stroke}" stroke-width="${fmt(p.outlineWidth * 1.7)}" stroke-linejoin="round" paint-order="stroke fill"/>`,
    points: [
      { x: cx - R, y: cy - R },
      { x: cx + R, y: tipY }
    ]
  };
}

function buildBadgePersonMarkup(p, theme) {
  const cx = p.mirror ? 9.0 : 23.0;
  const headY = 18.4;
  const headR = 2.05;
  const shoulderTop = 21.5;
  const shoulderBot = 26.2;
  const shoulderHalf = 3.7;
  const strokeW = p.outlineWidth * 1.7;

  const headPath =
    `M ${fmt(cx)} ${fmt(headY - headR)} ` +
    `A ${fmt(headR)} ${fmt(headR)} 0 1 1 ${fmt(cx)} ${fmt(headY + headR)} ` +
    `A ${fmt(headR)} ${fmt(headR)} 0 1 1 ${fmt(cx)} ${fmt(headY - headR)} Z`;
  const torsoPath =
    `M ${fmt(cx - shoulderHalf)} ${fmt(shoulderBot - 0.8)} ` +
    `C ${fmt(cx - shoulderHalf)} ${fmt(shoulderTop + 0.5)} ${fmt(cx - 2.1)} ${fmt(shoulderTop)} ${fmt(cx)} ${fmt(shoulderTop)} ` +
    `C ${fmt(cx + 2.1)} ${fmt(shoulderTop)} ${fmt(cx + shoulderHalf)} ${fmt(shoulderTop + 0.5)} ${fmt(cx + shoulderHalf)} ${fmt(shoulderBot - 0.8)} ` +
    `Q ${fmt(cx + shoulderHalf)} ${fmt(shoulderBot)} ${fmt(cx + shoulderHalf - 0.9)} ${fmt(shoulderBot)} ` +
    `L ${fmt(cx - shoulderHalf + 0.9)} ${fmt(shoulderBot)} ` +
    `Q ${fmt(cx - shoulderHalf)} ${fmt(shoulderBot)} ${fmt(cx - shoulderHalf)} ${fmt(shoulderBot - 0.8)} Z`;

  return {
    markup:
      `<path d="${torsoPath}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(strokeW)}" stroke-linejoin="round" paint-order="stroke fill"/>` +
      `<path d="${headPath}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(strokeW)}" paint-order="stroke fill"/>`,
    points: [
      { x: cx - shoulderHalf, y: headY - headR },
      { x: cx + shoulderHalf, y: shoulderBot }
    ]
  };
}

export function buildCursorSvg(kind = "arrow", rawParams = {}, themeId = "dark", options = {}) {
  const p = normalizeParams(rawParams);
  const theme = THEMES[themeId] || THEMES.dark;
  const size = options.size ?? 32;
  const showGuides = Boolean(options.showGuides);
  const showShadow = options.showShadow !== false;
  const frameIndex = options.frameIndex ?? 0;
  const frameCount = options.frameCount ?? 30;

  const uidPart = options.uid ? `-${options.uid}` : "";
  const filterId = `cur-shadow-${p.id || "custom"}-${kind}-${theme.id}-${Math.round((p.shadowOpacity || 0) * 100)}${uidPart}`;

  let contentMarkup = "";
  let hotspot = { x: DEFAULT_HOTSPOT.x, y: DEFAULT_HOTSPOT.y };
  let centroid = { x: 16, y: 16 };
  let pointsForBounds = [];
  let metrics = {
    leftAngle: 0,
    rightAngle: 0,
    axisAngle: 0,
    apexAngle: 0,
    symmetryDelta: 0,
    centroidAxisOffset: 0
  };

  const strokeWidth = p.outlineWidth * 2;
  const strokeJoin = p.strokeJoin === "miter" ? "miter" : "round";

  const makeArrowLayer = () => {
    const arrow = buildArrowPoints(p);
    const radii = [
      0,
      p.rearRadius,
      p.rearRadius * 0.75,
      p.rearRadius,
      p.rearRadius,
      p.rearRadius * 0.75,
      p.rearRadius
    ];
    const mainPath = buildRoundedPolygonPath(arrow.points, radii);
    const c = computePolygonCentroid(arrow.points);
    const uAxis = unitDown(arrow.angles.axisAngle);
    const nAxis = normalRight(arrow.angles.axisAngle);
    const lWingRel = subVec(arrow.points[1], arrow.hotspot);
    const rWingRel = subVec(arrow.points[6], arrow.hotspot);
    const dLeft = Math.abs(lWingRel.x * nAxis.x + lWingRel.y * nAxis.y);
    const dRight = Math.abs(rWingRel.x * nAxis.x + rWingRel.y * nAxis.y);
    const cRel = subVec(c, arrow.hotspot);
    const centroidAxisOffset = Math.abs(cRel.x * nAxis.x + cRel.y * nAxis.y);

    return {
      markup: `<path d="${mainPath}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="${strokeJoin}" stroke-miterlimit="6" paint-order="stroke fill"/>`,
      hotspot: arrow.hotspot,
      centroid: c,
      points: arrow.points,
      metrics: {
        leftAngle: Number(arrow.angles.leftAngle.toFixed(2)),
        rightAngle: Number(arrow.angles.rightAngle.toFixed(2)),
        axisAngle: Number(arrow.angles.axisAngle.toFixed(2)),
        apexAngle: Number(arrow.angles.apexAngle.toFixed(2)),
        symmetryDelta: Number(Math.abs(dLeft - dRight).toFixed(4)),
        centroidAxisOffset: Number(centroidAxisOffset.toFixed(4)),
        axisVector: uAxis
      }
    };
  };

  if (kind === "arrow") {
    const a = makeArrowLayer();
    contentMarkup = a.markup;
    hotspot = a.hotspot;
    centroid = a.centroid;
    pointsForBounds = a.points;
    metrics = a.metrics;
  } else if (kind === "hand-ergonomic" || kind === "hand-classic") {
    const handKind = kind === "hand-classic" ? "classic" : "ergonomic";
    const hand = buildHandSpec(handKind, p);
    const detailMarkup = hand.detailPaths
      .map((d) => `<path d="${d}" fill="none" stroke="${theme.detail}" stroke-width="0.85" stroke-linecap="round"/>`)
      .join("");
    contentMarkup =
      `<path d="${hand.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="${strokeJoin}" stroke-miterlimit="6" paint-order="stroke fill"/>` +
      detailMarkup;
    hotspot = hand.hotspot;
    centroid = hand.centroid;
    pointsForBounds = hand.sampledPoints;
    metrics = { leftAngle: hand.angleDeg, rightAngle: hand.angleDeg, axisAngle: hand.angleDeg, apexAngle: 0, symmetryDelta: 0, centroidAxisOffset: 0 };
  } else if (kind === "help") {
    const a = makeArrowLayer();
    const badge = buildBadgeHelpMarkup(p, theme);
    contentMarkup = a.markup + badge.markup;
    hotspot = a.hotspot;
    centroid = a.centroid;
    pointsForBounds = [...a.points, ...badge.points];
    metrics = a.metrics;
  } else if (kind === "app-starting") {
    const a = makeArrowLayer();
    const cx = p.mirror ? 9.4 : 22.6;
    const cy = 12.2;
    const R = 4.6;
    const ringW = 1.85;
    const haloW = ringW + p.outlineWidth * 1.5;
    const arcD = buildSpinnerArcPath(cx, cy, R, frameIndex, frameCount);
    const ringMarkup =
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(R)}" fill="none" stroke="${theme.stroke}" stroke-width="${fmt(haloW)}" opacity="0.92"/>` +
      `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(R)}" fill="none" stroke="${theme.track}" stroke-width="${fmt(ringW)}"/>` +
      `<path data-spinner-arc="1" d="${arcD}" fill="none" stroke="${theme.accent}" stroke-width="${fmt(ringW + 0.15)}" stroke-linecap="round"/>`;
    contentMarkup = a.markup + ringMarkup;
    hotspot = a.hotspot;
    centroid = a.centroid;
    pointsForBounds = [...a.points, { x: cx - R, y: cy - R }, { x: cx + R, y: cy + R }];
    metrics = a.metrics;
  } else if (kind === "wait") {
    const cx = 16;
    const cy = 16;
    const R = 8.0;
    const ringW = 2.6;
    const haloW = ringW + p.outlineWidth * 1.8;
    const arcD = buildSpinnerArcPath(cx, cy, R, frameIndex, frameCount);
    contentMarkup =
      `<circle cx="${cx}" cy="${cy}" r="${fmt(R)}" fill="none" stroke="${theme.stroke}" stroke-width="${fmt(haloW)}" opacity="0.92"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${fmt(R)}" fill="none" stroke="${theme.track}" stroke-width="${fmt(ringW)}"/>` +
      `<path data-spinner-arc="1" d="${arcD}" fill="none" stroke="${theme.accent}" stroke-width="${fmt(ringW + 0.2)}" stroke-linecap="round"/>`;
    hotspot = { x: cx, y: cy };
    centroid = { x: cx, y: cy };
    pointsForBounds = [{ x: cx - R, y: cy - R }, { x: cx + R, y: cy + R }];
  } else if (kind === "crosshair") {
    const ch = buildCrosshairSpec();
    contentMarkup = `<path d="${ch.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(p.outlineWidth * 1.65)}" stroke-linejoin="round" paint-order="stroke fill"/>`;
    hotspot = ch.hotspot;
    centroid = ch.centroid;
    pointsForBounds = ch.points;
  } else if (kind === "ibeam") {
    const ib = buildIbeamSpec();
    contentMarkup = `<path d="${ib.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(p.outlineWidth * 1.65)}" stroke-linejoin="round" paint-order="stroke fill"/>`;
    hotspot = ib.hotspot;
    centroid = ib.centroid;
    pointsForBounds = ib.points;
  } else if (kind === "nwpen") {
    const pen = buildNwPenSpec(p);
    const detailMarkup = pen.detailPaths
      .map((d) => `<path d="${d}" fill="none" stroke="${theme.detail}" stroke-width="0.95" stroke-linecap="round"/>`)
      .join("");
    contentMarkup =
      `<path d="${pen.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="round" paint-order="stroke fill"/>` +
      detailMarkup;
    hotspot = pen.hotspot;
    centroid = pen.centroid;
    pointsForBounds = pen.points;
    metrics = { leftAngle: pen.angleDeg, rightAngle: pen.angleDeg, axisAngle: pen.angleDeg, apexAngle: 0, symmetryDelta: 0, centroidAxisOffset: 0 };
  } else if (kind === "no") {
    const noSpec = buildNoSpec();
    const rimColor = theme.id === "light" ? "rgba(20,20,20,0.45)" : "rgba(0,0,0,0.35)";
    contentMarkup =
      `<path d="${noSpec.path}" fill="none" fill-rule="evenodd" stroke="${rimColor}" stroke-width="${fmt(p.outlineWidth * 2.5)}" stroke-linejoin="round"/>` +
      `<path d="${noSpec.path}" fill="${theme.danger}" fill-rule="evenodd" stroke="#FFFFFF" stroke-width="${fmt(p.outlineWidth * 1.75)}" stroke-linejoin="round" paint-order="stroke fill"/>`;
    hotspot = noSpec.hotspot;
    centroid = noSpec.centroid;
    pointsForBounds = noSpec.points;
  } else if (kind === "size-ns" || kind === "size-we" || kind === "size-nwse" || kind === "size-nesw") {
    const cfg =
      kind === "size-ns"
        ? { deg: 0, span: 11.4 }
        : kind === "size-we"
        ? { deg: 90, span: 11.4 }
        : kind === "size-nwse"
        ? { deg: -45, span: 11.8 }
        : { deg: 45, span: 11.8 };
    const dbl = buildDoubleArrowPath(cfg.deg, cfg.span, p.rearRadius);
    contentMarkup = `<path d="${dbl.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(p.outlineWidth * 1.8)}" stroke-linejoin="${strokeJoin}" stroke-miterlimit="6" paint-order="stroke fill"/>`;
    hotspot = { x: 16, y: 16 };
    centroid = { x: 16, y: 16 };
    pointsForBounds = dbl.points;
    metrics = { leftAngle: cfg.deg, rightAngle: cfg.deg, axisAngle: cfg.deg, apexAngle: 0, symmetryDelta: 0, centroidAxisOffset: 0 };
  } else if (kind === "size-all") {
    const fw = buildFourWayArrowPath(p.rearRadius);
    contentMarkup = `<path d="${fw.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(p.outlineWidth * 1.75)}" stroke-linejoin="${strokeJoin}" stroke-miterlimit="6" paint-order="stroke fill"/>`;
    hotspot = { x: 16, y: 16 };
    centroid = { x: 16, y: 16 };
    pointsForBounds = fw.points;
  } else if (kind === "up-arrow") {
    const up = buildUpArrowSpec(p);
    contentMarkup = `<path d="${up.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(strokeWidth)}" stroke-linejoin="${strokeJoin}" stroke-miterlimit="6" paint-order="stroke fill"/>`;
    hotspot = up.hotspot;
    centroid = up.centroid;
    pointsForBounds = up.points;
  } else if (kind === "pin" || kind === "person") {
    const hand = buildHandSpec("ergonomic", p, 0.84);
    const detailMarkup = hand.detailPaths
      .map((d) => `<path d="${d}" fill="none" stroke="${theme.detail}" stroke-width="0.78" stroke-linecap="round"/>`)
      .join("");
    const badge = kind === "pin" ? buildBadgePinMarkup(p, theme) : buildBadgePersonMarkup(p, theme);
    contentMarkup =
      `<path d="${hand.path}" fill="${theme.fill}" stroke="${theme.stroke}" stroke-width="${fmt(p.outlineWidth * 1.85)}" stroke-linejoin="${strokeJoin}" stroke-miterlimit="6" paint-order="stroke fill"/>` +
      detailMarkup +
      badge.markup;
    hotspot = hand.hotspot;
    centroid = hand.centroid;
    pointsForBounds = [...hand.sampledPoints, ...badge.points];
    metrics = { leftAngle: hand.angleDeg, rightAngle: hand.angleDeg, axisAngle: hand.angleDeg, apexAngle: 0, symmetryDelta: 0, centroidAxisOffset: 0 };
  } else {
    const a = makeArrowLayer();
    contentMarkup = a.markup;
    hotspot = a.hotspot;
    centroid = a.centroid;
    pointsForBounds = a.points;
    metrics = a.metrics;
  }

  const bounds = computeBounds(pointsForBounds);
  const defs =
    showShadow && p.shadowOpacity > 0
      ? `<defs><filter id="${filterId}" filterUnits="userSpaceOnUse" x="-2" y="-2" width="36" height="36"><feDropShadow dx="0.8" dy="1.4" stdDeviation="1.1" flood-color="${theme.shadowColor}" flood-opacity="${fmt(p.shadowOpacity)}"/></filter></defs>`
      : "";
  const groupFilter = showShadow && p.shadowOpacity > 0 ? ` filter="url(#${filterId})"` : "";

  let guidesMarkup = "";
  if (showGuides) {
    const showAxis = kind === "arrow" || kind === "help" || kind === "app-starting" || kind === "hand-ergonomic" || kind === "nwpen";
    let flankMarkup = "";
    let axisMarkup = "";
    if (showAxis) {
      const guideAngle = kind === "hand-ergonomic" ? 20 : kind === "nwpen" ? 42 : metrics.axisAngle;
      const mirrorSign = p.mirror ? -1 : 1;
      const uAxis = unitDown(guideAngle);
      const axisEnd = { x: hotspot.x + mirrorSign * uAxis.x * 22, y: hotspot.y + uAxis.y * 22 };
      axisMarkup = `<line x1="${fmt(hotspot.x)}" y1="${fmt(hotspot.y)}" x2="${fmt(axisEnd.x)}" y2="${fmt(axisEnd.y)}" stroke="#F59E0B" stroke-width="0.55" stroke-dasharray="1.4 1.0"/>`;

      if (kind === "arrow" || kind === "help" || kind === "app-starting") {
        const uL = unitDown(metrics.leftAngle);
        const uR = unitDown(metrics.rightAngle);
        flankMarkup =
          `<line x1="${fmt(hotspot.x)}" y1="${fmt(hotspot.y)}" x2="${fmt(hotspot.x + mirrorSign * uL.x * 20)}" y2="${fmt(hotspot.y + uL.y * 20)}" stroke="#0EA5E9" stroke-width="0.45" stroke-dasharray="1.1 1.1" opacity="0.85"/>` +
          `<line x1="${fmt(hotspot.x)}" y1="${fmt(hotspot.y)}" x2="${fmt(hotspot.x + mirrorSign * uR.x * 20)}" y2="${fmt(hotspot.y + uR.y * 20)}" stroke="#0EA5E9" stroke-width="0.45" stroke-dasharray="1.1 1.1" opacity="0.85"/>`;
      }
    }

    guidesMarkup =
      `<g class="cursor-guides" pointer-events="none">` +
      flankMarkup +
      axisMarkup +
      `<circle cx="${fmt(centroid.x)}" cy="${fmt(centroid.y)}" r="1.15" fill="#10B981" stroke="#FFFFFF" stroke-width="0.35"/>` +
      `<line x1="${fmt(hotspot.x - 2.2)}" y1="${fmt(hotspot.y)}" x2="${fmt(hotspot.x + 2.2)}" y2="${fmt(hotspot.y)}" stroke="#EF4444" stroke-width="0.45"/>` +
      `<line x1="${fmt(hotspot.x)}" y1="${fmt(hotspot.y - 2.2)}" x2="${fmt(hotspot.x)}" y2="${fmt(hotspot.y + 2.2)}" stroke="#EF4444" stroke-width="0.45"/>` +
      `<circle cx="${fmt(hotspot.x)}" cy="${fmt(hotspot.y)}" r="0.7" fill="none" stroke="#EF4444" stroke-width="0.45"/>` +
      `</g>`;
  }

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${VIEWBOX_SIZE} ${VIEWBOX_SIZE}" shape-rendering="geometricPrecision">` +
    defs +
    `<g${groupFilter}>${contentMarkup}</g>` +
    guidesMarkup +
    `</svg>`;

  return {
    svg,
    hotspot,
    centroid,
    bounds,
    metrics
  };
}
