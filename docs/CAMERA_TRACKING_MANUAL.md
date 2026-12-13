# ApexForm AI — Tracking Camera Setup & Instruction Manual

This manual explains how to position your device camera, light your workout area, frame your body, and get reliable automatic push-up recognition across all 10 movement categories.

---

## 1. Camera Positioning & Angle Guide

| Camera Angle | Recommended Use | What the AI Sees Clearly | Limitations |
|---|---|---|---|
| **45° Front-Side Angle (Recommended)** | **All 10 push-up categories** | Wrist spacing (`Standard`, `Wide`, `Close-Grip`, `Diamond`, `Archer`), elbow depth, hip/plank alignment, torso pitch (`Incline` / `Decline`), knees (`Knee`), inverted V (`Pike`), and plyometric takeoff (`Explosive`). | Keep both hands and feet inside frame borders. |
| **Pure Side Profile (90°)** | `Standard`, `Incline`, `Decline`, `Knee`, `Pike`, `Explosive` | Cleanest spinal plank line (`shoulder–hip–ankle`) and chest-to-floor clearance. | Far-side arm is occluded behind torso; hand width (`Wide` vs `Close` vs `Diamond`) is unobservable—HUD intentionally displays `Uncertain Variation` with 45° angle guidance instead of guessing. |
| **Pure Front View (0°)** | `Wide`, `Close-Grip`, `Diamond`, `Archer` | Clear horizontal wrist-to-shoulder ratio. | Hip sag and chest depth foreshorten visually; rely on 45° angle whenever possible. |

**Device Height:** Place your laptop, tablet, or phone **20–50 cm (8–20 inches) off the floor** (e.g., leaning against a water bottle, dumbbell, or low shelf/chair) angled slightly toward your torso—not high up on a standing desk pointing steeply down.

---

## 2. User Distance & Full-Body Framing

- **Optimal Distance:** **1.8 – 2.5 meters (6 – 8 feet)** between the camera lens and your mat.
- **Full-Body Margin:** Leave at least **5–10% clearance** around your hands, head, and ankles inside the `/calibration` dashed box.
- **Framing Warnings in HUD:**
  - `edge_clipped`: Move back 1–2 feet so wrists or ankles don't touch frame borders.
  - `too_close`: Body fills >88% of frame; step back to avoid losing elbow or ankle keypoints at the bottom of the rep.
  - `too_far`: Body fills <22% of frame; move closer so MediaPipe resolves elbow and wrist joints sharply.

---

## 3. Lighting, Clothing & Environment

- **Lighting Direction:** Place your primary light source **in front of or beside you**, never a bright window directly behind you (strong backlighting turns your torso into a silhouette and lowers contrast).
- **Dim Rooms:** OpenCV.js measures room exposure (`meanLuminance`) and automatically activates **Low-Light Gain Boost** (`Light: too dark (Boosted)`) below `68` luminance, though clean ambient light (`luminance 85–200`) still produces lower jitter and sharper blur resistance.
- **Clothing & Floor Contrast:** Avoid wearing dark black sleeves on a dark black yoga mat in dim rooms. Contrasting sleeves or visible forearms improve wrist/elbow keypoint stability.
- **Single-Athlete Frame:** Keep pets and other people out of the background so PoseLandmarker (`numPoses: 1`) stays locked onto your posture.

---

## 4. Supported Push-Up Movements & Camera Tips

1. **Standard Push-Up:** 45° or side angle; hands just outside shoulders; full chest depth (`<=95°`) and top lockout (`>=158°`).
2. **Wide Push-Up:** 45° or front angle; hands >1.48x shoulder width.
3. **Narrow / Close-Grip Push-Up:** 45° or front angle; hands inside shoulders, elbows tucked along ribs.
4. **Diamond Push-Up:** 45° or front angle; hands together beneath sternum (`<0.52x` shoulder span).
5. **Incline Push-Up:** 45° or side angle; hands elevated on sturdy bench/box (+21° to +55° torso pitch).
6. **Decline Push-Up:** 45° or side angle; feet elevated above hands (-7° to -45° pitch).
7. **Knee Push-Up:** 45° or side angle; straight line from shoulders through hips to knees (`>154°`), ankles lifted behind bent knees.
8. **Archer Push-Up:** 45° or front angle; wide base with unilateral bend (`>30°` left-right elbow asymmetry).
9. **Pike Push-Up:** 45° or side angle; hips pushed high in an inverted V (`hipY` clearly above both shoulders and ankles).
10. **Explosive Push-Up:** 45° or side angle; fast concentric press lifting chest/hands cleanly before soft-elbow landing.

---

## 5. Troubleshooting Common Tracking Issues

| Symptom | Likely Cause | Fix |
|---|---|---|
| **"Tracking confidence low"** | Forearms/ankles cut off at frame edge, dark room, or severe motion blur | Step back into `/calibration` green checklist; turn on room lights; keep wrists & hips visible |
| **Skeleton misaligned with video** | Browser window resized mid-stream or aspect mismatch | Reload/toggle camera once; `/track` locks `<canvas>` 1:1 to true video `videoWidth × videoHeight` |
| **Category shows "Uncertain Variation"** | Camera is at a strict 90° side angle | Rotate mat or camera ~30–45° toward the lens |
| **Reps not counting** | Stopping before `118°` elbow depth (`124°` front view) & `<40°` relative ROM drop, severe hip sag (`<138°`), or skipping top lockout (`>=148°`) | Watch the live elbow angle arc & sticky corrective HUD banner; perform a full smooth push-up cycle in floor push-up stance |
| **High latency / Low FPS** | Heavy background browser tabs or CPU fallback on older laptop | Switch model complexity to **Lite** in `/settings` (uses `pose_landmarker_lite.task`) |
