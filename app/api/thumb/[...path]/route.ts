import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import sharp from "sharp";
import { galleryRoot } from "@/lib/gallery";

export const dynamic = "force-dynamic";

const CACHE_DIR = path.join(process.cwd(), ".cache", "thumbs");

/** 按需生成并缓存的 WebP 缩略图：/api/thumb/<folder>/<file>?w=520 */
export async function GET(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path: segs } = await ctx.params;
  const root = path.resolve(galleryRoot());
  const abs = path.resolve(root, ...segs);
  if (abs !== root && !abs.startsWith(root + path.sep)) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  try {
    const st = fs.statSync(abs);
    if (!st.isFile()) return new NextResponse("Not found", { status: 404 });
    const url = new URL(req.url);
    const w = Math.max(64, Math.min(1200, Number(url.searchParams.get("w") || 520)));
    const key = crypto.createHash("sha1").update(abs).digest("hex") + `_${Math.round(st.mtimeMs)}_${w}.webp`;
    const out = path.join(CACHE_DIR, key);
    let buf: Buffer;
    if (fs.existsSync(out)) {
      buf = fs.readFileSync(out);
    } else {
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      buf = await sharp(abs)
        .rotate()
        .resize({ width: w, withoutEnlargement: true })
        .webp({ quality: 72 })
        .toBuffer();
      fs.writeFileSync(out, buf);
    }
    return new NextResponse(new Uint8Array(buf), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(buf.length),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
