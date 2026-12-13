import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    product: "ApexForm AI",
    version: "2.0.0",
    architecture: "local-first-on-device-cv",
    assets: {
      model: "/models/pose_landmarker_lite.task",
      mediapipeWasm: "/wasm/mediapipe",
      openCvBundle: "/vendor/opencv/opencv.js",
    },
  });
}
