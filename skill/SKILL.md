---
name: ai-gallery
description: 使用本地 AI_gallery 项目生成图片、写入结构化 sidecar JSON、自动整理与浏览。当用户要求「用 krea2_anime / ComfyUI 工作流出图」「把图放进图库」「整理图库」「启动/查看 AI 画廊」「给图片写提示词 / 元数据」或提到 AI_gallery、pics 目录、AI 画廊前端时使用。
version: 1.0.0
---

# AI_gallery · AI 生成 + 自动整理的图库项目

- 项目根目录：`D:/main/AI/AI_gallery`（源码、`scripts/`、`gallery.config.json` 都在这里）
- 图库目录：`D:/main/AI/AI_gallery/pics/<YYYY-MM-DD>/`（图片 + 同名 `<stem>.json` sidecar）
- 前端服务：`http://127.0.0.1:3100`（`npm run dev`，或 `npm run build && npm start`）
- 出图后端：ComfyUI `http://127.0.0.1:8188`（必须已启动；默认工作流见 `gallery.config.json`）

## 什么时候用这个 skill

- 用户要生成图片（默认走 `scripts/generate.mjs` → ComfyUI API → 自动归档 + 写 JSON）
- 用户要把图片 / 提示词整理进图库、设置首页 Hero / 精选、搜索或统计图库
- 用户要启动、构建、排查 AI 画廊前端

## 生成图片（唯一推荐入口）

```bash
cd D:/main/AI/AI_gallery
npm run generate -- --prompt "<完整提示词>" --title "标题" --character "角色" \
  --tags "标签1,标签2" [--featured] [--hero] [--collections "精选,风格实验"] \
  [--seed N] [--count N] [--width 1024 --height 1536] [--name slug] [--negative "..."] [--workflow krea_anime]
```

- `--prompt-file <file>`：从文件读提示词；`--count N`：连出 N 张（seed 递增）
- 输出：`pics/<今天日期>/<slug>.png` + 同名 `<slug>.json`（sidecar 自动写好）
- 生成后前端通过 chokidar + SSE 自动刷新，无需手动刷新页面
- `--dry-run`：只验证工作流 → API prompt 的转换（需要 ComfyUI 在线，不会真的出图）
- 耗时约 2~2.5 分钟 / 张（1024×1536，8 步），脚本超时默认 900s

## 提示词结构（krea_anime 工作流约定）

两行质量词（首行含 LoRA 触发词，如 `buildtree,masterpiece,...`），随后用**空行分隔**的段落：

`Subject: ...` → `Outfit: ...` → `Action: ...` → `Composition: ...` → `Background: ...` → `Color palette: ...` → `Lighting: ...` → `Art style: ...`

- 前端会把每节拆开显示；不符合分节的行作为「质量标签」展示
- 用户给了角色标签串（如 `nahida \(genshin impact\), genshin impact`）时，**原样放在 Subject 开头**
- 提示词正文用英文，标题 / 角色 / 标签用中文

## Sidecar JSON（每张图一份 `<stem>.json`）

```json
{
  "version": 1,
  "title": "雨天老街浴衣",
  "character": "纳西妲",
  "tags": ["雨天", "浴衣", "老街"],
  "collections": ["纳西妲·日常", "精选"],
  "featured": true,
  "hero": false,
  "order": 10,
  "createdAt": "2026-12-26T13:49:00+08:00",
  "prompt": "……完整提示词……",
  "negative": ""
}
```

| 字段 | 作用 |
| --- | --- |
| `title` / `character` / `tags` | 展示信息；缺省回退：内置覆盖表 → 文件名 / 提示词识别 |
| `collections` | 合集名数组（`精选`、`风格实验` 等） |
| `featured: true` | 进入首页「精选展映」跑马灯 |
| `hero: true` | 成为首页 Hero 右侧漂浮图卡（最多取 4 张） |
| `hidden: true` | 完全隐藏 |
| `order` | 同日期内的手动排序权重（小在前） |
| `prompt` / `negative` | 提示词；也兼容同名 `.txt`（优先级：`.txt` → JSON → PNG 元数据） |
| `model / seed / steps / cfg / sampler / scheduler / loras / width / height / extra` | 生成参数；缺省从 PNG 元数据解析，JSON 里的值优先；未知字段原样展示 |

## 自动整理 / 自动策展

- 顶栏魔杖按钮 或 `npm run organize`（= `POST /api/organize`，需要前端在运行）：
  1. 给缺 JSON 的图片生成 sidecar（从同名 `.txt` / 文件名 / 角色规则推导）
  2. 给已有 JSON 补齐 `createdAt / prompt / tags / collections / featured / hero / order`
  3. 若没有任何 `hero` / `featured` 标记：按时间均匀挑 3 张 Hero、14 张精选并写回 JSON
- 手动放图：把 png / jpg / webp 放进 `pics/<任意文件夹名>/` 即可出现；最好配同名 `.json`（或 `.txt` 提示词）
- 元数据自动解析：ComfyUI（PNG tEXt prompt）、A1111 / Forge（parameters）、NovelAI（Comment JSON）、JPEG EXIF（exifr）

## 前端与 API

- 页面：`/` 首页 · `/day/<date>` 日期页（**默认按时间最新优先**，Radix Select 排序）· `/search?q=` 模糊搜索（Fuse.js）· `/favs` 收藏 · `?img=<stem>` 深链
- 快捷键：`Ctrl/⌘+K` 命令面板 · `/` 搜索 · `←/→` 切换 · `F` 收藏 · `C` 复制提示词 · `空格` 幻灯片 · `R` 随机 · `Esc` 关闭 · `?` 帮助
- API：`GET /api/gallery` · `GET /api/events`（SSE）· `GET /api/thumb/<date>/<file>?w=520` · `GET /api/file/<date>/<file>` · `POST /api/organize`
- 常用命令：`npm run dev`（3100）· `npm run build` · `npm start` · `npm run typecheck` · `npm run organize` · `npm run generate`
- 环境变量：`GALLERY_ROOT` 覆盖图库根目录（默认 `pics`）；`COMFY_URL` 覆盖 ComfyUI 地址

## 使用注意（重要）

1. **不要修改用户的 ComfyUI 工作流文件**（`gallery.config.json` 里 `workflow` 指向的 json）；只通过参数覆盖 prompt / seed / 尺寸。
2. 生成前先确认 ComfyUI 在线：`curl http://127.0.0.1:8188/system_stats`；没启动就告诉用户，不要擅自乱启。
3. 每张图都要有 `<stem>.json`（`generate.mjs` 已自动写）；不要只丢 png 不带元数据。
4. 儿童形象角色（纳西妲、可莉等）保持健康向，不写性化标签；不要加 `sensitive` 之类的标签。
5. 改完代码必须 `npm run typecheck && npm run build`；生产服务在 3100 端口，重启前先结束占用 3100 的旧进程。
6. 图片只写进 `AI_gallery/pics/<YYYY-MM-DD>/`，不要写进源码目录；日期文件夹用 `YYYY-MM-DD`。
7. 工作流源码（ComfyUI 那套）在 `D:/main/ComfyUI/ComfyUI_windows_portable/ComfyUI/user/default/workflows/`，只读。
