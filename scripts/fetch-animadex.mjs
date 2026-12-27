#!/usr/bin/env node
/**
 * 构建 AnimaDex 人物标签数据集（data/characters/）
 *
 * 数据来源（均为公开、可合法获取）：
 *  1) AnimaDex（https://animadex.net）官方 sitemap → 200 个热门人物页（robots 允许的公开 HTML，不访问 /api/）
 *     → 提供人物页链接、示例图、规范显示名 / 系列名
 *  2) AnimaDex 同源 Danbooru 人物标签 CSV（Laxhar/noob-wiki · danbooru_character.csv，经 hf-mirror 下载）
 *     → 全量角色（character / copyright / trigger / core_tags / count / solo_count），按人气阈值筛选
 *  两者按 slug 合并；分类沿用 AnimaDex 官方 facet 词表（性别 / 发色 / 发长 / 瞳色）+ 系列
 *
 * 用法：npm run fetch-characters [-- --min-count 1000] [-- --refresh-csv]
 * 输出：characters.json · categories.json · characters.md
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "data", "characters");
const CACHE_DIR = path.join(ROOT, ".cache", "animadex");
const CSV_PATH = path.join(CACHE_DIR, "danbooru_character.csv");
const CSV_URLS = [
  "https://hf-mirror.com/datasets/Laxhar/noob-wiki/resolve/main/danbooru_character.csv",
  "https://huggingface.co/datasets/Laxhar/noob-wiki/resolve/main/danbooru_character.csv",
];
const BASE = "https://animadex.net";
const UA = "Mozilla/5.0 (compatible; AI_gallery-dataset-fetch/1.0)";
const CONCURRENCY = 5;
const DELAY_MS = 60;

const argv = process.argv.slice(2);
const argVal = (name, def) => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] ? argv[i + 1] : def; };
const MIN_COUNT = Number(argVal("--min-count", 1000));
const REFRESH_CSV = argv.includes("--refresh-csv");

// ---- AnimaDex 官方 facet 词表（来自 zetaneko/AnimaDex animadex/db.py） ----
const HAIR_COLOR_TAGS = new Set([
  "aqua hair", "black hair", "blonde hair", "blue hair", "brown hair", "dark blue hair", "gradient hair",
  "green hair", "grey hair", "light blue hair", "light brown hair", "light green hair", "light purple hair",
  "multicolored hair", "orange hair", "pink hair", "purple hair", "red hair", "silver hair", "split-color hair",
  "streaked hair", "two-tone hair", "white hair",
]);
const HAIR_LENGTH_ORDER = ["very short hair", "short hair", "medium hair", "long hair", "very long hair", "absurdly long hair"];
const EYE_COLOR_TAGS = new Set([
  "aqua eyes", "black eyes", "blue eyes", "brown eyes", "gradient eyes", "green eyes", "grey eyes",
  "multicolored eyes", "orange eyes", "pink eyes", "purple eyes", "red eyes", "two-tone eyes", "yellow eyes",
]);
const GENDER_TAGS = { "1boy": "Male", "1girl": "Female", "1other": "Ambiguous", "no humans": "Non-Human" };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, timeoutMs = 60000) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), timeoutMs);
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: ctl.signal });
      clearTimeout(t);
      if (!res.ok) throw new Error("HTTP " + res.status);
      return await res.text();
    } catch (e) {
      if (attempt === 3) throw e;
      await sleep(800 * attempt);
    }
  }
  throw new Error("unreachable");
}

function decodeEntities(s) {
  return String(s || "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

/** 极简 CSV 解析（支持引号、转义引号、换行） */
function parseCSV(text) {
  const rows = [];
  let row = [], field = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === ",") { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field); field = ""; if (row.length > 1 || row[0] !== "") rows.push(row); row = []; }
    else if (ch !== "\r") field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const titleCase = (slug) => String(slug || "").replace(/_/g, " ").replace(/\b[a-z]/g, (c) => c.toUpperCase()).trim();

function facetsFromTags(tags) {
  const hairColors = tags.filter((t) => HAIR_COLOR_TAGS.has(t));
  const hairLength = HAIR_LENGTH_ORDER.filter((t) => tags.includes(t));
  const eyeColors = tags.filter((t) => EYE_COLOR_TAGS.has(t));
  const genderTag = tags.find((t) => t in GENDER_TAGS) || "";
  return { gender: genderTag ? GENDER_TAGS[genderTag] : "Unknown", hairColor: hairColors, hairLength, eyeColor: eyeColors };
}

/* ---------------- 1) 抓 AnimaDex 公开人物页（sitemap → /c/<slug>） ---------------- */
async function scrapeAnimadex() {
  console.log("→ 读取 AnimaDex sitemap …");
  const sitemap = await fetchText(`${BASE}/sitemap.xml`);
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]*\/c\/[^<]+)<\/loc>/g)).map((m) => m[1].trim());
  console.log(`  sitemap 人物页：${urls.length}`);
  const map = new Map();
  let idx = 0, done = 0;
  async function worker() {
    while (idx < urls.length) {
      const url = urls[idx++];
      const slug = decodeURIComponent(url.split("/c/")[1] || "");
      try {
        const html = await fetchText(url, 30000);
        const name = decodeEntities((html.match(/<h1 class="char-name">([\s\S]*?)<\/h1>/) || [])[1] || "").trim();
        const series = decodeEntities((html.match(/class="char-series"[^>]*>([\s\S]*?)<\/a>/) || [])[1] || "").trim();
        const imageUrl = decodeEntities((html.match(/<figure class="char-hero">\s*<img src="([^"]+)"/) || [])[1] || "");
        map.set(slug, { name, series, imageUrl, animadexUrl: url });
      } catch (e) {
        console.warn(`  ! animadex ${slug}: ${e.message}`);
      }
      done++;
      if (done % 50 === 0) console.log(`  AnimaDex ${done}/${urls.length}`);
      await sleep(DELAY_MS);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  return map;
}

/* ---------------- 2) 下载 Danbooru 人物 CSV ---------------- */
async function loadCSV() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  if (!fs.existsSync(CSV_PATH) || REFRESH_CSV) {
    let ok = false;
    for (const url of CSV_URLS) {
      try {
        console.log("→ 下载 Danbooru 人物 CSV：" + url);
        const ctl = new AbortController();
        const t = setTimeout(() => ctl.abort(), 180000);
        const res = await fetch(url, { headers: { "User-Agent": UA }, signal: ctl.signal });
        clearTimeout(t);
        if (!res.ok) throw new Error("HTTP " + res.status);
        const buf = Buffer.from(await res.arrayBuffer());
        fs.writeFileSync(CSV_PATH, buf);
        console.log(`  已保存 ${(buf.length / 1024 / 1024).toFixed(1)} MB`);
        ok = true;
        break;
      } catch (e) {
        console.warn("  失败：" + e.message);
      }
    }
    if (!ok) throw new Error("CSV 下载失败（检查网络）");
  } else {
    console.log("→ 使用缓存的 CSV：" + CSV_PATH);
  }
  return fs.readFileSync(CSV_PATH, "utf8");
}

async function main() {
  const animadex = await scrapeAnimadex();
  const csvText = await loadCSV();

  console.log("→ 解析 CSV …");
  const rows = parseCSV(csvText);
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name) => header.indexOf(name);
  const iChar = col("character"), iCopy = col("copyright"), iTrig = col("trigger"),
        iTags = col("core_tags"), iCount = col("count"), iSolo = col("solo_count"), iUrl = col("url");
  if (iChar < 0 || iCopy < 0 || iTrig < 0) throw new Error("CSV 列不符合预期：" + header.join(","));

  const characters = [];
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const slug = (row[iChar] || "").trim();
    if (!slug) continue;
    const count = Number((row[iCount] || "0").replace(/[^\d]/g, "")) || 0;
    const am = animadex.get(slug);
    if (count < MIN_COUNT && !am) continue;
    const seriesSlug = (row[iCopy] || "").trim();
    const tags = String(row[iTags] || "").split(",").map((t) => t.trim()).filter(Boolean);
    const trigger = (row[iTrig] || "").trim();
    const amName = am?.name || "";
    const name = amName || titleCase(slug);
    characters.push({
      slug,
      name,
      series: am?.series || titleCase(seriesSlug),
      seriesSlug,
      trigger,
      tags,
      count,
      soloCount: Number((row[iSolo] || "0").replace(/[^\d]/g, "")) || 0,
      url: (row[iUrl] || "").trim() || `${BASE}/c/${encodeURIComponent(slug)}`,
      animadexUrl: am?.animadexUrl || "",
      imageUrl: am?.imageUrl || "",
      facets: facetsFromTags(tags),
    });
  }
  characters.sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
  const fetchedAt = new Date().toISOString();
  console.log(`✓ 合并完成：${characters.length} 个角色（count ≥ ${MIN_COUNT} 或 AnimaDex 收录；AnimaDex 页面 ${animadex.size} 个）`);

  // ---- categories.json ----
  const group = (getKeys) => {
    const map = new Map();
    for (const c of characters) {
      for (const k of getKeys(c)) {
        if (!k) continue;
        if (!map.has(k)) map.set(k, []);
        map.get(k).push({ slug: c.slug, name: c.name, series: c.series, count: c.count, trigger: c.trigger });
      }
    }
    return Array.from(map.entries())
      .map(([key, list]) => ({ key, total: list.length, characters: list.sort((a, b) => b.count - a.count) }))
      .sort((a, b) => b.total - a.total);
  };
  const categories = {
    fetchedAt,
    total: characters.length,
    bySeries: group((c) => [c.series]),
    byGender: group((c) => [c.facets.gender]),
    byHairColor: group((c) => c.facets.hairColor),
    byHairLength: group((c) => c.facets.hairLength),
    byEyeColor: group((c) => c.facets.eyeColor),
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, "characters.json"),
    JSON.stringify({
      source: { animadex: BASE + "/?mode=characters&sort=liked", csv: "Laxhar/noob-wiki · danbooru_character.csv (hf-mirror)", minCount: MIN_COUNT },
      fetchedAt,
      total: characters.length,
      characters,
    }, null, 2) + "\n",
    "utf8"
  );
  fs.writeFileSync(path.join(OUT_DIR, "categories.json"), JSON.stringify(categories, null, 2) + "\n", "utf8");

  // ---- characters.md ----
  const md = [];
  md.push("# AnimaDex 人物标签索引（角色大全）", "");
  md.push(`> 来源：AnimaDex 公开人物页 + 其同源 Danbooru 人物标签 CSV（Laxhar/noob-wiki）；抓取时间 ${fetchedAt.slice(0, 10)}，共 **${characters.length}** 个角色、**${categories.bySeries.length}** 个系列（count ≥ ${MIN_COUNT} 的 Danbooru 角色 + AnimaDex 收录角色）。`);
  md.push("> 生成图片时：把对应角色的 `trigger`（如 `klee \\(genshin impact\\), genshin impact`）原样放在提示词 `Subject:` 开头。", "");
  md.push("## 分类统计", "");
  md.push(`- 系列（Series）：${categories.bySeries.length} 个`);
  md.push(`- 性别：${categories.byGender.map((g) => `${g.key} ${g.total}`).join(" · ")}`);
  md.push(`- 发色：${categories.byHairColor.length} 类 · 发长：${categories.byHairLength.length} 类 · 瞳色：${categories.byEyeColor.length} 类`, "");
  md.push("### 系列 Top 40（按角色数）", "");
  md.push("| 系列 | 角色数 |");
  md.push("| --- | --- |");
  for (const s of categories.bySeries.slice(0, 40)) md.push(`| ${s.key} | ${s.total} |`);
  md.push("", "## 人气 Top 150（按参考图数量）", "");
  md.push("| # | 角色 | 系列 | Trigger | 标签 | 数量 |");
  md.push("| --- | --- | --- | --- | --- | --- |");
  characters.slice(0, 150).forEach((c, i) => {
    md.push(`| ${i + 1} | ${c.name} | ${c.series} | \`${c.trigger}\` | ${c.tags.join(", ")} | ${c.count} |`);
  });
  md.push("", "## 全部角色（按系列分组）", "");
  for (const s of categories.bySeries) {
    md.push(`### ${s.key}（${s.total}）`, "");
    for (const c of s.characters) md.push(`- **${c.name}** — \`${c.trigger}\` — ${c.count}`);
    md.push("");
  }
  fs.writeFileSync(path.join(OUT_DIR, "characters.md"), md.join("\n") + "\n", "utf8");

  const genshin = characters.filter((c) => /genshin/i.test(c.seriesSlug));
  console.log(`  系列 ${categories.bySeries.length} 个，Top5：` + categories.bySeries.slice(0, 5).map((s) => `${s.key}(${s.total})`).join("、"));
  console.log(`  Genshin Impact 角色 ${genshin.length} 个：` + genshin.slice(0, 14).map((c) => c.slug).join(", ") + " …");
}

main().catch((e) => {
  console.error("构建失败：", e && e.message ? e.message : e);
  process.exit(1);
});
