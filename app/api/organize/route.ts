import { NextResponse } from "next/server";
import { organizeLibrary } from "@/lib/organize";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const res = organizeLibrary();
    return NextResponse.json(res, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
