#!/usr/bin/env node
/**
 * 自动整理图库：调用正在运行的图库服务 POST /api/organize。
 *   - 为缺少 <stem>.json 的图片生成结构化 sidecar
 *   - 补齐已有 JSON 的缺失字段
 *   - 若没有任何 hero / featured 标记，自动均匀挑选并写回
 *
 * 用法：npm run organize        （默认 http://127.0.0.1:3100）
 *       GALLERY_URL=http://127.0.0.1:3100 npm run organize
 */
const base = (process.env.GALLERY_URL || "http://127.0.0.1:3100").replace(/\/$/, "");

try {
  const res = await fetch(base + "/api/organize", { method: "POST" });
  const j = await res.json();
  console.log(JSON.stringify(j, null, 2));
  if (!j.ok) process.exit(1);
} catch (e) {
  console.error("无法连接图库服务（请先 npm run dev / npm start）:", e.message);
  process.exit(1);
}
