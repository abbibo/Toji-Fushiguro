# ApexForm AI — Intelligent Push-Up Coach & Biomechanical Form Engine

ApexForm AI is an on-device, camera-driven push-up coaching platform built with **Next.js 16.5.1 (App Router, TypeScript, Tailwind CSS v4)**, **Google MediaPipe Pose Landmarker (`@mediapipe/tasks-vision` v1.4.0)**, and **OpenCV.js (`@techstark/opencv-js` v5.0.0-release.1)**.

## Core Capabilities
- **Zero-Manual-Friction AI Tracking (`/track`):** Dedicated Web Worker runs MediaPipe Pose Landmarker (`VIDEO` mode, GPU with `OffscreenCanvas` + automatic CPU fallback) alongside OpenCV.js luminance/contrast/blur diagnostics.
- **10-Category Automatic Classification:** Automatically detects Standard, Wide, Close-Grip, Diamond, Incline, Decline, Knee, Archer, Pike, and Explosive push-ups, surfacing an honest `Uncertain Variation` state when camera perspective obscures hand spacing.
- **6-State Biomechanical Validation:** Counts only properly completed reps (`STANDBY -> STARTING_POSITION -> DESCENDING -> BOTTOM_POSITION -> ASCENDING -> LOCKOUT_CHECK`) with real-time Canvas2D skeleton, transparent reference ghost, elbow angle arcs, and rejection explanations.
- **Progression & Engagement:** 9 Power Tiers (`Beginner` to `Legend`), 77 achievements, 52-week GitHub-style contribution heatmap (`/activity`), smart quiet-hour-aware alarms (`/reminders`), anti-farming leaderboards (`/leaderboards`), and 100% local IndexedDB storage with JSON export and wipe controls (`/settings`).
- **Built-In AI Pose Simulator:** Test all 10 push-up categories and 4 fault conditions directly on `/track` even without a physical webcam.

## Documentation
- [Unified Product Requirements Document (PRD)](./docs/PRD.md)
- [Real-Time Body Tracking & Pose Detection Architecture](./docs/BODY_TRACKING_ARCHITECTURE.md)
- [Tracking Camera Audit & Improvement Plan](./docs/TRACKING_AUDIT_AND_IMPROVEMENT_PLAN.md)
- [Tracking Camera Setup & Instruction Manual](./docs/CAMERA_TRACKING_MANUAL.md)
- [Setup, Running & Verification Guide](./docs/SETUP_AND_TESTING.md)

## Quick Start

```bash
npm install
npm run dev
```

Verify tests, types, lint, and production build:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
