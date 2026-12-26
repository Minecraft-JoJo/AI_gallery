# AI_gallery · Universal AI Gallery

> **AI 调 API 生成图片 → 写结构化 JSON → 自动整理 → 自动策展 → 精美前端浏览**

一个「AI 自动生成 + 自动管理」的本地图片项目，源码与图库都在 `AI_gallery` 下：

```
AI_gallery\
├─ app/ components/ lib/ scripts/ ...   ← Next.js 16 + React 19 + TS 源码
├─ pics\                                ← 图库（图片 + sidecar JSON）
│   └─ 2026-12-26\ *.png + *.json
├─ gallery.config.json                  ← ComfyUI 地址 / 工作流 / 图库根目录（"pics"）
├─ skill\SKILL.md                       ← 给 AI 使用的 skill（同步在 Skills 目录）
└─ README.md
```

AI 通过 `scripts/generate.mjs` 调用 **ComfyUI HTTP API** 出图，为每张图写一份结构化 sidecar JSON（提示词 / 角色 / 标签 / 参数 / 是否上首页），
图库服务实时监听 `pics/`、自动解析、自动策展（Hero 漂浮卡、精选展映），并在前端以画廊形式展示。
不绑定某个模型或 UI：ComfyUI / Stable Diffusion WebUI / Forge / NovelAI / 手动放入的图片都可以。

---

## ⚠️ 重要：图片请让 AI 来生成，不要自己手动生图

- 这个图库是「AI 生成 + 自动整理」系统：只有走 `npm run generate`（或让 AI 调 ComfyUI）生成，才会同时写出完整的 sidecar JSON（提示词 / 参数 / 角色 / 标签 / hero / featured），自动整理和策展才能生效。
- **用户不要自己手动生成图片**，否则无法自动整理（缺 JSON、缺参数、无法自动策展）。
- 如果你（用户）已经用其它工具生成了图片：**把图片发给 AI，让 AI 放进 `pics/<日期>/` 并补写 sidecar JSON、再整理一遍**（AI 会执行 `npm run organize` 并按约定补全 title / character / tags / prompt）。
- 首页右上角「这是什么？」按钮也写明了这一点。

---

## 一、工作流总览

```
AI (你/脚本) ── npm run generate -- --prompt "..." --title "..."
                 │  scripts/generate.mjs
                 │    ├─ 读取 gallery.config.json（ComfyUI 地址 / 工作流）
                 │    ├─ UI 工作流 → API prompt（Set/Get、UE、Power Lora、rgthree Seed）
                 │    ├─ POST /prompt → 轮询 /history → 下载 PNG
                 │    └─ 写入 pics/<日期>/<slug>.png + <slug>.json
                 ▼
AI_gallery\pics\<YYYY-MM-DD>\  *.png + *.json
                 │  chokidar 监听 → SSE 推送 changed
                 ▼
Next.js 图库服务 (localhost:3100)
  ├─ lib/gallery.ts   扫描 · zod 校验 sidecar · PNG 元数据解析 · mtime 缓存
  ├─ 自动策展         sidecar.hero / featured 决定首页；缺省时自动均匀挑选
  ├─ /api/organize    自动补齐缺失 JSON、自动挑选 hero / featured
  └─ 前端             Hero · 精选展映 · 日期卡 · 瀑布流 · Lightbox · 命令面板
```

### 自动整理 / 自动策展

- **每次生成**：`generate.mjs` 自动写好 `<slug>.json`（标题、角色、标签、合集、`featured`、`hero`、seed、尺寸、完整提示词…）。
- **放入任意图片**：丢进 `pics/<任意文件夹>/` 即可出现（无 JSON 时解析 PNG 元数据；无提示词则只显示文件信息）。
- **一键整理**（顶栏魔杖按钮 或 `npm run organize` → `POST /api/organize`）：
  1. 给缺 sidecar 的图片生成 `<stem>.json`（从同名 `.txt` / 文件名 / 角色规则推导）；
  2. 给已有 JSON 补齐 `createdAt / prompt / tags / collections / featured / hero / order`；
  3. 若没有任何 `hero` / `featured` 标记，按时间均匀挑选 3 张 Hero、14 张精选并写回 JSON。

---

## 二、快速开始

```bash
cd AI_gallery          # 进入项目目录（源码所在文件夹）
npm install
npm run dev                  # 开发模式  http://localhost:3100
# 或
npm run build && npm start   # 生产模式  http://localhost:3100
```

### 桌面启动器（推荐普通用户）

```bash
npm run launcher
```

打开一个 Electron 小窗口（AI 画廊 Launcher）：
- 自动启动 / 停止本地 Web 服务（首次没有 `.next` 构建会自动 `next build`）
- 「打开画廊（浏览器）↗」用系统默认浏览器打开 `http://127.0.0.1:3100`（画廊本身还是在浏览器里看的）
- 打开 `pics` 文件夹、一键自动整理（调用 `/api/organize`）、查看服务日志、实时显示图片 / 日期 / 提示词统计
- 单实例：重复打开只会把已有窗口唤到前台，不会重复起服务
- **生命周期与启动器绑定**：Web 服务（Next.js）由启动器拉起，关闭窗口 / 退出启动器（或进程被结束）时会自动结束它启动的服务与构建进程

**创建桌面快捷方式**：

```bash
npm run shortcut
```

会在桌面和项目根目录生成「AI 画廊 Launcher」快捷方式（指向 `electron.exe launcher/main.js`），以后双击即可。

> 如果 `npm install` 时 Electron 的下载脚本被跳过（部分 npm 策略），手动执行一次 `node node_modules/electron/install.js`。


可选环境变量：`GALLERY_ROOT=/path/to/pics`（默认是项目内的 `pics` 文件夹）。

> `pics/` 已写入 `.gitignore`：图片与 sidecar JSON 属于生成数据，不会提交到 git / GitHub，仓库里只有源码。

### 让 AI 生成一张图

```bash
npm run generate -- --prompt "1girl, silver hair, moonlight, ..." \
  --title "月下银发" --character "原创" --tags "月夜,银发" --featured

npm run generate -- --prompt-file prompt.txt --count 2 --hero
npm run generate -- --prompt "..." --seed 12345 --width 1024 --height 1536 --name my_pic --workflow krea_anime
npm run generate -- --prompt "..." --dry-run        # 只验证工作流转换
```

生成完成后：`pics/<今天日期>/<slug>.png` + `<slug>.json`，图库页面 1 秒内自动刷新并弹出「自动发现 1 张新图片」。

### 自动整理

```bash
npm run organize     # 需要图库服务正在运行（POST /api/organize）
```

---

## 三、Sidecar JSON（每张图一份 `<stem>.json`）

```json
{
  "version": 1,
  "title": "雨夜霓虹街头",
  "character": "原创角色",
  "tags": ["雨夜", "霓虹", "透明伞", "低角度"],
  "collections": ["场景插画", "精选"],
  "featured": true,
  "hero": true,
  "order": 1,
  "createdAt": "2026-12-26T13:16:00+08:00",
  "prompt": "buildtree,masterpiece, ... Subject: ... Art style: ...",
  "negative": "",
  "tool": "ComfyUI",
  "model": "krea2TurboOfficialComfy_krea2TurboInt8",
  "seed": 650087267235899,
  "steps": 8,
  "cfg": 1,
  "sampler": "euler_ancestral",
  "scheduler": "simple",
  "width": 1024,
  "height": 1536,
  "loras": ["krea2-masterpieces-v51", "..."]
}
```

| 字段 | 说明 |
| --- | --- |
| `title` / `character` / `tags` | 展示用信息（缺省回退：内置覆盖表 → 文件名 / 提示词识别） |
| `collections` | 合集名数组（如 `精选`、`风格实验`） |
| `featured` | 是否进入首页「精选展映」跑马灯 |
| `hero` | 是否作为首页 Hero 右侧漂浮图卡（最多取 4 张） |
| `hidden` | `true` 时完全隐藏 |
| `order` | 同日期内的手动排序权重（小在前） |
| `createdAt` | 创建时间；缺省取文件 mtime |
| `prompt` / `negative` | 提示词（也兼容同名 `.txt`；优先级：`.txt` → JSON → 元数据） |
| `tool / model / seed / steps / cfg / sampler / scheduler / denoise / width / height / loras / extra` | 生成参数；JSON 优先，缺省从图片元数据解析；未知字段原样展示 |

---

## 四、自动元数据解析（不写 JSON 也能看）

- **ComfyUI**：PNG `tEXt prompt`（API JSON）→ 模型 / 文本编码器 / VAE / LoRA（含 Power Lora Loader）/ 采样器 / 步数 / CFG / 种子 / 降噪 / 画幅 / 提示词
- **Stable Diffusion WebUI / Forge (A1111)**：PNG `parameters` 文本 → 正反向提示词、Steps、Sampler、Schedule type、CFG、Seed、Size、Model、Denoising strength、`<lora:...>` 等
- **NovelAI**：PNG `Comment` / `Description` JSON
- PNG `tEXt / zTXt / iTXt` 全部支持；JPEG / WebP 用 `exifr` 读 EXIF 文本并做二进制启发式解析
- 提示词按 `Subject / Outfit / Action / Composition / Background / Color palette / Lighting / Art style` 分节解析，其余行作为质量标签

---

## 五、前端功能

- **首页**：渐变 Hero + 漂浮图卡轮播（来自 `hero`）+ 数字滚动统计 + 搜索 / 建议词 + 精选展映跑马灯（来自 `featured`）+ 日期拼贴卡（3D 倾斜 / 高光 / 描边流光）
- **日期页**：瀑布流 / 网格、模糊搜索、角色筛选、**排序（默认按时间最新优先，另有最早、标题、大小、收藏优先、随机打乱）**、只看收藏、清除筛选、幻灯片
- **详情 Lightbox**：大图点击定点 2× 放大、底部胶片缩略图条、← → 切换、收藏、复制 / 下载提示词、下载图片、复制路径、查看原图、幻灯片（6s/张 + 进度条）、提示词分节 + 质量标签 + 反向提示词 + 通用参数格 + 原文折叠
- **命令面板** `Ctrl/⌘ + K`：Fuse.js 模糊搜索图片 / 日期 + 指令（随机、收藏夹、主题…）
- **缩略图**：`sharp` 按需生成 WebP 缩略图并缓存（卡片 / 跑马灯 / 胶片条 / 命令面板），原图只在详情加载
- **背景**：**tsParticles 星空粒子**（星点 + 星点细线相连；鼠标靠近时星点向指针连线 grab 模式）+ 极光 + 噪点；顶栏按钮可关闭「鼠标连线」，背景星星保留
- **首次打开自动弹出说明面板**（第一步：让 AI 读 README 和 SKILL，然后让 AI 生成图片），之后不再自动弹出
- **全局**：右下悬浮按钮、Toast（framer-motion 弹簧动画）、深浅主题（View Transitions）、实时同步指示
- **快捷键**：`Ctrl/⌘+K` 命令面板 · `/` 搜索 · `←/→` 切换 · `F` 收藏 · `C` 复制提示词 · `空格` 幻灯片 · `R` 随机 · `Esc` 关闭 · `?` 帮助
- `?img=<stem>` 深链直接打开某张图；收藏、主题保存在 localStorage；支持 `prefers-reduced-motion`

---

## 六、API

| 路由 | 说明 |
| --- | --- |
| `GET /api/gallery` | 全量扫描结果（sidecar JSON + 元数据，mtime 缓存） |
| `GET /api/events` | SSE（chokidar 监听）：目录变化推送 `changed` |
| `GET /api/thumb/<folder>/<file>?w=520` | sharp 按需生成并缓存的 WebP 缩略图 |
| `POST /api/organize` | 自动整理：补 JSON、自动策展 hero / featured |
| `GET /api/file/<folder>/<file>` | 读取原图 / `.txt` / `.json`（带路径穿越校验） |

---

## 七、依赖包一览

| 包 | 用途 |
| --- | --- |
| `next` / `react` / `react-dom` | App Router、React 19 |
| `electron`（devDependency） | 桌面启动器窗口（`launcher/`） |
| `lucide-react` | 全站图标 |
| `framer-motion` | Toast 弹簧动画 |
| `@tsparticles/react` + `@tsparticles/slim` | 星空粒子背景（星点 + 连线 + 鼠标 grab） |
| `@radix-ui/react-select` | 自定义排序下拉（修复原生 option 白底白字） |
| `@radix-ui/react-tooltip` / `@radix-ui/react-dialog` | 已安装备用 |
| `fuse.js` | 命令面板 / 搜索页模糊搜索 |
| `date-fns` | 中文星期与时间格式化 |
| `zod` | sidecar JSON 结构校验 |
| `sharp` | WebP 缩略图生成 |
| `chokidar` | 图库目录监听（SSE） |
| `exifr` | JPEG / WebP EXIF 文本读取 |
| `pretty-bytes` | 文件大小格式化 |
| `nanoid` | 生成脚本里的随机 id |
| `clsx` / `swr` / `zustand` | 已安装的通用工具（按需使用） |

---

## 八、目录结构

```
AI_gallery/                     ← 本项目（git 仓库，项目根目录）
├─ app/                         Next.js App Router 页面与 API
│  ├─ api/gallery|events|file|thumb|organize
│  ├─ day/[date]/page.tsx  favs/  search/  page.tsx  layout.tsx  globals.css
├─ components/                  GalleryProvider · TopBar · HomeView · DayView · DetailModal ·
│                               CommandPalette · SortSelect · Card · DateCard · CountUp ·
│                               ParticlesBackground · BackToTop …
├─ lib/
│  ├─ gallery.ts                扫描 + zod 校验 sidecar + 通用元数据解析 + 缓存 + 策展
│  ├─ organize.ts               自动整理（补 JSON / 自动策展）
│  ├─ overrides.ts              已知作品的中文标题 / 角色 / 标签兜底表 + 角色识别规则
│  ├─ types.ts  ui.ts
├─ scripts/
│  ├─ generate.mjs              AI 出图：ComfyUI API → PNG + sidecar JSON
│  └─ organize.mjs              调用 /api/organize
├─ pics/                        ← 图库（图片 + sidecar JSON）
│  └─ 2026-12-26/               ← 日期 / 合集文件夹
│     ├─ krea2_xxx.png
│     └─ krea2_xxx.json
├─ skill/SKILL.md               给 AI 使用的 skill（含整理内容与技巧，同时安装到 Skills 目录供 AI 自动发现）
├─ workflows/krea_anime.json    内置默认工作流（只读副本，可在 gallery.config.json 换成自己的）
├─ launcher/                    Electron 启动器（启动 Web 服务 + 打开浏览器）
├─ gallery.config.json          ComfyUI 地址 / 默认工作流 / 图库根目录 ("pics")
└─ README.md
```
