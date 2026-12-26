# AI_gallery · AI 生成图片管理系统

> **AI 调 ComfyUI API 生成图片 → 自动写结构化 JSON → 自动整理 / 自动策展 → 在浏览器里漂亮地看**

![首页](docs/screenshots/home.png)

![AI 画廊 Launcher](docs/screenshots/launcher.png)

**AI_gallery** 是一个「AI 生成 + 自动管理」的本地图片库：

- 图片由 AI 调用 ComfyUI 工作流生成，每张图旁边自动写一份结构化 sidecar JSON（提示词 / 参数 / 角色 / 标签 / 是否上首页）
- 图库服务实时监听 `pics/` 目录：自动解析元数据、自动整理、自动挑选首页 Hero 与「精选展映」
- 自带 Electron 桌面启动器（**AI 画廊 Launcher**）：一键启动 Web 服务、用浏览器打开画廊、打开 pics 文件夹、一键整理
- 不绑定模型：ComfyUI / Stable Diffusion WebUI / Forge / NovelAI / 手动放入的图片都能在这里查看

---

## 快速开始

### 桌面启动器（推荐）

```bash
npm install
npm run shortcut   # 可选：在桌面和项目根目录创建「AI 画廊 Launcher」快捷方式
npm run launcher   # 或直接双击桌面快捷方式
```

启动器窗口会：

- 自动启动本地 Web 服务（首次没有构建会自动 `next build`）
- 点「打开画廊（浏览器）↗」用默认浏览器打开 `http://127.0.0.1:3100`（画廊还是在浏览器里看）
- 打开 `pics` 文件夹、一键自动整理、查看服务日志与统计
- 单实例；关闭窗口 / 退出即自动停止它启动的服务（生命周期与启动器绑定）

> 如果 `npm install` 跳过了 Electron 的下载脚本，手动执行一次 `node node_modules/electron/install.js`。

### 命令行

```bash
npm run dev                  # 开发模式  http://localhost:3100
npm run build && npm start   # 生产模式  http://localhost:3100
```

---

## 功能亮点

- **首页**：渐变 Hero + 漂浮图卡轮播 + 数字滚动统计 + 搜索 / 建议词 + 精选展映跑马灯 + 日期拼贴卡（3D 倾斜 / 跟随高光 / 描边流光）
- **日期页**：瀑布流 / 网格、模糊搜索、角色筛选、排序（默认时间最新优先）、只看收藏、幻灯片
- **详情 Lightbox**：大图定点 2× 放大、底部胶片缩略图条、提示词分节 + 质量标签 + 反向提示词 + 生成参数 + 原文折叠、复制 / 下载 / 收藏 / 幻灯片
- **命令面板** `Ctrl/⌘+K`：模糊搜索图片 / 日期 + 指令；另有收藏夹、快捷键、深浅主题、`?img=<stem>` 深链
- **背景**：tsParticles 星空粒子（星点细线相连；鼠标连线可在顶栏开关，背景星星保留）
- **性能**：`sharp` 按需 WebP 缩略图缓存、`chokidar` 目录监听 + SSE 实时刷新、文件 mtime 缓存
- **通用元数据**：ComfyUI（PNG tEXt prompt）、A1111 / Forge（parameters）、NovelAI（Comment JSON）、JPEG EXIF、sidecar JSON
- **首次打开自动弹出说明面板**：讲清这是「AI 生成图片」的管理系统，第一步就是让 AI 读 README 和 SKILL 再出图
- **桌面启动器**：Electron 无边框小窗、状态球、统计、日志、一键整理、单实例、生命周期绑定

---

## 目录结构

```
AI_gallery/
├─ app/ components/ lib/ scripts/ launcher/ workflows/
├─ pics/                       ← 图库：图片 + 同名 sidecar JSON（.gitignore，不入 git）
├─ docs/screenshots/           ← README 截图
├─ skill/SKILL.md              ← 给 AI 使用的操作手册（同 Skills 目录 ai-gallery）
├─ gallery.config.json         ← ComfyUI 地址 / 默认工作流 / 图库根目录（"pics"）
└─ README.md
```

---

## 让 AI 来生成 / 管理图片

本项目的图片**由 AI 生成、由 AI 整理**：把 `skill/SKILL.md`（或 Skills 目录下的 `ai-gallery`）交给 AI，它会按说明调用 ComfyUI 生成图片、写 sidecar JSON、自动整理与策展。
出图命令、提示词结构、sidecar 字段、整理技巧、API 与使用注意全部在 **SKILL** 里。

> ⚠️ 请不要自己手动生图 —— 只有让 AI 来生成，图片才会带上完整信息并被自动整理；如果你已经自己生成了图片，把它发给 AI，让 AI 整理入库。

---

## 技术栈

Next.js 16 · React 19 · TypeScript · Electron · tsParticles · Radix UI · Framer Motion · Fuse.js · sharp · chokidar · zod · exifr · date-fns · lucide-react
