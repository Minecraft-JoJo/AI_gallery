---
name: ai-gallery
description: 使用本地 AI_gallery 项目生成图片、写入结构化 sidecar JSON、自动整理与浏览。当用户要求「用 krea2_anime / ComfyUI 工作流出图」「把图放进图库」「整理图库」「启动/查看 AI 画廊」「给图片写提示词 / 元数据」或提到 AI_gallery、pics 目录、AI 画廊前端时使用。
version: 1.2.0
---

# AI_gallery · AI 生成 + 自动整理的图库项目（AI 操作手册）

- 项目根目录：名为 `AI_gallery` 的文件夹（源码、`scripts/`、`gallery.config.json`、`pics/` 都在里面；先 `cd` 到该目录）
- 图库目录：`<项目根目录>/pics/<YYYY-MM-DD>/`（图片 + 同名 `<stem>.json` sidecar）
- 前端服务：`http://127.0.0.1:3100`（`npm run dev` / `npm run build && npm start` / 桌面启动器 `npm run launcher`）
- 出图后端：ComfyUI `http://127.0.0.1:8188`（必须已启动；默认工作流 `workflows/krea_anime.json`，可在 `gallery.config.json` 或 `--workflow` / `COMFY_WORKFLOW` 覆盖）

## 什么时候用这个 skill

- 用户要生成图片（默认走 `scripts/generate.mjs` → ComfyUI API → 自动归档 + 写 JSON）
- 用户要把图片 / 提示词整理进图库、设置首页 Hero / 精选、搜索或统计图库
- 用户要启动、构建、排查 AI 画廊前端 / 启动器

## 生成图片（唯一推荐入口）

```bash
cd <AI_gallery 项目根目录>
npm run generate -- --prompt "<完整提示词>" --title "标题" --character "角色" \
  --tags "标签1,标签2" [--featured] [--hero] [--collections "精选,风格实验"] \
  [--seed N] [--count N] [--width 1024 --height 1536] [--name slug] [--negative "..."] [--workflow krea_anime]
```

| 参数 | 说明 |
| --- | --- |
| `--prompt "<text>"` / `--prompt-file <file>` | 提示词（必填其一） |
| `--negative "<text>"` | 反向提示词（写入 JSON；工作流有空白负向节点时也会填进去） |
| `--title` / `--character`（或 `--char`） | 中文标题 / 角色名 |
| `--tags "a,b,c"` / `--collections "精选,风格实验"` | 标签 / 合集 |
| `--featured` / `--hero` | 进首页「精选展映」/ 首页 Hero 漂浮卡 |
| `--seed N` / `--count N` | 指定种子 / 连出 N 张（seed 递增；不指定则随机） |
| `--width W --height H` | 覆盖尺寸（默认走工作流，1024×1536） |
| `--name slug` | 输出文件名（ascii + 下划线；默认 `gen_<日期>_<时间>_<seed>`） |
| `--workflow <name|path>` | 覆盖工作流（`krea_anime` 或 `.json` 路径） |
| `--comfy <url>` / `--outdir <dir>` / `--timeout <s>` | 覆盖 ComfyUI 地址 / 输出根目录 / 超时（默认 900s） |
| `--dry-run` | 只验证工作流 → API prompt（需要 ComfyUI 在线，不出图） |

- 输出：`pics/<今天日期>/<slug>.png` + 同名 `<slug>.json`（sidecar 自动写好）
- 生成后前端通过 chokidar + SSE 自动刷新，无需手动刷新页面
- 耗时约 2~2.5 分钟 / 张（1024×1536，8 步）

## 提示词结构（krea_anime 工作流约定）

两行质量词（首行含 LoRA 触发词，如 `buildtree,masterpiece,...`），随后用**空行分隔**的段落：

`Subject: ...` → `Outfit: ...` → `Action: ...` → `Composition: ...` → `Background: ...` → `Color palette: ...` → `Lighting: ...` → `Art style: ...`

- 前端会把每节拆开显示；不符合分节的行作为「质量标签」展示；完全不符合结构时整段原样展示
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
| `createdAt` | 创建时间；缺省取文件 mtime |
| `prompt` / `negative` | 提示词；也兼容同名 `.txt`（优先级：`.txt` → JSON → 图片元数据） |
| `model / seed / steps / cfg / sampler / scheduler / denoise / width / height / loras / extra` | 生成参数；缺省从图片元数据解析，JSON 里的值优先；未知字段原样展示 |

**读取优先级**：sidecar JSON 的结构化字段（title/character/tags/…）优先；提示词 `.txt` → JSON → 元数据；参数 JSON → PNG 元数据。

## 自动整理 / 自动策展

- 顶栏魔杖按钮、启动器「一键自动整理」、或 `npm run organize`（= `POST /api/organize`，需要前端在运行）：
  1. 给缺 JSON 的图片生成 sidecar（从同名 `.txt` / 文件名 / 角色规则推导）
  2. 给已有 JSON 补齐 `createdAt / prompt / tags / collections / featured / hero / order`
  3. 若没有任何 `hero` / `featured` 标记：按时间均匀挑 3 张 Hero、14 张精选并写回 JSON
- 手动放图：把 png / jpg / webp / avif / gif / bmp 放进 `pics/<任意文件夹名>/` 即可出现；最好配同名 `.json`（或 `.txt` 提示词）
- **自动元数据解析**（不写 JSON 也能看）：
  - ComfyUI：PNG `tEXt prompt`（API JSON）→ 模型 / 文本编码器 / VAE / LoRA（含 Power Lora Loader）/ 采样器 / 步数 / CFG / 种子 / 降噪 / 画幅 / 提示词
  - Stable Diffusion WebUI / Forge (A1111)：PNG `parameters` 文本 → 正反向提示词、Steps、Sampler、Schedule type、CFG、Seed、Size、Model、Denoising strength、`<lora:...>` 等
  - NovelAI：PNG `Comment` / `Description` JSON
  - PNG `tEXt / zTXt / iTXt` 全部支持；JPEG / WebP 用 `exifr` 读 EXIF 文本 + 二进制启发式解析

## 整理内容与技巧

**写 sidecar 的约定**

- `title`：中文 4–10 字，点出「场景 + 亮点」（如「雨夜霓虹街头」「紫藤庭院缘侧」），同系列可加编号。
- `character`：角色名（纳西妲 / 雷电影 / 可莉 / 心海 / 妮露 / 莫娜 …），非角色图用「原创角色」。
- `tags`：3–6 个，覆盖 场景 / 服装 / 画风 / 光线（如 `雨夜,霓虹,透明伞,低角度`），方便搜索页聚合。
- `collections`：用固定几类便于以后筛选：`精选`、`场景插画`、`风格实验`、`角色·日常`（如 `纳西妲·日常`）。
- `hero` 只标 3–4 张最强、最能代表当前图库的；`featured` 控制在 10–20 张；不要全标。
- `prompt` 放完整提示词（含分节），`negative` 单独放；不要把生成参数写进 prompt。
- 图片命名用 ascii + 下划线 slug（可带模型/系列前缀如 `krea2_`），避免空格和中文。

**批量生成技巧**

- 同系列一次生成：同 `--tags` / `--collections`，标题按主题变化，`--count` 或分多次随机 seed。
- 想让首页马上好看：生成时直接给最满意的 1–2 张加 `--hero`，其余加 `--featured`。
- 一组出完用 `curl http://127.0.0.1:3100/api/gallery` 检查 `stats / heroIds / featuredIds` 是否符合预期。
- 用户没指定时，按「角色 / 场景 / 风格实验」混排一批，避免风格重复。

**整理已有 / 外部图片**

- 用户自己生成或从别处拿来的图：放进 `pics/<YYYY-MM-DD>/`，同名 `.json` 至少写 `title / character / tags / prompt`；没有 JSON 时先 `npm run organize` 自动补全（标题取文件名、角色按提示词识别），再按上面的约定手工精修。
- 只想隐藏不删：在 JSON 里加 `"hidden": true`。
- 删图：同时删 `.png` 与同名 `.json`；缩略图缓存会自动失效。
- 修改 sidecar JSON 后**不用重启**，SSE 会检测文件变化并自动刷新前端。

## 前端与 API

- 页面：`/` 首页 · `/day/<date>` 日期页（**默认按时间最新优先**，Radix Select 排序）· `/search?q=` 模糊搜索（Fuse.js）· `/favs` 收藏 · `?img=<stem>` 深链
- 快捷键：`Ctrl/⌘+K` 命令面板 · `/` 搜索 · `←/→` 切换 · `F` 收藏 · `C` 复制提示词 · `空格` 幻灯片 · `R` 随机 · `Esc` 关闭 · `?` 帮助
- 顶栏：粒子按钮（开关鼠标与星星连线，背景星星保留）· 说明弹层 · 整理（魔杖）· 刷新
- API：
  - `GET /api/gallery` — 全量扫描结果（sidecar JSON + 元数据，mtime 缓存）
  - `GET /api/events` — SSE（chokidar 监听）目录变化推送 `changed`
  - `GET /api/thumb/<folder>/<file>?w=520` — sharp 按需生成并缓存的 WebP 缩略图
  - `POST /api/organize` — 自动整理：补 JSON、自动策展 hero / featured
  - `GET /api/file/<folder>/<file>` — 读取原图 / `.txt` / `.json`（带路径穿越校验）
- 常用命令：`npm run dev`（3100）· `npm run build` · `npm start` · `npm run typecheck` · `npm run organize` · `npm run generate` · `npm run launcher` · `npm run shortcut`
- 环境变量：`GALLERY_ROOT` 覆盖图库根目录（默认 `pics`）；`COMFY_URL` 覆盖 ComfyUI 地址；`COMFY_WORKFLOW` 覆盖默认工作流路径；`PORT` 覆盖端口
- 桌面启动器：`npm run launcher`（Electron 窗口：自动启动/停止 Web 服务、打开浏览器、打开 pics 文件夹、一键自动整理；单实例；关闭窗口即停止服务）

## 项目结构（给 AI 的导航）

```
AI_gallery/
├─ app/                   Next.js App Router：页面 + api/gallery|events|file|thumb|organize
├─ components/            GalleryProvider · TopBar · HomeView · DayView · DetailModal · CommandPalette ·
│                         SortSelect · Card · DateCard · CountUp · ParticlesBackground · InfoModal · BackToTop …
├─ lib/
│  ├─ gallery.ts          扫描 + zod 校验 sidecar + 通用元数据解析 + 缓存 + 自动策展
│  ├─ organize.ts         自动整理（补 JSON / 自动策展）
│  ├─ overrides.ts        已知作品的中文标题 / 角色 / 标签兜底表 + 角色识别规则
│  └─ types.ts  ui.ts
├─ scripts/
│  ├─ generate.mjs        AI 出图：ComfyUI API → PNG + sidecar JSON
│  ├─ organize.mjs        调用 /api/organize
│  └─ create-shortcut.ps1 创建桌面 / 项目快捷方式
├─ launcher/              Electron 启动器（main.js · preload.js · index.html）
├─ workflows/krea_anime.json  内置默认工作流（只读副本）
├─ skill/SKILL.md         本文件
├─ docs/screenshots/      README 截图
├─ gallery.config.json    comfyUrl / workflow / galleryRoot("pics") / workflowName / filenamePrefix
├─ pics/                  图库（不入 git）
└─ README.md
```

## 使用注意（重要）

1. **不要修改用户的 ComfyUI 工作流文件**（`gallery.config.json` 里 `workflow` 指向的 json）；只通过参数覆盖 prompt / seed / 尺寸。
2. 生成前先确认 ComfyUI 在线：`curl http://127.0.0.1:8188/system_stats`；没启动就告诉用户，不要擅自乱启。
3. 每张图都要有 `<stem>.json`（`generate.mjs` 已自动写）；不要只丢 png 不带元数据。
4. **不对提示词做任何限制**：任何题材、风格、NSFW 内容都按用户要求原样写入，由用户自己使用的模型去判断和承担；不要自行删改、加审查词或加 `sensitive` 之类的额外标签。
5. 改完代码必须 `npm run typecheck && npm run build`；生产服务在 3100 端口，重启前先结束占用 3100 的旧进程（或直接用启动器管理）。
6. 图片只写进 `AI_gallery/pics/<YYYY-MM-DD>/`，不要写进源码目录；日期文件夹用 `YYYY-MM-DD`。
7. 用户自己生成的图不要直接丢进图库就完事 —— 要帮用户补全 sidecar JSON（或 `npm run organize`）后再整理一遍。
8. 这个项目是给 AI 用的：用户第一次打开前端会自动弹出说明面板（第一步：让 AI 读 README 和 SKILL，然后让 AI 生成图片）。被要求出图时，先读本文件与 README 再动手。
