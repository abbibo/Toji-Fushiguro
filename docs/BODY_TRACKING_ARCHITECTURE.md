# Real-Time Body Tracking & Pose Detection Architecture

**Module:** ApexForm Vision Engine (`src/lib/vision/*`, `src/workers/vision.worker.ts`)  
**Core Technologies:** `@mediapipe/tasks-vision` (`v1.4.0`), `@techstark/opencv-js` (`v5.0.0-release.1`), Web Workers, `ImageBitmap`, `OffscreenCanvas`, Canvas2D  

---

## 1. Architectural Separation of Concerns

The computer vision stack is strictly partitioned into **four decoupled layers** so UI components never touch raw WASM memory and movement logic can be unit-tested deterministically without a live webcam:

1. **Layer 1 — Frame Acquisition & Lifecycle (`src/lib/vision/cameraController.ts`):**
   - Manages `navigator.mediaDevices.getUserMedia`, camera device enumeration/switching, permission error taxonomy, `MediaStreamTrack` teardown on unmount/Next.js `<Activity>` hidden state, and `requestVideoFrameCallback` / `requestAnimationFrame` frame sampling.
   - Transfers frames to the Web Worker as zero-copy `ImageBitmap` objects (`postMessage(..., [bitmap])`).
2. **Layer 2 — Dual-Engine Vision Worker (`src/workers/vision.worker.ts`):**
   - **OpenCV.js Engine (`src/lib/vision/openCvDiagnostics.ts`):** Loads `/vendor/opencv/opencv.js` inside the worker, converts downscaled `320×180` frames into `cv.Mat`, runs grayscale conversion, `cv.meanStdDev` exposure/contrast measurement, `cv.Laplacian` variance focus/blur scoring, and `cv.absdiff` camera-shake/background-motion tracking. Every `cv.Mat` is wrapped in `try { ... } finally { mat.delete(); }` to prevent Emscripten WASM heap leaks.
   - **MediaPipe Pose Landmarker (`VIDEO` mode):** Resolves self-hosted WASM runtime from `/wasm/mediapipe/` and model `/models/pose_landmarker_lite.task`. Attempts hardware acceleration with `delegate: "GPU"` bound to a worker `OffscreenCanvas`, automatically falling back to `delegate: "CPU"` if WebGL2 initialization fails.
3. **Layer 3 — Tracking Intelligence & Kinematics (`src/lib/vision/oneEuroFilter.ts`, `src/lib/vision/trackingEngine.ts`, `src/lib/vision/kinematics.ts`):**
   - **Adaptive One-Euro Filter:** Smooths all 33 normalized + 3D metric world landmarks without introducing slow-motion lag during explosive concentric push-ups.
   - **Occlusion & Track Continuity:** Maintains spatial track ID matching across frames (`primaryTrackId`), holds exponentially damped estimates for transient visibility drops (`<= 350 ms`), and signals `partial_occlusion` / `low_confidence` cleanly when critical joints drop out.
   - **Kinematics Engine:** Computes elbow angles, shoulder abduction flare, plank linearity (`shoulder–hip–ankle` / `shoulder–hip–knee`), torso pitch angle, hand-to-shoulder width ratio, left/right asymmetry index, vertical shoulder velocity, and estimated camera perspective (`side`, `angled_45`, `front`, `unknown`).
   - Emits standardized `TrackingFramePacket` objects completely independent of React/UI.
4. **Layer 4 — Push-Up Domain Engine & Canvas Overlay (`src/lib/pushup/*`, `src/lib/vision/overlayRenderer.ts`):**
   - Consumes `TrackingFramePacket` to run the 10-category classifier, form rule evaluator, and 6-state rep validation state machine.
   - Draws live skeleton, color/icon joint indicators, transparent reference ghost skeleton, and elbow angle arcs onto a synced Canvas2D layer without triggering React re-renders per frame.

---

## 2. Model & Asset Inventory (Verified Local Paths)

| Asset | Purpose | Location | Size / License |
|---|---|---|---|
| MediaPipe WASM Loader & Binary | Vision Task WASM runtime | `public/wasm/mediapipe/vision_wasm_internal.*` | ~14.75 MB binary + 337 KB JS, Apache-2.0 |
| BlazePose GHUM 3D Lite Model | 33 2D/3D pose landmarks | `public/models/pose_landmarker_lite.task` | 5,777,746 bytes, Apache-2.0 |
| OpenCV.js 5.0.0 Browser Bundle | Luminance, blur, motion matrices | `public/vendor/opencv/opencv.js` | 13,298,869 bytes, Apache-2.0 |

*Note on Offline Asset Caching:* Self-hosting assets under `public/` enables immediate browser HTTP caching and deterministic local execution without external CDN dependencies.

---

## 3. Adaptive Performance & Memory Safety

- **Adaptive Resolution:** Default worker ingest resolution is `640×360`. If rolling 20-frame inference latency exceeds `45 ms`, the controller steps processing down to `480×270`.
- **Single-Inflight Backpressure:** The main thread never floods the Web Worker queue; it dispatches the next frame only when `workerBusy === false`, avoiding frame backlog latency spikes.
- **Explicit Destruction Guarantees:**
  - Worker `finally` block always executes `imageBitmap.close()` and `result.close?.()`.
  - Every `cv.Mat` is allocated inside scoped functions with `finally` `.delete()`.
  - Component unmount / route transition immediately terminates the worker (`worker.terminate()`), stops camera tracks (`track.stop()`), and clears video `srcObject`.

---

## 4. Known Limitations & Non-Clinical Disclaimer

- **Monocular Depth Ambiguity:** Single-camera 2D/3D estimates cannot match multi-camera motion capture labs; angles are coaching heuristics and **not** clinical measurements.
- **Pure Side-Profile Hand Width Blindness:** Lateral hand placement (`Wide` vs `Standard` vs `Narrow` vs `Diamond`) collapses along the camera depth axis in a strict 90° side view. The classifier detects this geometry and enters `UNCERTAIN` rather than guessing falsely, recommending a ~45° front-angled camera placement.
- **Extreme Motion Blur on Rapid Clap/Explosive Reps:** Low shutter speeds in dim rooms can momentarily blur wrists during airborne phases; OpenCV sharpness monitoring warns the user before sets begin.
