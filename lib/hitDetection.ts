import type { Zone } from "./weapons";

// Hit detection works in *video pixel* coordinates. The video is shown with
// `object-fit: cover`, which is centred, so the middle of the screen (where
// the crosshair sits) is always the middle of the video frame. The aim circle
// drawn on screen and the circle used here are derived from the same numbers,
// so what you see is what gets tested.

export interface Keypoint {
  x: number;
  y: number;
  score?: number;
  name?: string;
}

export interface Point {
  x: number;
  y: number;
}

export interface Capsule {
  a: Point;
  b: Point;
  r: number;
  zone: "body" | "legs";
}

export interface TargetShapes {
  head: { c: Point; r: number } | null;
  torso: { poly: Point[]; pad: number } | null;
  limbs: Capsule[];
  /** Body size in video px (≈ shoulder width), used for range estimation. */
  unit: number;
}

export interface ViewGeometry {
  videoWidth: number;
  videoHeight: number;
  viewWidth: number;
  viewHeight: number;
}

export interface CoverTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
  /** Visible part of the video, in video px. */
  visibleWidth: number;
  visibleHeight: number;
}

export interface ShotAnalysis {
  zone: Zone | null;
  far: boolean;
  aim: { x: number; y: number; r: number };
  shapes: TargetShapes | null;
}

const MIN_SCORE = 0.3;
/** Target is "far" when its shoulders span less than this share of the view. */
const FAR_BODY_FRACTION = 0.09;

export function coverTransform(g: ViewGeometry): CoverTransform {
  const scale = Math.max(g.viewWidth / g.videoWidth, g.viewHeight / g.videoHeight);
  return {
    scale,
    offsetX: (g.viewWidth - g.videoWidth * scale) / 2,
    offsetY: (g.viewHeight - g.videoHeight * scale) / 2,
    visibleWidth: g.viewWidth / scale,
    visibleHeight: g.viewHeight / scale,
  };
}

/** Aim circle in video px for a weapon's aimRadius fraction. */
export function aimCircle(g: ViewGeometry, aimRadiusFrac: number) {
  const t = coverTransform(g);
  return {
    x: g.videoWidth / 2,
    y: g.videoHeight / 2,
    r: aimRadiusFrac * Math.min(t.visibleWidth, t.visibleHeight),
  };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function segmentDistance(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function insidePolygon(p: Point, poly: Point[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function polygonDistance(p: Point, poly: Point[]) {
  if (insidePolygon(p, poly)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i++) best = Math.min(best, segmentDistance(p, poly[i], poly[(i + 1) % poly.length]));
  return best;
}

/** Build head / torso / limb hit shapes from MoveNet-style keypoints. */
export function buildShapes(keypoints: Keypoint[], minScore = MIN_SCORE): TargetShapes | null {
  const kp = (name: string): Point | null => {
    const k = keypoints.find((p) => p.name === name);
    return k && (k.score ?? 0) >= minScore ? { x: k.x, y: k.y } : null;
  };
  const nose = kp("nose");
  const lEye = kp("left_eye");
  const rEye = kp("right_eye");
  const lEar = kp("left_ear");
  const rEar = kp("right_ear");
  const lSh = kp("left_shoulder");
  const rSh = kp("right_shoulder");
  const lEl = kp("left_elbow");
  const rEl = kp("right_elbow");
  const lWr = kp("left_wrist");
  const rWr = kp("right_wrist");
  const lHip = kp("left_hip");
  const rHip = kp("right_hip");
  const lKn = kp("left_knee");
  const rKn = kp("right_knee");
  const lAn = kp("left_ankle");
  const rAn = kp("right_ankle");

  const shoulderW = lSh && rSh ? dist(lSh, rSh) : 0;
  const hipW = lHip && rHip ? dist(lHip, rHip) : 0;
  const earW = lEar && rEar ? dist(lEar, rEar) : 0;
  const eyeW = lEye && rEye ? dist(lEye, rEye) : 0;
  const unit = shoulderW || hipW * 1.3 || earW * 2.4 || eyeW * 5.5;
  if (!unit) return null;

  // Head
  const headPts = [nose, lEye, rEye, lEar, rEar].filter((p): p is Point => p !== null);
  let head: TargetShapes["head"] = null;
  if (headPts.length > 0) {
    const c = {
      x: headPts.reduce((s, p) => s + p.x, 0) / headPts.length,
      y: headPts.reduce((s, p) => s + p.y, 0) / headPts.length,
    };
    const r = Math.max(earW * 0.7, eyeW * 1.6, unit * 0.3);
    head = { c: { x: c.x, y: c.y - r * 0.15 }, r };
  } else if (lSh && rSh) {
    // Facing away: estimate the head above the shoulders.
    const m = mid(lSh, rSh);
    head = { c: { x: m.x, y: m.y - unit * 0.55 }, r: unit * 0.3 };
  }

  // Torso: shoulders + hips; if hips are off-screen, extend downwards.
  let torso: TargetShapes["torso"] = null;
  if (lSh && rSh) {
    const drop = unit * 1.4;
    const lh = lHip ?? { x: lSh.x, y: lSh.y + drop };
    const rh = rHip ?? { x: rSh.x, y: rSh.y + drop };
    torso = { poly: [lSh, rSh, rh, lh], pad: unit * 0.12 };
  } else if (lHip && rHip) {
    const rise = hipW * 1.8;
    torso = { poly: [{ x: lHip.x, y: lHip.y - rise }, { x: rHip.x, y: rHip.y - rise }, rHip, lHip], pad: unit * 0.12 };
  }

  const limbs: Capsule[] = [];
  const addLimb = (a: Point | null, b: Point | null, r: number, zone: Capsule["zone"]) => {
    if (a && b) limbs.push({ a, b, r, zone });
  };
  addLimb(lSh, lEl, unit * 0.12, "body");
  addLimb(lEl, lWr, unit * 0.1, "body");
  addLimb(rSh, rEl, unit * 0.12, "body");
  addLimb(rEl, rWr, unit * 0.1, "body");
  addLimb(lHip, lKn, unit * 0.16, "legs");
  addLimb(lKn, lAn, unit * 0.13, "legs");
  addLimb(rHip, rKn, unit * 0.16, "legs");
  addLimb(rKn, rAn, unit * 0.13, "legs");

  if (!head && !torso && limbs.length === 0) return null;
  return { head, torso, limbs, unit };
}

const ZONE_PRIORITY: Record<Zone, number> = { head: 0, body: 1, legs: 2 };

/** Which zone (if any) does the aim circle touch? Closest wins; head breaks ties. */
export function zoneUnderAim(shapes: TargetShapes, aim: { x: number; y: number; r: number }): Zone | null {
  const candidates: { zone: Zone; d: number }[] = [];
  if (shapes.head) candidates.push({ zone: "head", d: Math.max(0, dist(aim, shapes.head.c) - shapes.head.r) });
  if (shapes.torso) {
    candidates.push({ zone: "body", d: Math.max(0, polygonDistance(aim, shapes.torso.poly) - shapes.torso.pad) });
  }
  for (const l of shapes.limbs) candidates.push({ zone: l.zone, d: Math.max(0, segmentDistance(aim, l.a, l.b) - l.r) });

  const hits = candidates.filter((c) => c.d <= aim.r);
  if (hits.length === 0) return null;
  hits.sort((a, b) => a.d - b.d || ZONE_PRIORITY[a.zone] - ZONE_PRIORITY[b.zone]);
  return hits[0].zone;
}

export function analyzeShot(keypoints: Keypoint[] | null, g: ViewGeometry, aimRadiusFrac: number): ShotAnalysis {
  const aim = aimCircle(g, aimRadiusFrac);
  const shapes = keypoints ? buildShapes(keypoints) : null;
  if (!shapes) return { zone: null, far: false, aim, shapes: null };
  const t = coverTransform(g);
  const far = shapes.unit / Math.min(t.visibleWidth, t.visibleHeight) < FAR_BODY_FRACTION;
  return { zone: zoneUnderAim(shapes, aim), far, aim, shapes };
}
