#!/usr/bin/env node
/**
 * AI 出图脚本：调用 ComfyUI HTTP API 生成图片，并把结构化 sidecar JSON 写到图片旁边。
 *
 * 用法示例：
 *   npm run generate -- --prompt "1girl, ..." --title "新图" --character "纳西妲" --tags "雨天,浴衣" --featured
 *   npm run generate -- --prompt-file prompt.txt --count 2
 *   npm run generate -- --prompt "..." --seed 12345 --width 1024 --height 1536 --hero --name my_pic
 *
 * 生成完成后：<galleryRoot>/<YYYY-MM-DD>/<slug>.png + <slug>.json（默认 AI_gallery/pics/<日期>/）
 * 图库服务监听到目录变化会自动刷新（SSE）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomInt } from "node:crypto";
import { nanoid } from "nanoid";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT = path.resolve(__dirname, "..");
const CONFIG = JSON.parse(fs.readFileSync(path.join(PROJECT, "gallery.config.json"), "utf8"));

/* ---------------- 参数解析 ---------------- */
function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));

const COMFY = String(args.comfy || process.env.COMFY_URL || CONFIG.comfyUrl || "http://127.0.0.1:8188").replace(/\/$/, "");
const OUT_ROOT = path.resolve(PROJECT, String(args.outdir || CONFIG.galleryRoot || "pics"));
const WORKFLOW_PATH = (() => {
  const w = args.workflow || process.env.COMFY_WORKFLOW || CONFIG.workflow;
  if (path.isAbsolute(w)) return w;
  if (w.endsWith(".json")) return path.resolve(PROJECT, w);
  return path.resolve(PROJECT, "workflows", w + ".json");
})();
const TIMEOUT_MS = Number(args.timeout || 900) * 1000;
const COUNT = Math.max(1, Number(args.count || 1));

let promptText = args.prompt ? String(args.prompt) : "";
if (args["prompt-file"]) promptText = fs.readFileSync(String(args["prompt-file"]), "utf8").trim();
if (!promptText) {
  console.error("缺少 --prompt 或 --prompt-file");
  process.exit(1);
}

const splitList = (v) => (v ? String(v).split(/[,，;]/).map((s) => s.trim()).filter(Boolean) : []);

/* ---------------- 工具 ---------------- */
async function httpJson(url, data, timeout = 60_000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: data !== undefined ? "POST" : "GET",
      headers: data !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: data !== undefined ? JSON.stringify(data) : undefined,
      signal: ctl.signal,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`HTTP ${res.status} ${url}: ${text.slice(0, 500)}`);
    return text ? JSON.parse(text) : {};
  } finally {
    clearTimeout(t);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function localTime(d = new Date()) {
  const p = (n) => String(n).padStart(2, "0");
  return `${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/* ---------------- 工作流（UI 格式）→ API prompt ---------------- */
const UI_ONLY = new Set([
  "SetNode", "GetNode", "Reroute", "Note", "MarkdownNote", "PrimitiveNode",
  "Fast Groups Muter (rgthree)", "Fast Groups Bypasser (rgthree)", "Seed (rgthree)",
  "PlaySound|pysssss", "PreviewAny", "PreviewImage",
]);
const CONTROL = new Set(["fixed", "increment", "decrement", "randomize"]);
const PRIMITIVE = new Set(["INT", "FLOAT", "STRING", "BOOLEAN", "COMBO"]);

function widgetNames(info) {
  if (!info) return [];
  const inp = info.input || {};
  const order = info.input_order || {
    required: Object.keys(inp.required || {}),
    optional: Object.keys(inp.optional || {}),
  };
  const names = [];
  for (const sec of ["required", "optional"]) {
    for (const name of order[sec] || []) {
      const spec = (inp[sec] || {})[name];
      if (!spec) continue;
      const t = spec[0];
      const opts = spec.length > 1 && spec[1] && typeof spec[1] === "object" ? spec[1] : {};
      if (opts.forceInput || opts.rawLink || opts.socketless) continue;
      if (Array.isArray(t) || PRIMITIVE.has(t)) names.push(name);
    }
  }
  return names;
}

function buildPrompt(wf, objectInfo, ov) {
  const nodes = new Map(wf.nodes.map((n) => [n.id, n]));
  const links = new Map(wf.links.map((l) => [l[0], l]));
  const ue = new Map();
  for (const u of (wf.extra && wf.extra.ue_links) || []) {
    ue.set(`${u.downstream}:${u.downstream_slot}`, [String(u.upstream), Number(u.upstream_slot)]);
  }
  const sets = new Map();
  for (const n of wf.nodes) {
    if (n.type === "SetNode" && n.inputs && n.inputs[0]) sets.set(n.widgets_values[0], n.inputs[0].link);
  }

  const resolveLink = (linkId, depth = 0) => {
    if (depth > 32) throw new Error("link resolution loop");
    const l = links.get(linkId);
    if (!l) throw new Error("missing link " + linkId);
    const src = nodes.get(l[1]);
    if (src.type === "GetNode") return resolveLink(sets.get(src.widgets_values[0]), depth + 1);
    if (src.type === "Reroute") return resolveLink(src.inputs[0].link, depth + 1);
    if (src.type === "Seed (rgthree)" || src.type === "PrimitiveNode") return { lit: src.widgets_values[0] };
    return { link: [String(src.id), l[2]] };
  };

  const active = wf.nodes.filter(
    (n) => (n.mode || 0) === 0 && !UI_ONLY.has(n.type) && !String(n.type).startsWith("Anything Everywhere")
  );

  const prompt = {};
  for (const n of active) {
    const ct = n.type;
    const info = objectInfo[ct];
    const inputs = {};

    (n.inputs || []).forEach((inp, idx) => {
      if (inp.link != null) {
        const r = resolveLink(inp.link);
        inputs[inp.name] = r.lit !== undefined ? r.lit : r.link;
      } else if (ue.has(`${n.id}:${idx}`)) {
        inputs[inp.name] = ue.get(`${n.id}:${idx}`);
      }
    });

    const wv = n.widgets_values;
    if (ct === "Power Lora Loader (rgthree)") {
      let k = 0;
      for (const item of wv || []) {
        if (item && typeof item === "object" && item.lora) {
          k++;
          inputs[`lora_${k}`] = {
            on: item.on !== false,
            lora: item.lora,
            strength: item.strength ?? 1,
            strengthTwo: item.strengthTwo ?? null,
          };
        }
      }
    } else if (wv != null && info) {
      const wnames = widgetNames(info);
      const vals = Array.isArray(wv) ? [...wv] : [];
      if (vals.length === wnames.length + 1 && vals.length > 1 && CONTROL.has(vals[1])) vals.splice(1, 1);
      wnames.forEach((name, i) => {
        if (i < vals.length && !(name in inputs)) inputs[name] = vals[i];
      });
    }

    prompt[String(n.id)] = { class_type: ct, inputs, _meta: { title: n.title || ct } };
  }

  // ---- overrides ----
  const byClass = (cls) => Object.keys(prompt).filter((k) => prompt[k].class_type === cls);

  for (const k of byClass("CLIPTextEncode")) {
    if (typeof prompt[k].inputs.text === "string") { prompt[k].inputs.text = ov.prompt; break; }
  }
  if (ov.negative) {
    for (const k of byClass("CLIPTextEncode")) {
      if (prompt[k].inputs.text === "" || prompt[k].inputs.text == null) { prompt[k].inputs.text = ov.negative; break; }
    }
  }
  for (const k of byClass("KSampler")) {
    if ("seed" in prompt[k].inputs) prompt[k].inputs.seed = ov.seed;
  }
  if (ov.width && ov.height) {
    for (const k of byClass("EmptyLatentImage")) {
      prompt[k].inputs.width = ov.width;
      prompt[k].inputs.height = ov.height;
    }
  }
  if (ov.prefix) {
    for (const k of byClass("SaveImage")) prompt[k].inputs.filename_prefix = ov.prefix;
  }
  return prompt;
}

/* ---------------- 提交 & 等待 ---------------- */
async function submitAndWait(prompt, timeoutMs) {
  const res = await httpJson(`${COMFY}/prompt`, { prompt, client_id: "ai-gallery-generate" });
  const pid = res.prompt_id;
  const t0 = Date.now();
  while (Date.now() - t0 < timeoutMs) {
    const hist = await httpJson(`${COMFY}/history/${pid}`);
    if (hist[pid]) {
      const h = hist[pid];
      const st = h.status || {};
      if (st.status_str === "error") {
        const errs = (st.messages || []).filter((m) => m && m[0] === "execution_error");
        throw new Error("execution error: " + JSON.stringify(errs).slice(0, 600));
      }
      if (st.completed || (h.outputs && Object.keys(h.outputs).length)) return { pid, h, seconds: (Date.now() - t0) / 1000 };
    }
    await sleep(1000);
  }
  throw new Error("timeout waiting for " + pid);
}

async function downloadImage(img) {
  const q = new URLSearchParams({ filename: img.filename, subfolder: img.subfolder || "", type: img.type || "output" });
  const res = await fetch(`${COMFY}/view?${q}`);
  if (!res.ok) throw new Error("download failed " + res.status);
  return Buffer.from(await res.arrayBuffer());
}


/* ---------------- 从本次提交的 API prompt + PNG 中提取完整生成参数（写进 sidecar JSON） ---------------- */
function extractParams(prompt, buf) {
  const meta = {};
  const loras = [];
  let width = 0, height = 0;
  try {
    if (buf && buf.length > 24 && buf.toString("latin1", 1, 4) === "PNG") {
      width = buf.readUInt32BE(16);
      height = buf.readUInt32BE(20);
    }
  } catch { /* ignore */ }
  for (const node of Object.values(prompt || {})) {
    const ct = node.class_type || "";
    const inp = node.inputs || {};
    if (meta.steps == null && typeof inp.steps === "number") {
      meta.steps = inp.steps;
      if (typeof inp.cfg === "number") meta.cfg = inp.cfg;
      if (typeof inp.sampler_name === "string") meta.sampler = inp.sampler_name;
      if (typeof inp.scheduler === "string") meta.scheduler = inp.scheduler;
      if (typeof inp.denoise === "number") meta.denoise = inp.denoise;
      const sd = inp.seed ?? inp.noise_seed;
      if (typeof sd === "number" || typeof sd === "string") meta.seed = sd;
    }
    if (/UNETLoader|CheckpointLoader/i.test(ct)) {
      const name = inp.unet_name || inp.ckpt_name;
      if (name) meta.model = String(name).replace(/\.(safetensors|ckpt|gguf|pt)$/i, "");
    }
    if (ct === "CLIPLoader" && inp.clip_name) meta.text_encoder = String(inp.clip_name).replace(/\.(safetensors|ckpt)$/i, "");
    if (ct === "VAELoader" && inp.vae_name) meta.vae = String(inp.vae_name).replace(/\.(safetensors|ckpt)$/i, "");
    if (ct === "ResolutionSelector" && inp.aspect_ratio) meta.aspect = inp.aspect_ratio;
    if (/LoraLoader|Power Lora/i.test(ct)) {
      if (typeof inp.lora_name === "string" && inp.lora_name) {
        loras.push(String(inp.lora_name).replace(/\.(safetensors|ckpt)$/i, "").split(/[\/]/).pop());
      }
      for (const [k, v] of Object.entries(inp)) {
        if (/^lora_\d+$/i.test(k) && v && typeof v === "object" && v.on && v.lora) {
          loras.push(String(v.lora).replace(/\.safetensors$/i, "").split(/[\/]/).pop());
        }
      }
    }
  }
  if (loras.length) meta.loras = Array.from(new Set(loras));
  if (width) { meta.width = width; meta.height = height; }
  return meta;
}

/* ---------------- 主流程 ---------------- */
async function main() {
  const wf = JSON.parse(fs.readFileSync(WORKFLOW_PATH, "utf8"));
  const objectInfo = await httpJson(`${COMFY}/object_info`, undefined, 120_000);

  const day = localDate();
  const outDir = path.join(OUT_ROOT, day);
  fs.mkdirSync(outDir, { recursive: true });

  const baseTags = splitList(args.tags);
  const collections = splitList(args.collections);
  const character = args.character || args.char || "";
  const title = args.title ? String(args.title) : "";

  for (let i = 0; i < COUNT; i++) {
    const seed = args.seed != null && args.seed !== true ? Number(args.seed) + i : randomInt(0, 281474976710655);
    const prompt = buildPrompt(wf, objectInfo, {
      prompt: promptText,
      negative: args.negative ? String(args.negative) : "",
      seed,
      width: args.width ? Number(args.width) : undefined,
      height: args.height ? Number(args.height) : undefined,
      prefix: `${CONFIG.filenamePrefix || "ai"}/${day}/${nanoid(6)}`,
    });

    if (args["dry-run"]) {
      console.log(JSON.stringify({ dryRun: true, seed, nodes: Object.keys(prompt).length }));
      continue;
    }

    const { h, seconds } = await submitAndWait(prompt, TIMEOUT_MS);
    const images = [];
    for (const o of Object.values(h.outputs || {})) images.push(...(o.images || []));
    if (!images.length) throw new Error("no output image");
    const buf = await downloadImage(images[0]);

    const stamp = `${day.replace(/-/g, "")}_${localTime()}`;
    let slug = args.name ? String(args.name).replace(/[\\/:*?"<>|]/g, "_") : `gen_${stamp}_${seed % 100000}`;
    if (COUNT > 1 && args.name) slug = `${slug}_${i + 1}`;
    let file = slug + ".png";
    let n = 1;
    while (fs.existsSync(path.join(outDir, file))) {
      file = `${slug}_${++n}.png`;
    }
    const stem = file.replace(/\.png$/, "");
    fs.writeFileSync(path.join(outDir, file), buf);

    const now = new Date().toISOString();
    const params = extractParams(prompt, buf);
    const sidecar = {
      version: 1,
      title: title || stem,
      character: character || "",
      tags: baseTags,
      collections,
      featured: !!args.featured,
      hero: !!args.hero,
      order: 900,
      createdAt: now,
      prompt: promptText,
      negative: args.negative ? String(args.negative) : "",
      tool: "ComfyUI",
      workflow: CONFIG.workflowName || path.basename(WORKFLOW_PATH, ".json"),
      model: params.model,
      text_encoder: params.text_encoder,
      vae: params.vae,
      aspect: params.aspect,
      seed: params.seed ?? seed,
      steps: params.steps,
      cfg: params.cfg,
      sampler: params.sampler,
      scheduler: params.scheduler,
      denoise: params.denoise,
      width: params.width || (args.width ? Number(args.width) : undefined),
      height: params.height || (args.height ? Number(args.height) : undefined),
      loras: params.loras,
      generator: { script: "scripts/generate.mjs", comfyUrl: COMFY, workflowPath: WORKFLOW_PATH },
    };
    fs.writeFileSync(path.join(outDir, stem + ".json"), JSON.stringify(sidecar, null, 2) + "\n", "utf8");

    console.log(
      JSON.stringify({ ok: true, file: path.join(outDir, file), json: path.join(outDir, stem + ".json"), seed, seconds: Math.round(seconds) })
    );
  }
}

main().catch((e) => {
  console.error("生成失败:", e && e.message ? e.message : e);
  process.exit(1);
});
