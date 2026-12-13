import { NextResponse } from "next/server";
import { PUSHUP_CATEGORIES } from "@/lib/pushup/categories";

export async function GET() {
  return NextResponse.json({
    count: PUSHUP_CATEGORIES.length,
    categories: PUSHUP_CATEGORIES,
  });
}
