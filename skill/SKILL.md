---
name: ai-gallery
description: 使用本地 AI_gallery 项目生成图片、写入结构化 sidecar JSON、自动整理与浏览。当用户要求「用 krea2_anime / ComfyUI 工作流出图」「把图放进图库」「整理图库」「启动/查看 AI 画廊」「给图片写提示词 / 元数据」或提到 AI_gallery、pics 目录、AI 画廊前端时使用。
version: 2.0.0
---

# AI_gallery · AI 生成 + 自动整理图库（AI 完整操作手册）

> 这是一份给 AI 看的完整手册：接手项目、生成图片、整理图库、排障、各种意外情况的处理都在这里。
> 面向人类的简介与安装引导在 `README.md`；本文件是执行层规范。

---

## 1. 关键位置与地址

| 东西 | 位置 / 值 |
| --- | --- |
| 项目根目录 | 名为 `AI_gallery` 的文件夹（源码、`scripts/`、`gallery.config.json`、`pics/` 都在里面；先 `cd` 进去再执行命令） |
| 图库目录 | `<项目根目录>/pics/<YYYY-MM-DD>/`（图片 + 同名 `<stem>.json` sidecar） |
| 前端服务 | `http://127.0.0.1:3100`（默认端口，`PORT` 可覆盖） |
| 出图后端 | ComfyUI `http://127.0.0.1:8188`（必须已启动；`COMFY_URL` / `gallery.config.json.comfyUrl` 可覆盖） |
| 默认工作流 | `workflows/krea_anime.json`（本地 `workflows/` 目录不入 git，需用户自备自己的工作流；`--workflow` / `COMFY_WORKFLOW` / config 可覆盖） |
| 配置文件 | `gallery.config.json`：`galleryRoot`（"pics"）、`comfyUrl`、`workflow`、`workflowName`、`filenamePrefix`、`defaultWidth/Height` |
| 桌面启动器 | `npm run launcher`（Electron，窗口名「AI 画廊 Launcher」）；快捷方式用 `npm run shortcut` 创建 |
| 截图 | `docs/screenshots/home.png`、`docs/screenshots/launcher.png`（README 用） |
| 本 skill 副本 | `skill/SKILL.md`（与 Skills 目录下的 `ai-gallery/SKILL.md` 同步） |

环境变量：`GALLERY_ROOT`（图库根目录，默认 `pics`）· `COMFY_URL`（ComfyUI 地址）· `COMFY_WORKFLOW`（默认工作流路径）· `PORT`（服务端口）· `NODE_BIN`（启动器用的 node 路径）。

---

## 2. 什么时候用这个 skill

- 用户要生成图片（默认走 `scripts/generate.mjs` → ComfyUI API → 自动归档 + 写 JSON）
- 用户要把图片 / 提示词整理进图库、设置首页 Hero / 精选、搜索或统计图库
- 用户要启动、构建、排查 AI 画廊前端 / 启动器
- 用户丢来图片（自己生成的 / 别处拿的）要入库

---

## 3. 接手项目：先做这几件事

1. 读 `README.md`（人类向说明）+ 本文件。
2. `cd` 到 `AI_gallery` 根目录（`package.json` 所在处）。
3. 检查依赖是否装好：`node_modules/next`、`node_modules/electron/dist/electron.exe` 是否存在；没有 → `npm install`；若 Electron 下载脚本被跳过（部分 npm 策略会 warn allow-scripts）→ `node node_modules/electron/install.js`。
4. 检查 ComfyUI 是否在线（要生成图片时）：`curl http://127.0.0.1:8188/system_stats`（PowerShell 用 `curl.exe` 或 `Invoke-WebRequest`）。不在线 → 告诉用户先启动 ComfyUI，**不要擅自乱启**。
5. 检查前端服务是否在跑：`curl http://127.0.0.1:3100/api/gallery`；不在跑 → `npm run launcher`（推荐，有窗口）或 `npm run dev` / `npm run build && npm start`。
6. 首次出图前确认：`npm run generate -- --prompt "test" --dry-run`（需要 ComfyUI 在线，只验证工作流 → API prompt 转换，不出图）。

---

## 4. 生成图片（`scripts/generate.mjs`，唯一推荐入口）

```bash
cd <AI_gallery 项目根目录>
npm run generate -- --prompt "<完整提示词>" --title "标题" --character "角色" \
  --tags "标签1,标签2" [--featured] [--hero] [--collections "精选,风格实验"] \
  [--seed N] [--count N] [--width 1024 --height 1536] [--name slug] [--negative "..."] [--workflow krea_anime]
```

### 参数表

| 参数 | 说明 |
| --- | --- |
| `--prompt "<text>"` / `--prompt-file <file>` | 提示词（必填其一；同时给时 `--prompt-file` 优先） |
| `--negative "<text>"` | 反向提示词（写入 JSON；工作流里有空白负向 CLIPTextEncode 时也会填进去） |
| `--title` / `--character`（或 `--char`） | 中文标题 / 角色名（不填则 title=文件名，character 留空由识别规则补） |
| `--tags "a,b,c"` / `--collections "精选,风格实验"` | 标签 / 合集（逗号分隔，中英文逗号都行） |
| `--featured` / `--hero` | 进首页「精选展映」/ 首页 Hero 漂浮卡 |
| `--seed N` / `--count N` | 指定种子 / 连出 N 张（seed 递增；不指定则随机 0..2^48-1） |
| `--width W --height H` | 覆盖尺寸（默认走工作流，1024×1536） |
| `--name slug` | 输出文件名（建议 ascii + 下划线；默认 `gen_<YYYYMMDD>_<HHmmss>_<seed>`；`--count` 且指定 name 时自动加 `_1/_2`；重名自动 `_2/_3`） |
| `--workflow <name|path>` | 覆盖工作流（`krea_anime` → `workflows/krea_anime.json`；或 `.json` 路径） |
| `--comfy <url>` / `--outdir <dir>` / `--timeout <s>` | 覆盖 ComfyUI 地址 / 输出根目录 / 超时（默认 900s） |
| `--dry-run` | 只验证工作流 → API prompt（需要 ComfyUI 在线，不出图） |

### 输出

- `pics/<今天日期>/<slug>.png`（下载自 ComfyUI `/view`）
- `pics/<今天日期>/<slug>.json`（sidecar：title / character / tags / collections / featured / hero / order=900 / createdAt / prompt / negative / tool="ComfyUI" / workflow / seed / width / height / generator{...}）
- stdout 每张一行 JSON：`{"ok":true,"file":"...png","json":"...json","seed":N,"seconds":N}`
- 生成后前端通过 chokidar + SSE 自动刷新（弹出「自动发现 N 张新图片」）

### 工作流转换能力（UI 工作流 JSON → API prompt）

- 支持：SetNode / GetNode（按名字解析）、Reroute、Seed (rgthree)、PrimitiveNode、Power Lora Loader (rgthree)、Anything Everywhere（读 `extra.ue_links`）、按 `/object_info` 自动映射 widget（含跳过 `control_after_generate` 的 `randomize` 值）、跳过被静音（mode≠0）节点与 UI-only 节点（Fast Groups Muter / PlaySound / PreviewAny 等）
- 覆盖：第一个 `CLIPTextEncode` 的 text → prompt；`--negative` 只填空白负向 `CLIPTextEncode`；`KSampler.seed`；`EmptyLatentImage.width/height`；`SaveImage.filename_prefix`
- 限制：一次只改第一个 CLIPTextEncode；非 KSampler 结构的自定义采样节点可能需要调整脚本；`--negative` 在没有空白负向节点时只写进 JSON 不影响出图

### 时间与并发

- 约 2~2.5 分钟 / 张（1024×1536，8 步，RTX 5060 Laptop 级）；首次会加载模型更慢；超时默认 900s
- **串行提交**：不要同时开多个 `generate` 进程抢 GPU；要批量用 `--count` 或循环串行
- 失败时不要无限重试：最多换 seed 重试 1 次，仍失败则把错误原文报告给用户

### 常用示例

```bash
# 单张 + 完整元数据
npm run generate -- --prompt "<prompt>" --title "雨夜霓虹街头" --character "原创角色" --tags "雨夜,霓虹" --featured

# 一次 2 张（同提示词，不同 seed）
npm run generate -- --prompt-file prompt.txt --count 2 --title "系列名" --collections "风格实验"

# 指定 seed / 尺寸 / 文件名 / 自定义工作流
npm run generate -- --prompt "..." --seed 12345 --width 1024 --height 1536 --name my_pic --workflow krea_anime

# 只验证工作流转换
npm run generate -- --prompt "test" --dry-run
```

---

## 5. 提示词规范

### krea_anime 工作流结构（默认）

- 第一行：质量词 + LoRA 触发词（如 `buildtree,masterpiece, best quality, very aesthetic,...`）
- 第二行（空行隔开）：质量词（`absurdres,newest, amazing quality,...`）
- 之后用**空行分隔**的 8 个段落（英文正文）：
  `Subject: ...` → `Outfit: ...` → `Action: ...` → `Composition: ...` → `Background: ...` → `Color palette: ...` → `Lighting: ...` → `Art style: ...`
- 前端把每节拆开显示（中文标签：主体 / 服装 / 动作 / 构图 / 背景 / 配色 / 光线 / 画风）；不符合分节的行作为「质量标签」；完全不符合结构时整段原样展示
- 用户给了角色标签串（如 `nahida \(genshin impact\), genshin impact`、`raiden shogun, genshin impact`）→ **原样放在 Subject 开头**，不要改写
- 提示词正文用英文；标题 / 角色 / 标签用中文

### 内容自由

- **生成什么图片完全由用户决定**：角色、体型、题材、风格、NSFW 内容都按用户要求原样写入，由用户自己使用的模型去判断和承担
- AI 不预设任何审美 / 体型偏好，不主动过滤、替换或剔除角色与标签
- 不要自行删改、加审查词、加 `sensitive` 之类的额外标签

### 5.1 角色库：AnimaDex 人物标签大全（`data/characters/`）

项目内置了 **8906 个角色 / 927 个系列** 的人物标签库（按人气排序，**不做任何体型 / 成熟度 / 内容过滤，全部保留**）：来自 AnimaDex 公开人物页（Top 200，带示例图）+ 其同源 Danbooru 人物标签 CSV（Laxhar/noob-wiki，取 count ≥ 200 的角色）。出图时可直接按分类挑角色：

| 文件 | 内容 |
| --- | --- |
| `data/characters/characters.json` | 完整数据：`slug / name / series / seriesSlug / trigger / tags[] / count / url / imageUrl / danbooruUrl / facets{gender, hairColor[], hairLength[], eyeColor[]}` |
| `data/characters/categories.json` | 按 `bySeries / byGender / byHairColor / byHairLength / byEyeColor` 分好组 |
| `data/characters/characters.md` | 可读索引：系列统计 + 人气 Top 100 + 按系列分组的全部角色（trigger + 标签 + 数量） |

**查询命令**（`npm run characters -- ...`）：

```bash
npm run characters -- stats                                   # 总览 / Top 系列
npm run characters -- search miku                             # 关键词搜（名字/系列/标签）
npm run characters -- list --series "Genshin Impact" --limit 10 --subject   # 按系列，输出可用 Subject 行
npm run characters -- list --gender Female --hair "purple hair" --eye "purple eyes" --limit 20
npm run characters -- list --hair-length "very long hair" --tag twintails --sort count
npm run characters -- random --series Touhou                  # 随机挑一个（输出 Subject 行）
npm run characters -- show raiden_shogun --subject            # 查看单个角色完整信息
```

**生成时怎么用**

- 从 `--subject` 拿到的行就是标准写法：`Subject: <trigger>, <角色特征 tags...>`（trigger 如 `raiden shogun, genshin impact` 原样放最前；tags 是 Danbooru 风格特征标签，krea2 / anima 系列模型都吃）
- 可按 facet 换口味：`--hair "pink hair" --eye "red eyes"`、`--hair-length "long hair"`、`--tag "twintails"` 等；再按 `count`（人气/参考图数）排序挑
- 用户自己给了角色标签串时**以用户的为准**，数据集只作补充参考；可对 tags 增删（是否保留/去掉某些标签按用户要求）
- 数据集覆盖 8906 个角色（count ≥ 200）+ AnimaDex Top 200；更冷门的角色没收录就直接按用户给的标签写；**选哪个角色、什么体型、什么内容完全由用户决定**，AI 不预设偏好、不主动过滤或剔除任何角色/标签

**刷新数据**：`npm run fetch-characters`（AnimaDex sitemap → 公开人物页 `/c/<slug>`（遵守 robots：不访问 `/api/`）+ 下载同源 Danbooru CSV（hf-mirror 缓存到 `.cache/`）→ 按 `count ≥ 1000` 筛选合并；约 1 分钟；抓完自动重写上面三个文件。`-- --min-count 100` 可收录更多冷门角色，`-- --refresh-csv` 重新下载 CSV）
- 收件箱：用户把待整理图片放进 `pics/tmp/`，AI 用 `npm run inbox` 查看元数据后整理入库（见第 8 节）
**写提示词提示**：trigger 里带括号的角色（如 `klee (genshin impact)`）在提示词中可写成转义形式 `klee \(genshin impact\)`（与用户之前用的写法一致）；`--subject` 输出的是未转义形式，写入 prompt 时按需加反斜杠。
**分类词表**：沿用 AnimaDex 官方 facet —— 发色 23 类（`aqua hair` … `white hair`）/ 发长 6 级（`very short hair` → `absurdly long hair`）/ 瞳色 14 类（`aqua eyes` … `yellow eyes`）/ 性别（Female / Male / Ambiguous / Non-Human）


### 生成偏好（用户长期要求，默认遵守）

- **不要老让角色看镜头 / 正脸**：除非场景确实需要对视，否则让角色看自己正在做的事（书、杯子、火花、锅…）、侧脸、背影、低头、抬头看天、闭眼等 —— 直视镜头会像「面前站着另一个人」。
- **背景要实景**：真实的街道 / 店铺 / 室内 / 自然场景，不要海报式排版、不要纯特效或抽象背景、不要文字版式。
- 可以特写、可以极端机位（俯拍 / 仰拍 / 过肩 / 背影），但要贴合现实、有生活感。
- 角色、内容、尺度仍完全由用户决定（见上文「内容自由」）。

---

## 6. Sidecar JSON 完整规范（每张图一份 `<stem>.json`）

```json
{
  "version": 1,
  "title": "雨天老街浴衣",
  "character": "纳西妲",
  "tags": ["雨天", "浴衣", "老街"],
  "collections": ["纳西妲·日常", "精选"],
  "featured": true,
  "hero": false,
  "hidden": false,
  "order": 10,
  "createdAt": "2026-12-26T13:49:00+08:00",
  "prompt": "……完整提示词……",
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
  "loras": ["krea2-masterpieces-v51"]
}
```

| 字段 | 类型 | 作用 |
| --- | --- | --- |
| `version` | number | 规范版本，目前 1 |
| `title` | string | 展示标题；缺省回退：内置覆盖表 → 文件名美化 |
| `character`（或 `char`） | string | 角色 / 主题；缺省回退：覆盖表 → 提示词识别（雷电影/纳西妲/可莉/心海/妮露/莫娜/原神/未分类） |
| `tags` | string[] | 标签（搜索页聚合、卡片展示） |
| `collections` | string[] | 合集名数组（`精选`、`场景插画`、`风格实验`、`角色·日常` 等） |
| `featured` | boolean | 是否进入首页「精选展映」跑马灯 |
| `hero` | boolean | 是否作为首页 Hero 右侧漂浮图卡（最多取 4 张） |
| `hidden` | boolean | `true` 时完全隐藏（扫描时跳过） |
| `order` | number | 同日期内手动排序权重（小在前；默认 900） |
| `rating` | number | 预留评分（可写可不写） |
| `createdAt` | string | 创建时间；缺省取文件 mtime |
| `prompt` / `negative` | string | 提示词 / 反向提示词 |
| `tool / model / text_encoder / vae / aspect / seed / steps / cfg / sampler / scheduler / denoise / width / height / loras / extra` | — | 生成参数；缺省从图片元数据解析，JSON 里的值优先；`extra: [{label, value}]` 原样展示 |
| 任意未知字段 | — | 原样保留（passthrough），不会报错 |

### 读取优先级 & 回退链

- 提示词：同名 `.txt` → `sidecar.prompt` → 图片元数据（ComfyUI / A1111 / NovelAI）
- 参数：sidecar 字段 → 图片元数据（ComfyUI / A1111 / NovelAI / EXIF）
- 标题 / 角色 / 标签 / order：sidecar → 内置 `lib/overrides.ts` 覆盖表 → 文件名 / 提示词识别
- 校验：zod `SidecarSchema`（`.passthrough()`）；JSON 写坏 → 当作没有 sidecar 处理（不会崩），请修复或跑 `organize`
- 没有同名 sidecar：`hasSidecar=false`，仍可正常展示（靠元数据 / 文件名）

---

## 7. 自动整理 / 自动策展（organize）

触发方式：顶栏魔杖按钮 · 启动器「✨ 一键自动整理」· `npm run organize`（= `POST /api/organize`，需要前端在运行）。

逻辑：

1. 扫描 `pics/` 所有文件夹里的图片；缺 `<stem>.json` 的 → 依据同名 `.txt` / 文件名生成最小 sidecar（title=文件名美化、character=提示词识别或「未分类」、tags/collections=[]、featured/hero=false、order=900、createdAt=文件 mtime、prompt=.txt 内容）
2. 已有 JSON 补齐缺失字段：`createdAt / prompt / title / character / tags / collections / featured / hero / order`
3. 自动策展（仅当**没有任何** `hero` / `featured` 标记时）：
   - `hero`：按时间均匀挑 3 张写 `hero: true`
   - `featured`：按时间均匀挑 14 张写 `featured: true`，并把 `精选` 加进 `collections`
4. 返回 `{ ok, scanned, created, updated, hero, featured }`；写入 JSON 触发 SSE → 前端自动刷新

注意：`organize` 只在「一个都没有」时自动挑；只要你手动标过任意一张 `hero` 或 `featured`，就完全按你的标记来。

---

## 8. 整理内容与技巧

**整理原则（用户要求）**

- **不要看图片本身**：整理 / 生成时不靠读图去理解画面内容，只看提示词 + 工作流（元数据）即可。
- **AI 自己生成的图**：sidecar JSON 也要写**完整参数** —— 除了 `title / character / tags / prompt / negative`，还必须写入 `tool / workflow / model / text_encoder / vae / aspect / seed / steps / cfg / sampler / scheduler / denoise / width / height / loras` 等全部生成参数（`scripts/generate.mjs` 已自动写全；不要只写最小字段，也不要依赖 PNG 元数据兜底）。
- **整理用户给的图**：ComfyUI 生成的 PNG 本身就带工作流信息（`tEXt` 里的 `prompt` / `workflow` JSON），`npm run organize` / 扫描器会从中提取提示词、模型、seed、steps、CFG、LoRA 等，无需读图；A1111 / NovelAI 的 PNG 同理。

**sidecar 约定**

- `title`：中文 4–10 字，场景 + 亮点（「雨夜霓虹街头」「紫藤庭院缘侧」），同系列可编号
- `character`：角色名（纳西妲 / 雷电影 / 可莉 / 心海 / 妮露 / 莫娜 …），非角色图用「原创角色」
- `tags`：3–6 个，覆盖 场景 / 服装 / 画风 / 光线（`雨夜,霓虹,透明伞,低角度`）
- `collections`：固定几类：`精选`、`场景插画`、`风格实验`、`角色·日常`
- `hero` 只标 3–4 张最强代表；`featured` 10–20 张；不要全标
- `prompt` 放完整提示词（含分节）；`negative` 单独放；不要把生成参数写进 prompt
- 文件命名：ascii + 下划线 slug，可带模型/系列前缀（`krea2_`）

**批量策略**

- 同系列一次生成：同 `--tags` / `--collections`，标题按主题变化；`--count` 或分多次随机 seed
- 想让首页好看：生成时直接给最满意的 1–2 张加 `--hero`，其余 `--featured`
- 出完一组用 `curl http://127.0.0.1:3100/api/gallery` 检查 `stats / heroIds / featuredIds`
- 用户没指定：按「角色 / 场景 / 风格实验」混排，避免风格重复

**收件箱 `pics/tmp/`（用户投递待整理图片）**

- 用户要整理图片时，把图片（ComfyUI PNG 直接放，自带内嵌工作流 / 提示词信息）放进 `pics/tmp/`，然后让 AI 整理。
- `pics/tmp/` 是收件箱：**不参与图库展示**（扫描器与 organize 都会跳过 `tmp`）。
- AI 整理流程：
  1. `npm run inbox`（或 `-- --json`）列出 `pics/tmp/` 里每张图的内嵌元数据（提示词 / 模型 / seed / steps / cfg / sampler / loras / 尺寸）—— **不要看图片本身**，只看提示词与工作流元数据
  2. 把图片移动到 `pics/<日期>/<slug>.png`（日期用文件 mtime 的 YYYY-MM-DD 或用户指定；slug 用 ascii + 下划线）
  3. 写同名完整 sidecar `<slug>.json`：`title / character / tags / prompt / negative` + 全部生成参数（`tool / workflow / model / text_encoder / vae / aspect / seed / steps / cfg / sampler / scheduler / denoise / width / height / loras`，从 PNG 元数据提取；A1111 / NovelAI 同理）
  4. `npm run organize` 补齐 / 自动策展 → `curl /api/gallery` 确认入库
  5. 清空 `pics/tmp/` 并汇报结果（移到了哪、标题 / 角色 / 标签）
- 用户也可以直接把图放进 `pics/<YYYY-MM-DD>/`（不经过 tmp）→ `npm run organize` 自动补最小 JSON → 再按约定精修
- 隐藏不删：JSON 加 `"hidden": true`
- 删图：同时删 `.png` 与同名 `.json`（缩略图缓存按 mtime 自动失效）
- 改 JSON 后**不用重启**，SSE 自动检测变化并刷新前端
- 想换 hero / featured：直接改对应 JSON 的布尔值即可（记得先确保至少有一张是 true）

---

## 9. 元数据自动解析（不写 JSON 也能看）

- **ComfyUI**：PNG `tEXt prompt`（API JSON）→ 模型 / 文本编码器 / VAE / LoRA（含 Power Lora Loader）/ 采样器 / 步数 / CFG / 种子 / 降噪 / 画幅 / 提示词（取最长的 CLIPTextEncode 文本）
- **Stable Diffusion WebUI / Forge (A1111)**：PNG `parameters` → 正反向提示词、Steps、Sampler、Schedule type、CFG、Seed、Size、Model、Denoising strength、`<lora:...>`，其余键值放 `extra`
- **NovelAI**：PNG `Comment` / `Description` JSON → prompt / uc / steps / scale / seed / sampler / 宽高 / 其他放 extra
- PNG 文本块：`tEXt / zTXt / iTXt` 都支持
- JPEG / WebP：`exifr` 读 EXIF 文本字段（ImageDescription / UserComment 含 `Steps:`）+ 二进制启发式找 `Negative prompt:` / `Steps:` 片段
- 支持格式：png / jpg / jpeg / webp / avif / gif / bmp；顶层任意文件夹名都算一个「日期 / 集合」（跳过 `gallery` `node_modules` `.next` `.cache` 与隐藏目录）

---

## 10. 前端与交互

- 页面：`/` 首页 · `/day/<date>` 日期页 · `/search?q=` 模糊搜索（Fuse.js）· `/favs` 收藏 · `?img=<stem>` 深链直接打开某张图
- 排序：**默认时间最新优先**（按 mtime），另有 最早 / 标题 / 大小 / 收藏优先 / 随机打乱（Radix Select 下拉）
- 日期页：搜索、角色筛选、只看收藏、清除筛选、瀑布流/网格、幻灯片（6s/张 + 进度条）
- 详情 Lightbox：定点 2× 放大、胶片缩略图条、提示词分节 + 质量标签 + 反向提示词 + 生成参数 + 原文折叠、收藏 / 复制 / 下载提示词 / 下载图片 / 复制路径 / 查看原图 / 幻灯片
- 命令面板 `Ctrl/⌘+K`：Fuse 模糊搜图片 / 日期 + 指令；快捷键：`/` 搜索 · `←/→` 切换 · `F` 收藏 · `C` 复制提示词 · `空格` 幻灯片 · `R` 随机 · `Esc` 关闭 · `?` 帮助
- 顶栏：粒子按钮（只开关「鼠标与星星连线」，背景星星保留）· ⓘ 说明弹层 · 魔杖一键整理 · 刷新扫描
- **首次打开（localStorage 无 `gallery:infoSeen`）自动弹出说明面板**：第一步就是「让 AI 读 README 和 SKILL，然后让 AI 生成图片」
- 收藏 / 主题 / 粒子开关存 localStorage（`gallery:favs` / `gallery:theme` / `gallery:particles`）
- 首页 Hero 图卡来自 `hero` 标记；「精选展映」来自 `featured` 标记；都没有时扫描器自动均匀挑选

---

## 11. API 一览

| 路由 | 说明 |
| --- | --- |
| `GET /api/gallery` | 全量扫描结果：`{generated, root, signature, stats{images,dates,chars,prompts}, dates[], images[], heroIds[], featuredIds[]}`；带文件 mtime 缓存 |
| `GET /api/events` | SSE（chokidar 监听目录 + 5s stat 轮询兜底）；变化时推送 `data: {"type":"changed"}`，每 25s 心跳 `ping` |
| `GET /api/thumb/<folder>/<file>?w=520` | sharp 按需生成 WebP 缩略图并缓存到 `.cache/thumbs/`（卡片 / 跑马灯 / 胶片条 / 命令面板用） |
| `GET /api/file/<folder>/<file>` | 读原图 / `.txt` / `.json`（带路径穿越校验） |
| `POST /api/organize` | 自动整理：补 JSON、自动策展 hero / featured；返回统计 |

---

## 12. 桌面启动器（Electron）

- 启动：`npm run launcher` 或桌面 / 项目根目录的「AI 画廊 Launcher」快捷方式（`npm run shortcut` 创建）
- 窗口：状态球（未启动 / 构建中 / 启动中 / 运行中 / 出错）+ 地址胶囊 + 统计 + 日志面板
- 按钮：打开画廊（浏览器）· 启动/停止服务 · 打开 pics 文件夹 · 一键自动整理 · 刷新状态
- 行为：
  - 启动时先探测 `http://127.0.0.1:3100/api/gallery`；已有外部服务在跑 → 连接（标记 external，不能从此处停止）
  - 没有 `.next/BUILD_ID` → 自动 `next build`（日志实时显示）
  - `node <next bin> start -p <PORT>` 启动服务并等待就绪
  - **单实例锁**：重复打开只把已有窗口唤到前台
  - **生命周期绑定**：`before-quit / will-quit / window-all-closed / SIGINT / SIGTERM / exit` 都会 `taskkill /T /F` 结束它拉起的服务与构建进程
- 调试环境变量：`LAUNCHER_SMOKE=1`（自动等就绪、截图、退出）、`LAUNCHER_SHOT=<png>`、`PORT=<port>`
- 快速验证无窗口冒烟（PowerShell）：`$env:LAUNCHER_SMOKE="1"; node_modules\electron\dist\electron.exe launcher/main.js` → 末尾输出 `SMOKE_STATE {"state":"running",...}`

---

## 13. 常用命令速查

```bash
npm install                 # 装依赖（Electron 下载脚本被跳过时：node node_modules/electron/install.js）
npm run build               # 生产构建（改完代码必须跑）
npm run typecheck           # 类型检查
npm run dev                 # 开发模式 3100
npm start                   # 生产模式 3100（先 build）
npm run launcher            # 桌面启动器（推荐日常使用）
npm run shortcut            # 创建桌面 / 项目快捷方式
npm run generate -- ...     # AI 出图（见第 4 节）
npm run organize            # 自动整理（需要服务在运行）
npm run characters -- stats # 查询 AnimaDex 角色数据集
npm run fetch-characters    # 重新抓取角色数据集
```

---

## 14. 项目结构（导航）

```
AI_gallery/
├─ app/                   Next.js App Router：/ · /day/[date] · /favs · /search · api/gallery|events|file|thumb|organize
├─ components/            GalleryProvider · TopBar · HomeView · DayView · DetailModal · CommandPalette ·
│                         SortSelect · Card · DateCard · CountUp · ParticlesBackground · InfoModal · BackToTop
├─ lib/
│  ├─ gallery.ts          扫描 + zod 校验 sidecar + 通用元数据解析 + 缓存 + 自动策展 + quickSignature
│  ├─ organize.ts         自动整理（补 JSON / 自动策展）
│  ├─ overrides.ts        已知作品标题/角色/标签兜底表 + 角色识别规则
│  └─ types.ts  ui.ts
├─ scripts/
│  ├─ generate.mjs        AI 出图：ComfyUI API → PNG + sidecar JSON
│  ├─ organize.mjs        调用 /api/organize
│  ├─ characters.mjs      查询角色数据集（stats / search / list / random / show）
│  ├─ fetch-animadex.mjs  抓取 AnimaDex 人物数据（sitemap + 公开人物页）
│  └─ create-shortcut.ps1 创建快捷方式（UTF-8 BOM）
├─ launcher/              Electron 启动器：main.js · preload.js · index.html
├─ workflows/             本地工作流（.gitignore，不入 git；例如 krea_anime.json）
├─ data/characters/       AnimaDex 人物标签数据集（characters.json · categories.json · characters.md）
├─ docs/screenshots/      README 截图
├─ skill/SKILL.md         本文件
├─ gallery.config.json    comfyUrl / workflow / galleryRoot("pics") / workflowName / filenamePrefix
├─ pics/                  图库（.gitignore，不入 git）
└─ README.md
```

---

## 15. 排障表（症状 → 原因 → 解决）

| 症状 | 原因 | 解决 |
| --- | --- | --- |
| `生成失败: fetch failed` / ECONNREFUSED 8188 | ComfyUI 没启动或地址不对 | 让用户启动 ComfyUI；或改 `gallery.config.json.comfyUrl` / `COMFY_URL` |
| `未找到 next 依赖，请先在项目目录执行 npm install` | 没装依赖 | `npm install`；若 Electron 下载被跳过：`node node_modules/electron/install.js` |
| 启动器窗口打不开 / electron.exe 不存在 | npm 跳过 Electron postinstall | `node node_modules/electron/install.js` 后重试 |
| 3100 被占用 / 启动器显示「检测到已有服务在运行」（external，无法停止） | 之前手动起的服务还在 | 结束占用 3100 的进程（`netstat -ano | findstr :3100` 找 PID → `taskkill /F /PID <pid>`），或用启动器托管 |
| 改完代码没生效 / build 报错 | 服务还在跑着旧构建 | 先停服务（关启动器窗口或结束 3100 进程）→ `npm run typecheck && npm run build` → 重新启动 |
| 快捷方式名字乱码 | PowerShell 5.1 读无 BOM 的 UTF-8 ps1 | 已用 UTF-8 BOM 保存 `scripts/create-shortcut.ps1`；删除乱码 .lnk 后重新 `npm run shortcut` |
| 控制台中文输出乱码 | Windows 代码页 GBK | 仅显示问题；可 `chcp 65001` 或忽略 |
| 日志里 `Couldn't load fs / zlib` | exifr 被 bundle 时动态加载 node 内置模块失败 | 已在 `next.config.ts` 配 `serverExternalPackages: ["exifr"]`；若再出现检查该配置并重新 build |
| 生成的图没有提示词 / 没有参数 | 没有 sidecar 且元数据里也没有 | 给图片写同名 `.json`（至少 prompt/title）或 `npm run organize` |
| sidecar JSON 写坏 / 不生效 | zod 校验失败 → 当没有 sidecar | 修正 JSON 语法；或删掉让它重新 `organize` 生成 |
| 新图没出现在页面 | SSE 断开 / 页面是旧数据 | 刷新页面，或顶栏刷新按钮，或 `curl /api/gallery` 检查 |
| 图片模糊 | 卡片用的是 520px WebP 缩略图 | 详情里看原图；属正常设计 |
| 超时 | 单张 >900s 或队列堵了 | 检查 ComfyUI 队列 / 显存；`--timeout` 调大；一次只跑一个 |
| `--count 2` 只出了一张 | 第二张报错中断 | 看报错原因（显存 / 超时 / ComfyUI 异常），换 seed 或减小尺寸重试 |
| 文件名重复 | 同一 slug 已存在 | 脚本会自动加 `_2/_3`；建议显式 `--name` |
| `npm run generate` 提示找不到 workflow | 相对路径 / 名字解析失败 | 用 `--workflow workflows/krea_anime.json` 或绝对路径，或 `COMFY_WORKFLOW` |
| 中文路径 / 特殊字符 | slug 里含非法字符 | `--name` 用 ascii + 下划线 |
| 图片删了页面还在 | 扫描缓存 / 页面未刷新 | 同时删 `.png` 和 `.json`；页面会自动刷新或手动刷新 |
| 首页 Hero 图不好看 / 想换 | hero 标记不合适 | 改对应 JSON 的 `hero`（建议 3–4 张） |
| 首次打开被说明弹层挡住 | 正常：首次自动弹出 | 点「知道了」即可（localStorage `gallery:infoSeen` 记录，不再自动弹） |
| 鼠标连线不想要 | 顶栏粒子按钮可关 | 只关鼠标连线，背景星星保留 |

---

## 16. 使用注意（铁律）

1. **不要修改用户的 ComfyUI 工作流文件**（`gallery.config.json.workflow` 或 `workflows/` 里的文件只读）；只通过参数覆盖 prompt / seed / 尺寸。
2. 生成前先确认 ComfyUI 在线；没启动就告诉用户，**不要擅自启动**。
3. 每张图都要有 `<stem>.json`（`generate.mjs` 自动写）；不要只丢 png 不带元数据。
4. **不对提示词做任何限制**：任何题材、风格、NSFW 都按用户要求原样写入，由用户的模型判断；不要删改、加审查词或 `sensitive` 标签。
5. 改完代码必须 `npm run typecheck && npm run build`；重启服务前先结束旧进程（或让启动器管理）。
6. 图片只写进 `AI_gallery/pics/<YYYY-MM-DD>/`，不写进源码目录；日期文件夹用 `YYYY-MM-DD`。
7. 用户自己生成的图要整理入库：放进 pics → `npm run organize` → 补全 / 精修 sidecar。
8. 被要求出图前先读 `README.md` + 本文件；用户首次打开前端看到的说明也指向这里。
9. 不并发提交多个 `generate`；批量用 `--count` 或串行循环。
10. 完成后向用户报告：文件路径、seed、耗时；失败要报告原始错误信息。

---

## 17. 典型场景剧本

**A. 用户：「用这个角色提示词做 3 张，风格/场景各异」**
1. 确认 ComfyUI 在线 → 2. 按 krea_anime 结构写 3 份提示词（角色标签串原样放 Subject 开头）→ 3. 逐张 `npm run generate -- --prompt ... --title ... --character ... --tags ... --name ...`（可加 `--featured`）→ 4. 检查返回的 file/json/seed → 5. 汇报三张路径与标题。

**B. 用户丢来一堆图（自己生成的 / 网上拿的）**
1. 看日期，建/选 `pics/<YYYY-MM-DD>/` 放进去 → 2. `npm run organize` 自动补 sidecar → 3. 读 `/api/gallery` 找这些新条目 → 4. 按约定改写 title / character / tags / prompt → 5. 告诉用户已入库。

**C. 用户：「首页更好看一点」**
1. `curl /api/gallery` 看 heroIds / featuredIds → 2. 挑 3–4 张最想放首页的，JSON 设 `"hero": true`（其余 hero 改 false）；挑 10–20 张设 `"featured": true` 并把 `精选` 加进 collections → 3. 保存即生效（SSE 自动刷新），汇报新选的清单。

**D. 用户：「图库里现在有多少 / 都有什么」**
`curl http://127.0.0.1:3100/api/gallery` → 读 `stats`（images/dates/chars/prompts）、`dates`、`chars`；或直接回答用户。

**E. 启动器 / 服务问题**
看第 15 节排障表；需要时用 `npm run launcher` 或 `LAUNCHER_SMOKE=1` 冒烟确认 `SMOKE_STATE`。

**F. 用户要求改前端 / 加功能**
改 `app/` `components/` `lib/` → `npm run typecheck && npm run build` → 重启（关启动器 / 杀 3100 进程 → 重新 `npm run launcher`）→ 用 curl 或截图验证 → 汇报。
