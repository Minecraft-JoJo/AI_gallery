#!/usr/bin/env node
/**
 * 收件箱工具：列出 pics/tmp/ 里等待整理的图片及其内嵌元数据（不读图，只看提示词 / 工作流元数据）。
 * 用法：npm run inbox [-- --json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TMP = path.resolve(__dirname, "..", "pics", "tmp");
const IMG_RE = /\.(png|jpe?g|webp|avif|gif|bmp)$/i;
const asJson = process.argv.includes("--json");

function pngInfo(file) {
  const data = fs.readFileSync(file);
  const out = { width: 0, height: 0, chunks: {} };
  if (data.length < 24 || data.toString("latin1", 1, 4) !== "PNG") return out;
  let pos = 8;
  while (pos + 8 <= data.length) {
    const len = data.readUInt32BE(pos);
    const type = data.toString("latin1", pos + 4, pos + 8);
    const chunk = data.subarray(pos + 8, pos + 8 + len);
    if (type === "IHDR" && len >= 8) { out.width = chunk.readUInt32BE(0); out.height = chunk.readUInt32BE(4); }
    else if (type === "tEXt") {
      const z = chunk.indexOf(0);
      if (z > 0) out.chunks[chunk.toString("latin1", 0, z)] = chunk.toString("utf8", z + 1);
    } else if (type === "IEND") break;
    pos += 12 + len;
  }
  return out;
}

function summarize(file) {
  const stem = path.basename(file).replace(/\.[^.]+$/, "");
  const info = { file: path.basename(file), stem, bytes: fs.statSync(file).size, mtime: new Date(fs.statSync(file).mtimeMs).toISOString() };
  try {
    const p = pngInfo(file);
    info.width = p.width; info.height = p.height;
    let prompt = ""; let params = {};
    if (p.chunks.prompt) {
      try {
        let j;
        try { j = JSON.parse(p.chunks.prompt); } catch { j = JSON.parse(p.chunks.prompt.replace(/([:\[,]\s*)(-?Infinity|NaN)(\s*[,}\]])/g, "$1null$3")); }
        const texts = []; const loras = [];
        for (const n of Object.values(j)) {
          const ct = n.class_type || ""; const inp = n.inputs || {};
          if (params.steps == null && typeof inp.steps === "number") {
            params.steps = inp.steps; params.cfg = inp.cfg; params.sampler = inp.sampler_name; params.scheduler = inp.scheduler; params.denoise = inp.denoise;
            let sd = inp.seed ?? inp.noise_seed;
            if (Array.isArray(sd)) { const src = j[String(sd[0])]; sd = src && src.inputs ? (src.inputs.seed ?? src.inputs.noise_seed) : undefined; }
            params.seed = sd;
          }
          if (/UNETLoader|CheckpointLoader/i.test(ct)) params.model = String(inp.unet_name || inp.ckpt_name || "").replace(/\.[^.]+$/, "");
          if (/LoraLoader|Power Lora/i.test(ct)) {
            if (typeof inp.lora_name === "string") loras.push(inp.lora_name.split(/[\/]/).pop().replace(/\.[^.]+$/, ""));
            for (const [k, v] of Object.entries(inp)) if (/^lora_\d+$/i.test(k) && v && v.on && v.lora) loras.push(String(v.lora).split(/[\/]/).pop().replace(/\.[^.]+$/, ""));
          }
          if (/CLIPTextEncode/i.test(ct) && typeof inp.text === "string" && inp.text.trim()) texts.push(inp.text.trim());
        }
        texts.sort((a, b) => b.length - a.length);
        prompt = texts[0] || "";
        if (loras.length) params.loras = Array.from(new Set(loras));
      } catch { /* ignore */ }
    }
    if (p.chunks.parameters) { info.hasA1111Parameters = true; }
    const txt = path.join(path.dirname(file), stem + ".txt");
    if (fs.existsSync(txt)) prompt = fs.readFileSync(txt, "utf8").trim();
    info.prompt = prompt.slice(0, 400) + (prompt.length > 400 ? " …" : "");
    info.promptLength = prompt.length;
    info.params = params;
  } catch (e) { info.error = String(e && e.message ? e.message : e); }
  return info;
}

const files = fs.existsSync(TMP) ? fs.readdirSync(TMP).filter((f) => IMG_RE.test(f)).sort() : [];
const list = files.map((f) => summarize(path.join(TMP, f)));
if (asJson) { console.log(JSON.stringify(list, null, 2)); }
else if (!list.length) { console.log("pics/tmp 收件箱是空的。"); }
else {
  console.log(`pics/tmp 收件箱里有 ${list.length} 张待整理图片：`);
  for (const it of list) {
    console.log(`- ${it.file} (${it.width}x${it.height}, ${it.mtime.slice(0, 10)})`);
    if (it.params && Object.keys(it.params).length) console.log(`    params: ${JSON.stringify(it.params)}`);
    if (it.prompt) console.log(`    prompt: ${it.prompt.replace(/\s+/g, " ").slice(0, 140)}…`);
  }
  console.log("\n整理：移动到 pics/<YYYY-MM-DD>/<slug>.png，写同名 <slug>.json（title/character/tags/prompt + 全部参数），再 npm run organize");
}
