# Setup, Running & Verification Guide

## 1. Prerequisites
- **Node.js:** v22+ or v24 LTS (verified on Node.js `v24.20.0`)
- **npm:** Included with Node.js (on Windows PowerShell with restricted script policies, invoke `npm.cmd` / `npx.cmd`)

## 2. Installation & Local Vision Assets

```bash
npm install
```

Self-hosted computer vision assets are already staged locally inside `public/` so tracking works offline without external CDN failures:
- `public/models/pose_landmarker_lite.task` (`5,777,746` bytes — BlazePose GHUM 3D FP16, Apache-2.0)
- `public/wasm/mediapipe/` (`vision_wasm_internal.js/.wasm` & `vision_wasm_module_internal.js/.wasm` from `@mediapipe/tasks-vision@1.4.0`)
- `public/vendor/opencv/opencv.js` (`13,298,869` bytes — `@techstark/opencv-js@5.0.0-release.1` WASM UMD bundle)

If you upgrade `@mediapipe/tasks-vision` or `@techstark/opencv-js`, re-copy those assets from `node_modules/` into `public/` cleanly.

## 3. Running Locally

```bash
# Development server (Turbopack)
npm run dev

# Production build & server
npm run build
npm run start
```

Open `http://localhost:3000`.

### Testing Without a Physical Webcam (AI Pose Simulator)
1. Navigate to `/track`.
2. Click **AI Pose Simulator** (or **Launch AI Pose Simulator (No Camera)**).
3. Switch between all 10 clean push-up variations and 4 biomechanical fault scenarios (`Hip Sag`, `Shallow Depth`, `Incomplete Lockout`, `Occlusion / Low Confidence`) to watch the unified tracking engine, Canvas2D skeleton/ghost overlay, classifier, and 6-state rep validator operate in real time.
4. Click **Finish Workout** to save to IndexedDB (`apexform_db`) and open `/summary/[sessionId]`.

## 4. Automated Test & Quality Suite

| Command | Scope | Verified Coverage |
|---|---|---|
| `npm run lint` | ESLint (`eslint-config-next`) | Zero errors/warnings across `src/` |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) | Strict type checking across App Router, Worker, CV, and UI |
| `npm test` | Vitest (`vitest run`) | 5 test files, 33 tests covering One-Euro smoothing, occlusion interpolation, track ID continuity, real OpenCV 5.0.0 WASM frame analysis, all 10 push-up auto-classifiers, rep rejection rules, gamification/tiers/heatmap, reminder quiet-hour/cooldown logic, Next.js API routes, and React UI flows |
| `npm run build` | Next.js 16.5.1 Production Build | All 32 routes compiled & prerendered with Turbopack + Cache Components |

## 5. Live Browser Verification Note & Known Limitations
- **Interactive Chrome Remote Debugging:** Automated `chrome_devtools` MCP probing was attempted against `http://localhost:3000` and could not attach because Chrome remote debugging (`chrome://inspect/#remote-debugging` / `DevToolsActivePort`) was not enabled in the host browser environment. End-to-end UI rendering, state transitions, and API route handlers were verified via React Testing Library (`jsdom`) and direct Next.js production compilation instead; real webcam hardware FPS/latency benchmarks should be measured directly in Chrome/Edge on target user devices.
- **Monocular Camera Geometry:** Side-profile camera angles hide lateral wrist separation, causing the classifier to intentionally surface `Uncertain Variation` with guidance toward a ~45° front-angled setup rather than guessing falsely.
