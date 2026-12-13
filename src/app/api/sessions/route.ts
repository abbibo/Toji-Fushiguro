import { NextRequest, NextResponse } from "next/server";
import { getCategorySpec, PushUpCategorySlug } from "@/lib/pushup/categories";
import { calculateRepXp, RepRecordDTO } from "@/lib/pushup/gamification";

interface SessionPayload {
  id?: string;
  startedAt?: string;
  endedAt?: string;
  reps?: RepRecordDTO[];
  source?: "camera" | "simulator";
}

export async function GET() {
  return NextResponse.json({
    mode: "local-first",
    note: "Sessions are persisted locally in IndexedDB (apexform_db) for zero-video-upload privacy. POST /api/sessions validates and computes canonical XP.",
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SessionPayload;
    const rawReps = Array.isArray(body.reps) ? body.reps : [];

    // Anti-farming server validation: verify duration & form threshold
    const validatedReps = rawReps.map((rep) => {
      const cat = (rep.category ?? "standard") as PushUpCategorySlug;
      const spec = getCategorySpec(cat);
      const minDur = spec?.rules.minRepDurationMs ?? 360;
      const physicallyPlausible = (rep.durationMs ?? 0) >= Math.min(360, minDur);
      const valid = Boolean(
        rep.isValid &&
          physicallyPlausible &&
          (rep.formQualityScore ?? 0) >= (spec?.rules.minQualityScoreToCount ?? 58)
      );
      return {
        ...rep,
        isValid: valid,
        rejectionReason: valid
          ? null
          : !physicallyPlausible
          ? "too_fast"
          : rep.rejectionReason ?? "form_breakdown",
      };
    });

    const verifiedList = validatedReps.filter((r) => r.isValid);
    let xpEarned = 0;
    const categoryBreakdown: Partial<Record<PushUpCategorySlug, number>> = {};

    verifiedList.forEach((rep, idx) => {
      const cat = rep.category as PushUpCategorySlug;
      categoryBreakdown[cat] = (categoryBreakdown[cat] ?? 0) + 1;
      xpEarned += calculateRepXp(cat, rep.formQualityScore, idx);
    });

    const avgFormQuality =
      verifiedList.length > 0
        ? Math.round(
            verifiedList.reduce((sum, r) => sum + r.formQualityScore, 0) /
              verifiedList.length
          )
        : 0;

    return NextResponse.json({
      verified: true,
      verifiedReps: verifiedList.length,
      rejectedReps: validatedReps.length - verifiedList.length,
      avgFormQuality,
      xpEarned,
      categoryBreakdown,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid session payload" },
      { status: 400 }
    );
  }
}
