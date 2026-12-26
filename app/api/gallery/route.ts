import { NextResponse } from "next/server";
import { scanGallery } from "@/lib/gallery";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await scanGallery(), {
    headers: { "Cache-Control": "no-store" },
  });
}
