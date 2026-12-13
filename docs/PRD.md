# ApexForm AI — Unified Product Requirements Document (PRD)

**Product:** ApexForm AI — Intelligent Push-Up Coach & Biomechanical Form Engine  
**Version:** 2.0 (Unified Core Platform + Real-Time MediaPipe & OpenCV Body-Tracking Specification)  
**Last Updated:** 2026-12-13  
**Target Stack:** Next.js 16.5.1 (App Router, React 19, TypeScript, Tailwind CSS v4) · `@mediapipe/tasks-vision` v1.4.0 · `@techstark/opencv-js` v5.0.0-release.1 · Local-First IndexedDB Persistence  

---

## 1. Executive Summary

ApexForm AI is an on-device, camera-driven AI push-up coaching platform where the user's device camera acts as an intelligent personal trainer. Unlike basic fitness trackers that force users to pick an exercise manually, tap a counter, or log reps by trust, ApexForm AI performs end-to-end automatic observation:

1. **Detects** when a user enters the frame and assumes a push-up posture.
2. **Analyzes** 33 full-body landmarks and frame quality in real time inside a dedicated Web Worker using **Google MediaPipe Pose Landmarker** (`@mediapipe/tasks-vision`) and **OpenCV.js** (`@techstark/opencv-js`).
3. **Classifies** the push-up variation automatically across 10 distinct movement categories without requiring pre-session manual selection—explicitly surfacing an `UNCERTAIN` classification state when camera geometry or visibility prevents confident disambiguation.
4. **Validates** each repetition using a deterministic 6-state biomechanical state machine and configurable per-category form rules, counting **only** properly completed repetitions and explaining every rejection with actionable coaching cues.
5. **Visualizes** a transparent live skeleton, reference alignment overlay, joint angle measurements, problematic-joint highlights, and form quality indicators directly over the video feed.
6. **Gamifies** mastery via category rankings, an overall Power Tier progression system (Beginner through Legend), per-category and global achievements, a GitHub-style daily contribution heatmap, smart interval/scheduled reminders, and fair anti-farming leaderboards.

**Core Privacy Guarantee:** 100% of video frames are processed locally on-device in browser memory. Raw camera video is never uploaded, recorded, or stored on disk or remote servers unless the user explicitly opts into exporting workout metrics (structured JSON summaries, never raw video).

---

## 2. Product Vision & Objectives

### 2.1 Vision Statement
Turn any laptop, tablet, or smartphone camera into a zero-friction, biomechanically aware push-up coach that sees every movement, verifies form integrity, corrects errors in real time, and converts disciplined training into a fair, motivating progression system.

### 2.2 Core Design Principles
- **Zero Manual Friction:** Users never have to select a push-up category, press start on every set, tap a rep button, or manually verify counts.
- **Form Integrity Over Vanity Volume:** Half-reps, hip-sagging reps, and poorly locked-out reps do not inflate official counts, XP, or leaderboards.
- **Honest AI Confidence:** Distinguish clearly between *no person*, *low-confidence/occluded tracking*, *detected movement*, and *confidently validated repetition*. Never silently guess when geometry is ambiguous.
- **On-Device Speed & Privacy:** Keep video processing inside a dedicated Web Worker with local WASM/model assets so inference works offline and video never leaves the browser.

### 2.3 Product Objectives & Engineering Targets (Proposed Targets, Not Measured Claims)

| Objective | Proposed Target | Verification Method |
|---|---|---|
| Hands-free session flow | 0 mandatory pre-session variation taps | UX flow audit & E2E verification |
| Real-time pose tracking throughput | Proposed: ≥24–30 FPS desktop, ≥18–24 FPS mobile | Runtime telemetry benchmark harness |
| End-to-end frame-to-overlay latency | Proposed: ≤50 ms desktop, ≤85 ms mobile | Timestamp delta instrumentation |
| Valid rep counting precision (optimal 45°/side view) | Proposed: ≥95% F1 across Standard/Wide/Knee/Incline/Decline | Recorded synthetic & real pose benchmark suite |
| Unoccluded false-positive rejection | Proposed: <2% false accepts on incomplete depth / hip sag | Unit & sequence replay test suite |
| Video privacy compliance | 0 bytes raw video transmitted over network | Network inspector & code audit |

---

## 3. Target Users & Personas

1. **Alex (24, Form-Focused Beginner)**
   - *Goal:* Build upper-body strength safely from 5 to 30 clean push-ups without shoulder/lower-back pain.
   - *Pain Point:* Doesn't know if hips are sagging or chest is going deep enough; loses count when focusing on breathing.
   - *Value from ApexForm AI:* Live reference posture ghost overlay, instant audio/text cues ("Keep your hips aligned with your shoulders"), and Knee/Incline progression paths.

2. **Maya (29, Calisthenics & Variety Athlete)**
   - *Goal:* Master harder unilateral and triceps variations (Diamond, Archer, Pike, Explosive) and track category-specific PRs.
   - *Pain Point:* Normal trackers treat Diamond, Pike, and Standard push-ups as identical or force tedious logging between sets in a circuit.
   - *Value from ApexForm AI:* Automatic variation switching between sets, category-specific difficulty multipliers, per-category ranks, and depth/tempo metrics.

3. **Jordan (35, Desk-Bound Habit Builder)**
   - *Goal:* Break up sedentary workdays with frequent micro-sets (e.g., 10 push-ups every 60 minutes) without disrupting deep focus outside work hours.
   - *Pain Point:* Generic alarms fire during meetings or late at night and require navigating clunky screens just to log 10 reps.
   - *Value from ApexForm AI:* Interval reminders with active hours, quiet hours, rest periods, one-click *Start Workout* notification action, and a GitHub-style consistency heatmap.

4. **Kenji (22, Competitive Fitness Gamer)**
   - *Goal:* Climb global and friends leaderboards and reach *Elite* / *Legend* Power Tiers.
   - *Pain Point:* Public fitness leaderboards are ruined by users tapping fake numbers or doing 2-inch quarter-reps.
   - *Value from ApexForm AI:* Confidence-gated rep validation, quality-weighted XP scoring, anti-farming safeguards, and transparent tier progression.

---

## 4. User Problems & Proposed Solutions

| User Problem | Root Cause in Existing Apps | ApexForm AI Solution |
|---|---|---|
| Manual rep tapping breaks rhythm | Requires screen touch or stopwatch | Hands-free MediaPipe pose state machine counts complete reps only |
| False counts & bad form habits | Accelerometer/proximity apps only measure bobbing | 33-landmark joint angle & plank linearity validation rejects bad reps with corrective coaching |
| Multi-variation friction | Users must switch exercise type before each set | Geometric hand-width, torso inclination & asymmetry classifier auto-assigns categories |
| Unreliable tracking in poor rooms | Models hallucinate landmarks in dark/blurry rooms | OpenCV.js luminance, contrast & Laplacian blur detector triggers proactive framing/lighting tips |
| Drop-off in daily consistency | Lack of visual streak feedback & smart nudges | GitHub-style contribution graph + smart quiet-hour-aware interval reminders |

---

## 5. Functional Requirements

Each major feature specifies its objective, user story, functional behavior, inputs/outputs, business rules, edge cases, acceptance criteria, and dependencies.

### FR-01: Automatic Push-Up Detection
- **Objective:** Automatically detect user presence, posture entry, movement phases, and variation without manual start/stop per rep.
- **User Story:** *As a user stepping in front of my camera, I want the app to detect when I drop into a push-up stance and start tracking automatically so I can exercise hands-free.*
- **Functional Behavior:** Once camera tracking is active, the engine monitors full-body landmarks (`shoulders`, `elbows`, `wrists`, `hips`, `knees`, `ankles`). When plank/push-up readiness criteria are satisfied for ≥300 ms, the tracker transitions from `STANDBY` to `STARTING_POSITION` and begins rep tracking.
- **Inputs & Outputs:** Inputs: live `ImageBitmap` video frames (640×360 or adaptive) + MediaPipe 33 landmarks + OpenCV frame diagnostics. Outputs: `TrackingStatus`, `PostureReadinessState`, live rep events, classified category.
- **Business Rules:** Must not require pre-selecting a variation; requires minimum visibility (`>= 0.55`) on upper-body joints + at least one full hip-knee-ankle chain.
- **Edge Cases:** User walking past camera, bending over to tie shoes, or stretching in plank without descending; resolved via minimum posture-hold duration (300 ms), horizontal/inclined torso orientation check, and elbow flexion threshold.
- **Acceptance Criteria:** Standing/walking users trigger 0 reps; assuming a push-up stance triggers `READY / STARTING_POSITION` within ≤500 ms.
- **Dependencies:** MediaPipe Pose Landmarker (`VIDEO` mode), OpenCV frame quality gate, Calibration engine.

### FR-02: Push-Up Form Validation
- **Objective:** Evaluate biomechanical alignment and range of motion across key joints using configurable category rules.
- **User Story:** *As a user, I want my form checked on every rep so bad form is flagged instead of counted.*
- **Functional Behavior:** On every tracked frame, the Movement Analysis Engine evaluates:
  1. Left/right elbow flexion angle (`shoulder–elbow–wrist`).
  2. Shoulder abduction / elbow flare angle (`hip–shoulder–elbow`).
  3. Wrist-under-shoulder horizontal alignment offset.
  4. Torso/plank alignment angle (`shoulder–hip–ankle` or `shoulder–hip–knee` for Knee Push-Ups) to detect **hip sag** or **hip pike**.
  5. Chest depth ratio (descent relative to arm length / upper-arm horizontal alignment).
  6. Top lockout elbow extension (`>= threshold`, typically `160°–165°`).
  7. Movement tempo & descent/ascent symmetry.
- **Inputs & Outputs:** Inputs: smoothed 2D/3D landmarks + active variation rule profile. Outputs: per-frame `FormEvaluation` (`qualityScore 0–100`, `activeViolations[]`, `jointStatuses` OK/WARN/ERROR).
- **Business Rules:** Thresholds are data-driven per category (`src/lib/vision/categoryRules.ts`); each violation has a severity (`warning` vs `rejection`) and hysteresis band to avoid flicker.
- **Edge Cases:** Side-profile occlusion of far-side arm; engine uses higher-confidence near-side landmarks with clear indicator instead of penalizing occluded far arm.
- **Acceptance Criteria:** Insufficient bottom depth (`elbowAngle > bottomMaxAngle`), severe hip sag (`hipAngle < 155°`), or incomplete top lockout (`elbowAngle < 158°`) prevents rep acceptance.
- **Dependencies:** Landmark smoother (One-Euro Filter), Movement Analysis Engine.

### FR-03: Real-Time Form Correction
- **Objective:** Provide immediate, actionable visual, textual, and optional audio feedback when form breaks down.
- **User Story:** *As an athlete mid-set, I want concise, immediate corrections when my hips drop or depth is shallow so I can fix my next rep right away.*
- **Functional Behavior:** Surfaces the highest-priority active coaching cue in high-contrast HUD banners and optional Web Speech API / Web Audio chime feedback, rate-limited (cool-down ≥2.0 s per cue) to prevent overlapping noise.
- **Standardized Cues:**
  - *"Keep your hips aligned with your shoulders."* (Hip sag)
  - *"Lower your chest further."* (Insufficient bottom depth)
  - *"Your elbows are flaring too much."* (Excessive shoulder abduction)
  - *"Keep your wrists aligned beneath your shoulders."* (Wrist drift)
  - *"Extend your arms fully at the top."* (Incomplete lockout)
  - *"Maintain a straight body position."* (Hip pike / torso bend)
  - *"Hold camera position — tracking confidence low."* (Occlusion / blur / low light)
- **Inputs & Outputs:** Inputs: `FormEvaluation` violations + audio/speech settings. Outputs: prioritized HUD feedback pill, canvas highlight color, speech utterance / tone.
- **Business Rules:** Max 1 primary textual cue and 1 audio cue at a time; critical safety/tracking-uncertainty warnings outrank minor form tips.
- **Edge Cases:** Rapid alternating violations; resolved via 600 ms stability window & 2,000 ms cooldown.
- **Acceptance Criteria:** Triggered violation updates HUD within ≤100 ms of rule breach and speaks/chimes only when audio coaching is enabled.
- **Dependencies:** FR-02, Web Speech API / Web Audio API.

### FR-04: Live Camera Overlay
- **Objective:** Render an unambiguous, distraction-free biomechanical HUD directly over the live camera feed.
- **User Story:** *As a user exercising on the floor, I want large readable rep numbers, a live skeleton, and a reference posture overlay I can see from across the room.*
- **Functional Behavior:** Layered `<canvas>` synchronized via `requestAnimationFrame` renders:
  - AI-detected skeleton lines & joint dots color-coded by status (`emerald` valid, `amber` caution, `rose` violation, `slate` low visibility).
  - Semi-transparent **Reference Posture Ghost Skeleton** aligned to the user's shoulder/hip scale showing ideal target depth/plank line for the detected variation.
  - Real-time **Elbow Angle Arc Gauge** near the active elbow joint.
  - Highlighted warning rings around problematic joints (e.g., sagging hips or flared elbows).
  - Oversized live repetition counter (tabular numerals), detected category badge + confidence %, and live form quality bar (0–100).
- **Inputs & Outputs:** Inputs: `TrackingFramePacket`, UI overlay preferences (show ghost, show angles, mirror mode). Outputs: 60 FPS canvas composite over `<video>`.
- **Business Rules:** Overlay graphics must remain readable at 2–3 meters distance; non-color icons/labels accompany red/amber/green states for colorblind accessibility.
- **Edge Cases:** Mirrored front-facing webcam vs non-mirrored rear camera; canvas transform respects `mirrorVideo` setting consistently across video and landmarks.
- **Acceptance Criteria:** Zero React DOM re-renders per raw frame for skeleton drawing (drawn directly on Canvas2D via `useRef`); React HUD telemetry updates smoothly via throttled/state-transition updates.
- **Dependencies:** Canvas2D overlay renderer, Web Worker tracking stream.

### FR-05: Repetition Validation State Machine
- **Objective:** Count only complete, form-verified movement cycles with deterministic phase transitions and explicit rejection explanations.
- **User Story:** *As a user, I want every full push-up counted reliably and rejected reps explained clearly so I trust my score.*
- **Functional Behavior:** Implements a 6-phase state machine (`READY`, `STARTING_POSITION`, `DESCENDING`, `BOTTOM_POSITION`, `ASCENDING`, `LOCKOUT_CHECK`) plus `UNCERTAIN_TRACKING`.
- **Inputs & Outputs:** Inputs: smoothed joint angles, confidence scores, elapsed timestamps, category rules. Outputs: `RepStateSnapshot`, `CompletedRepEvent` (valid or rejected with `rejectionReason` & `correctiveTip`).
- **Business Rules:** A rep increments official counts ONLY when it visits `STARTING_POSITION -> DESCENDING -> BOTTOM_POSITION -> ASCENDING -> LOCKOUT_CHECK` with acceptable form quality (`>= 60`) and zero rejection-grade violations.
- **Edge Cases:** Pausing at bottom, bouncing too fast (<200 ms cycle), tracking drop mid-rep (`UNCERTAIN_TRACKING` pauses evaluation and notifies user without silently accepting or falsely rejecting).
- **Acceptance Criteria:** Full state transition unit tests pass across valid, shallow, sagging, incomplete-lockout, explosive, and occluded sequences.
- **Dependencies:** FR-02, FR-06.

### FR-06: 10-Category Automatic Classification
- **Objective:** Automatically identify which of the 10 push-up categories is being performed and attribute verified reps accordingly.
- **Supported Categories:**
  1. Standard Push-Up (1.0x XP)
  2. Wide Push-Up (1.1x XP)
  3. Narrow / Close-Grip Push-Up (1.2x XP)
  4. Diamond Push-Up (1.4x XP)
  5. Incline Push-Up (0.8x XP)
  6. Decline Push-Up (1.35x XP)
  7. Knee Push-Up (0.7x XP)
  8. Archer Push-Up (1.75x XP)
  9. Pike Push-Up (1.5x XP)
  10. Explosive Push-Up (1.85x XP)
- **Business Rules:** Never force pre-selection; use temporal sliding-window voting (last 10 frames) + confidence hysteresis. If top class probability `< 0.62` or margin over 2nd class `< 0.12` (e.g., due to pure side-view making Wide vs Standard indistinguishable), display `"Uncertain Variation"` with guidance to adjust camera to ~45° and log to uncategorized/pending review or prompt confirmation only at summary—never silently misclassify.
- **Dependencies:** 2D + 3D World Landmarks, Camera Orientation Estimator.

### FR-07 to FR-11: Gamification, Activity, Reminders & Leaderboards
- **FR-07 Ranking & Power Tiers:** Per-category XP & ranks plus weighted Overall Power Score across 9 tiers (`Beginner` to `Legend`). Anti-farming caps (max XP-eligible reps per hour/day + confidence weighting + strict rejection of unverified reps).
- **FR-08 Achievements & Milestones:** Per-category milestones (`10, 20, 50, 100, 250, 500, 1000` verified reps) + 7 global achievements (`First Successful Session`, `7-Day Consistency`, `30-Day Consistency`, `Personal Best`, `Perfect Form Streak`, `Push-Up Variety Master`, `Total 1,000 Verified Push-Ups`). Displays `locked`, `in_progress`, and `completed` states with progress bars and unlock toast/modal animations.
- **FR-09 GitHub-Style Contribution Graph:** 52-week daily heatmap (intensity levels 0–4), weekly/monthly/yearly totals, current & longest streak, total active days, category filter, and clickable day detail drawer showing exact sessions on that date.
- **FR-10 Smart Reminders & Alarms:** One-time, Daily, Custom scheduled, and Interval-based (e.g., *"10 push-ups every 60 min"*). Configurable start/end window, active days, rest period cooldown, quiet hours, browser Notification API + in-app alarm banner/chime, with *Start Workout*, *Snooze (10m)*, and *Dismiss* actions.
- **FR-11 Leaderboards:** Overall + per-category rankings; Global, Friends, Weekly, Monthly, and All-Time filters; deterministic scoring using verified reps × difficulty × form-quality factor so spam/bad-form farming yields zero rank gain.

---

## 6. Non-Functional Requirements

| Category | Requirement (Proposed Targets Where Benchmarkable) |
|---|---|
| **Inference Architecture** | Non-blocking Web Worker pipeline using `ImageBitmap` zero-copy transfer (`postMessage(..., [bitmap])`) |
| **Performance (Proposed)** | Desktop: ≥24–30 FPS inference, ≤50 ms frame pipeline; Mobile: ≥18–24 FPS, ≤85 ms pipeline; 60 FPS Canvas2D overlay |
| **Adaptive Resolution** | Auto-scale processing buffer (`640×360` default, stepping down to `480×270` if frame time >45 ms, up to `960×540` on fast GPUs) |
| **Offline-First Resilience** | Self-hosted MediaPipe WASM (`public/wasm/mediapipe/`), local `.task` model (`public/models/pose_landmarker_lite.task`), local OpenCV (`public/vendor/opencv/opencv.js`), IndexedDB session/profile persistence |
| **Resource Lifecycle** | Explicit cleanup of `MediaStreamTrack.stop()`, `imageBitmap.close()`, `cv.Mat.delete()`, `PoseLandmarker.close()`, and `worker.terminate()` on navigation/unmount (Next.js `<Activity>` safe) |
| **Compatibility** | Chrome 115+, Edge 115+, Firefox 120+ (CPU fallback if WebGL2 OffscreenCanvas unavailable), Safari 16.4+ |
| **Accessibility** | WCAG 2.1 AA contrast (`≥4.5:1`), `aria-live` announcements, non-color status badges, full keyboard navigation |

---

## 7. Complete User Journeys

### Journey 1: First-Time User -> Calibration -> Live AI Session -> Summary
1. User opens `/` or `/onboarding` -> reviews 3-step intro + privacy pledge ("100% local video processing").
2. Creates athlete profile (`/profile` / onboarding step) -> grants camera permission with explicit MediaPipe metrics consent disclosure.
3. Enters `/calibration` -> OpenCV inspects room brightness & focus; MediaPipe verifies full-body visibility and recommends ~45° angled camera placement.
4. Enters `/track` -> drops into push-up stance -> AI auto-detects `Standard Push-Up` -> counts 12 verified reps, rejects 2 shallow/hip-sag reps with real-time HUD + audio cues.
5. Taps *Finish Workout* (or rests/stands up -> auto-pause prompt) -> views `/summary/[sessionId]` showing verified reps, rejected breakdown, average form quality score, XP gained, tier progress, and unlocked achievements.

### Journey 2: Interval Desk Reminder -> Quick Micro-Set
1. User configures *"10 push-ups every 60 min, 09:00–18:00 Mon–Fri, 15 min rest cooldown"* in `/reminders`.
2. Reminder fires via Web Notification / active in-app banner -> user clicks **Start Workout**.
3. Lands straight on `/track?targetReps=10` -> performs 10 Diamond Push-Ups -> auto-classified as `Diamond Push-Up` (1.4x XP) -> returns to work with heatmap cell updated.

```mermaid
sequenceDiagram
    participant U as User / Camera
    participant UI as Main Thread (Canvas HUD)
    participant W as Vision Web Worker
    participant CV as OpenCV.js + MediaPipe
    participant SM as Rep State Machine & Validator
    participant DB as IndexedDB Store

    U->>UI: Video Frame (requestVideoFrameCallback / rAF)
    UI->>W: createImageBitmap + postMessage [transferable]
    W->>CV: OpenCV luminance/blur check + MediaPipe detectForVideo()
    CV-->>W: 33 Normalized + 3D World Landmarks + EnvMetrics
    W->>W: One-Euro Filter + Angle/Velocity Kinematics
    W-->>UI: TrackingFramePacket
    UI->>SM: Evaluate Variation + Form Rules + Rep Phase
    SM-->>UI: Rep Valid/Rejected + Corrective Cue + Reference Ghost
    UI->>UI: Draw Canvas2D Skeleton & HUD (Zero React Frame Thrash)
    UI->>DB: Persist Verified Session, XP, Heatmap & Achievements
```

---

## 8. Information Architecture & 9. Screen-by-Screen Requirements

All 17 required screens are first-class routes in the Next.js App Router:

| # | Screen | Route | Primary Purpose & Key States |
|---|---|---|---|
| 1 | Onboarding & Introduction | `/onboarding` | Value prop, how 45° camera tracking works, privacy notice, quick-start CTA |
| 2 | User Registration & Profile Setup | `/profile` (setup mode & full profile) | Athlete handle, experience level, training goal, avatar badge, local profile creation |
| 3 | Camera Permissions & Setup | `/track` & `/calibration` | Explicit permission request, device selector (front/rear/external webcam), denied/no-camera recovery |
| 4 | Camera Positioning & Calibration | `/calibration` | Live framing silhouette guide, OpenCV lighting/blur meter, MediaPipe landmark checklist, angle recommendation |
| 5 | Live AI Push-Up Tracking | `/track` | Distraction-free full-bleed camera + Canvas2D skeleton, reference ghost, angle arcs, giant rep counter, auto-category badge, form quality bar, audio toggle, pause/finish + Simulator Mode for testing without webcam |
| 6 | Workout Completion Summary | `/summary/[sessionId]` | Verified vs rejected reps, rejection reasons breakdown, form quality score, XP/tier progress, category breakdown, newly unlocked achievements |
| 7 | Main Dashboard | `/` | Primary CTA *Start AI Camera Tracking*, total verified push-ups, today's reps, active streak, Power Tier card, category progress bars, recent achievements, 7-day activity sparkline |
| 8 | Push-Up Category Explorer | `/categories` | Grid of all 10 push-up variations with difficulty rating, XP multiplier, user's verified count & category rank |
| 9 | Individual Category Details | `/categories/[slug]` | Biomechanical form rules, optimal camera angle, target muscle focus, personal best, category milestones, category leaderboard preview, recent history |
| 10 | Achievement Center | `/achievements` | Filterable tabs (*All*, *Completed*, *In Progress*, *Locked*), per-category 10–1,000 milestones + 7 global achievements with progress bars |
| 11 | Overall Ranking & Power Tiers | `/ranks` | 9-tier ladder (*Beginner* -> *Legend*), exact Power Score breakdown (Volume × Difficulty × Quality × Consistency), per-category rank cards |
| 12 | Category-Specific Leaderboards | `/leaderboards` | Overall + 10 category filters, *Global / Friends* scope, *Weekly / Monthly / All-Time* timeframe, anti-farming verification badge |
| 13 | GitHub-Style Activity Calendar | `/activity` | 52-week contribution heatmap, intensity legend, category filter, streak stats, clickable date inspection panel |
| 14 | Workout History | `/history` | Chronological session log with search/category filter, duration, verified/rejected count, average quality score, link to `/summary/[sessionId]` |
| 15 | Reminder & Alarm Settings | `/reminders` | Create/edit One-Time, Daily, Custom, and Interval reminders; rep goal, start/end hours, active days, quiet hours, rest periods, test alarm trigger with Start/Snooze/Dismiss |
| 16 | User Profile & Statistics | `/profile` | Lifetime biomechanics summary, personal bests, consistency stats, category mastery radar/bars, edit handle/goals |
| 17 | Settings & Privacy Controls | `/settings` | AI model delegate (`Auto GPU/CPU`), resolution preset, confidence thresholds, mirror video, voice/audio coaching, MediaPipe telemetry consent toggle, JSON data export, full data wipe / account deletion |

---

## 10. AI, Computer Vision & Real-Time Body Tracking Specifications

### 10.1 Technology Evaluation & Tradeoff Comparison

| Technology | Pose Accuracy | Browser / Device Compatibility | Typical Latency (Proposed/Observed) | Privacy & Offline Capability | Implementation Complexity | Verdict |
|---|---|---|---|---|---|---|
| **MediaPipe Pose Landmarker (`@mediapipe/tasks-vision` v1.4.0)** | High (33 2D + 3D metric world landmarks via BlazePose GHUM 3D) | Broad (WebGL2 GPU via `OffscreenCanvas` + WASM SIMD CPU fallback) | Low (on-device WASM/WebGL) | Video 100% local; model/WASM self-hostable; note MediaPipe SDK telemetry notice | Low-Medium | **Selected (Primary Pose Engine)** |
| **OpenCV.js (`@techstark/opencv-js` v5.0.0)** | N/A for 3D skeletal pose without external DNN weights | Broad (WASM in Web Worker) | Very low (<5 ms on 320×180 ROI) | 100% local, zero telemetry | Medium (manual `cv.Mat.delete()` heap management) | **Selected (Image Quality, Exposure, Blur & Motion Engine)** |
| **TensorFlow Lite / MoveNet (TF.js WebGL)** | Good for 17 2D keypoints, lacks native 3D metric world coordinates | Good on WebGL, slower CPU fallback | Low-Medium | 100% local | Medium | Rejected: 17 keypoints omit heel/foot-index & 3D world metrics helpful for incline/decline/plank depth |
| **ONNX Runtime Web** | Depends on self-exported model weights (e.g. RTMPose) | WebGPU/WASM maturing; larger custom bundle & post-processing code | Medium | 100% local | High (custom anchor/NMS/pre-post pipelines) | Rejected for Phase 1: higher maintenance vs official MediaPipe `.task` |
| **Server-Side WebRTC / Cloud Inference** | High (GPU server) | Requires stable high-bandwidth uplink | High (network RTT + encoding) | Poor: streams user video off-device | High | Rejected: violates local-first privacy & offline goals |

### 10.2 Confirmed Capabilities vs Proposed Capabilities
- **Confirmed MediaPipe Pose Landmarker Capabilities** (verified from `@mediapipe/tasks-vision@1.4.0` package & model card):
  - Outputs **33 2D/3D normalized image landmarks** (`x, y, z, visibility, presence`) and **33 3D metric world landmarks** (`x, y, z` in meters centered at hip midpoint).
  - Supports `IMAGE` and `VIDEO` running modes (`detectForVideo(imageSource, timestampMs)`), configurable `numPoses`, `minPoseDetectionConfidence`, `minPosePresenceConfidence`, `minTrackingConfidence`, and `GPU` (with `OffscreenCanvas`) or `CPU` delegates.
  - Licensed under **Apache License 2.0**.
- **Proposed Capabilities Requiring Empirical Validation Across User Cohorts:**
  - Heuristic & temporal classification across all 10 push-up variations from monocular 2D/3D landmarks (especially subtle hand-width distinctions like Standard vs Narrow vs Diamond from pure side profiles).
  - Biomechanical form violation thresholds (shoulder flare angles, hip sag angles, depth thresholds) calibrated across varying body proportions and camera heights.
  - Proposed engineering FPS/latency targets until measured across representative desktop/mobile test hardware.

### 10.3 Extended Body-Tracking Engine Architecture (Requirements A–I)

#### A. Advanced Tracking Intelligence
- **Landmark Smoothing & Jitter Reduction:** Every landmark coordinate `(x, y, z)` and world coordinate passes through a **One-Euro Filter** (`minCutoff = 1.4 Hz`, `beta = 0.08`, `dCutoff = 1.0 Hz`) which aggressively suppresses static jitter at rest/lockout while adapting cutoff upward during fast concentric or explosive push-ups to prevent phase lag.
- **Occlusion & Temporary Landmark Loss:** Per-landmark `visibility` and `presence` scores are tracked. Brief visibility drops (`<= 350 ms`) decay smoothly using the last valid landmark velocity-damped estimate marked `isInterpolated: true`. Loss exceeding 350 ms on critical joints flips `trackingStatus` to `OCCLUDED` / `UNCERTAIN`, pausing rep validation without fake accepts or unfair rejections.
- **Configurable Confidence Thresholds:** Exposed via `TrackingEngineConfig`: `minPoseDetectionConfidence` (default `0.55`), `minPosePresenceConfidence` (default `0.55`), `minTrackingConfidence` (default `0.55`), `jointVisibilityThreshold` (default `0.50`).
- **Tracking Continuity & Spatial Track IDs:** When `numPoses > 1`, an IoU / torso-centroid nearest-neighbor matcher assigns stable `trackId` identifiers across consecutive frames and locks onto the primary active athlete (`primaryTrackId`), preventing background passersby from hijacking an active set.
- **Three-Layer Separation:**
  1. *Body Detection & Frame Acquisition* (Camera stream + OpenCV frame checks + MediaPipe detector)
  2. *Landmark Tracking & Filtering* (One-Euro smoothing, occlusion decay, `trackId` continuity -> emits `TrackingFramePacket`)
  3. *Movement Interpretation* (Kinematics, category classifier, form validator, rep state machine — completely decoupled from UI).

#### B. Movement Analysis Engine
- Computes joint angles (left/right elbow flexion, shoulder flare, hip/plank alignment, knee flexion), normalized geometric ratios (hand-width / shoulder-width, wrist-to-shoulder vertical offset, torso pitch angle relative to horizontal, hip-to-ankle slope for Incline/Decline/Pike, left-right elbow asymmetry for Archer), vertical shoulder velocity & peak acceleration (for Explosive Push-Ups), and maintains a configurable multi-frame sliding temporal buffer (`30 frames`).
- **Non-Clinical Disclaimer:** All joint angles and velocities are **monocular computer-vision estimates** for fitness coaching and must never be presented as clinically calibrated goniometry or medical diagnostics.

#### C. Camera Calibration & Environment Diagnostics (OpenCV.js Integration)
OpenCV.js (`cv.Mat` on downscaled 320×180 grayscale frames inside the Web Worker, with strict `try { ... } finally { mat.delete(); }` cleanup) computes real-time environment telemetry:
- **Luminance & Exposure (`mean`, `stdDev`):** Detects severe underexposure (`meanLuma < 42`), overexposure (`meanLuma > 228`), and flat contrast (`lumaStdDev < 18`).
- **Focus / Motion Blur (`cv.Laplacian` variance):** Flags excessive blur (`laplacianVar < 35`) that degrades wrist/elbow localization.
- **Background Motion / Camera Shake (`cv.absdiff` frame delta):** Detects shaky handheld phones or heavy background distraction during calibration.
- **Camera Angle & Framing Check:** Estimates user camera perspective (`side`, `angled_45`, `front`, `unknown`) from shoulder-to-shoulder span relative to torso length, guiding the user toward the recommended **45-degree front-angled view** where both hand spacing (for Standard/Wide/Close/Diamond/Archer) and torso depth/plank alignment are observable.

#### D. Performance & Resource Management
- **Decoupled Loops:** Camera acquisition + worker inference (`detectForVideo` + OpenCV diagnostics) runs asynchronously off the main thread while Canvas2D overlay rendering runs smoothly at display refresh rate via `requestAnimationFrame`.
- **GPU with Automatic CPU Fallback:** Worker attempts `PoseLandmarker` creation with `delegate: "GPU"` + internal `OffscreenCanvas`; if WebGL2 fails or throws in restricted browsers, it catches cleanly and retries `delegate: "CPU"`, recording `activeDelegate` in telemetry.
- **Adaptive Resolution:** Starts at `640×360` worker frame size; if rolling average inference exceeds `45 ms` for 20 consecutive frames, steps down to `480×270`; if `< 18 ms`, allows `960×540` when high precision is selected.
- **Zero Memory Leaks:** Every transferred `ImageBitmap` is closed via `.close()` in `finally`; every `cv.Mat` and `PoseLandmarkerResult` is explicitly freed; `useEffect` teardown stops all `MediaStreamTrack`s, closes `PoseLandmarker`, and terminates the worker (critical under Next.js 16 `<Activity>` hidden route transitions).

#### E. Standardized Tracking Data Contract (`TrackingFramePacket`)
```ts
export interface LandmarkPoint {
  index: number;
  x: number; // normalized [0..1]
  y: number; // normalized [0..1]
  z: number;
  visibility: number;
  presence: number;
  isInterpolated: boolean;
}

export interface EnvironmentDiagnostics {
  meanLuminance: number;     // 0-255 (OpenCV)
  contrastStdDev: number;    // 0-128 (OpenCV)
  blurVariance: number;      // Laplacian variance (OpenCV)
  cameraMotionScore: number; // Frame diff % (OpenCV)
  lightingStatus: "good" | "too_dark" | "too_bright" | "low_contrast";
  sharpnessStatus: "sharp" | "blurry";
  openCvActive: boolean;
}

export interface MovementMetrics {
  leftElbowAngleDeg: number | null;
  rightElbowAngleDeg: number | null;
  activeElbowAngleDeg: number | null;
  bodyAlignmentAngleDeg: number | null; // shoulder-hip-ankle (or knee)
  shoulderFlareDeg: number | null;
  torsoPitchDeg: number | null;         // 0 = horizontal plank, >25 = incline/pike
  handToShoulderWidthRatio: number | null;
  wristVerticalOffsetNorm: number | null;
  asymmetryIndex: number | null;        // |leftElbow - rightElbow| / 180
  shoulderVerticalVelocity: number;     // normalized units/sec
  chestDepthRatio: number;              // 0 (top) to 1 (bottom)
  estimatedCameraView: "side" | "angled_45" | "front" | "unknown";
}

export type TrackingStatus =
  | "initializing"
  | "no_person"
  | "partial_occlusion"
  | "low_confidence"
  | "ready"
  | "tracking";

export interface TrackingFramePacket {
  frameId: number;
  timestampMs: number;
  trackId: string | null;
  detectedPersonCount: number;
  trackingStatus: TrackingStatus;
  confidenceScore: number; // 0..1
  landmarks: LandmarkPoint[]; // 33 smoothed normalized landmarks
  worldLandmarks: LandmarkPoint[]; // 33 metric world landmarks (meters)
  environment: EnvironmentDiagnostics;
  metrics: MovementMetrics;
  telemetry: {
    fps: number;
    inferenceLatencyMs: number;
    openCvLatencyMs: number;
    delegate: "GPU" | "CPU" | "SIMULATOR";
    processingWidth: number;
    processingHeight: number;
  };
}
```

#### F. Model & Dependency Management
- `@mediapipe/tasks-vision@1.4.0` (Apache-2.0): WASM assets staged locally in `public/wasm/mediapipe/` (`vision_wasm_internal.js/.wasm`, `vision_wasm_module_internal.js/.wasm`).
- `pose_landmarker_lite.task` (5,777,746 bytes, FP16 BlazePose GHUM 3D, Apache-2.0): staged locally in `public/models/pose_landmarker_lite.task` so zero runtime model downloads fail offline; optional upgrade path to `pose_landmarker_full.task` cached via browser Cache API.
- `@techstark/opencv-js@5.0.0-release.1` (Apache-2.0): browser UMD bundle staged in `public/vendor/opencv/opencv.js` (13,298,869 bytes) and loaded inside the Web Worker (`fetch` + scoped evaluation / `importScripts`) without Node polyfill conflicts under Next.js Turbopack.

---

## 11. Push-Up Recognition & Auto-Classification Logic

### 11.1 Category Classification Matrix

| # | Category | Key Geometric & Kinematic Signals | Best Camera View | Diff. | XP Mult |
|---|---|---|---|---|---|
| 1 | **Standard Push-Up** | Hand/shoulder width ratio `0.95–1.45`, plank pitch `-10°..+12°`, straight knee (`>155°`), symmetric elbows | 45° / Side | 1.0 | 1.0x |
| 2 | **Wide Push-Up** | Hand/shoulder width ratio `> 1.50`, increased shoulder abduction (`50°–75°`) | 45° / Front | 1.15 | 1.1x |
| 3 | **Narrow / Close-Grip** | Hand/shoulder width ratio `0.55–0.92`, tucked elbows (`flare < 32°`) | 45° / Front | 1.25 | 1.2x |
| 4 | **Diamond Push-Up** | Hand/shoulder width ratio `< 0.50`, wrists nearly touching under sternum | 45° / Front | 1.45 | 1.4x |
| 5 | **Incline Push-Up** | Body pitch `+15°..+45°` (shoulders significantly higher than ankles), straight body line | Side / 45° | 0.80 | 0.8x |
| 6 | **Decline Push-Up** | Body pitch `-12°..-40°` (ankles elevated above shoulders), straight body line | Side / 45° | 1.35 | 1.35x |
| 7 | **Knee Push-Up** | Hip-knee-ankle bend `< 130°` with knees near floor line (`kneeY >= hipY`) while torso remains straight (`shoulder-hip-knee > 158°`) | Side / 45° | 0.70 | 0.7x |
| 8 | **Archer Push-Up** | Wide hand span (`> 1.45`) + sustained elbow asymmetry (`|leftElbow - rightElbow| > 32°`) at bottom phase | 45° / Front | 1.75 | 1.75x |
| 9 | **Pike Push-Up** | Inverted V-shape: hip angle (`shoulder-hip-ankle`) `< 115°` with hips elevated significantly above shoulders (`hipY < shoulderY - 0.08`) | Side / 45° | 1.55 | 1.5x |
| 10 | **Explosive Push-Up** | Standard/wide base + concentric vertical shoulder velocity spike (`> 1.1 norm/s`) + transient wrist lift/airtime peak at top | Side / 45° | 1.85 | 1.85x |

### 11.2 Honest Camera-Angle & Uncertainty Handling
- From a pure **side profile** (`estimatedCameraView === "side"`), lateral hand spacing (`Standard` vs `Wide` vs `Narrow` vs `Diamond`) is foreshortened and unobservable.
- When `estimatedCameraView === "side"` and hand-width confidence is low, the classifier explicitly avoids guessing between Wide/Narrow/Diamond: if torso/knee/hip signals cleanly indicate `Incline`, `Decline`, `Knee`, or `Pike`, it emits that class; otherwise it emits `Standard` only if user confirms side-view default OR emits `uncertain` with prompt *"Angle camera ~45° to auto-detect hand-width variations"*.

---

## 12. Form Validation Rules (Configurable Engine)

| Rule Key | Measured Metric | Standard Threshold | Tolerance / Hysteresis | Corrective Feedback | Severity |
|---|---|---|---|---|---|
| `hip_sag` | `shoulder–hip–ankle` (or knee) angle below plank | `>= 152°` (`warnPlankAlignmentDeg: 152–155°`), reject `< 138°` (`136°–138°` across variations, `58°` Pike) | Tolerance hysteresis, `250 ms` sustain | "Keep your hips aligned with your shoulders." | Reject if `<138°` |
| `hip_pike` | Elevated hips (non-Pike variations) | `<= 198°` (warn `> 194°`, reject `> 208°`) | `±3°` hysteresis | "Maintain a straight body position." | Warning / Reject if `>208°` |
| `chest_depth` | Bottom `activeElbowAngleDeg` & relative ROM drop | `<= 118°–122°` (`+6°` front-view tolerance up to `124°`), or `>= 40°` flexion drop + `>= 0.36` chest drop (`<= 128°`) | Perspective & speed tolerant bottom check | "Lower chest slightly further." | Reject shallow half-reps (`>= 22°` drop & `< 140°`) |
| `top_lockout` | Top `activeElbowAngleDeg` | `>= 146°–148°` | Smooth top extension tolerance | "Extend arms more fully at the top." | Reject |
| `elbow_flare` | `hip–shoulder–elbow` abduction angle | `<= 64°–86°` by variation (`maxShoulderFlareDeg`) | `±4°` | "Your elbows are flaring too much." | Warning / Quality penalty |
| `wrist_alignment` | Horizontal wrist vs shoulder drift | `<= 0.14` torso-normalized units (Standard/Narrow) | Evaluated in start/bottom | "Keep your wrists aligned beneath your shoulders." | Warning / Quality penalty |

---

## 13. Repetition Counting State Machine

```mermaid
stateDiagram-v2
    [*] --> STANDBY
    STANDBY --> STARTING_POSITION: Horizontal/semi-horizontal push-up stance & lockout >= 148°
    STARTING_POSITION --> DESCENDING: Elbow flexion drops < 137°–138° (downward velocity)
    DESCENDING --> BOTTOM_POSITION: Elbow <= 118°–122° (+6° front tolerance) or relative ROM >= 40° (<= 128°)
    DESCENDING --> STARTING_POSITION: Meaningful half-rep (>= 22° drop & < 140°) aborted -> Reject ("Insufficient depth"); tiny wobbles ignored
    BOTTOM_POSITION --> ASCENDING: Elbow increases +6° from minBottomAngle
    ASCENDING --> LOCKOUT_CHECK: Elbow >= 146°–148°
    LOCKOUT_CHECK --> VALID_REP: Quality >= 45 (severe floor 40%) & no severe form collapse
    LOCKOUT_CHECK --> REJECTED_REP: Rejection error (severe hip sag / shallow half-rep / incomplete lockout)
    VALID_REP --> STARTING_POSITION: Sticky 2.6s confirmation banner
    REJECTED_REP --> STARTING_POSITION: Sticky 2.8s rejection reason + fix tip
    STANDBY --> UNCERTAIN_TRACKING: Confidence < threshold or occlusion > 350ms
    STARTING_POSITION --> UNCERTAIN_TRACKING: Tracking lost
    DESCENDING --> UNCERTAIN_TRACKING: Tracking lost
    BOTTOM_POSITION --> UNCERTAIN_TRACKING: Tracking lost
    ASCENDING --> UNCERTAIN_TRACKING: Tracking lost
    UNCERTAIN_TRACKING --> STANDBY: Confidence restored (safe reset, no false count)
```

---

## 14. Gamification & Ranking Formulas

- **Per-Rep Form Quality Score ($Q_{\text{rep}} \in [0, 100]$):**
  - Base `100` minus weighted penalties: depth shortfall (`0–30`), plank alignment deviation (`0–25`), lockout shortfall (`0–20`), elbow flare (`0–15`), wrist drift (`0–10`).
  - Only reps passing validation (`valid === true`, `Q_rep >= 45`, severe form floor `40%`) count toward official totals and XP.
- **XP Per Verified Rep:**
  $$\text{XP}_{\text{rep}} = \text{round}\left(10 \times M_{\text{category}} \times \left(0.65 + 0.55 \times \frac{Q_{\text{rep}}}{100}\right)\right)$$
  where $M_{\text{category}} \in [0.70, 1.85]$ is the category difficulty multiplier.
- **Category Rank Score:** $\text{CategoryScore}_c = \sum_{\text{verified reps in } c} \text{XP}_{\text{rep}}$.
- **Overall Power Score:**
  $$\text{PowerScore} = \text{round}\left(\text{TotalXP} \times \left(1 + 0.015 \times \min(\text{ActiveStreakDays}, 30)\right) \times \left(0.85 + 0.25 \times \frac{\text{AvgFormQuality}}{100}\right)\right) + (150 \times \text{CompletedAchievements})$$
- **9 Power Tiers:**
  1. **Beginner:** `0 – 499` Power Score
  2. **Bronze:** `500 – 1,499`
  3. **Silver:** `1,500 – 3,499`
  4. **Gold:** `3,500 – 7,499`
  5. **Platinum:** `7,500 – 14,999`
  6. **Diamond:** `15,000 – 27,499`
  7. **Master:** `27,500 – 44,999`
  8. **Elite:** `45,000 – 74,999`
  9. **Legend:** `75,000+`
- **Anti-Farming Safeguards:**
  - Minimum physical rep duration (`>= 280–360 ms` across supported variations).
  - Unverified / low-confidence frames pause state machine (`UNCERTAIN_TRACKING`).
  - Daily diminishing XP cap after `250` verified reps/day (`50%` XP beyond 250, `10%` beyond 500) while still recording true reps in history.
  - Leaderboard entries carry a `verifiedConfidenceAvg` audit metric.

---

## 15. Achievement Logic

- **Per-Category Milestones (×10 categories = 70 category achievements):** `10`, `20`, `50`, `100`, `250`, `500`, `1,000` verified reps per category.
- **Global Milestones (7 cross-category achievements):**
  1. `First Successful Session`: Complete ≥1 session with ≥1 verified rep.
  2. `7-Day Consistency`: Maintain a 7-day verified activity streak.
  3. `30-Day Consistency`: Maintain a 30-day verified activity streak.
  4. `Personal Best`: Set a new single-session verified rep record (after ≥1 prior session).
  5. `Perfect Form Streak`: Complete ≥10 consecutive verified reps with `Q_rep >= 90`.
  6. `Push-Up Variety Master`: Log ≥5 verified reps in at least 5 distinct push-up categories.
  7. `Total 1,000 Verified Push-Ups`: Accumulate 1,000 lifetime verified reps across all categories.

---

## 16. Database Schema & Entity Relationships

```mermaid
erDiagram
    USER_PROFILE ||--o{ WORKOUT_SESSION : logs
    USER_PROFILE ||--o{ REMINDER_SCHEDULE : configures
    USER_PROFILE ||--o{ USER_ACHIEVEMENT : earns
    WORKOUT_SESSION ||--o{ REP_RECORD : contains
    WORKOUT_SESSION }o--|| PUSHUP_CATEGORY : primary_category
    REP_RECORD }o--|| PUSHUP_CATEGORY : classified_as

    USER_PROFILE {
        string id PK
        string displayName
        string handle
        string experienceLevel
        int dailyGoalReps
        int powerScore
        string currentTier
        boolean telemetryConsent
        datetime createdAt
    }
    WORKOUT_SESSION {
        string id PK
        string userId FK
        datetime startedAt
        datetime endedAt
        int verifiedReps
        int rejectedReps
        float avgFormQuality
        int xpEarned
        string primaryCategorySlug
        json categoryBreakdown
    }
    REP_RECORD {
        string id PK
        string sessionId FK
        int repNumber
        string categorySlug
        boolean isValid
        string rejectionReason
        float formQualityScore
        float minElbowAngleDeg
        float avgPlankAngleDeg
        float classificationConfidence
        int durationMs
    }
    REMINDER_SCHEDULE {
        string id PK
        string type
        int intervalMinutes
        string timeOfDay
        int targetReps
        json activeDays
        string quietStart
        string quietEnd
        int restCooldownMinutes
        boolean enabled
    }
```

Local-first persistence stores normalized records in browser `IndexedDB` (`apexform_db` v1) with deterministic `localStorage` metadata mirror and export/import JSON schema ready for PostgreSQL / Prisma cloud synchronization.

---

## 17. API Specifications (Next.js App Router Route Handlers)

| Endpoint | Method | Purpose | Request / Response Contract |
|---|---|---|---|
| `/api/health` | `GET` | Service readiness & version check | Returns `{ status: "ok", version, localFirst: true, modelAsset: "/models/pose_landmarker_lite.task" }` |
| `/api/categories` | `GET` | Canonical push-up category catalog & form rules | Returns all 10 categories with thresholds, difficulty, XP multipliers |
| `/api/leaderboards` | `GET` | Deterministic competitive leaderboard query (`?category=all&scope=global&period=weekly`) | Merges authenticated user summary (optional header/query stats) with anti-farming ranked cohorts |
| `/api/sessions` | `GET`, `POST` | Validate & compute canonical server-verified session metrics / optional sync store | Validates rep durations, prevents impossible speeds, returns signed XP/tier computation |

---

## 18. System Architecture

```mermaid
flowchart LR
    Cam[WebRTC getUserMedia] --> Main[Main Thread Controller]
    Main -->|Zero-Copy ImageBitmap| Worker[Vision Web Worker]
    Worker --> OCV[OpenCV.js Engine: Luma, Contrast, Blur, Motion]
    Worker --> MP[MediaPipe PoseLandmarker: GPU/CPU WASM]
    OCV --> Fusion[Tracking Engine: One-Euro + Occlusion + Kinematics]
    MP --> Fusion
    Fusion -->|TrackingFramePacket| Main
    Main --> Canvas[60fps Canvas2D Skeleton & Ghost Overlay]
    Main --> Engine[Classifier + Validator + 6-State Rep Machine]
    Engine --> Store[IndexedDB + Local Store + Notification Scheduler]
```

---

## 19. Edge Cases & Error Handling

| Scenario | Detection | System Response |
|---|---|---|
| Camera permission denied | `NotAllowedError` from `getUserMedia` | Actionable browser permission instructions + Simulator Mode fallback |
| No camera hardware / webcam busy | `NotFoundError` / `NotReadableError` | Hardware troubleshooting guide + device switcher + Simulator Mode |
| Camera disconnected mid-set | `MediaStreamTrack.onended` | Pause active session cleanly, preserve verified reps so far, prompt reconnect |
| Dark room / backlit silhouette | OpenCV `meanLuminance < 42` or `contrastStdDev < 18` | Banner: *"Room too dark / low contrast — face a light source"* |
| Motion blur on fast reps | OpenCV `laplacianVar < 35` | Flag low sharpness; widen occlusion grace slightly without false rejects |
| Mid-rep occlusion / leaving frame | Critical landmark `visibility < 0.50` for `> 350 ms` | State moves to `UNCERTAIN_TRACKING`; notifies user; no false accept/reject |
| WebGL2 OffscreenCanvas unsupported | Worker GPU initialization throws | Seamless fallback to MediaPipe `delegate: "CPU"` + telemetry badge |
| Route switch during live camera | Next.js `<Activity>` / `useEffect` cleanup | Immediately stops video tracks, closes `PoseLandmarker`, terminates Worker |

---

## 20. Privacy, Security & Safety

- **Zero Video Retention:** Video frames stay strictly in volatile RAM/VRAM and are discarded immediately (`imageBitmap.close()`, `cv.Mat.delete()`).
- **Informed Consent & MediaPipe Telemetry Disclosure:** Per Google `@mediapipe/tasks-vision` privacy notice, the app informs users during camera onboarding and in `/settings` that MediaPipe Tasks processes video strictly on-device while SDK performance/utilization metrics may be reported by the library; users explicitly confirm consent before camera activation.
- **Data Ownership:** Users can export all workout history/metrics as JSON or trigger **Delete Account & Wipe Local Data** in `/settings`, clearing IndexedDB, `localStorage`, and caches.
- **Physical Safety Guardrails:** Coaching warns against locking elbows forcefully, stops short of pain, offers configurable rest periods/cooldowns, and pauses with fatigue/form-breakdown advice if 3 consecutive reps fail for hip sag.

---

## 21. Accessibility Requirements

- High-contrast dark tactical palette (`#05070B` canvas, `#0D1219` elevated surfaces, `#F8FAFC` text, `#10B981` valid emerald, `#F59E0B` caution amber, `#F43F5E` error rose).
- Oversized tabular numerals (`font-variant-numeric: tabular-nums`) on live rep count and timer.
- All status badges pair color with explicit icons + text labels.
- `aria-live="polite"` / `aria-live="assertive"` coaching region + optional Web Speech API voice coaching.
- Full keyboard accessibility across navigation, calibration, simulator controls, and modals.

---

## 22. MVP Scope & Development Roadmap

- **Phase 1 — MVP (Core Tracking):** Camera permissions, calibration, MediaPipe + OpenCV worker, Standard push-up state machine & form validation, live Canvas2D skeleton/ghost overlay, summary, history.
- **Phase 2 — Intelligent Recognition:** All 10 push-up auto-classifiers, category-specific validation rule matrix, advanced form cues, difficulty multipliers, category achievements.
- **Phase 3 — Gamification:** Category ranks, overall Power Score & 9 Power Tiers, GitHub-style 52-week contribution heatmap, anti-farming leaderboards.
- **Phase 4 — Engagement:** Smart interval & scheduled alarms with active/quiet hours, rest cooldowns, audio/speech coaching, profile/privacy controls, local/API export.

*Note: In this repository, Phases 1–4 are implemented together in an integrated, modular architecture.*

---

## 23. Acceptance Criteria & Test Scenarios

See [`docs/SETUP_AND_TESTING.md`](./SETUP_AND_TESTING.md) and [`docs/BODY_TRACKING_ARCHITECTURE.md`](./BODY_TRACKING_ARCHITECTURE.md) for repeatable unit tests, multi-frame synthetic sequence tests, browser E2E checks, and benchmark validation protocols.

### Verified Implementation Baseline (Repository Evidence)
- **Installed Stack:** `next@16.5.1`, `react@19.3.1`, `@mediapipe/tasks-vision@1.4.0`, `@techstark/opencv-js@5.0.0-release.1`, `lucide-react@1.91.0`, `vitest@5.1.2`.
- **Self-Hosted Vision Assets Verified:** `public/models/pose_landmarker_lite.task` (`5,777,746` bytes), `public/wasm/mediapipe/vision_wasm_internal.wasm` (`14,754,812` bytes), `public/vendor/opencv/opencv.js` (`13,298,869` bytes).
- **Automated Verification Suite:** 5 Vitest files / 33 automated tests covering One-Euro filtering, occlusion interpolation, spatial track ID continuity, real OpenCV 5.0.0 WASM frame luminance/Laplacian blur/motion checks, all 10 push-up categories + 4 rejection/uncertainty faults, XP/tier/achievement/heatmap math, reminder quiet-hour/cooldown logic, Next.js API routes, and React UI flows; plus strict TypeScript (`tsc --noEmit`), ESLint, and Next.js 16 production build across all 32 routes.
- **Unverified Hardware Scope:** Live webcam FPS/latency across physical desktop/mobile cameras and live interactive Chrome DevTools inspection remain unmeasured in this environment because host Chrome remote debugging was unavailable (`DevToolsActivePort` not active).

---

## 24. Technical Risks & Mitigation Strategies

1. **Monocular Camera Angle Ambiguity (Side vs Front):** *Mitigation:* Real-time camera perspective estimator guides user toward 45° angle and switches to `UNCERTAIN` when hand spacing is unobservable.
2. **OpenCV.js WASM Heap Exhaustion:** *Mitigation:* Dedicated `MatPool` / `try-finally .delete()` pattern inside Web Worker + periodic telemetry heap guard.
3. **React Main-Thread Re-Render Thrashing:** *Mitigation:* Raw 30 FPS skeleton packets draw directly to `<canvas>` via `useRef`; React state only updates on throttled UI snapshots (~10 Hz) or rep/state transitions.
4. **Explosive Push-Up Frame Drop / Blur:** *Mitigation:* Adaptive One-Euro velocity beta scaling + velocity peak detection + OpenCV blur awareness.
5. **Leaderboard & XP Farming:** *Mitigation:* Minimum rep duration enforcement, strict 6-state cycle requirement, confidence gating, and daily diminishing XP curves.
