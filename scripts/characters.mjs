#!/usr/bin/env node
/**
 * 查询 AnimaDex 人物数据集（data/characters/characters.json）
 *
 * 用法：
 *   npm run characters -- stats
 *   npm run characters -- search miku
 *   npm run characters -- list --series "Genshin Impact" --limit 10
 *   npm run characters -- list --gender Female --hair "purple hair" --eye "purple eyes" --sort count --limit 20
 *   npm run characters -- random --series Touhou
 *   npm run characters -- show raiden_shogun --subject
 *
 * 选项：--series <名称/子串>  --gender Female|Male|...  --hair <发色 tag>  --eye <瞳色 tag>
 *       --hair-length <发长 tag>  --tag <任意标签>  --sort count|name  --limit N  --json  --subject
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(__dirname, "..", "data", "characters", "characters.json");

if (!fs.existsSync(DATA)) {
  console.error("缺少 data/characters/characters.json，请先运行：npm run fetch-characters");
  process.exit(1);
}
const db = JSON.parse(fs.readFileSync(DATA, "utf8"));
const all = db.characters || [];

function parseArgs(argv) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) out[k] = true;
      else { out[k] = next; i++; }
    } else out._.push(a);
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const cmd = args._[0] || "stats";

const inc = (hay, needle) => String(hay || "").toLowerCase().includes(String(needle).toLowerCase());

function matchFilters(c, a) {
  if (a.series && !inc(c.series, a.series) && !inc(c.seriesSlug, a.series)) return false;
  if (a.gender && !inc(c.facets.gender, a.gender)) return false;
  if (a.hair && !c.facets.hairColor.some((t) => inc(t, a.hair))) return false;
  if (a.eye && !c.facets.eyeColor.some((t) => inc(t, a.eye))) return false;
  if (a["hair-length"] && !c.facets.hairLength.some((t) => inc(t, a["hair-length"]))) return false;
  if (a.tag && !c.tags.some((t) => inc(t, a.tag))) return false;
  return true;
}

function subjectLine(c) {
  return `Subject: ${c.trigger}${c.tags.length ? ", " + c.tags.join(", ") : ""}`;
}

function printList(list, a) {
  if (a.json) { console.log(JSON.stringify(list, null, 2)); return; }
  for (const c of list) {
    console.log(
      `- ${c.name} [${c.series}] (${c.count}) — ${c.trigger}` +
      (c.tags.length ? `\n    tags: ${c.tags.join(", ")}` : "") +
      (a.subject ? `\n    ${subjectLine(c)}` : "")
    );
  }
  console.log(`共 ${list.length} 条`);
}

if (cmd === "stats") {
  const bySeries = new Map();
  for (const c of all) bySeries.set(c.series, (bySeries.get(c.series) || 0) + 1);
  const top = Array.from(bySeries.entries()).sort((x, y) => y[1] - x[1]).slice(0, 15);
  console.log(`AnimaDex 人物数据集：${all.length} 个角色 / ${bySeries.size} 个系列（抓取于 ${db.fetchedAt || "?"}）`);
  console.log("Top 系列：" + top.map(([s, n]) => `${s}(${n})`).join("、"));
  console.log("示例：npm run characters -- list --series \"Genshin Impact\" --limit 10 --subject");
} else if (cmd === "search") {
  const kw = args._.slice(1).join(" ");
  if (!kw) { console.error("用法：npm run characters -- search <关键词>"); process.exit(1); }
  let list = all.filter((c) => inc(c.name, kw) || inc(c.slug, kw) || inc(c.series, kw) || inc(c.trigger, kw) || c.tags.some((t) => inc(t, kw)));
  list.sort((x, y) => y.count - x.count);
  if (args.limit) list = list.slice(0, Number(args.limit));
  printList(list, args);
} else if (cmd === "list") {
  let list = all.filter((c) => matchFilters(c, args));
  list.sort(args.sort === "name" ? (x, y) => x.name.localeCompare(y.name) : (x, y) => y.count - x.count);
  if (args.limit) list = list.slice(0, Number(args.limit));
  printList(list, args);
} else if (cmd === "random") {
  const pool = all.filter((c) => matchFilters(c, args));
  if (!pool.length) { console.error("没有符合条件的角色"); process.exit(1); }
  const n = Math.min(Number(args.limit || 1), pool.length);
  const picked = [];
  const copy = [...pool];
  while (picked.length < n && copy.length) picked.push(copy.splice(Math.floor(Math.random() * copy.length), 1)[0]);
  printList(picked, { ...args, subject: true });
} else if (cmd === "show") {
  const q = args._.slice(1).join(" ");
  const c = all.find((x) => x.slug === q) || all.find((x) => inc(x.name, q) || inc(x.trigger, q));
  if (!c) { console.error("未找到：" + q); process.exit(1); }
  if (args.json) console.log(JSON.stringify(c, null, 2));
  else {
    console.log(`${c.name}  ·  ${c.series}  ·  ${c.count}`);
    console.log(`trigger : ${c.trigger}`);
    console.log(`tags    : ${c.tags.join(", ")}`);
    console.log(`facets  : gender=${c.facets.gender} | hair=${c.facets.hairColor.join("/") || "-"} | length=${c.facets.hairLength.join("/") || "-"} | eyes=${c.facets.eyeColor.join("/") || "-"}`);
    console.log(`page    : ${c.url}`);
    if (args.subject) console.log(`\n${subjectLine(c)}`);
  }
} else {
  console.error("未知命令：" + cmd + "（可用：stats / search / list / random / show）");
  process.exit(1);
}
