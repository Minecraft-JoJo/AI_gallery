#!/usr/bin/env node
/**
 * 抓取 AnimaDex 人物目录（https://animadex.net/?mode=characters&sort=liked）
 * 只抓 robots.txt 允许的公开 HTML：sitemap.xml → 每个 /c/<slug> 人物页（不碰 /api/）。
 * 输出到 data/characters/：
 *   characters.json  完整数据（含分类 facets）
 *   categories.json  按 系列 / 性别 / 发色 / 发长 / 瞳色 分组
 *   characters.md    人类 / AI 可读的 Markdown 索引
 *
 * 用法：npm run fetch-characters
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_DIR = path.join(ROOT, "data", "characters");
const BASE = "https://animadex.net";
const UA = "Mozilla/5.0 (compatible; AI_gallery-dataset-fetch/1.0)";
const CONCURRENCY = 5;
const DELAY_MS = 60;

// AnimaDex 官方 facet 词表（来自 zetaneko/AnimaDex animadex/db.py）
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

async function fetchText(url) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA } });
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
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
}

function parseCharacterPage(html, slug) {
  const name = decodeEntities((html.match(/<h1 class="char-name">([\s\S]*?)<\/h1>/) || [])[1] || "").trim();
  const seriesRaw = (html.match(/class="char-series"[^>]*>([\s\S]*?)<\/a>/) || [])[1] || "";
  const series = decodeEntities(seriesRaw).trim();
  const seriesSlug = decodeEntities((html.match(/copyright=([^"&]+)/) || [])[1] || "");
  const countText = decodeEntities((html.match(/class="char-count">([\s\S]*?)<\/span>/) || [])[1] || "");
  const countMatch = countText.replace(/,/g, "").match(/\d+/);
  const count = countMatch ? Number(countMatch[0]) : 0;
  const trigger = decodeEntities((html.match(/class="char-trigger-code">([\s\S]*?)<\/code>/) || [])[1] || "").trim();
  const tagsBlock = (html.match(/<ul class="char-tag-list">([\s\S]*?)<\/ul>/) || [])[1] || "";
  const tags = Array.from(tagsBlock.matchAll(/<li class="tag">([\s\S]*?)<\/li>/g)).map((m) => decodeEntities(m[1]).trim()).filter(Boolean);
  const imageUrl = decodeEntities((html.match(/<figure class="char-hero">\s*<img src="([^"]+)"/) || [])[1] || "");
  const danbooruUrl = decodeEntities((html.match(/href="(https:\/\/danbooru\.donmai\.us\/posts\?tags=[^"]+)"/) || [])[1] || "");

  // ---- facets（按官方词表归类） ----
  const hairColors = tags.filter((t) => HAIR_COLOR_TAGS.has(t));
  const hairLength = tags.filter((t) => HAIR_LENGTH_ORDER.includes(t));
  const eyeColors = tags.filter((t) => EYE_COLOR_TAGS.has(t));
  const genderTag = tags.find((t) => t in GENDER_TAGS) || "";
  return {
    slug,
    name,
    series,
    seriesSlug,
    trigger: trigger || (name && series ? `${name.toLowerCase()}, ${series.toLowerCase()}` : name),
    tags,
    count,
    url: `${BASE}/c/${encodeURIComponent(slug)}`,
    imageUrl,
    danbooruUrl,
    facets: {
      gender: genderTag ? GENDER_TAGS[genderTag] : "Unknown",
      hairColor: hairColors,
      hairLength,
      eyeColor: eyeColors,
    },
  };
}

async function main() {
  console.log("→ 读取 sitemap …");
  const sitemap = await fetchText(`${BASE}/sitemap.xml`);
  const charUrls = Array.from(sitemap.matchAll(/<loc>([^<]*\/c\/[^<]+)<\/loc>/g)).map((m) => m[1].trim());
  console.log(`  sitemap 中找到 ${charUrls.length} 个人物页`);
  if (!charUrls.length) throw new Error("sitemap 里没有人物页");

  const results = [];
  let idx = 0, done = 0;
  async function worker() {
    while (idx < charUrls.length) {
      const url = charUrls[idx++];
      const slug = decodeURIComponent(url.split("/c/")[1] || "");
      try {
        const html = await fetchText(url);
        results.push(parseCharacterPage(html, slug));
      } catch (e) {
        console.warn(`  ! ${slug}: ${e.message}`);
      }
      done++;
      if (done % 25 === 0) console.log(`  已抓取 ${done}/${charUrls.length}`);
      await sleep(DELAY_MS);
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  results.sort((a, b) => b.count - a.count || a.slug.localeCompare(b.slug));
  const fetchedAt = new Date().toISOString();

  // ---- categories.json ----
  const group = (getKeys) => {
    const map = new Map();
    for (const c of results) {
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
    bySeries: group((c) => [c.series]),
    byGender: group((c) => [c.facets.gender]),
    byHairColor: group((c) => c.facets.hairColor),
    byHairLength: group((c) => c.facets.hairLength),
    byEyeColor: group((c) => c.facets.eyeColor),
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, "characters.json"), JSON.stringify({ source: BASE + "/?mode=characters&sort=liked", fetchedAt, total: results.length, characters: results }, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(OUT_DIR, "categories.json"), JSON.stringify(categories, null, 2) + "\n", "utf8");

  // ---- characters.md ----
  const md = [];
  md.push("# AnimaDex 人物标签索引（角色大全）", "");
  md.push(`> 来源：${BASE}/?mode=characters&sort=liked（公开人物页，抓取时间 ${fetchedAt.slice(0, 10)}，共 ${results.length} 个角色）`);
  md.push("> 生成图片时：把对应角色的 `trigger`（如 `hatsune miku, vocaloid`）原样放在提示词 `Subject:` 开头。", "");
  md.push("## 分类统计", "");
  md.push(`- 系列（Series）：${categories.bySeries.length} 个`);
  md.push(`- 性别：${categories.byGender.map((g) => `${g.key} ${g.total}`).join(" · ")}`);
  md.push(`- 发色：${categories.byHairColor.length} 类 · 发长：${categories.byHairLength.length} 类 · 瞳色：${categories.byEyeColor.length} 类`, "");
  md.push("### 系列 Top 30（按角色数）", "");
  md.push("| 系列 | 角色数 |");
  md.push("| --- | --- |");
  for (const s of categories.bySeries.slice(0, 30)) md.push(`| ${s.key} | ${s.total} |`);
  md.push("", "## 人气 Top 100（按收藏/参考图数量）", "");
  md.push("| # | 角色 | 系列 | Trigger | 标签 | 数量 |");
  md.push("| --- | --- | --- | --- | --- | --- |");
  results.slice(0, 100).forEach((c, i) => {
    md.push(`| ${i + 1} | ${c.name} | ${c.series} | \`${c.trigger}\` | ${c.tags.join(", ")} | ${c.count} |`);
  });
  md.push("", "## 全部角色（按系列分组）", "");
  for (const s of categories.bySeries) {
    md.push(`### ${s.key}（${s.total}）`, "");
    for (const c of s.characters) {
      const rec = results.find((r) => r.slug === c.slug);
      md.push(`- **${c.name}** — \`${c.trigger}\` — ${rec.tags.join(", ")}（${c.count}）`);
    }
    md.push("");
  }
  fs.writeFileSync(path.join(OUT_DIR, "characters.md"), md.join("\n") + "\n", "utf8");

  console.log(`✓ 完成：${results.length} 个角色 → data/characters/{characters.json, categories.json, characters.md}`);
  console.log(`  系列 ${categories.bySeries.length} 个，Top5：` + categories.bySeries.slice(0, 5).map((s) => `${s.key}(${s.total})`).join("、"));
}

main().catch((e) => {
  console.error("抓取失败：", e && e.message ? e.message : e);
  process.exit(1);
});
