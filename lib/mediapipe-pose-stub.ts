// pose-detection imports `@mediapipe/pose` for its BlazePose-MediaPipe runtime,
// which this game never uses (we run MoveNet on TensorFlow.js). That package
// isn't a real ES module, so bundlers choke on it; we alias it to this stub.
export class Pose {
  constructor() {
    throw new Error("The MediaPipe BlazePose runtime is not bundled in D3ATHSYNC.");
  }
}
