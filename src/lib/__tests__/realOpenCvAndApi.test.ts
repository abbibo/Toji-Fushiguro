import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { GET as getCategories } from "@/app/api/categories/route";
import { GET as getHealth } from "@/app/api/health/route";
import { GET as getLeaderboards } from "@/app/api/leaderboards/route";
import { POST as postSession } from "@/app/api/sessions/route";
import {
  CvNamespaceLike,
  OpenCvDiagnosticsEngine,
} from "@/lib/vision/openCvDiagnostics";

describe("Self-hosted CV Assets & Real OpenCV.js 5.0 WASM Integration", () => {
  it("verifies MediaPipe WASM, PoseLandmarker lite & full models, and OpenCV.js assets exist locally in public/", () => {
    const root = process.cwd();
    const liteModelPath = path.join(root, "public/models/pose_landmarker_lite.task");
    const fullModelPath = path.join(root, "public/models/pose_landmarker_full.task");
    const wasmPath = path.join(root, "public/wasm/mediapipe/vision_wasm_internal.wasm");
    const moduleWasmPath = path.join(
      root,
      "public/wasm/mediapipe/vision_wasm_module_internal.wasm"
    );
    const openCvPath = path.join(root, "public/vendor/opencv/opencv.js");

    expect(fs.existsSync(liteModelPath)).toBe(true);
    expect(fs.statSync(liteModelPath).size).toBeGreaterThan(5_000_000);
    expect(fs.existsSync(fullModelPath)).toBe(true);
    expect(fs.statSync(fullModelPath).size).toBeGreaterThan(8_500_000);
    expect(fs.existsSync(wasmPath)).toBe(true);
    expect(fs.statSync(wasmPath).size).toBeGreaterThan(10_000_000);
    expect(fs.existsSync(moduleWasmPath)).toBe(true);
    expect(fs.existsSync(openCvPath)).toBe(true);
    expect(fs.statSync(openCvPath).size).toBeGreaterThan(10_000_000);
  });

  it("runs OpenCvDiagnosticsEngine with real @techstark/opencv-js WASM matrices and low-light enhancement", async () => {
    const require = createRequire(import.meta.url);
    const cvCandidate = require("@techstark/opencv-js") as unknown;
    const cv = (await Promise.resolve(cvCandidate)) as unknown as CvNamespaceLike;

    expect(typeof cv.Mat).toBe("function");

    const engine = new OpenCvDiagnosticsEngine(cv);

    // 1. Dark uniform frame -> too_dark + low-light enhancement lifts luminance
    const width = 64;
    const height = 48;
    const darkBuf = new Uint8ClampedArray(width * height * 4);
    for (let i = 0; i < darkBuf.length; i += 4) {
      darkBuf[i] = 16;
      darkBuf[i + 1] = 16;
      darkBuf[i + 2] = 16;
      darkBuf[i + 3] = 255;
    }
    const darkImg = { width, height, data: darkBuf } as ImageData;
    const darkDiag = engine.analyzeFrame(darkImg);
    expect(darkDiag.openCvActive).toBe(true);
    expect(darkDiag.lightingStatus).toBe("too_dark");
    expect(darkDiag.meanLuminance).toBeLessThan(25);

    const boosted = engine.enhanceLowLightImageData(
      darkImg,
      darkDiag.meanLuminance,
      darkDiag.contrastStdDev
    );
    expect(boosted.data[0]).toBeGreaterThan(darkBuf[0] + 30);

    // 2. High-contrast crisp checkerboard frame -> good lighting + sharp focus + motion delta
    const sharpBuf = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const val = (x + y) % 2 === 0 ? 220 : 40;
        const idx = (y * width + x) * 4;
        sharpBuf[idx] = val;
        sharpBuf[idx + 1] = val;
        sharpBuf[idx + 2] = val;
        sharpBuf[idx + 3] = 255;
      }
    }
    const sharpImg = { width, height, data: sharpBuf } as ImageData;
    const sharpDiag = engine.analyzeFrame(sharpImg);
    expect(sharpDiag.openCvActive).toBe(true);
    expect(sharpDiag.lightingStatus).toBe("good");
    expect(sharpDiag.sharpnessStatus).toBe("sharp");
    expect(sharpDiag.blurVariance).toBeGreaterThan(500);
    expect(sharpDiag.cameraMotionScore).toBeGreaterThan(20);

    engine.dispose();
  }, 20000);
});

describe("Next.js App Router API Endpoints", () => {
  it("GET /api/health returns local-first status and CV asset locations", async () => {
    const res = await getHealth();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.status).toBe("ok");
    expect(json.assets.model).toBe("/models/pose_landmarker_lite.task");
  });

  it("GET /api/categories returns all 10 push-up categories", async () => {
    const res = await getCategories();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.count).toBe(10);
    expect(json.categories.map((c: { slug: string }) => c.slug)).toContain("diamond");
  });

  it("GET /api/leaderboards returns ranked athletes with anti-farming policy", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/leaderboards?category=diamond&scope=friends&period=weekly"
    );
    const res = await getLeaderboards(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.category).toBe("diamond");
    expect(json.scope).toBe("friends");
    expect(json.entries.length).toBeGreaterThan(1);
    expect(json.antiFarmingPolicy.minRepDurationMs).toBe(360);
  });

  it("POST /api/sessions rejects impossibly fast reps and computes canonical XP for valid reps", async () => {
    const req = new NextRequest("http://localhost:3000/api/sessions", {
      method: "POST",
      body: JSON.stringify({
        reps: [
          {
            id: "r1",
            repNumber: 1,
            category: "diamond",
            isValid: true,
            rejectionReason: null,
            correctiveTip: null,
            formQualityScore: 92,
            minElbowAngleDeg: 82,
            avgPlankAngleDeg: 174,
            classificationConfidence: 0.94,
            durationMs: 1650,
          },
          {
            id: "r2",
            repNumber: 2,
            category: "diamond",
            isValid: true, // tampered valid flag on impossible 120ms rep
            rejectionReason: null,
            correctiveTip: null,
            formQualityScore: 95,
            minElbowAngleDeg: 88,
            avgPlankAngleDeg: 174,
            classificationConfidence: 0.9,
            durationMs: 120,
          },
        ],
      }),
    });

    const res = await postSession(req);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.verifiedReps).toBe(1);
    expect(json.rejectedReps).toBe(1);
    expect(json.xpEarned).toBeGreaterThan(10);
  });
});
