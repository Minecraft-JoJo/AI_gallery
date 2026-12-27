import fs from "node:fs";
import path from "node:path";
import { detectChar, galleryRoot, listFolders, prettifyStem, SidecarSchema } from "./gallery";
import type { Sidecar } from "./gallery";

const IMG_RE = /\.(png|jpe?g|webp|avif|gif|bmp)$/i;

export interface OrganizeResult {
  ok: true;
  scanned: number;
  created: number;
  updated: number;
  hero: number;
  featured: number;
}

interface Entry {
  jsonPath: string;
  json: Sidecar;
  mtime: number;
  dirty: boolean;
}

/**
 * 自动整理图库：
 *  1. 缺 sidecar JSON 的图片 → 依据同名 .txt / 文件名 生成结构化 <stem>.json
 *  2. 已有 JSON 补齐缺失字段（createdAt / prompt / tags / collections / order / featured / hero）
 *  3. 自动策展：如果没有任何图片标记 hero / featured，按时间均匀挑选并写回 JSON
 */
export function organizeLibrary(): OrganizeResult {
  const root = galleryRoot();
  try {
    fs.mkdirSync(path.join(root, "tmp"), { recursive: true });
  } catch { /* ignore */ }
  const entries: Entry[] = [];
  let created = 0, updated = 0, scanned = 0;

  for (const folder of listFolders(root)) {
    const dir = path.join(root, folder);
    let files: string[] = [];
    try {
      files = fs.readdirSync(dir).filter((f) => IMG_RE.test(f));
    } catch {
      continue;
    }
    for (const file of files) {
      const abs = path.join(dir, file);
      let st: fs.Stats;
      try {
        st = fs.statSync(abs);
      } catch {
        continue;
      }
      scanned++;
      const stem = file.replace(/\.[^.]+$/, "");
      const jsonPath = path.join(dir, stem + ".json");
      const txtPath = path.join(dir, stem + ".txt");
      let prompt = "";
      try {
        if (fs.existsSync(txtPath)) prompt = fs.readFileSync(txtPath, "utf8").trim();
      } catch { /* ignore */ }

      let json: Sidecar | null = null;
      let dirty = false;
      if (fs.existsSync(jsonPath)) {
        try {
          const parsed = SidecarSchema.safeParse(JSON.parse(fs.readFileSync(jsonPath, "utf8")));
          if (parsed.success) json = parsed.data;
        } catch { /* ignore */ }
      }
      if (!json) {
        json = {
          version: 1,
          title: prettifyStem(stem),
          character: detectChar(prompt),
          tags: [],
          collections: [],
          featured: false,
          hero: false,
          order: 900,
          createdAt: new Date(st.mtimeMs).toISOString(),
          prompt,
        };
        created++;
        dirty = true;
      } else {
        if (!json.createdAt) { json.createdAt = new Date(st.mtimeMs).toISOString(); dirty = true; }
        if (!json.prompt && prompt) { json.prompt = prompt; dirty = true; }
        if (!json.title) { json.title = prettifyStem(stem); dirty = true; }
        if (!json.character && !json.char) { json.character = detectChar(String(json.prompt || "")); dirty = true; }
        if (!Array.isArray(json.tags)) { json.tags = []; dirty = true; }
        if (!Array.isArray(json.collections)) { json.collections = []; dirty = true; }
        if (json.featured === undefined) { json.featured = false; dirty = true; }
        if (json.hero === undefined) { json.hero = false; dirty = true; }
        if (json.order === undefined) { json.order = 900; dirty = true; }
        if (dirty) updated++;
      }
      entries.push({ jsonPath, json, mtime: st.mtimeMs, dirty });
    }
  }

  // ---- 自动策展 ----
  let hero = entries.filter((e) => e.json.hero).length;
  let featured = entries.filter((e) => e.json.featured).length;
  const byTime = [...entries].sort((a, b) => a.mtime - b.mtime); // 旧 → 新

  if (hero === 0 && byTime.length) {
    const n = Math.min(3, byTime.length);
    for (let k = 0; k < n; k++) {
      const idx = Math.floor(((k + 0.5) * byTime.length) / n) % byTime.length;
      byTime[idx].json.hero = true;
      byTime[idx].dirty = true;
      hero++;
    }
  }
  if (featured === 0 && byTime.length) {
    const want = Math.min(14, byTime.length);
    for (let k = 0; k < want; k++) {
      const idx = Math.floor((k * byTime.length) / want) % byTime.length;
      byTime[idx].json.featured = true;
      const coll = new Set(byTime[idx].json.collections || []);
      coll.add("精选");
      byTime[idx].json.collections = Array.from(coll);
      byTime[idx].dirty = true;
      featured++;
    }
  }

  for (const e of entries) {
    if (!e.dirty) continue;
    try {
      fs.writeFileSync(e.jsonPath, JSON.stringify(e.json, null, 2) + "\n", "utf8");
    } catch { /* ignore */ }
  }

  return { ok: true, scanned, created, updated, hero, featured };
}
