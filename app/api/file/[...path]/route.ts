import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { galleryRoot } from "@/lib/gallery";

export const dynamic = "force-dynamic";

const MIME: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".bmp": "image/bmp",
  ".txt": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ path: string[] }> }
) {
  const { path: segs } = await ctx.params;
  const root = path.resolve(galleryRoot());
  const abs = path.resolve(root, ...segs);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  try {
    const st = fs.statSync(abs);
    if (!st.isFile()) return new NextResponse("Not found", { status: 404 });
    const ext = path.extname(abs).toLowerCase();
    const buf = fs.readFileSync(abs);
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Content-Length": String(buf.length),
        "Cache-Control": ext === ".txt" ? "no-store" : "public, max-age=30",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
