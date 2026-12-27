import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { z } from "zod";
import prettyBytes from "pretty-bytes";
import exifr from "exifr";
import { CHAR_RULES, OVERRIDES } from "./overrides";
import type { DateGroup, GalleryData, GalleryItem, GenMeta, MetaEntry, PromptSection } from "./types";

const IMG_RE = /\.(png|jpe?g|webp|avif|gif|bmp)$/i;
const TEXT_PROMPT_RE = /\.txt$/i;
const META_JSON_RE = /\.json$/i;
const SECTION_KEYS = ["subject", "outfit", "action", "composition", "background", "color palette", "lighting", "art style"];
// tmp = 用户投递待整理图片的收件箱（由 AI 整理后再移入日期文件夹），不参与图库展示
const SKIP_DIRS = new Set(["gallery", "node_modules", ".next", ".cache", "tmp"]);

/* ============================================================
 *  Sidecar JSON 结构（每张图一份 <stem>.json，AI 生成时写入）
 * ============================================================ */
export const SidecarSchema = z
  .object({
    version: z.number().optional(),
    title: z.string().optional(),
    character: z.string().optional(),
    char: z.string().optional(),
    tags: z.array(z.string()).optional(),
    collections: z.array(z.string()).optional(),
    featured: z.boolean().optional(),
    hero: z.boolean().optional(),
    hidden: z.boolean().optional(),
    order: z.number().optional(),
    rating: z.number().optional(),
    createdAt: z.string().optional(),
    prompt: z.string().optional(),
    negative: z.string().optional(),
    generator: z.record(z.string(), z.unknown()).optional(),
    // 生成参数（生成脚本可直接写入；没有时从图片元数据解析）
    tool: z.string().optional(),
    model: z.string().optional(),
    text_encoder: z.string().optional(),
    vae: z.string().optional(),
    loras: z.array(z.string()).optional(),
    aspect: z.string().optional(),
    seed: z.union([z.number(), z.string()]).optional(),
    steps: z.number().optional(),
    cfg: z.number().optional(),
    sampler: z.string().optional(),
    scheduler: z.string().optional(),
    denoise: z.number().optional(),
    width: z.number().optional(),
    height: z.number().optional(),
    extra: z.array(z.object({ label: z.string(), value: z.string() })).optional(),
  })
  .passthrough();

export type Sidecar = z.infer<typeof SidecarSchema>;

/** 图库根目录：默认是项目内的 pics 文件夹（AI_gallery/pics），可用 GALLERY_ROOT 环境变量覆盖。 */
export function galleryRoot(): string {
  return process.env.GALLERY_ROOT || path.resolve(process.cwd(), "pics");
}

function hashString(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function stripExt(s: string): string {
  return s.replace(/\.(safetensors|ckpt|gguf|pt|pth|bin|onnx|json)$/i, "");
}
function baseName(s: string): string {
  return path.basename(String(s).replace(/\\/g, "/"));
}
function toNum(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.trim());
    if (v.trim() !== "" && Number.isFinite(n)) return n;
  }
  return undefined;
}
function toStr(v: unknown): string | undefined {
  if (typeof v === "string" && v.trim()) return v.trim();
  return undefined;
}

/* ============================================================
 *  提示词解析：空行分节（Subject / Outfit / ...），其余块算质量标签
 * ============================================================ */
export function parsePrompt(text: string): { quality: string[]; sections: PromptSection[] } {
  const blocks = text
    .trim()
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  const out: { quality: string[]; sections: PromptSection[] } = { quality: [], sections: [] };
  for (const b of blocks) {
    const m = b.match(/^([A-Za-z][A-Za-z ]{1,28}):\s*([\s\S]*)$/);
    const key = m ? m[1].trim().toLowerCase() : "";
    if (m && SECTION_KEYS.includes(key)) out.sections.push({ key, text: m[2].trim() });
    else out.quality.push(b);
  }
  return out;
}

export function prettifyStem(stem: string): string {
  const s = stem
    .replace(/^krea2?[_-]/i, "")
    .replace(/^\d+[_-]/, "")
    .replace(/[_\-\s]+/g, " ")
    .trim();
  return s || stem;
}

export function detectChar(prompt: string): string {
  for (const [re, name] of CHAR_RULES) if (re.test(prompt)) return name;
  return "未分类";
}

/* ============================================================
 *  通用元数据解析：ComfyUI / A1111 / Forge / NovelAI / 同名 .json
 * ============================================================ */
export function mergeMeta(base: GenMeta, patch: GenMeta): GenMeta {
  const out: GenMeta = { ...base };
  const keys: Array<keyof GenMeta> = [
    "tool", "model", "text_encoder", "vae", "aspect", "seed", "steps",
    "cfg", "sampler", "scheduler", "denoise", "negative", "width", "height",
  ];
  for (const k of keys) {
    const v = patch[k];
    if (v !== undefined && v !== null && v !== "") (out as Record<string, unknown>)[k] = v;
  }
  if (patch.loras && patch.loras.length) {
    out.loras = Array.from(new Set([...(base.loras || []), ...patch.loras]));
  }
  if (patch.extra && patch.extra.length) {
    const seen = new Set((base.extra || []).map((e) => e.label));
    out.extra = [...(base.extra || []), ...patch.extra.filter((e) => !seen.has(e.label))];
  }
  return out;
}


/** ComfyUI 的 prompt JSON 里偶尔带 JS 的 NaN / Infinity（非法 JSON），解析前先宽松替换为 null */
export function parseJsonLoose(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    const fixed = text.replace(/([:\[,]\s*)(-?Infinity|NaN)(\s*[,}\]])/g, "$1null$3");
    return JSON.parse(fixed);
  }
}

/** ComfyUI：PNG tEXt 里的 prompt JSON（API 格式）。 */
export function parseComfy(json: unknown): { meta: GenMeta; prompt: string } {
  const meta: GenMeta = { tool: "ComfyUI" };
  const texts: string[] = [];
  const loras: string[] = [];
  let nodes: Array<{ class_type?: string; inputs?: Record<string, unknown> }> = [];
  if (Array.isArray(json)) nodes = json as typeof nodes;
  else if (json && typeof json === "object") nodes = Object.values(json as Record<string, unknown>) as typeof nodes;

  for (const n of nodes) {
    if (!n || typeof n !== "object") continue;
    const ct = String(n.class_type || "");
    const inp = (n.inputs || {}) as Record<string, unknown>;
    if (!ct) continue;

    if (meta.steps == null && typeof inp.steps === "number") {
      meta.steps = inp.steps;
      const cfg = toNum(inp.cfg);
      if (cfg != null) meta.cfg = cfg;
      meta.sampler = toStr(inp.sampler_name) || meta.sampler;
      meta.scheduler = toStr(inp.scheduler) || meta.scheduler;
      const dn = toNum(inp.denoise);
      if (dn != null) meta.denoise = dn;
      const sd = inp.seed ?? inp.noise_seed;
      if (typeof sd === "number" || typeof sd === "string") meta.seed = sd;
    }
    if (/UNETLoader|CheckpointLoader|UnetLoaderGGUF/i.test(ct)) {
      const name = toStr(inp.unet_name) || toStr(inp.ckpt_name);
      if (name) meta.model = stripExt(name);
    }
    if (/LoraLoader|Power Lora/i.test(ct)) {
      if (typeof inp.lora_name === "string" && inp.lora_name) loras.push(stripExt(baseName(inp.lora_name)));
      for (const [k, v] of Object.entries(inp)) {
        if (/^lora_\d+$/i.test(k) && v && typeof v === "object") {
          const o = v as { on?: boolean; lora?: string };
          if (o.on && o.lora) loras.push(stripExt(baseName(o.lora)));
        }
      }
    }
    if (ct === "CLIPLoader" && toStr(inp.clip_name)) meta.text_encoder = stripExt(String(inp.clip_name));
    if (ct === "VAELoader" && toStr(inp.vae_name)) meta.vae = stripExt(String(inp.vae_name));
    if (ct === "ResolutionSelector" && toStr(inp.aspect_ratio)) meta.aspect = String(inp.aspect_ratio);
    if (ct === "EmptyLatentImage") {
      const w = toNum(inp.width), h = toNum(inp.height);
      if (w) meta.width = w;
      if (h) meta.height = h;
    }
    if (/CLIPTextEncode/i.test(ct) && typeof inp.text === "string" && inp.text.trim().length > 1) {
      texts.push(inp.text.trim());
    }
  }
  if (loras.length) meta.loras = Array.from(new Set(loras));
  texts.sort((a, b) => b.length - a.length);
  return { meta, prompt: texts[0] || "" };
}

/** A1111 / Forge WebUI：PNG tEXt 的 parameters 文本。 */
export function parseA1111(text: string, withPrompt = true): { meta: GenMeta; prompt: string } | null {
  const lines = text.trim().split(/\r?\n/);
  let idx = -1;
  for (let i = lines.length - 1; i >= 0; i--) if (/^Steps:\s*/i.test(lines[i].trim())) { idx = i; break; }
  if (idx < 0) return null;

  const params: Record<string, string> = {};
  for (const part of lines[idx].split(/,\s*(?=[\w][\w \-/]*:\s)/)) {
    const m = part.match(/^([^:]+):\s*(.*)$/);
    if (m) params[m[1].trim()] = m[2].trim();
  }

  const head = lines.slice(0, idx).join("\n").trim();
  let prompt = head;
  let negative = "";
  if (withPrompt) {
    const negMatch = head.match(/(^|\n)\s*Negative prompt:\s*/i);
    if (negMatch && negMatch.index != null) {
      prompt = head.slice(0, negMatch.index).trim();
      negative = head.slice(negMatch.index + negMatch[0].length).trim();
    }
  } else {
    prompt = "";
  }

  const meta: GenMeta = { tool: "Stable Diffusion WebUI", extra: [] };
  const extra = meta.extra as MetaEntry[];
  meta.steps = toNum(params["Steps"]);
  meta.sampler = toStr(params["Sampler"]);
  meta.scheduler = toStr(params["Schedule type"]);
  meta.cfg = toNum(params["CFG scale"]);
  if (params["Seed"] != null) meta.seed = params["Seed"];
  meta.denoise = toNum(params["Denoising strength"]);
  meta.model = toStr(params["Model"]);
  const size = params["Size"]?.match(/(\d+)\s*x\s*(\d+)/i);
  if (size) { meta.width = Number(size[1]); meta.height = Number(size[2]); }
  if (negative) meta.negative = negative;

  const skip = new Set(["Steps", "Sampler", "Schedule type", "CFG scale", "Seed", "Denoising strength", "Model", "Size"]);
  for (const [k, v] of Object.entries(params)) {
    if (!skip.has(k) && v) extra.push({ label: k, value: v });
  }
  const loras: string[] = [];
  if (prompt) prompt.replace(/<lora:([^:>]+)(?::[\d.]+)?>/gi, (m, name) => { loras.push(String(name)); return m; });
  if (loras.length) meta.loras = Array.from(new Set(loras));
  if (!meta.extra?.length) delete meta.extra;
  return { meta, prompt };
}

/** NovelAI：Comment / Description 里的 JSON。 */
export function parseNovelAI(j: Record<string, unknown>): { meta: GenMeta; prompt: string } {
  const meta: GenMeta = { tool: "NovelAI", extra: [] };
  const extra = meta.extra as MetaEntry[];
  meta.steps = toNum(j.steps);
  meta.cfg = toNum(j.scale);
  if (typeof j.seed === "number" || typeof j.seed === "string") meta.seed = j.seed;
  meta.sampler = toStr(j.sampler) || toStr(j.sm);
  meta.width = toNum(j.width);
  meta.height = toNum(j.height);
  meta.model = toStr(j.model) || toStr(j.model_name);
  meta.negative = toStr(j.uc) || toStr(j.negative_prompt);
  for (const k of ["sm", "sm_dyn", "n_samples"]) {
    const v = j[k];
    if (v != null && typeof v !== "object") extra.push({ label: k, value: String(v) });
  }
  if (!meta.extra?.length) delete meta.extra;
  return { meta, prompt: toStr(j.prompt) || "" };
}

/** 同名 .json 旁车文件里的生成参数部分（结构化字段由 buildItem 直接消费）。 */
export function parseSidecarJson(j: Record<string, unknown>): { meta: GenMeta; prompt: string } {
  const meta: GenMeta = { extra: [] };
  const extra = meta.extra as MetaEntry[];
  meta.tool = toStr(j.tool) || toStr(j.generator) || toStr(j.software);
  meta.model = toStr(j.model) || toStr(j.model_name) || toStr(j.checkpoint);
  meta.text_encoder = toStr(j.text_encoder);
  meta.vae = toStr(j.vae);
  meta.aspect = toStr(j.aspect);
  meta.steps = toNum(j.steps);
  meta.cfg = toNum(j.cfg) ?? toNum(j.cfg_scale) ?? toNum(j.scale);
  meta.seed = toNum(j.seed) ?? (typeof j.seed === "string" ? j.seed : undefined);
  meta.sampler = toStr(j.sampler) || toStr(j.sampler_name);
  meta.scheduler = toStr(j.scheduler) || toStr(j.schedule_type);
  meta.denoise = toNum(j.denoise) ?? toNum(j.denoising_strength);
  meta.width = toNum(j.width);
  meta.height = toNum(j.height);
  meta.negative = toStr(j.negative) || toStr(j.negative_prompt);
  if (Array.isArray(j.loras)) meta.loras = j.loras.map((x) => stripExt(baseName(String(x))));
  else if (typeof j.loras === "string") meta.loras = j.loras.split(/[,;]+/).map((s) => stripExt(baseName(s.trim()))).filter(Boolean);
  if (Array.isArray(j.extra)) {
    for (const e of j.extra) {
      if (e && typeof e === "object" && "label" in e && "value" in e) {
        extra.push({ label: String((e as MetaEntry).label), value: String((e as MetaEntry).value) });
      }
    }
  }
  const known = new Set([
    "version", "title", "character", "char", "tags", "collections", "featured", "hero", "hidden", "order", "rating",
    "createdAt", "prompt", "negative", "generator", "tool", "model", "model_name", "checkpoint", "text_encoder", "vae",
    "aspect", "loras", "seed", "steps", "cfg", "cfg_scale", "scale", "sampler", "sampler_name", "scheduler",
    "schedule_type", "denoise", "denoising_strength", "width", "height", "negative_prompt", "extra", "software",
  ]);
  for (const [k, v] of Object.entries(j)) {
    if (known.has(k) || v == null || typeof v === "object") continue;
    extra.push({ label: k, value: String(v) });
  }
  if (!meta.extra?.length) delete meta.extra;
  return { meta, prompt: toStr(j.prompt) || toStr(j.positive) || toStr(j.positive_prompt) || "" };
}

export function metaFromChunks(chunks: Record<string, string>, sidecar?: Record<string, unknown>): { meta: GenMeta; prompt: string } {
  let meta: GenMeta = {};
  let prompt = "";

  if (chunks.prompt) {
    try {
      const r = parseComfy(parseJsonLoose(chunks.prompt));
      meta = mergeMeta(meta, r.meta);
      prompt = r.prompt || prompt;
    } catch { /* not comfy json */ }
  }
  if (chunks.parameters) {
    const r = parseA1111(chunks.parameters);
    if (r) { meta = mergeMeta(meta, r.meta); prompt = prompt || r.prompt; }
  }
  const comment = chunks.Comment || chunks.Description;
  if (comment) {
    const trimmed = comment.trim();
    if (/^\{/.test(trimmed)) {
      try {
        const r = parseNovelAI(JSON.parse(trimmed) as Record<string, unknown>);
        meta = mergeMeta(meta, r.meta);
        prompt = prompt || r.prompt;
      } catch { /* ignore */ }
    } else if (comment.includes("Steps:")) {
      const r = parseA1111(comment);
      if (r) { meta = mergeMeta(meta, r.meta); prompt = prompt || r.prompt; }
    }
  }
  if (sidecar) {
    const r = parseSidecarJson(sidecar);
    meta = mergeMeta(meta, r.meta);
    prompt = prompt || r.prompt;
  }
  return { meta, prompt };
}

/* ============================================================
 *  PNG 文本块读取（tEXt / zTXt / iTXt）
 * ============================================================ */
function readPng(buf: Buffer): { w: number; h: number; chunks: Record<string, string> } {
  const chunks: Record<string, string> = {};
  let w = 0, h = 0;
  if (buf.length < 24 || buf.toString("latin1", 1, 4) !== "PNG") return { w, h, chunks };
  let pos = 8;
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString("latin1", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR" && len >= 8) {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
    } else if (type === "tEXt") {
      const z = data.indexOf(0);
      if (z > 0) chunks[data.toString("latin1", 0, z)] = data.toString("utf8", z + 1);
    } else if (type === "zTXt") {
      const z = data.indexOf(0);
      if (z > 0) {
        try {
          chunks[data.toString("latin1", 0, z)] = zlib.inflateSync(data.subarray(z + 2)).toString("utf8");
        } catch { /* ignore */ }
      }
    } else if (type === "iTXt") {
      const z = data.indexOf(0);
      if (z > 0) {
        const key = data.toString("latin1", 0, z);
        const compFlag = data[z + 1];
        let p = z + 3;
        const l1 = data.indexOf(0, p); p = l1 < 0 ? data.length : l1 + 1;
        const l2 = data.indexOf(0, p); p = l2 < 0 ? data.length : l2 + 1;
        const raw = data.subarray(p);
        try {
          chunks[key] = (compFlag ? zlib.inflateSync(raw) : raw).toString("utf8");
        } catch { /* ignore */ }
      }
    } else if (type === "IEND") {
      break;
    }
    pos += 12 + len;
  }
  return { w, h, chunks };
}

/** JPEG / WebP 等没有标准块可读时：在二进制里找 A1111 风格的 "Steps:" 片段。 */
function heuristicMeta(buf: Buffer): { meta: GenMeta; prompt: string } | null {
  try {
    const s = buf.toString("latin1");
    const stepsIdx = s.indexOf("Steps:");
    if (stepsIdx < 0) return null;
    let end = s.indexOf("\n", stepsIdx);
    if (end < 0) end = Math.min(s.length, stepsIdx + 800);
    const negIdx = s.lastIndexOf("Negative prompt:", stepsIdx);
    const start = negIdx >= 0 ? negIdx : stepsIdx;
    const chunk = s
      .slice(start, Math.min(end, start + 4000))
      .replace(/[^\x09\x0a\x0d\x20-\x7e\x80-\xff]/g, "");
    const r = parseA1111(chunk);
    if (!r) return null;
    return { meta: r.meta, prompt: "" };
  } catch {
    return null;
  }
}

/* ============================================================
 *  扫描 + 缓存
 * ============================================================ */
type CacheEntry = { stamp: string; item: GalleryItem | null };
const fileCache = new Map<string, CacheEntry>();

export function readSidecar(abs: string): Sidecar | undefined {
  try {
    const raw = JSON.parse(fs.readFileSync(abs, "utf8"));
    const r = SidecarSchema.safeParse(raw);
    if (r.success) return r.data;
  } catch { /* malformed json */ }
  return undefined;
}

async function buildItem(
  day: string,
  file: string,
  abs: string,
  st: fs.Stats,
  txtName: string,
  hasTxt: boolean,
  txtAbs: string,
  hasJson: boolean,
  jsonAbs: string
): Promise<GalleryItem | null> {
  const stem = file.replace(/\.[^.]+$/, "");

  const sc = hasJson ? readSidecar(jsonAbs) : undefined;
  if (sc?.hidden) return null;

  let prompt = "";
  if (hasTxt) {
    try {
      prompt = fs.readFileSync(txtAbs, "utf8").trim();
    } catch { /* ignore */ }
  }

  let w = 0, h = 0;
  let meta: GenMeta = {};
  let metaPrompt = "";
  try {
    if (/\.png$/i.test(file)) {
      const buf = fs.readFileSync(abs);
      const r = readPng(buf);
      w = r.w; h = r.h;
      const m = metaFromChunks(r.chunks, sc as Record<string, unknown> | undefined);
      meta = m.meta; metaPrompt = m.prompt;
    } else {
      const buf = fs.readFileSync(abs);
      const m = heuristicMeta(buf);
      if (m) meta = m.meta;
      // JPEG / WebP 的 EXIF 文本字段里可能也藏着参数（exifr 读取）
      try {
        const ex = (await exifr.parse(abs, { userComment: true, tiff: true, exif: true, iptc: false, xmp: false, icc: false })) as Record<string, unknown> | undefined;
        if (ex) {
          for (const k of ["ImageDescription", "UserComment", "Description"]) {
            const v = ex[k];
            if (typeof v === "string" && v.includes("Steps:")) {
              const r = parseA1111(v);
              if (r) meta = mergeMeta(meta, r.meta);
            }
          }
        }
      } catch { /* no exif */ }
      if (sc) {
        const r = parseSidecarJson(sc as Record<string, unknown>);
        meta = mergeMeta(meta, r.meta);
        metaPrompt = r.prompt;
      }
    }
  } catch { /* unreadable file */ }

  if (sc?.negative && !meta.negative) meta.negative = sc.negative;
  if (meta.width == null && sc?.width) meta.width = sc.width;
  if (meta.height == null && sc?.height) meta.height = sc.height;

  if (!prompt) prompt = (sc?.prompt || "").trim() || metaPrompt.trim();
  const parsed = parsePrompt(prompt);
  const ov = OVERRIDES[stem];

  const title = (sc?.title || "").trim() || (ov ? ov.title : prettifyStem(stem));
  const char = (sc?.character || sc?.char || "").trim() || (ov ? ov.char : detectChar(prompt));
  const tags = sc?.tags && sc.tags.length ? sc.tags : ov ? ov.tags : [];
  const order = sc?.order ?? (ov ? ov.order : 900);

  return {
    id: `${day}/${file}`,
    stem,
    date: day,
    file,
    promptFile: hasTxt ? txtName : "",
    hasSidecar: !!sc,
    title,
    char,
    tags,
    collections: sc?.collections ?? [],
    featured: !!sc?.featured,
    hero: !!sc?.hero,
    order,
    mtime: st.mtimeMs,
    w, h,
    bytes: st.size,
    sizeLabel: prettyBytes(st.size),
    prompt,
    quality: parsed.quality,
    sections: parsed.sections,
    meta,
  };
}

export function listFolders(root = galleryRoot()): string[] {
  try {
    return fs
      .readdirSync(root, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith(".") && !SKIP_DIRS.has(d.name.toLowerCase()))
      .map((d) => d.name)
      .sort();
  } catch {
    return [];
  }
}

/** 全量扫描图库根目录：任意顶层文件夹都可以成为「日期 / 集合」。 */
export async function scanGallery(): Promise<GalleryData> {
  const root = galleryRoot();
  const dirs = listFolders(root);

  const images: GalleryItem[] = [];
  const sigParts: string[] = [];
  const seen = new Set<string>();

  for (const day of dirs) {
    const dir = path.join(root, day);
    let files: string[] = [];
    try {
      files = fs.readdirSync(dir).filter((f) => IMG_RE.test(f)).sort();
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
      const stem = file.replace(/\.[^.]+$/, "");
      const txtName = stem + ".txt";
      const txtAbs = path.join(dir, txtName);
      const jsonAbs = path.join(dir, stem + ".json");
      let tst: fs.Stats | null = null, jst: fs.Stats | null = null;
      try { tst = fs.statSync(txtAbs); } catch { /* none */ }
      try { jst = fs.statSync(jsonAbs); } catch { /* none */ }

      const stamp = `${st.mtimeMs}:${st.size}:${tst ? `${tst.mtimeMs}:${tst.size}` : "0"}:${jst ? `${jst.mtimeMs}:${jst.size}` : "0"}`;
      const hit = fileCache.get(abs);
      let item: GalleryItem | null;
      if (hit && hit.stamp === stamp) {
        item = hit.item;
      } else {
        item = await buildItem(day, file, abs, st, txtName, !!tst, txtAbs, !!jst, jsonAbs);
        fileCache.set(abs, { stamp, item });
      }
      seen.add(abs);
      sigParts.push(`${day}/${file}:${stamp}`);
      if (item) images.push(item);
    }
  }

  for (const k of Array.from(fileCache.keys())) if (!seen.has(k)) fileCache.delete(k);

  images.sort((a, b) => (a.date !== b.date ? a.date.localeCompare(b.date) : a.order - b.order || a.mtime - b.mtime));

  const dates: DateGroup[] = [];
  const dayList = Array.from(new Set(images.map((i) => i.date))).sort().reverse();
  for (const day of dayList) {
    const its = images.filter((i) => i.date === day);
    const chars: string[] = [];
    for (const i of its) if (!chars.includes(i.char)) chars.push(i.char);
    dates.push({
      date: day,
      count: its.length,
      chars,
      cover: its.slice(0, 4).map((i) => i.file),
      ids: its.map((i) => i.id),
    });
  }

  const chars: string[] = [];
  for (const i of images) if (!chars.includes(i.char)) chars.push(i.char);

  // ---- 首页精选 / Hero：优先 sidecar 标记，缺省自动挑选 ----
  let heroIds = images.filter((i) => i.hero).slice(0, 4).map((i) => i.id);
  if (!heroIds.length && images.length) {
    const byTime = [...images].sort((a, b) => b.mtime - a.mtime);
    const n = Math.min(3, byTime.length);
    for (let k = 0; k < n; k++) {
      const idx = Math.floor((k * byTime.length) / n);
      if (!heroIds.includes(byTime[idx].id)) heroIds.push(byTime[idx].id);
    }
  }
  let featuredIds = images.filter((i) => i.featured).map((i) => i.id);
  if (!featuredIds.length && images.length) {
    const want = Math.min(14, images.length);
    const step = Math.max(1, Math.floor(images.length / want));
    for (let k = 0; k < images.length && featuredIds.length < want; k += step) featuredIds.push(images[k].id);
  }

  return {
    generated: new Date().toISOString(),
    root,
    signature: hashString(sigParts.join("|")),
    stats: {
      dates: dates.length,
      images: images.length,
      chars: chars.length,
      prompts: images.filter((i) => i.prompt).length,
    },
    chars,
    dates,
    images,
    heroIds,
    featuredIds,
  };
}

/** 轻量指纹（只 stat 文件，不读内容），供 SSE / 轮询判断是否需要重新扫描。 */
export function quickSignature(): string {
  const root = galleryRoot();
  const parts: string[] = [];
  for (const day of listFolders(root)) {
    let files: string[] = [];
    try {
      files = fs
        .readdirSync(path.join(root, day))
        .filter((f) => IMG_RE.test(f) || TEXT_PROMPT_RE.test(f) || META_JSON_RE.test(f))
        .sort();
    } catch {
      continue;
    }
    for (const f of files) {
      try {
        const st = fs.statSync(path.join(root, day, f));
        parts.push(`${day}/${f}:${st.mtimeMs}:${st.size}`);
      } catch { /* ignore */ }
    }
  }
  return hashString(parts.join("|"));
}
