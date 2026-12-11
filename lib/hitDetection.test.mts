import { test } from "node:test";
import assert from "node:assert/strict";
import { aimCircle, analyzeShot, buildShapes, coverTransform, type Keypoint, type ViewGeometry } from "./hitDetection.ts";

// A 1280x720 landscape camera frame shown on a 390x844 portrait phone.
const PHONE: ViewGeometry = { videoWidth: 1280, videoHeight: 720, viewWidth: 390, viewHeight: 844 };
const LAPTOP: ViewGeometry = { videoWidth: 1280, videoHeight: 720, viewWidth: 1280, viewHeight: 720 };

/** A standing person centred at (cx, top) with the given shoulder width. */
function person(cx: number, top: number, shoulder: number, opts: { hips?: boolean } = {}): Keypoint[] {
  const u = shoulder;
  const k = (name: string, x: number, y: number, score = 0.9): Keypoint => ({ name, x, y, score });
  const pts = [
    k("nose", cx, top + u * 0.35),
    k("left_eye", cx + u * 0.08, top + u * 0.28),
    k("right_eye", cx - u * 0.08, top + u * 0.28),
    k("left_ear", cx + u * 0.18, top + u * 0.32),
    k("right_ear", cx - u * 0.18, top + u * 0.32),
    k("left_shoulder", cx + u / 2, top + u),
    k("right_shoulder", cx - u / 2, top + u),
    k("left_elbow", cx + u * 0.6, top + u * 1.6),
    k("right_elbow", cx - u * 0.6, top + u * 1.6),
    k("left_wrist", cx + u * 0.65, top + u * 2.1),
    k("right_wrist", cx - u * 0.65, top + u * 2.1),
  ];
  if (opts.hips !== false) {
    pts.push(
      k("left_hip", cx + u * 0.35, top + u * 2.4),
      k("right_hip", cx - u * 0.35, top + u * 2.4),
      k("left_knee", cx + u * 0.35, top + u * 3.4),
      k("right_knee", cx - u * 0.35, top + u * 3.4),
      k("left_ankle", cx + u * 0.35, top + u * 4.4),
      k("right_ankle", cx - u * 0.35, top + u * 4.4)
    );
  }
  return pts;
}

test("cover transform keeps the screen centre at the video centre", () => {
  const t = coverTransform(PHONE);
  const cx = (PHONE.videoWidth / 2) * t.scale + t.offsetX;
  const cy = (PHONE.videoHeight / 2) * t.scale + t.offsetY;
  assert.ok(Math.abs(cx - PHONE.viewWidth / 2) < 1e-9);
  assert.ok(Math.abs(cy - PHONE.viewHeight / 2) < 1e-9);
  // Portrait phone only sees a narrow vertical slice of a landscape frame.
  assert.ok(t.visibleWidth < t.visibleHeight);
});

test("aim radius on screen matches the radius used for hit tests", () => {
  const frac = 0.07;
  const aim = aimCircle(PHONE, frac);
  const t = coverTransform(PHONE);
  const onScreen = aim.r * t.scale;
  assert.ok(Math.abs(onScreen - frac * Math.min(PHONE.viewWidth, PHONE.viewHeight)) < 1e-9);
});

test("aiming at the face is a headshot regardless of where the person is in frame", () => {
  // Person low in the frame: old code would have called this a body shot.
  const u = 120;
  const cx = 640;
  const top = 360 - u * 0.3; // face right at the centre
  const a = analyzeShot(person(cx, top, u), LAPTOP, 0.035);
  assert.equal(a.zone, "head");
});

test("aiming at the chest is a body shot, at the knees a leg shot", () => {
  const u = 120;
  const chest = analyzeShot(person(640, 360 - u * 1.7, u), LAPTOP, 0.035);
  assert.equal(chest.zone, "body");
  const knees = analyzeShot(person(640 - u * 0.35, 360 - u * 3.4, u), LAPTOP, 0.035);
  assert.equal(knees.zone, "legs");
});

test("aiming beside the person is a miss; a bigger aim circle can still catch them", () => {
  const u = 100;
  const kps = person(640 - u * 1.4, 360 - u * 1.7, u); // shifted left
  assert.equal(analyzeShot(kps, LAPTOP, 0.035).zone, null);
  assert.equal(analyzeShot(kps, LAPTOP, 0.2).zone, "body");
});

test("torso is still hittable when hips are out of frame", () => {
  const u = 300; // close up
  const a = analyzeShot(person(640, 360 - u * 1.6, u, { hips: false }), LAPTOP, 0.035);
  assert.equal(a.zone, "body");
});

test("low-confidence keypoints are ignored", () => {
  const kps = person(640, 200, 120).map((k) => ({ ...k, score: 0.1 }));
  assert.equal(buildShapes(kps), null);
  const a = analyzeShot(kps, LAPTOP, 0.12);
  assert.equal(a.zone, null);
  assert.equal(a.shapes, null);
});

test("small (distant) targets are flagged as far", () => {
  assert.equal(analyzeShot(person(640, 300, 40), LAPTOP, 0.12).far, true);
  assert.equal(analyzeShot(person(640, 100, 200), LAPTOP, 0.12).far, false);
});

test("no pose means no target", () => {
  const a = analyzeShot(null, PHONE, 0.07);
  assert.equal(a.zone, null);
});
