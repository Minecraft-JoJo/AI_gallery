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

### 1. 把这段话发给 AI

```text
查看这个项目：https://github.com/Minecraft-JoJo/AI_gallery

请按 README 里的「具体执行教程」把项目安装到用户指定的目录（用户没指定就选一个可写目录并告知用户），
安装完成后做一次冒烟测试，保证软件能正常启动、Web 服务能访问、画廊首页能打开；
测试通过后创建桌面快捷方式，并把启动方式告诉用户。
同时阅读项目里的 skill/SKILL.md，之后所有生成图片、整理图库的操作都按它执行。
```

### 2. 具体执行教程（给 AI 看，点击展开）

<details>
<summary><b>🔧 展开：完整命令（检查环境 → 克隆 → 安装 → 构建 → 冒烟测试）</b></summary>

> 普通用户不需要看这一节；把上面那段话发给 AI 即可。

**0. 检查环境**

```bash
node -v        # 需要 Node.js 20+（推荐 22 / 24）
npm -v
git --version
```

缺少时先安装（Windows）：`winget install OpenJS.NodeJS.LTS`、`winget install Git.Git`；macOS / Linux 用对应包管理器。

**1. 克隆仓库到用户指定目录**

```bash
cd <用户指定目录>
git clone https://github.com/Minecraft-JoJo/AI_gallery.git
cd AI_gallery
```

**2. 安装依赖**

```bash
npm install
# 如果 npm 跳过了 Electron 的下载脚本（部分 npm 策略），补一次：
node node_modules/electron/install.js
```

**3. 构建并创建快捷方式**

```bash
npm run build
npm run shortcut        # 在桌面和项目根目录创建「AI 画廊 Launcher」快捷方式
```

**4. 冒烟测试（必须通过）**

```bash
# 方式 A：直接启动启动器窗口（Windows）
npm run launcher
# 另开终端验证服务：
curl http://127.0.0.1:3100/api/gallery
# 期望：返回 JSON，包含 "stats": { "images": ..., "dates": ... }

# 方式 B：无窗口自动冒烟（PowerShell，跑完自动退出）
$env:LAUNCHER_SMOKE="1"; node_modules\electron\dist\electron.exe launcher/main.js
# 期望最后一行：SMOKE_STATE {"state":"running","message":"Web 服务运行中","stats":{...}}
```

检查项：

- [ ] 启动器窗口能打开，状态球变绿「Web 服务运行中」
- [ ] `http://127.0.0.1:3100/` 能打开画廊首页
- [ ] 关闭启动器窗口后 3100 端口被释放（`netstat -ano | findstr :3100` 无输出）
- [ ] 桌面出现「AI 画廊 Launcher」快捷方式

**5. 配置（可选）**

编辑 `gallery.config.json`：

- `comfyUrl`：ComfyUI 地址（默认 `http://127.0.0.1:8188`）
- `workflow`：默认工作流文件（放在本地的 `workflows/` 目录里，例如 `workflows/krea_anime.json`；该目录不入 git，请自备自己的工作流 JSON）
- `galleryRoot`：图库目录（默认 `pics`，图片与同名 sidecar JSON 放 `pics/<YYYY-MM-DD>/`）

**6. 把 SKILL 交给 AI**

让 AI 阅读 `skill/SKILL.md`（或复制到 AI 的技能目录）。之后所有出图 / 整理请求按 SKILL 执行：

```bash
npm run generate -- --prompt "<完整提示词>" --title "标题" --character "角色" --tags "标签1,标签2"
npm run organize
```

</details>

### 3. 普通用户使用说明（不需要敲任何命令）

1. 双击桌面上的 **「AI 画廊 Launcher」** 快捷方式（或项目文件夹里的同名快捷方式，本质是 `electron.exe` 启动器）。
2. 等小窗口里的状态球变绿、显示 **「Web 服务运行中」** —— 软件会自动拉起本地 Web 服务，不用自己敲命令。
3. 点金色按钮 **「打开画廊（浏览器）↗」**，浏览器会打开 `http://127.0.0.1:3100` —— 画廊在浏览器里看。
4. 窗口里的其他按钮：`停止 / 启动服务`、`打开 pics 文件夹`、`一键自动整理`。
5. 关闭窗口（退出软件）会自动停止服务；下次双击快捷方式即可再次启动。
6. 想要新图片：不要自己生图，把需求告诉 AI，让 AI 按 `skill/SKILL.md` 生成并自动整理。

---

## 功能亮点

- **首页**：渐变 Hero + 漂浮图卡轮播 + 数字滚动统计 + 搜索 / 建议词 + 精选展映跑马灯 + 日期拼贴卡（3D 倾斜 / 跟随高光 / 描边流光）
- **日期页**：瀑布流 / 网格、模糊搜索、角色筛选、排序（默认时间最新优先）、只看收藏、幻灯片
- **详情 Lightbox**：大图定点 2× 放大、底部胶片缩略图条、提示词分节 + 质量标签 + 反向提示词 + 生成参数 + 原文折叠、复制 / 下载 / 收藏 / 幻灯片
- **命令面板** `Ctrl/⌘+K`：模糊搜索图片 / 日期 + 指令；另有收藏夹、快捷键、深浅主题、`?img=<stem>` 深链
- **背景**：tsParticles 星空粒子（星点细线相连；鼠标连线可在顶栏开关，背景星星保留）
- **性能**：`sharp` 按需 WebP 缩略图缓存、`chokidar` 目录监听 + SSE 实时刷新、文件 mtime 缓存
- **通用元数据**：ComfyUI（PNG tEXt prompt）、A1111 / Forge（parameters）、NovelAI（Comment JSON）、JPEG EXIF、sidecar JSON
- **角色库**：内置 8906 个角色标签（AnimaDex 公开人物页 + 同源 Danbooru 人物 CSV；按系列 / 性别 / 发色 / 发长 / 瞳色分类），AI 可按分类挑选角色出图
- **首次打开自动弹出说明面板**：讲清这是「AI 生成图片」的管理系统，第一步就是让 AI 读 README 和 SKILL 再出图
- **桌面启动器**：Electron 无边框小窗、状态球、统计、日志、一键整理、单实例、生命周期绑定

---

## 目录结构

```
AI_gallery/
├─ app/ components/ lib/ scripts/ launcher/
├─ workflows/                  ← 本地工作流（.gitignore，不入 git，自备）
├─ pics/                       ← 图库：图片 + 同名 sidecar JSON（.gitignore，不入 git）
│  └─ tmp/                     ← 收件箱：把待整理图片放这里，告诉 AI 整理即可
├─ data/characters/            ← 人物标签数据集（8906 角色 · 927 系列，分类/标签/trigger）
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
