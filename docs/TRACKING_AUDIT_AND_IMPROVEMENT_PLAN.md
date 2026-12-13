# Tracking Camera Pipeline Audit & Prioritized Improvement Plan

**Scope:** Audited `src/workers/vision.worker.ts`, `src/lib/vision/cameraController.ts`, `src/lib/vision/oneEuroFilter.ts`, `src/lib/vision/trackingEngine.ts`, `src/lib/vision/kinematics.ts`, `src/lib/vision/openCvDiagnostics.ts`, `src/lib/vision/overlayRenderer.ts`, `src/components/LiveCoachView.tsx`, `src/app/calibration/page.tsx`, and the installed `@mediapipe/tasks-vision@1.4.0` runtime (`node_modules/@mediapipe/tasks-vision/vision_bundle.mjs`).

---

## 1. Root Causes Identified in Existing Codebase

### RC-1 (Critical Blocker): MediaPipe WASM Loader Crashes Inside ES Module Web Workers
- **Observed Code:** `src/lib/vision/cameraController.ts` spawns `vision.worker.ts` with `{ type: "module" }`. Inside `vision.worker.ts`, `FilesetResolver.forVisionTasks("/wasm/mediapipe")` produces `wasmLoaderPath: "/wasm/mediapipe/vision_wasm_internal.js"`.
- **Verified Defect in `@mediapipe/tasks-vision/vision_bundle.mjs` (`Rh`):**
  ```js
  async function Rh(t) {
    if ("function" != typeof importScripts) {
      let e = document.createElement("script");
      ...
    }
  ```
  Inside an ES module Web Worker, `importScripts` is `undefined` **and** `document` is `undefined`. Consequently, `PoseLandmarker.createFromOptions()` throws `ReferenceError: document is not defined` before processing frame #1.

### RC-2 (Critical Blocker): `createImageBitmap(..., { resizeWidth, resizeHeight })` Silent Frame Drops & Canvas Fallback Gap
- **Observed Code:** `cameraController.ts` wraps `createImageBitmap(this.videoEl, { resizeWidth, resizeHeight, resizeQuality: "low" })` inside a bare `catch { this.isWorkerInflight = false; }` block.
- **Root Cause:** On browsers where `ImageBitmapOptions` resizing of `<video>` elements throws (`NotSupportedError`) or yields stale textures, every frame silently drops without fallback, leaving the overlay blank. Additionally, if a worker fails initialization on restricted browsers, there is no graceful main-thread inference fallback.

### RC-3 (Critical Geometric Drift): `object-cover` Video vs Fixed 16:9 Canvas Mismatch
- **Observed Code:** Both `LiveCoachView.tsx` and `calibration/page.tsx` render `<video className="h-full w-full object-cover" />` inside an `aspect-video` box alongside a fixed `<canvas width={960} height={540} className="... object-cover" />`.
- **Root Cause:** Standard laptop webcams (`640×480` = 4:3) and portrait mobile cameras (`9:16`) do **not** match 16:9 (`960×540`). `object-cover` crops video pixels differently from the normalized `[0..1]` landmark canvas coordinates, shifting joints vertically/horizontally off the user's actual elbows, wrists, and hips by up to ~25% and severing distal joints from visual feedback.

### RC-4 (High — Model Capacity & Prone-Pose Thresholds): Lite Model & Over-Strict Bilateral Visibility
- **Observed Code:** `DEFAULT_TRACKING_CONFIG` defaults to `modelComplexity: "lite"`, `numPoses: 2`, `minPoseDetectionConfidence: 0.55`, `minPosePresenceConfidence: 0.55`, `minTrackingConfidence: 0.55`, and `jointVisibilityThreshold: 0.50`. `PoseTrackContinuityManager` demands `visibleCriticalCount >= 4` across all 8 bilateral upper/hip landmarks and flips to `partial_occlusion` if `interpolatedCount > 6`.
- **Root Cause:**
  1. `pose_landmarker_lite.task` (`5.78 MB`) loses distal wrist/ankle accuracy on floor-level horizontal push-up silhouettes compared to `pose_landmarker_full.task` (`9.40 MB`).
  2. `numPoses: 2` forces multi-person ROI overhead and background false detections (contrary to MediaPipe's single-person BlazePose ROI design).
  3. At 45° or side camera angles, the far-side arm naturally falls to `visibility = 0.35–0.49`; requiring bilateral visibility locks out tracking into `UNCERTAIN_TRACKING` even when the near-side kinetic chain is rock solid.

### RC-5 (High — Jitter & 19° Angle Snapping): Binary Filter Cutoff + Uncontrolled 2D/3D World Switching
- **Observed Code:**
  1. `oneEuroFilter.ts`: When landmark visibility crosses `visibilityThreshold` or occlusion expires (`> occlusionGraceMs`), `smooth()` switches abruptly between filtered coordinates and unsmoothed raw coordinates (`x: item.x`), causing landmark teleportation/jitter.
  2. `kinematics.ts`: `leftElbowAngleDeg` switches between `calculateAngle3D(worldLandmarks)` (when `leftVis >= 0.55`) and `calculateAngle2D(landmarks)` (when `leftVis < 0.55`). Because 2D projection angles differ significantly from 3D metric world angles under perspective foreshortening, crossing `0.55` injects ~10–25° mid-rep spikes!

### RC-6 (Medium — Low-Light / Framing Blindness): Passive OpenCV Metrics & Missing Bounds Checks
- **Observed Code:** OpenCV calculates `meanLuminance` and `blurVariance`, but does not enhance dim frames prior to inference, and `trackingEngine.ts` does not inspect whether the athlete is too close, too far, or edge-clipped (`x < 0.03` / `y > 0.96`).

---

## 2. Model, Architecture & Training Assessment

### 2.1 Pose Estimation Model Comparison
| Model / Runtime | Keypoints | Prone / Floor Accuracy | Browser Latency | Asset Footprint | Recommendation |
|---|---|---|---|---|---|
| **MediaPipe `pose_landmarker_full`** | 33 2D + 3D World (m) | High (strong torso/wrist stability) | ~16–32 ms (WebGL2 GPU) | `9.40 MB` (Apache-2.0) | **Default Primary Model** (local `public/models/`) |
| **MediaPipe `pose_landmarker_lite`** | 33 2D + 3D World (m) | Moderate (noisy distal wrists in dim/horizontal views) | ~8–16 ms | `5.78 MB` (Apache-2.0) | **Low-End CPU Fallback / Performance Mode** |
| **MediaPipe `pose_landmarker_heavy`** | 33 2D + 3D World (m) | Highest | ~45–90 ms (too slow for 30 FPS browser video) | `~30 MB` | Optional offline replay / future desktop |
| **MoveNet Thunder (TF.js)** | 17 2D only | Good speed, lacks heels/foot-index & 3D world meters | ~15–25 ms | `~12 MB` | Not selected (loses 3D world angle invariance) |

### 2.2 Dataset Diversity, Annotation & Retraining Assessment
- **Why Pretrained Models Struggle on Floor Push-Ups:** Standard human-pose training corpora (COCO, MPII, upright gym clips) overwhelmingly bias toward upright standing subjects viewed eye-level. Prone horizontal bodies, floor-height cameras, dark mats/carpet contrast, baggy hoodies, and bilateral forearm self-occlusion represent out-of-distribution edge cases.
- **Practical Architecture Decision:** Before training custom weights, fixing the runtime/loader bugs (RC-1..RC-5) + upgrading to self-hosted `pose_landmarker_full.task` + adding OpenCV low-light CLAHE/gain normalization delivers the highest immediate real-world jump with zero cloud cost.
- **Custom Training / Fine-Tuning Path (Phase 2+):** To improve fine-grained classification (Standard vs Wide vs Close vs Diamond vs Archer across extreme angles) and prone landmark robustness:
  1. Collect consented anonymized 3D pose sequences across diverse body builds, skin tones, clothing, camera heights (floor vs desk), and angles (0°, 30°, 45°, 90°).
  2. Train a lightweight temporal **1D-CNN / BiGRU sequence classifier** (`~150 KB` ONNX/TFLite) over normalized 33-landmark kinematic feature windows rather than retraining the heavy backbone CNN.
  3. Annotate exact start/bottom/lockout frame indices (`ECCENTRIC_START`, `BOTTOM_INFLECTION`, `LOCKOUT_HOLD`) to calibrate threshold curves empirically.

---

## 3. Prioritized Improvement Plan & Measurable Acceptance Criteria

| Priority | Action Item | Measurable Target / Acceptance Criterion |
|---|---|---|
| **P0** | Fix MediaPipe module-worker WASM loader (`vision_wasm_module_internal.js` preload + `wasmLoaderPath: ""` + `eval` fallback + main-thread fallback) | `PoseLandmarker` initializes reliably inside Web Worker with 0 `document is not defined` errors |
| **P0** | Eliminate `createImageBitmap` silent drops (offscreen canvas resize fallback) | 100% of video frames reach worker even if `createImageBitmap(video, resizeOpts)` throws |
| **P0** | Fix `<video>` / `<canvas>` aspect ratio sync (`object-contain` + dynamic `videoWidth × videoHeight` matching) | Zero aspect-ratio crop/stretch offset between video body joints and rendered skeleton |
| **P1** | Self-host `pose_landmarker_full.task` & switch defaults (`numPoses: 1`, `full` default with `lite` option, calibrated `0.45` thresholds, dominant-chain visibility gating) | Clean single-athlete tracking under 45° and side-profile views without false `partial_occlusion` locks |
| **P1** | Fix `OneEuroFilter` visibility-weighted continuity + eliminate 2D/3D elbow angle snapping in `kinematics.ts` | Static landmark jitter `< 0.008` norm units; zero angle discontinuity > 5° when visibility crosses 0.55 |
| **P2** | Add OpenCV low-light gain/contrast pre-enhancement (safe `convertTo` / `CLAHE`) + framing bounds detector (`too_close`, `too_far`, `edge_clipped`) | Dark frames (`meanLuma < 65`) boosted cleanly; actionable framing messages rendered in HUD & Calibration |
| **P2** | Author comprehensive [`docs/CAMERA_TRACKING_MANUAL.md`](./CAMERA_TRACKING_MANUAL.md) & expand unit/worker integration tests | All existing + new tests pass; `lint`, `typecheck`, and `next build` exit `0` |
