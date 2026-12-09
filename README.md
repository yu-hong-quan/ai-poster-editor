# 绘境 Huijing — AI 设计工作台 · 项目文档

<img src="web/public/icon.svg" width="72" alt="绘境 logo" />

> 产品名称：**绘境**（英文 Huijing），logo 见 `web/public/icon.svg` / `web/src/components/BrandLogo.vue`（蓝色渐变底 + 画框 + 笔触与墨点）。

> 版本：0.3.0（新增 PPT、流程图 / 工业流程图、手势操作）　｜　更新日期：2026-11-12
> 面向：接手开发 / 维护本项目的工程师

> 许可：见 [LICENSE](LICENSE)。仓库可公开浏览，但**未授权开源商用**；真实 Key、数据库密码、内测账号只放服务器 `.env`，不要写进仓库。
> 部署：平台与管理后台共用镜像，后台入口为 `/admin/`。详见 [完整部署流程](docs/部署流程.md)，包含镜像发布、服务器更新、Nginx 配置和线上管理员创建。

---

## 目录

1. [项目概述](#1-项目概述)（含 [1.1 产品介绍动画](#11-产品介绍动画30-秒)）
2. [技术栈](#2-技术栈)
3. [目录结构](#3-目录结构)
4. [快速开始](#4-快速开始)
5. [配置说明](#5-配置说明)
6. [整体架构](#6-整体架构)
7. [数据模型](#7-数据模型)
8. [前端设计](#8-前端设计)
9. [后端设计](#9-后端设计)
10. [AI 能力](#10-ai-能力)
11. [后端 API 参考](#11-后端-api-参考)
12. [内置资源清单](#12-内置资源清单)
13. [快捷键](#13-快捷键)
14. [部署](#14-部署)
15. [测试情况](#15-测试情况)
16. [已知限制与后续规划](#16-已知限制与后续规划)
17. [常见问题](#17-常见问题)

---

## 1. 项目概述

一个运行在浏览器中的在线设计工具，支持三种文档类型：**海报**、**PPT（演示文稿）**、**流程图（含工业工艺流程图 P&ID）**。可以从模板、空白画布或 **AI 生成** 开始，完成后导出图片 / PDF / PPTX，或保存到服务器。

| 文档类型 | 特有能力 |
|---|---|
| 海报 | 海报模板、花字、装饰素材、AI 一键生成海报 / 文案 / 配图 / 配色 |
| PPT | 9 种版式、7 套主题（一键换肤）、演讲备注、全屏放映、导出可编辑 PPTX / PDF、AI 生成整套幻灯片 |
| 流程图 | 14 种流程图形 + 24 种工业设备符号、自动跟随的智能连线（折线 / 曲线 / 直线，工艺管线 / 信号线等样式）、连线工具、添加下一步、dagre 自动排版、AI 生成流程图 |

**核心能力**

| 模块 | 功能 |
|---|---|
| 画布 | 8 种预设尺寸 + 自定义尺寸；背景支持纯色 / 线性渐变 / 径向渐变 / 图片；缩放、平移、适应画布；多页 |
| 元素 | 文字（含花字样式、3D 立体字、竖排、自定义字体）、矩形 / 圆 / 圆环 / 多边形 / 星形 / 直线 / 虚线 / 箭头、装饰素材、图片 |
| 编辑 | 点选、框选、Shift 多选；移动 / 缩放 / 旋转；双击编辑文字；复制粘贴、创建副本；锁定 / 隐藏；水平 / 垂直翻转 |
| 元素分组 | 编成分组（含单个元素成组、嵌套分组）、解散 / 解散全部、进入分组编辑、选中组内全部、移出分组、选中所在分组；图层面板拖入 / 拖出分组 |
| 排版 | 对齐（单选相对画布、多选相对选区）、等距分布、**拖拽吸附参考线**、图层面板（拖拽排序、重命名） |
| 样式 | 填充、描边 / 虚线、圆角、透明度、阴影、模糊；图片填充模式（裁剪 / 适应 / 拉伸 / 平铺）与焦点；**形状蒙版** |
| 历史 | 撤销 / 重做；本地草稿自动保存（刷新不丢失） |
| 存储 | 我的海报（带缩略图、搜索）、另存副本、保存为模板、导入 / 导出 JSON |
| 海报分组 | 分组（文件夹）新建 / 重命名 / 删除；首次保存时选择分组；拖拽海报卡片到分组；菜单移动、重命名 |
| 模板分组 | 保存模板时选择或新建分类；按分类筛选；模板移动分类、重命名；分类重命名 / 解散 |
| 素材分组 | 图片分组新建 / 重命名 / 删除；上传到当前分组；拖图片到分组标签归类；批量移动 / 删除；只看 AI 生成 |
| 导出 | PNG / JPG / WEBP（1x–3x，当前页或全部页）、多页 PDF、PPTX（可编辑 / 整页图片） |
| 主题 | 浅色 / 黑夜 / 跟随系统（顶栏切换，记住选择） |
| 平板 | 紧凑布局（属性面板抽屉、浮动素材面板）、触控大尺寸控件、竖屏精简顶栏、可添加到主屏幕（PWA） |
| 手势 | 触控板捏合缩放 / 双指平移；触摸屏双指缩放平移画布、双指在选中元素上移动 / 缩放 / 旋转元素、长按菜单、双指轻点适应画布；抓手工具（H） |
| AI | 海报：一键生成、文案、改写、生图、配色；PPT：根据主题生成整套幻灯片（含备注、可选配图）；流程图：根据描述生成业务流程图或工业工艺流程图 |

### 1.1 产品介绍动画（30 秒）

![绘境 30 秒产品介绍动画](docs/huijing-intro.gif)

- 上图为 GIF 版（800×450，10 fps），在 GitHub / VS Code 预览中自动循环播放。
- 可交互版：[docs/huijing-intro.html](docs/huijing-intro.html)（单文件 HTML，浏览器打开即可播放，带进度条与章节跳转；字体与 GSAP 3.12.5 走 CDN，需联网）。Markdown 预览会屏蔽脚本，所以文档里嵌的是 GIF。
- 修改 HTML 后重新生成 GIF：用 Playwright 逐帧定格时间轴截图，再用 gifenc 编码（每秒 10 帧，共 301 帧，结尾停留 2 秒）。

| 时间 | 场景 | 内容 |
|---|---|---|
| 0–4s | 开场 | logo 描绘动画 →「绘境 · 在浏览器里，用 AI 做设计」+ 海报 / PPT / 流程图 |
| 4–10s | AI 一键生成 | 输入一句话描述 → 点击「一键生成」→ 文案 / 配色 / 版式 / 配图逐项完成，海报逐层生成 |
| 10–16s | 精细编辑 | 编辑器界面：选中标题、拖拽吸附居中参考线、套用花字样式 |
| 16–21s | PPT | 推入切换、柱状图生长、要点逐条出现、导出 PPTX |
| 21–26s | 流程图 | 泳道展开、节点与连线依次绘制（是 / 否分支）、P&ID 符号与智能连线 |
| 26–30s | 导出与结尾 | PNG / JPG / WEBP / PDF / PPTX / draw.io / JSON、分享链接，落版 logo |

- 舞台固定 1280×720（16:9），按容器宽度等比缩放；下方有播放 / 暂停、重播、进度条拖动和章节跳转，空格键切换播放。
- 海报文案（秋日限定 / 焦糖拿铁 / ¥18）与图表数字均为示例内容。
- 需要 MP4 时，可在浏览器全屏后用录屏工具录制 30 秒。
- 系统开启「减少动态效果」时直接停在结尾画面。

---

## 2. 技术栈

| 层 | 技术 | 版本 |
|---|---|---|
| 画布引擎 | [LeaferJS](https://www.leaferjs.com/) `leafer-editor`（含 editor / text-editor / viewport / export / arrow / find 等插件） | 2.3.4 |
| 前端框架 | Vue 3 + TypeScript | Vue 3.5 / TS 5.9 |
| 构建 | Vite | 7.x |
| 状态管理 | Pinia | 3.x |
| 流程图连线 | [leafer-connector](https://github.com/rideWind97/leafer-connector)（社区插件，正交智能路由 / 贝塞尔 / 直线、连线文字） | 1.6.2 |
| 自动布局 | @dagrejs/dagre | 3.1.3 |
| 导出 | pptxgenjs（PPTX）、jspdf（PDF），按需动态加载 | 4.0.1 / 4.2.1 |
| UI 组件 | Element Plus + @element-plus/icons-vue | 2.14 |
| 后端 | FastAPI + Uvicorn | FastAPI ≥ 0.115 |
| HTTP 客户端 | httpx（异步） | ≥ 0.28 |
| 数据库 | SQLite（标准库 `sqlite3`） | — |
| AI 服务 | grsai（文本：Gemini 系列；图片：nano-banana 系列） | — |

运行环境：Node 20+（建议 22+），Python 3.10+（开发时使用 3.14）。

---

## 3. 目录结构

```
ai-poster-editor/
├─ README.md                    本文档（项目文档）
├─ .gitignore
├─ server/                      后端
│  ├─ requirements.txt
│  ├─ .env.example              配置模板（复制为 .env）
│  ├─ .env                      本地配置（含 API Key，不入库）
│  ├─ data/                     运行时数据（不入库）
│  │  ├─ poster.db              SQLite 数据库
│  │  └─ uploads/               上传图片 / AI 生成图 / 缩略图 / 字体
│  └─ app/
│     ├─ main.py                FastAPI 应用与全部路由
│     ├─ config.py              环境变量与路径
│     ├─ db.py                  SQLite 读写（海报、模板）
│     ├─ grsai.py               grsai 客户端
│     └─ prompts.py             AI 提示词
├─ admin-web/                   管理后台前端（与 web、server 同级，详见其 README）
└─ web/                         前端
   ├─ index.html
   ├─ vite.config.ts            含 /api、/uploads 代理
   ├─ package.json
   └─ src/
      ├─ main.ts                入口（注册 Pinia / Element Plus / 图标）
      ├─ App.vue                整体布局
      ├─ style.css              全局样式与 CSS 变量
      ├─ api/index.ts           后端接口封装 + 类型定义
      ├─ core/                  编辑器内核（与 Vue 无关）
      │  ├─ editor.ts           PosterEditor 核心类
      │  ├─ history.ts          撤销 / 重做栈
      │  ├─ snap.ts             吸附与参考线
      │  ├─ paint.ts            填充 / 阴影 数据转换
      │  ├─ aiLayout.ts         AI 版式 JSON → Leafer 元素
      │  ├─ templates.ts        内置模板
      │  ├─ fonts.ts            自定义字体加载
      │  ├─ shortcuts.ts        快捷键
      │  ├─ gestures.ts         手势（双指变换元素、长按、双击适应等）
      │  ├─ docTypes.ts         文档类型定义（尺寸预设、左侧面板标签）
      │  ├─ ppt.ts              PPT 主题、版式、AI 大纲 → 幻灯片
      │  ├─ flowShapes.ts       流程图 / 工业设备图形库、连线样式
      │  ├─ flow.ts             FlowManager：节点、连线、添加下一步、自动排版、AI 生成
      │  ├─ flowExamples.ts     内置流程图示例
      │  ├─ exporters.ts        PDF / PPTX 导出、放映渲染
      │  └─ types.ts            文档类型、尺寸预设、字体列表
      ├─ stores/editor.ts       Pinia：文档 / 多页 / 保存 / 草稿
      ├─ composables/
      │  └─ useFolders.ts       海报 / 素材分组的加载与增删改
      └─ components/
         ├─ TopBar.vue          顶栏（文件菜单、撤销重做、缩放、保存、导出）
         ├─ LeftPanel.vue       左侧标签栏
         ├─ CanvasArea.vue      画布容器、右键菜单、拖放图片
         ├─ RightPanel.vue      右侧：属性 / 图层
         ├─ PageBar.vue         底部页面栏
         ├─ FillEditor.vue      通用填充编辑器
         ├─ panels/
         │  ├─ AiPanel.vue      AI 功能
         │  ├─ TemplatePanel.vue
         │  ├─ TextPanel.vue
         │  ├─ ShapePanel.vue
         │  ├─ ImagePanel.vue
         │  ├─ PropertyPanel.vue  选中元素属性
         │  ├─ CanvasPanel.vue    未选中时：画布尺寸与背景
         │  └─ LayerPanel.vue
         └─ dialogs/
            ├─ ExportDialog.vue
            ├─ PosterListDialog.vue   我的海报（左侧分组栏）
            ├─ NewPosterDialog.vue
            ├─ SavePosterDialog.vue   新海报首次保存：名称 + 分组
            └─ SaveTemplateDialog.vue 保存模板：名称 + 分类
```

---

## 4. 快速开始

### 4.1 后端

```powershell
cd ai-poster-editor\server
python -m venv .venv
.\.venv\Scripts\activate            # macOS / Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env              # 编辑 .env，填写 GRSAI_API_KEY
uvicorn app.main:app --port 8000 --reload
```

健康检查：`GET http://localhost:8000/api/health`

### 4.2 前端

```powershell
cd ai-poster-editor\web
npm install
npm run dev                         # http://localhost:5173
```

开发模式下 Vite 会把 `/api` 与 `/uploads` 代理到 `http://127.0.0.1:8000`（可通过环境变量 `API_TARGET` 修改）。

### 4.3 常用脚本

| 命令（web 目录） | 作用 |
|---|---|
| `npm run dev` | 开发服务器 |
| `npm run typecheck` | Vue + TS 类型检查 |
| `npm run build` | 类型检查并构建到 `web/dist` |
| `npm run preview` | 预览构建产物 |

> 未配置 API Key 时，除 AI 功能外的其它功能均可正常使用，AI 面板顶部会显示配置提示。

---

## 5. 配置说明

配置文件：`server/.env`（模板见 `.env.example`）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `GRSAI_API_KEY` | 空 | grsai API Key。为空或仍是占位符 `sk-your…` 时视为未配置 |
| `GRSAI_BASE_URL` | `https://grsai.dakka.com.cn` | 国内节点；海外可用 `https://grsaiapi.com` |
| `GRSAI_CHAT_MODEL` | `gemini-3.8-flash` | 文案 / 改写 / 配色 / 版式 / 流程图 / 提示词优化使用的文本模型 |
| `GRSAI_CHAT_FALLBACK_MODEL` | `gemini-3.7-flash` | 主模型渠道抖动时的备用文本模型；留空则不切换 |
| `GRSAI_IMAGE_MODEL` | `nano-banana-2` | 默认图片模型 |
| `GRSAI_IMAGE_MODELS` | `nano-banana-2,nano-banana-fast,nano-banana-pro,nano-banana-2.1` | 前端下拉可选的图片模型（白名单，后端会校验） |
| `CORS_ORIGINS` | `http://localhost:5173` | 允许跨域的前端来源，逗号分隔 |

其它固定配置（`config.py`）：上传大小上限 20MB；数据目录 `server/data/`。

---

## 6. 整体架构

```
┌──────────────────────────── 浏览器 ────────────────────────────┐
│  Vue 组件（面板 / 弹窗）                                          │
│      │ 读：store 中的纯数据（selection / layers / canvas …）       │
│      │ 写：调用 getEditor().xxx()                                │
│      ▼                                                          │
│  Pinia store（stores/editor.ts）                                 │
│      · 文档与多页数据 · 保存 / 草稿 · 订阅内核事件刷新状态            │
│      ▼                                                          │
│  PosterEditor 内核（core/editor.ts，非响应式单例）                  │
│      · Leafer App（tree 层放画板，sky 层放编辑器控件）               │
│      · History 撤销重做 · Snapper 吸附                            │
└───────────────┬─────────────────────────────────────────────────┘
                │ /api/*  /uploads/*（同源，开发时经 Vite 代理）
┌───────────────▼──────────── FastAPI ────────────────────────────┐
│  海报 / 模板 CRUD ── SQLite                                       │
│  上传 ── data/uploads                                            │
│  AI 代理 ── grsai（chat/completions、api/generate、api/result）   │
│            生成图下载到 data/uploads 后再返回本地 URL                │
└─────────────────────────────────────────────────────────────────┘
```

**分层原则**

- **内核与 UI 解耦**：`core/` 不依赖 Vue，所有画布操作都通过 `PosterEditor` 的方法完成，便于复用和单元测试。
- **Leafer 对象不进入 Vue 响应式**：内核是模块级单例（`getEditor()`），store 只保存从内核读取的纯数据快照，避免 Vue 代理深层对象带来的性能问题和副作用。
- **事件驱动刷新**：内核通过 `on('select' | 'change' | 'history' | 'view')` 通知 store 刷新。

---

## 7. 数据模型

### 7.1 文档（PosterDoc）

保存到后端、本地草稿、模板、导出 JSON 使用同一结构：

```ts
interface PosterDoc {
  version: 1
  type?: 'poster' | 'ppt' | 'flowchart'   // 缺省为海报（兼容旧数据）
  theme?: string                // PPT 主题 id
  pages: PageData[]
  fonts?: CustomFont[]          // 文档中用到的自定义字体
}

interface PageData {
  id: string
  name: string                  // 例如 "第 1 页"
  json: Record<string, any>     // Leafer Frame（画板）的 toJSON()
  notes?: string                // PPT 演讲备注
}

interface CustomFont {
  family: string
  url: string                   // /uploads/font_xxx.ttf
}
```

### 7.2 页面 JSON 示例

```json
{
  "tag": "Frame",
  "width": 1080,
  "height": 1920,
  "fill": { "type": "linear", "from": {"type":"percent","x":0.5,"y":0}, "to": {"type":"percent","x":0.5,"y":1}, "stops": ["#ff512f", "#f09819"] },
  "children": [
    { "tag": "Text", "name": "标题", "text": "年终狂欢节", "x": 90, "y": 320, "width": 900,
      "fontSize": 150, "fontWeight": "bold", "fill": "#ffffff", "editable": true,
      "lineHeight": { "type": "percent", "value": 1.3 } },
    { "tag": "Rect", "name": "图片", "x": 0, "y": 0, "width": 1080, "height": 1100, "editable": true,
      "fill": { "type": "image", "url": "/uploads/ai_xxx.png", "mode": "cover", "align": "center" } }
  ]
}
```

**约定**

- 画板固定位于 `(0,0)` 且不缩放，所以 page 坐标 = 画板坐标。
- 所有可编辑元素带 `editable: true`；画板本身 `editable: false`（点击空白处即取消选择）。
- 图片统一表示为「带图片填充的形状」，而不是 `Image` 元素。
- AI 配图占位元素使用 `id: "ai-image-slot"`。

### 7.2.1 PPT 与流程图的附加数据

- **PPT**：画板 `data = { layout, alt }`（版式、是否使用强调背景）；版式生成的元素带 `data.role`（`title / subtitle / body / muted / accent / accent2 / onAccent / card / image`），切换主题时按 role 重新着色，不改内容和位置。
- **流程图节点**：`Box`（`textBox: true`，`id` 为节点 id）+ 子元素 `__shape`（Path）和 `__label`（Text）；`data = { flow: 图形 key, w, h }`。改尺寸时按 key 重新生成 Path，线宽和文字不被拉伸。
- **连线**：`leafer-connector` 的 `Connector`（Group），`data.conn = { from, to, route, style, stroke, strokeWidth, dashPattern, startArrow, endArrow, label }`，`from/to` 为节点 id。保存的 JSON 中连线只是静态图形，页面载入 / 撤销后由 `FlowManager.hydrate()` 按 `data.conn` 重建为可交互的连线。

### 7.3 数据库表

```sql
CREATE TABLE posters (
    id TEXT PRIMARY KEY,          -- uuid hex
    title TEXT NOT NULL,
    data TEXT NOT NULL,           -- PosterDoc JSON
    thumbnail TEXT,               -- /uploads/thumb_xxx.png
    folder_id TEXT,               -- 所属分组，NULL = 未分组（旧库启动时自动 ALTER 增加）
    doc_type TEXT NOT NULL DEFAULT 'poster',  -- poster | ppt | flowchart（由 data.type 自动写入）
    created_at REAL NOT NULL,     -- Unix 时间戳（秒）
    updated_at REAL NOT NULL
);

CREATE TABLE folders (            -- 海报与素材共用的分组表
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,           -- poster | asset
    name TEXT NOT NULL,
    created_at REAL NOT NULL
);

CREATE TABLE assets (             -- 素材库图片登记
    url TEXT PRIMARY KEY,         -- /uploads/xxx.png
    folder_id TEXT,               -- NULL = 未分组
    ai INTEGER NOT NULL DEFAULT 0,
    created_at REAL NOT NULL
);

CREATE TABLE templates (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT '我的模板',
    data TEXT NOT NULL,
    thumbnail TEXT,
    created_at REAL NOT NULL
);
```

**分组规则**

- 删除分组只会把组内内容移到「未分组」，不会删除海报 / 图片。
- 模板没有独立的分类表，分类就是 `templates.category` 字段；重命名分类 = 批量更新该字段，解散分类 = 改为「我的模板」。
- `assets` 表在每次列出素材时与 `uploads/` 目录同步：磁盘上有但表里没有的图片会补登记（兼容旧数据），表里有但文件已不存在的记录会被清理。上传图片和 AI 生成图会立即登记，缩略图和字体不登记。

### 7.4 上传文件命名

| 前缀 | 来源 |
|---|---|
| （无） | 用户上传的图片 |
| `ai_` | AI 生成后下载的图片 |
| `thumb_` | 保存海报 / 模板时生成的缩略图（不出现在素材库） |
| `font_` | 用户上传的字体 |

---

## 8. 前端设计

### 8.1 PosterEditor 内核（core/editor.ts）

| 分类 | 方法 | 说明 |
|---|---|---|
| 事件 | `on(name, fn)` | `select` / `change` / `history` / `view` |
| 页面 | `loadPage(json, resetHistory?)` | 重建画板并适应视图 |
| | `getPageJson()` / `serialize()` | 读取当前页 JSON / 字符串 |
| | `setCanvasSize(w, h, scaleContent?)` | 修改尺寸，可选等比缩放内容 |
| | `setBackground(fill)` | 设置画板背景 |
| 历史 | `undo()` / `redo()` / `commit()` | `commit` 用于外部修改后触发记录 |
| 视图 | `zoomFit()` / `zoomTo(n)` / `zoomIn()` / `zoomOut()` / `zoom` | |
| 添加 | `add(data, {select, index})` | 通用添加 |
| | `addText(preset, text?, extra?)` | `title` / `subtitle` / `body` |
| | `addShape(kind, color?)` | `rect` `roundRect` `ellipse` `ring` `triangle` `polygon` `star` `line` `dashLine` `arrow` |
| | `addImage(url, {asBackground})` | 按原图比例加入，或铺满作为背景 |
| | `replaceSelectedImage(url)` | 保留尺寸与裁剪模式替换图片 |
| 选择 | `select` / `selectAll` / `cancelSelect` / `selectById(id, additive)` / `selected` | |
| 属性 | `getSelectionInfo()` | 返回属性面板用的纯数据快照 |
| | `setProps(props)` | 批量修改选中元素；`rotation` 绕中心旋转，`lineHeight` 按倍数 |
| | `setSelectionBox('x'\|'y', v)` | 多选整体定位 |
| 操作 | `deleteSelected` `copy` `cut` `paste` `duplicate` `group` `ungroup` `flip` | |
| | `toggleLock(id?)` `toggleVisible(id)` `rename(id, name)` | |
| 分组 | `group(name?)` | 选中元素编成分组；单个元素也可成组；默认命名「分组 N」 |
| | `ungroup()` / `ungroupAll()` | 解散选中的（可多个）分组 / 画板内全部分组（含嵌套） |
| | `moveOutOfGroup()` / `moveIntoGroup(id, groupId)` | 移出 / 移入分组，空分组自动删除 |
| | `enterGroup(id?)` / `closeOpenedGroups()` | 进入分组内部编辑（同双击） |
| | `selectGroupChildren(id?)` / `selectParentGroup()` | 选中组内全部 / 选中所在分组 |
| | `arrange('up'\|'down'\|'top'\|'bottom')` / `moveLayer(id, targetId, after)` | 层级；`moveLayer` 可跨分组 |
| | `align(type)` / `distribute('x'\|'y')` | 对齐 / 等距 |
| | `convertShape(tag, extra)` | 形状蒙版 |
| 图层 | `getLayers()` | 图层树（顶层在前） |
| AI | `replaceContent(fill, children)` / `findByUserId(id)` / `applyPalette(p)` | |
| 导出 | `exportImage(name, format, ratio, quality)` | 触发下载 |
| | `exportBlob(maxWidth)` / `exportDataURL(ratio)` | 缩略图等用途 |

### 8.2 撤销 / 重做（core/history.ts）

- 采用**整页快照**：监听 `app.tree` 的 `RenderEvent.END`，防抖 220ms 后序列化画板；与栈顶不同则入栈（上限 80 步）。
- 拖拽进行中不记录，结束后才记录。
- 恢复快照后 600ms 内只做 `replaceCurrent` 同步，不产生新记录（避免恢复后序列化的细微差异截断重做栈）。
- 切换页面 / 打开海报会重置历史。

### 8.3 吸附与参考线（core/snap.ts）

- 通过 editor 配置 `beforeMove` 钩子修正移动量（社区插件 `leafer-x-snap` 只支持 Leafer 1.x，故自研）。
- 流程：本地移动量 → 世界坐标 → 画板坐标；比较选区的左 / 中 / 右、上 / 中 / 下与「画板边缘及中线 + 其他元素边线」，距离 ≤ 6 屏幕像素即吸附；再换算回本地坐标返回。
- 参考线是 `app.tree` 中的 `__guides` 组（不在画板内，不会被保存 / 导出），线宽按缩放比例反算保持 1px；`pointerup` 时清除。
- 仅在 `editor.dragging` 时生效，方向键微调不吸附。

### 8.4 图片处理

- 图片以 `Rect + { type: 'image', mode: 'cover' }` 加入：拉伸边框即裁剪，可切换 `fit` / `stretch` / `repeat`，并用 9 宫格设置焦点。
- 形状蒙版：`convertShape` 把元素替换为 `Ellipse` / `Polygon` / `Star` 等，保留位置、尺寸与填充。
- 图片来源：上传、拖拽文件到画布、从素材库拖入、Ctrl+V 粘贴截图、AI 生成。全部经后端存到 `/uploads`，保证同源。

### 8.5 元素分组

- 分组即 Leafer `Group`（带 `editable: true` 和名称），保存在页面 JSON 中，可多层嵌套。
- 元素在分组之间移动统一使用 `dropTo(parent, index)`，它会换算坐标，保证元素在画面上的位置不变。
- Leafer 的 `editor.group()` 至少需要 2 个元素，单个元素成组时手动创建 `Group` 再 `dropTo`。
- 属性面板中组内元素的 X / Y 显示的是**画布坐标**；修改时按位移量移动，不直接改相对分组的坐标。
- 图层面板拖拽规则：拖到行的上 / 下边缘 = 排到它前 / 后（可跨分组，相当于移出或移入）；拖到分组行中间 = 放进该分组。选中组内元素时自动展开它的上级分组。
- 锁定 / 隐藏分组会作用于组内全部元素。

### 8.6 多页与文档

- store 中 `pageData` 保存所有页的 JSON（非响应式），`pages` 只保存 id / name 供界面使用。
- 编辑器任一时刻只加载一页；切页前把当前页 JSON 同步回 `pageData`。
- 「导出全部页」通过 `forEachPage` 依次加载每页导出，最后切回原页面。

### 8.7 草稿与保存

- 每次内容变化后 1.5s 写入 `localStorage['ai-poster-editor:draft']`；关闭页面前也会写入一次。启动时优先恢复草稿。
- 保存：导出第一页缩略图（宽 360）→ 上传 → 新建或更新海报。
- 新海报首次保存（含 Ctrl+S、「另存为副本」）会弹出「保存海报」对话框选择名称和分组；已保存的海报直接覆盖保存。

### 8.8 自定义字体

- 用户上传字体文件 → 后端存储 → `FontFace` 加载并加入 `document.fonts` → 加入文档 `fonts` 列表。
- 打开海报时先加载文档中的全部字体再渲染（Canvas 只能使用已加载完成的字体）。

### 8.9 手势（core/gestures.ts）

| 场景 | 实现 |
|---|---|
| 触控板双指滑动 / 捏合 | Leafer viewport（`design` 类型）自带：滚轮平移、Ctrl+滚轮缩放 |
| 触摸屏双指平移 / 缩放画布 | Leafer 多点触控自带 |
| 双指在选中元素上 | `touchstart` 检测两指是否落在选区（含 40px 容差）内，临时把 editor 的 `moveable / resizeable / rotateable` 设为 `'gesture'`，由编辑器接管手势变换元素；抬起后恢复并记录历史 |
| 长按 | 单指按住 550ms 且移动 < 10px，弹出与右键相同的菜单 |
| 双击空白 / 双指轻点 | 适应画布 |
| 触摸设备优化 | `pointer: coarse` 时控制点 16px、点击容差 8px、单指拖画板外空白平移；`touch-action: none` + viewport meta 阻止整页缩放 |
| 抓手工具 | `interaction.config.move.drag = true`，任意位置拖动平移画布（H 切换，V 返回） |
| 画布全屏 | 顶栏全屏按钮或 F 键，对画布区（画布 + 页面栏）调用 `requestFullscreen`；全屏时显示悬浮工具栏（选择 / 抓手、撤销重做、缩放、适应、退出），适应画布时顶部多留 88px 避开工具栏。悬浮栏不使用下拉等会传送到 body 的组件，否则全屏内不可见 |

注意：创建 App 时不能给 `pointer` / `move` 传 `undefined`，否则会覆盖 Leafer 默认配置导致初始化失败。

### 8.10 PPT（core/ppt.ts、exporters.ts）

- **版式**：封面、章节页、标题 + 要点、两栏对比、图文、三点并列、引用、结束页、空白（共 9 种），以 1080 高为基准按比例缩放，支持 16:9 / 4:3 / 竖屏。
- **主题**：商务蓝、科技深色、极简黑白、清新绿、活力橙、学术红、梦幻紫（共 7 套）。`applyThemeToJson` 遍历全部页 JSON，按 `data.role` 改颜色和字体。
- **备注**：存于 `PageData.notes`，画布下方编辑；放映时按 N 显示；导出 PPTX 写入 PowerPoint 备注。
- **放映**：`renderSlides` 依次渲染每页为图片，全屏显示；方向键 / 空格 / 点击 / 左右滑动翻页，Esc 退出。
- **导出 PPTX**：可编辑模式下，文字、纯色矩形 / 圆角矩形 / 椭圆转为 PowerPoint 原生对象；图片、渐变、星形、流程图、连线、带阴影或旋转的元素逐个导出为图片放在原位置；渐变背景渲染为背景图。整页图片模式保证视觉完全一致。
- **AI 生成**：`/api/ai/ppt` 返回 `{ title, slides: SlideContent[] }`，`slidesToPages` 按当前主题生成全部页面；勾选配图时为「图文」页依次生成 AI 图片并填入图片占位。

### 8.11 流程图（core/flow.ts、flowShapes.ts）

- **图形库**：流程图 14 种（开始/结束、处理、判断、输入输出、文档、子流程、数据库、手动输入、准备、延迟、人工操作、连接点、跨页连接、注释），工业设备 24 种（离心泵、压缩机、风机、电机、闸阀、截止阀、球阀、止回阀、调节阀、立式 / 卧式储罐、反应釜、塔器、换热器、管壳换热器、过滤器、旋风分离器、料仓、锅炉、冷却塔、输送机、混合器、现场仪表、DCS 仪表）。每个图形是 `(w, h) => SVG path` 函数。
- **连线**：基于社区插件 `leafer-connector`（官方无连线插件；`leafer-x-connector` 仅 0.1.3 且功能未完成）。连线按两节点相对位置固定出入边（上下关系「底 → 顶」，左右关系「右 → 左」，自动排版 / AI 生成后重新计算）；插件内部仅 point 模式用的端点手柄会撑大选框，创建后移出分组。连线使用 `updateMode: 'render'`（每次渲染后节流刷新），节点以任何方式改变（拖动、属性面板、撤销、画布缩放）都会重新路由，正交路由会避开节点；样式预设：流程线、工艺管线、信号线（虚线）、公用工程（点划线）、无箭头。
- **创建方式**：连线工具（点击起点、再点击终点，每条连线两次点击；同方向重复连线会被忽略）；选中节点点图形库 = 添加下一步并连线；属性面板「添加下一步」上下左右；多选节点「按选择顺序依次连接」；拖拽图形到画布。
- **文字位置**：节点文字可放在图形内部 / 上方 / 下方 / 左侧 / 右侧（`data.labelPos`，流程图形默认内部、工业符号默认下方），改字号或尺寸后自动重新摆放；自动排版按文字位置为节点预留空间。
- **画布等比缩放**：改画布尺寸并勾选「等比缩放内容」时，流程节点按比例改宽高与字号（不用缩放变换），连线不参与缩放而是重新路由。
- **复制粘贴**：节点获得新 id，同时被复制的连线重新指向新节点，只复制了一端的连线丢弃；删除节点时自动删除其连线。
- **自动排版**：dagre 分层布局（从上到下 / 从左到右），工业符号为下方标签预留空间。
- **AI 生成**：`/api/ai/flowchart` 只返回节点（类型 + 文字）和边（含分支文字、管线样式），位置由 dagre 计算；替换整页时画布自动贴合内容大小。

### 8.15 3D 立体字（core/text3d.ts）

- Leafer 没有专门的 3D / 拉伸（extrude）文字属性；官方 `shadow` 支持「多个阴影叠加」（`ShadowEffect[]`），本项目用它实现：沿方向逐层叠加零模糊硬阴影形成侧面厚度（每层 ≤ 1.5px，最多 48 层，由近到远按 `shade` 渐暗），最底层再加一层柔和投影。
- Leafer 按数组顺序绘制阴影（先画的在下层），所以最远的层放在数组最前；预览卡片用相同算法生成 CSS `text-shadow`（顺序相反）。
- 参数存于 Text 的 `data.text3d = { depth, angle, color, shade, soft, softColor }`，属性面板「3D 立体」可开关和调节；开启时普通阴影设置隐藏。
- 预设 8 种：经典立体、鎏金立体、糖果立体、霓虹立体、黑白描边、长投影、复古红、向上浮起（左侧「文字」面板）。
- 导出 PPTX 时带阴影的文字以图片形式保留，视觉一致但在 PowerPoint 中不可直接改字。

### 8.17 顶部菜单栏（MenuBar.vue）

- 文件：新建、打开、保存、另存为副本、保存为模板、导入 / 导出 JSON、导出图片 / PDF / PPTX
- 编辑：撤销、重做、剪切、复制、粘贴、创建副本、删除、全选、编成 / 解散分组、锁定（无选中时置灰）
- 视图：放大、缩小、适应画布、100%、画布全屏、抓手工具、主题（当前项打勾）
- 帮助：快捷键与手势、问题反馈（打开邮件，标题带版本号）、关于绘境
- 菜单项右侧显示快捷键（Mac 显示 ⌘）；紧凑布局只保留文件 / 帮助。

### 8.16 关于我们 / 联系作者（config/about.ts、AboutDialog.vue）

- 入口：点击顶栏 logo，或「文件 → 关于绘境 / 联系作者」。
- 内容：名称、版本（读取 `web/package.json` 的 version）、简介、四大能力、联系作者。
- 联系方式全部在 `web/src/config/about.ts` 中配置：`AUTHOR_EMAIL` 为作者邮箱（关于弹窗与「帮助 → 问题反馈」共用），`CONTACTS` 中 `value` 为空的项不显示（微信 / QQ 群预留）。公开仓库请把邮箱改成可对外公开的联系方式。

### 8.18 账号登录与功能鉴权（stores/auth.ts、views/LoginPage.vue、composables/guestGuard.ts）

- **页面**：登录 / 注册页覆盖在设计页之上（hash 路由 `#/login`、`#/register`，设计页保持挂载）。左侧品牌展示区，右侧表单；支持浅色 / 黑夜主题，窄屏只显示表单。已登录时访问登录页会自动回到设计页。
- **登录**：手机号 + 密码，或邮箱 + 密码；**注册**：手机号 + 密码，或邮箱 + 密码（8～32 位，需含字母和数字，带强度提示与二次确认）。点击「登录 / 注册」后先弹出**图形滑动验证**，通过后才提交。
- **滑动验证（SliderCaptcha.vue + server/app/auth.py）**：服务端用 Pillow 随机生成背景（随机渐变 + 随机圆 / 多边形 / 色块 / 波浪线）、随机拼图形状（四边随机凸起 / 凹口）、随机缺口位置，并有概率加一个淡色干扰缺口。缺口坐标只保存在服务端；前端提交滑动距离和拖动轨迹（坐标 + 时间），服务端校验误差 ≤ 6px，并检查轨迹耗时与速度变化（拒绝瞬移 / 完全匀速的脚本轨迹）。每张图只能验证一次，失败自动换图；通过后签发 3 分钟内有效的一次性票据，登录 / 注册接口必须携带。
- **游客模式**：未登录可进入设计页，但只能看：可切换面板标签浏览、缩放 / 平移画布（抓手模式）、切换页面、PPT 放映、主题、全屏、帮助 / 关于。其他任何点击、拖拽、输入、快捷键、粘贴、右键都会被拦截并弹出「登录后即可使用」。允许的控件带 `guest-allow` 类名；顶栏对游客隐藏新建 / 我的作品 / 保存 / 导出，显示「登录 / 注册」。
- **用户入口**：设计页左下角显示头像与昵称（游客显示「登录」）。点击打开个人信息：头像（点击上传更换，png / jpg / webp / gif，≤ 2MB）、昵称（可修改，≤ 20 字）、脱敏的手机号 / 邮箱、用户 ID、作品 / 素材 / 模板统计、注册与登录时间、退出登录。
- **前端鉴权**：令牌保存在 `localStorage['huijing-token']`，所有请求自动带 `Authorization: Bearer …`；接口返回 401 时清除登录态并提示重新登录。切换账号或退出时换成空白作品，左侧面板重新加载该账号的模板与素材。
- **服务端是最终防线**：前端拦截只为体验，真正的权限在后端（见 9. 后端设计 / 11.0 账号接口）。

### 8.19 AI 内测开关与访问统计

- **AI 内测开关**（`server/.env`）：`AI_ENABLED=false`（默认）时所有 AI 接口返回 403「AI 功能还在内测中，敬请期待！」；左侧 AI 标签显示内测说明（`AiBetaPanel.vue`），属性面板「AI 改写」点击只提示不打开。`AI_BETA_ACCOUNTS` 填内测账号（注册用的手机号或邮箱，逗号分隔），这些账号在开关关闭时仍可使用 AI。`/api/ai/config` 返回的 `enabled` 按当前登录账号计算，登录 / 退出后前端会重新读取。
- **访问统计**：前端每次打开页面向 `POST /api/stats/visit` 上报一次匿名访客 ID（`localStorage['huijing-visitor']`，不含个人信息）；同一访客 30 分钟内的刷新只算一次浏览，爬虫 / 监控类 User-Agent 不计入。`GET /api/stats` 返回累计访问（PV）、累计访客（UV）、今日 PV / UV、注册用户数和近 7 天趋势。展示位置：「关于」弹窗的「网站数据」，以及登录页底部。数据表 `daily_pv`、`visit_log`。

### 8.20 数据库：SQLite / PostgreSQL

- `server/.env` 中配置 `DATABASE_URL=postgresql://用户:密码@地址:5432/库名` 时使用 PostgreSQL（psycopg 3 + 连接池，最多 10 个连接），否则使用 SQLite 文件 `data/poster.db`。
- 业务 SQL 只写一份：`db.py` 中的 `_PgConn` 把 `?` 占位符转换为 `%s`，行对象 `Row` 与 `sqlite3.Row` 用法一致；只使用两边都支持的语法（`ON CONFLICT … DO NOTHING / DO UPDATE`）。PostgreSQL 中时间戳列为 `DOUBLE PRECISION`。
- 启动时自动建表与补列；作品内容（`data` 列）仍以 JSON 文本保存。
- 从 SQLite 迁移：配置好 `DATABASE_URL` 后执行 `python -m app.migrate_sqlite`（容器内：`docker compose exec ai-poster-editor python -m app.migrate_sqlite`），按主键去重，可重复执行，不修改原 SQLite 文件。
- 上传的图片、头像、字体仍保存在 `data/uploads/`，不在数据库里，备份时两者都要备份。
- **线上部署**：`docker-compose.yml` 自带本项目独立的 PostgreSQL 容器 `ai-poster-editor-db`（postgres:17，库名 / 用户名 `huijing`，密码取自 `.env` 的 `POSTGRES_PASSWORD`，数据在 `./pgdata`）。网站容器通过服务名 `db` 连接，数据库就绪后才启动网站。数据库端口只绑定服务器本机 `127.0.0.1:15432`，Navicat 用 SSH 通道连接。Watchtower 只更新网站镜像，数据库镜像不会自动升级。
- **运维命令**：`./deploy.sh migrate` 导入旧 SQLite 数据；`./deploy.sh backup` 备份数据库（pg_dump）和上传文件到 `backups/`。

### 8.21 规划 2～9 项（素材、模板、字体、分享、历史、PPT、平板、流程图）

| 功能 | 说明 | 主要代码 |
|---|---|---|
| 图标库 | Tabler Icons（MIT）约 6500 个线性 / 实心图标，首次打开时按需加载；支持中文搜索（常用词映射为英文名）、线性 / 实心筛选；加入画布后是可改色的矢量路径 | `core/tablerIcons.ts`、`ShapePanel.vue` |
| 装饰素材 | 新增对话框（圆角 / 椭圆 / 思考气泡）、丝带（横幅 / 书签）、印章（圆形 / 方形）、吊牌价签、便签纸、波浪 / 花饰分割线，共 29 种 | `core/decorLib.ts` |
| 带图片的模板 | 美食推荐、旅行相册、讲师介绍、新品发布；图片位为内置占位图，选中后在属性面板「替换图片」 | `core/templatesPhoto.ts` |
| 内置字体 | 思源黑体、思源宋体、站酷快乐体、站酷庆科黄油体、站酷小薇体、马善政楷书、龙藏体、志莽行书、刘建毛草（均为 SIL OFL 1.1，可免费商用）。来自 npm 包 `@fontsource/*`，只打包 woff2；每款字体约 100 个分片，按页面实际用到的字下载，下载后画布自动重排；导出前确保字体就绪 | `core/webFonts.ts`、`core/webFontFiles.ts` |
| 分享链接 | 文件 → 分享：开启后生成 `#/s/<token>` 链接，任何人只读查看（多页可翻页、显示浏览次数），登录用户可「复制为我的作品」；可随时停止分享。接口见 11.0a | `views/ShareView.vue`、`dialogs/ShareDialog.vue` |
| 增量历史 | 只完整保存当前快照，每一步记录与相邻状态的差异（公共前缀 / 后缀之间的片段），实测 489 步内存约为整页快照方案的 1/9；每页独立历史，切换页面后可继续撤销 | `core/history.ts`、`stores/editor.ts`（showPage） |
| PPT 动画 | 元素进入动画（淡入、飞入、缩放、擦除），属性面板设置、版式面板调整顺序，也可「一键添加本页动画」；放映时依次点击出现 | `core/pptAnim.ts`、`PresentMode.vue`、`present/SlideStage.vue` |
| PPT 切换效果 | 淡入淡出、推入、缩放、覆盖；默认应用到全部页面，可勾选「仅本页」单独设置（进入该页时播放）；放映开始时第一页也会播放 | 同上 |
| PPT 母版 | 选中元素设为母版（每页显示、默认锁定）、添加页码（`{n} / {total}` 自动替换）、用本页更新母版、清除母版；增删 / 移动页面时自动同步 | `stores/editor.ts`（applyMaster） |
| 图表 | 柱状 / 条形 / 折线 / 饼图 / 环形图，属性面板编辑数据表（行 = 分类、列 = 系列）、颜色、数值 / 图例 / 网格；缩放时按新尺寸重绘；导出 PPTX 为可编辑的原生图表 | `core/chart.ts`、`ChartProps.vue` |
| 演讲者视图 | 放映时按 P 打开新窗口：当前页、下一页、备注（可调字号）、计时、页面缩略条；两个窗口通过 BroadcastChannel 同步，可拖到另一块屏幕实现双屏放映 | `views/PresenterView.vue`、`present/channel.ts` |
| 平板触摸拖拽 | 长按（约 0.35 秒）任意可拖动项（素材图片、流程图形、图层、作品）后拖动，松手时触发标准 drop；现有拖放代码无需修改 | `composables/touchDragDrop.ts` |
| 泳道图 | 横向 / 纵向泳道，可设总标题、增删 / 排序泳道、标题色和字号；放在最底层，缩放时重绘 | `core/swimlane.ts`、`SwimlaneProps.vue` |
| 连线拐点 | 选中正交连线后中点出现圆点，拖动即调整拐点（连线经过该点并保持水平 / 竖直），双击圆点恢复自动；自动排版会清除手动拐点 | `core/flow.ts`（updateBendHandle、orthoThrough） |
| 连接点吸附 | 连线模式下悬停节点显示四个连接点；点在节点边缘附近即固定该边作为出线 / 入线方向；属性面板也可设置出线 / 入线边 | `core/flow.ts`（nearestSide、showAnchors） |
| 导出 draw.io | 流程图面板「导出 draw.io」：每页一个页签；通用图形转为 draw.io 内置形状，P&ID 符号以 SVG 嵌入，连线保留起止节点、样式、固定连接边和拐点，泳道转为 draw.io 泳道；可在 draw.io 中另存为 Visio | `core/drawio.ts` |
| P&ID 符号 | 新增 22 个：蝶阀、旋塞阀、针阀、三通阀、安全阀、Y 型过滤器、孔板、异径管、8 字盲板、视镜、疏水阀、流量计、板式换热器、蒸发器、干燥器、离心机、搅拌器、破碎机、阻火器、喷射器、现场仪表、PLC 逻辑；工业符号共 46 个 | `core/flowShapes.ts` |

其他：登录页、分享页、演讲者视图覆盖在设计页之上时，设计页的快捷键与粘贴不再生效（`shortcuts.ts` 的 `isActive`）。

### 8.12 黑夜主题（core/theme.ts、style.css）

- 颜色全部来自 `style.css` 中的 CSS 变量（`--bg / --panel / --border / --text / --muted / --label / --hover / --active-bg / --card-bg / --overlay-bg / --canvas-bg / --dot / --shadow` 等）；`html.dark` 重定义一套暗色值，并同时启用 Element Plus 自带的暗色变量（`element-plus/theme-chalk/dark/css-vars.css`）。
- 组件样式中不要再写死浅色值，新增颜色请先加变量。画板本身的背景属于作品内容，不随主题变化。
- 模式：浅色 / 黑夜 / 跟随系统，保存在 `localStorage['ai-poster-editor:theme']`；在应用挂载前应用，避免闪白；跟随系统时监听 `prefers-color-scheme` 变化。

### 8.13 平板适配

| 条件 | 行为 |
|---|---|
| 视口宽 < 1200px（`store.compact`） | 右侧属性 / 图层面板变为从右侧滑出的抽屉（画布右上角「属性 / 画布」按钮打开，点遮罩或 × 关闭）；左侧素材面板浮在画布上，点画布自动收起；顶栏操作按钮只显示图标 |
| 视口宽 < 1100px（`store.narrow`） | 顶栏再隐藏文档类型标签、选择工具（用抓手切换或按 V）、缩小 / 放大按钮（保留百分比，点击适应画布） |
| 视口宽 ≤ 1366px | 面板宽度收窄为 300 / 320px |
| `pointer: coarse`（触摸为主） | Element Plus 使用 large 尺寸（40px）；编辑控制点 16px；悬停才显示的按钮常显；界面文字不可长按选中；图层行高 44px |
| 横竖屏切换 / 窗口变化 | 重新计算布局并适应画布 |
| PWA | `public/manifest.webmanifest` + 图标（svg / 192 / 512 / apple-touch-icon），iPad Safari「添加到主屏幕」后全屏运行 |

已验证尺寸：1180×820、820×1180（iPad Air）、1024×768、768×1024（iPad mini / 老款）。

### 8.14 界面布局

```
┌──────────────────────────── TopBar ─────────────────────────────┐
├────┬────────────┬──────────────────────────────┬────────────────┤
│标签│ 面板内容    │        CanvasArea（Leafer）    │  属性 │ 图层    │
│(随 │ 300px      │                              │  280px         │
│文档│            ├──── 演讲备注（仅 PPT）───────┤                │
│类型│            ├────────── PageBar ───────────┤                │
│变化)│            │ 页面缩略图 · 新建页 · 复制页   │                │
└────┴────────────┴──────────────────────────────┴────────────────┘
```

---

左侧标签随文档类型变化：海报「AI / 模板 / 文字 / 素材 / 图片」，PPT「AI / 版式 / 模板 / 文字 / 素材 / 图片」，流程图「AI / 图形 / 模板 / 文字 / 图片」。

## 9. 后端设计

- **main.py**：全部路由；`GrsaiError` 统一转为 `{"detail": "..."}` 返回；`lifespan` 中初始化数据库。
- **grsai.py**
  - `chat()`：调用 `/v1/chat/completions`（`stream: false`），同时兼容 SSE 流式返回。
  - `extract_json()`：容忍 ```` ```json ```` 代码块和前后多余文字。
  - `submit_image()` / `query_image()`：异步提交 + 查询；兼容 `{code, data:{…}}` 包装格式。
  - `local_upload_to_data_url()`：参考图如果是本地 `/uploads/…`，转成 base64 data URL 发送。
  - `download_to_uploads()`：把生成结果下载到本地。
- **auth.py（账号与安全）**
  - 密码：PBKDF2-SHA256 + 16 字节随机盐，20 万轮，数据库只存哈希。
  - 令牌：`secrets.token_urlsafe(32)`，`sessions` 表只存 SHA-256，有效期 30 天，退出即作废。
  - 限流：同一账号 15 分钟内密码错误 5 次即锁定，剩余次数会在提示中显示。
  - 依赖 `current_user`：除 `/api/auth/captcha*`、`/api/auth/login|register|logout`、`/api/ai/config`、`/api/health` 外，所有接口都需要登录（未登录返回 401）。
- **数据隔离**：`posters / folders / templates / assets` 均有 `user_id` 列，所有读写都带 `user_id` 条件，账号之间互不可见、不可修改；AI 生图任务也只有发起者能查询。升级前没有归属的旧数据，由**第一个注册的账号**自动认领。
- **任务缓存**：已结束的生图任务结果保存在进程内存 `_done_tasks`，重复轮询不会重复下载。服务重启后丢失（不影响已下载的图片）。
- **生产托管**：若存在 `web/dist`，挂载到 `/`，前后端同域单进程运行。

---

## 10. AI 能力

所有 AI 请求都由后端代理，API Key 不会出现在前端。提示词集中在 `server/app/prompts.py`，全部要求模型**只输出 JSON**。

| 功能 | 后端接口 | 模型 | 说明 |
|---|---|---|---|
| 一键生成海报 | `/api/ai/layout` + 生图 | 文本 + 图片 | 见下方流程 |
| AI 文案 | `/api/ai/copywriting` | 文本 | 返回 3 套方案：标题、副标题、正文、口号、CTA、标签 |
| AI 改写 | `/api/ai/polish` | 文本 | 按指令（更简洁、更正式、翻译成英文等）返回 3 个改写 |
| AI 配色 | `/api/ai/palette` | 文本 | 返回 4 套配色：背景、主色、辅助色、强调色、正文色 |
| 提示词优化 | `/api/ai/image-prompt` | 文本 | 中文描述 → 英文绘画提示词 |
| AI 生图 | `/api/ai/image` + `/api/ai/image/{id}` | 图片 | 文生图；可选用选中图片作参考图（图生图） |

### 10.1 一键生成海报流程

```
用户输入主题 + 风格
   │
   ▼
POST /api/ai/layout { topic, style, width, height, withImage }
   │   模型返回：background、imagePrompt、imageArea、elements[]
   ▼
aiLayout.buildFromAiLayout()  —— 校验 / 裁剪数值、映射字体、转换为 Leafer 元素
   │   生成 id = "ai-image-slot" 的占位矩形
   ▼
editor.replaceContent()  —— 替换当前页（可撤销）
   │
   ▼（如需配图）
POST /api/ai/image（aspectRatio 取与占位区域最接近的比例）
   │   每 2.5s 轮询 GET /api/ai/image/{id}，超时 6 分钟
   ▼
后端下载结果到 /uploads → 前端把占位矩形填充为该图片
```

### 10.2 版式 JSON 协议（模型输出）

```json
{
  "background": { "type": "solid", "color": "#RRGGBB" },
  "imagePrompt": "english prompt, no text, no letters",
  "imageArea": { "x": 0, "y": 0, "width": 1080, "height": 1100, "radius": 0, "opacity": 1 },
  "elements": [
    { "type": "text", "role": "title", "text": "…", "x": 0, "y": 0, "width": 800,
      "fontSize": 96, "fontWeight": "bold", "color": "#222222", "align": "left",
      "lineHeight": 1.3, "letterSpacing": 0, "fontFamily": "sans" },
    { "type": "rect", "x": 0, "y": 0, "width": 100, "height": 40, "color": "#…", "radius": 8, "opacity": 1 },
    { "type": "ellipse", "x": 0, "y": 0, "width": 100, "height": 100, "color": "#…" },
    { "type": "line", "x": 0, "y": 0, "width": 200, "color": "#…", "strokeWidth": 2 }
  ]
}
```

`background` 也可以是 `{ "type": "linear", "colors": [..], "angle": 0-360 }`；`fontFamily` 取值 `sans` / `serif` / `display`。

### 10.3 grsai 接口对照

| 用途 | grsai 接口 |
|---|---|
| 文本 | `POST {BASE}/v1/chat/completions`（OpenAI 兼容） |
| 提交生图 | `POST {BASE}/v1/api/generate`，`replyType: "async"`，字段 `model / prompt / images / aspectRatio / imageSize` |
| 查询结果 | `GET {BASE}/v1/api/result?id=`，状态 `running / succeeded / failed / violation`，结果 `results[].url` |

官方文档：<https://qmy27nhsd9.apifox.cn/>。生图结果在 grsai 只保留 2 小时，所以必须立即落盘。

支持的比例：`auto, 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 5:4, 4:5, 21:9`；尺寸：`1K / 2K / 4K`。

---

## 11. 后端 API 参考

基础路径：开发环境 `http://localhost:5173`（代理）或 `http://localhost:8000`。错误统一返回 `{"detail": "错误信息"}`。

### 11.0 账号

| 方法 | 路径 | 请求体 | 返回 |
|---|---|---|---|
| GET | `/api/auth/captcha` | — | `{ id, bg, piece, y, width, height, pieceSize }`（图片为 base64 PNG，不含缺口 x） |
| POST | `/api/auth/captcha/verify` | `{ id, x, track: [[x, y, ms], …] }` | `{ ticket }`（一次性，3 分钟有效） |
| POST | `/api/auth/register` | `{ type: 'phone' \| 'email', account, password, ticket, nickname? }` | `{ token, user }`；账号已存在返回 409 |
| POST | `/api/auth/login` | `{ type, account, password, ticket }` | `{ token, user }`；失败过多返回 429 |
| POST | `/api/auth/logout` | — | `{ ok: true }` |
| GET | `/api/auth/me` | — | 用户信息 + `stats`（作品 / 素材 / 模板数量） |
| PATCH | `/api/auth/me` | `{ nickname }` | 用户信息 |
| POST | `/api/auth/avatar` | `multipart: file` | 用户信息（旧头像文件会被删除） |

### 11.0a 分享链接

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/posters/{id}/share` | 查询自己作品的分享状态 `{ share: { token, views, created_at } \| null }` |
| POST | `/api/posters/{id}/share` | 开启分享（已开启则返回原链接） |
| DELETE | `/api/posters/{id}/share` | 停止分享，原链接立即失效 |
| GET | `/api/share/{token}` | 公开接口：只读获取作品（标题、内容、作者昵称 / 头像、浏览次数），每次访问浏览数 +1 |
| POST | `/api/share/{token}/copy` | 需登录：复制为自己的作品，返回新作品摘要 |

以下 11.1 起的接口都需要请求头 `Authorization: Bearer <token>`，且只操作当前账号自己的数据。

### 11.1 海报

| 方法 | 路径 | 请求体 | 返回 |
|---|---|---|---|
| GET | `/api/posters` | — | `PosterSummary[]`（不含 data，含 folder_id、doc_type，按更新时间倒序） |
| GET | `/api/posters/{id}` | — | `PosterRecord` |
| POST | `/api/posters` | `{ title, data: PosterDoc, thumbnail?, folder_id? }` | `PosterRecord` |
| PUT | `/api/posters/{id}` | 同上（thumbnail 为空时保留原缩略图） | `PosterRecord` |
| PATCH | `/api/posters/{id}` | `{ title?, folder_id? }`（folder_id 传 null = 移到未分组；不修改内容和更新时间） | `PosterSummary` |
| DELETE | `/api/posters/{id}` | — | `{ ok: true }` |

### 11.2 模板

| 方法 | 路径 | 请求体 | 返回 |
|---|---|---|---|
| GET | `/api/templates` | — | `TemplateRecord[]`（含 data） |
| POST | `/api/templates` | `{ title, category?, data, thumbnail? }` | `TemplateRecord` |
| PATCH | `/api/templates/{id}` | `{ title?, category? }` | `TemplateRecord` |
| POST | `/api/templates/rename-category` | `{ old, new }` | `{ updated: n }` |
| DELETE | `/api/templates/{id}` | — | `{ ok: true }` |

### 11.3 分组（海报 / 素材）

| 方法 | 路径 | 请求体 | 返回 |
|---|---|---|---|
| GET | `/api/folders?kind=poster` 或 `kind=asset` | — | `{ folders: [{ id, kind, name, count }], total, ungrouped }` |
| POST | `/api/folders` | `{ kind, name }` | `Folder` |
| PUT | `/api/folders/{id}` | `{ name }` | `{ ok: true }` |
| DELETE | `/api/folders/{id}` | — | `{ ok: true }`（组内内容移到未分组） |

### 11.4 上传与素材

| 方法 | 路径 | 请求 | 返回 |
|---|---|---|---|
| POST | `/api/uploads` | `multipart/form-data`：`file`，`kind`（`""` / `thumb` / `font`），`folder_id`（可选，放入素材分组） | `{ url: "/uploads/xxx.png" }` |
| GET | `/api/uploads?folder=all&ai=false` | folder 取 `all` / `none`（未分组）/ 分组 id | `[{ url, ai, folder_id, created_at }]`（仅素材图片，最多 300 条） |
| POST | `/api/assets/move` | `{ urls[], folder_id }` | `{ moved: n }` |
| POST | `/api/assets/delete` | `{ urls[] }` | `{ deleted: n }`（同时删除文件） |
| GET | `/uploads/{name}` | — | 静态文件 |

允许格式：png / jpg / jpeg / webp / gif / svg，以及字体 ttf / otf / woff / woff2；单文件 ≤ 20MB。

### 11.5 AI

| 方法 | 路径 | 请求体 | 返回 |
|---|---|---|---|
| GET | `/api/ai/config` | — | `{ configured, chatModel, imageModel, imageModels[] }` |
| POST | `/api/ai/copywriting` | `{ topic, style?, extra? }` | `{ variants: [{ title, subtitle, body, slogan, cta, tags[] }] }` |
| POST | `/api/ai/polish` | `{ text, instruction }` | `{ options: string[] }` |
| POST | `/api/ai/palette` | `{ topic }` | `{ palettes: [{ name, background, primary, secondary, accent, text }] }` |
| POST | `/api/ai/layout` | `{ topic, style?, width, height, withImage, copyText? }` | 版式 JSON（见 10.2） |
| POST | `/api/ai/image-prompt` | `{ text }` | `{ prompt }` |
| POST | `/api/ai/image` | `{ prompt, model?, aspectRatio?, imageSize?, images?[] }` | `{ id, status: "running" }` |
| GET | `/api/ai/image/{id}` | — | `{ id, status, progress, results?: string[], error }`（results 为本地 URL） |
| POST | `/api/ai/ppt` | `{ topic, pages(3-30), audience?, style? }` | `{ title, slides: [{ layout, title, subtitle, bullets, left, right, points, quote, author, notes, imagePrompt }] }` |
| POST | `/api/ai/flowchart` | `{ description, kind: flow\|industrial, direction: auto\|TB\|LR }` | `{ title, direction, kind, nodes: [{ id, type, label }], edges: [{ from, to, label?, style? }] }` |

### 11.6 其它

| 方法 | 路径 | 返回 |
|---|---|---|
| GET | `/api/health` | `{ ok: true, time }` |

---

## 12. 内置资源清单

| 类别 | 数量 | 内容 |
|---|---|---|
| 海报模板 | 26 | 9 个分类：电商促销、学习教育、活动会议、节日节气、企业招聘、文艺语录、新媒体、美食餐饮、旅行生活（`core/templates.ts` + `core/templatesMore.ts`） |
| PPT 模板 | 3 套 | 年度工作汇报（8 页）、产品发布会（7 页）、教学课件（7 页），`core/pptTemplates.ts` |
| 流程图模板 | 8 | 请假审批、用户注册登录、采购审批、软件发布、客服工单、污水处理、精馏工段、锅炉给水（模板面板与图形面板均可使用） |
| 文字 | 3 + 16 + 8 + 12 | 标题 / 副标题 / 正文；花字 16 种（描边、渐变、投影、霓虹发光、镂空、错位重影、双层描边、书法、金属银、日落渐变、宽字距、复古衬线、标签、描边标签、下划线、竖排）；文字组合 8 种（标题组、日期块、数据卡片、引用块、步骤编号、活动信息、大数字、中英标题，`core/decorLib.ts`）；3D 立体字 12 种 |
| 字体 | 9 | 默认黑体、宋体、楷体、黑体、仿宋、Arial、Georgia、Impact、Courier（系统字体，可上传自定义字体） |
| 基础图形 | 34 | 原有 10 种 + 原生预设 6 种（爆炸贴、印章星、五边形、八边形、四角星、胶囊）+ 路径图形 18 种（心形、对话框、圆形气泡、丝带、燕尾旗、盾牌、云朵、闪电、十字、箭头块、V 形箭头、菱形、平行四边形、梯形、半圆、价签、波浪线、波浪底，`core/shapeLib.ts`） |
| 图标 | 62 | 线性图标（通讯、商务、电商、生活、自然、教育、数据等），数据来自 Lucide（ISC License），`core/iconLib.ts`；按尺寸缩放路径数据，线宽不随拉伸变粗 |
| 快速色块 | 8 色 | 一键添加对应颜色的圆角矩形 |
| 装饰素材 | 24 | 优惠券、价格牌、爆炸贴、角标丝带、渐变 / 描边按钮、圆点 / 菱形 / 渐变分割线、圆角 / 双线 / 角花边框、圆点阵、日落 / 海洋 / 极光渐变、大引号、标签组，以及光晕、磨砂玻璃、投影卡片等（组合类加入后为一个分组） |
| 图片 | 0 | 无内置图库；素材库展示用户上传和 AI 生成的图片 |
| 画布尺寸 | 8 | 手机海报 9:16、小红书 3:4、方形 1:1、公众号封面、横版 16:9、A4、朋友圈封面、电商主图 |
| AI 风格 | 10 | 现代简约、科技未来、国潮复古、清新自然、高端奢华、活泼卡通、极简文艺、商务专业、赛博朋克、日系小清新（可自由输入） |

| PPT 版式 / 主题 | 9 / 7 | 见 8.10 |
| 流程图图形 | 14 + 24 | 流程图 14 种、工业设备 24 种，见 8.11 |
| 连线样式 | 5 | 流程线、工艺管线、信号线、公用工程、无箭头 |
| 流程图示例 | 4 | 请假审批流程、用户注册登录、污水处理工艺、精馏工段 |
| PPT 尺寸 | 3 | 16:9、4:3、竖屏 9:16 |
| 流程图画布 | 5 | 横版、竖版、A4 横向、A3 横向（工艺图）、16:9 |

新增内置模板：在 `web/src/core/templates.ts` 的 `BUILTIN_TEMPLATES` 中追加一项（`T()` / `R()` / `E()` 辅助函数分别创建文字、矩形、圆）。

---

## 13. 快捷键

| 快捷键 | 功能 |
|---|---|
| Ctrl + Z / Ctrl + Y（或 Ctrl + Shift + Z） | 撤销 / 重做 |
| Ctrl + C / X / V | 复制 / 剪切 / 粘贴（可粘贴系统截图） |
| Ctrl + D | 创建副本 |
| Delete / Backspace | 删除 |
| Ctrl + A | 全选 |
| Ctrl + G / Ctrl + Shift + G | 编成分组 / 解散分组 |
| Ctrl + L | 锁定 / 解锁 |
| Ctrl + ] / [ （加 Shift） | 上移 / 下移一层（置顶 / 置底） |
| 方向键（Shift 加速） | 微调位置 |
| Ctrl + 滚轮、Ctrl + = / - | 缩放 |
| Ctrl + 0 | 适应画布 |
| 滚轮 / 空格 + 拖拽 | 平移 |
| Shift + 拖拽 | 锁定水平 / 垂直方向，或等比缩放 |
| 双击文字 / 分组 | 编辑文字 / 进入分组内部 |
| Esc | 取消选择 / 退出连线工具 |
| H / V | 抓手工具 / 选择工具 |
| F / Esc | 画布全屏 / 退出全屏 |
| 双击画布空白处 | 适应画布 |
| 放映：→ ↓ 空格 / ← ↑ / N / Esc | 下一页 / 上一页 / 显示备注 / 退出 |
| Ctrl + S | 保存 |

输入框聚焦或正在编辑文字时，除 Ctrl + S 外的快捷键不生效。

**手势**

| 手势 | 功能 |
|---|---|
| 触控板双指滑动 / 捏合 | 平移 / 缩放画布 |
| 触摸屏双指拖动 / 捏合 | 平移 / 缩放画布 |
| 双指放在选中元素上 | 移动 / 缩放 / 旋转该元素 |
| 单指拖动画板外空白（触摸屏） | 平移画布 |
| 长按（触摸屏） | 弹出操作菜单 |
| 双指轻点 / 双击空白处 | 适应画布 |
| 放映时左右滑动 | 翻页 |

---

## 14. 测试情况

开发阶段在 Edge（Playwright 无头模式）中验证通过：

- 添加文字 / 形状、属性修改、撤销重做
- 全选、对齐、编成分组 / 解散分组、层级调整、复制粘贴、创建副本、删除
- 形状蒙版、图层列表
- 拖拽吸附：元素被吸附到参考元素边缘（x = 100），拖动中显示 3 条参考线，松开后清除
- 套用模板、新增页 / 切换页、应用配色
- 上传图片并加入画布、带图片导出（未发生跨域污染）、保存到后端并生成缩略图、草稿持久化
- AI 版式渲染（使用模拟的模型返回数据）、未配置 Key 时的错误提示
- `vue-tsc` 类型检查与 `vite build` 生产构建通过

分组功能（v0.2.0）另外验证：

- 元素分组：多选成组、单个元素成组、嵌套分组、成组 / 移出 / 移入后画面位置不变、解散全部、撤销恢复分组、双击进入组内、选中组内全部、图层面板拖入分组、工具栏解散、组内元素按画布坐标显示和修改
- 海报分组：首次保存弹窗并新建分组、左侧分组栏计数、按分组筛选、拖拽卡片到分组
- 模板分组：保存时新建分类、分类重命名后面板刷新
- 素材分组：新建分组、批量移动、拖图片到分组标签、上传按钮指向当前分组
- 后端分组接口用 TestClient 在临时库中单独测试（含删除分组后内容移到未分组、路径穿越防护）

v0.3.0 另外验证：

- 手势：触控板 Ctrl+滚轮缩放、滚动平移；触摸屏（CDP 多点触控模拟）双指捏合缩放、双指平移、双指轻点适应画布、双指缩放 / 旋转选中元素（不影响画布缩放，可撤销）、长按菜单、单指拖空白平移、页面未被浏览器缩放；抓手工具；双击空白适应画布且双击文字仍进入编辑
- PPT：新建 16:9、添加 5 种版式、每页备注独立保存、切换主题、缩略图、放映（翻页 / 备注 / 退出）、导出 PPTX（6 页，文字为原生可编辑对象，备注写入）、导出 PDF、保存后 doc_type = ppt、重新打开恢复主题
- 流程图：图形面板点击自动添加下一步并连线、连线工具点击两个节点、拖拽图形到画布、节点与连线属性面板、切换工艺管线样式、载入工业示例、连线随移动更新、缩放节点不拉伸、撤销 / 重做后连线重建且可交互、复制粘贴 id 重映射、删除节点清理连线、自动排版、导出包含连线
- 修复：导出 JPG / 缩略图时 export 的 `fill` 参数会替换画板背景，改为仅在画板无背景时补白底

**尚未验证**：使用真实 API Key 调用 grsai（文本与生图）。如果返回格式与文档不一致，需要调整 `server/app/grsai.py`。

---

## 15. 已知限制与后续规划

**已知限制**

1. 撤销 / 重做按页保存（切换页面后可继续撤销），历史只记录相邻状态的差异；切换 PPT 主题、母版同步等批量操作会作为一步记录在当前页。
2. 管理后台已在仓库内 `admin-web/` 实现基础能力：独立管理员登录、按用户查看设计、多页只读预览、新增空白作品、修改名称/分组、删除与回收站恢复。后端接口位于 `server/app/admin.py`，在 server 目录运行 `python -m app.admin` 创建管理员；后台运行说明见 [admin-web/README.md](admin-web/README.md)。菜单、后台用户、角色和权限管理已接入；支持浅色、深色与跟随系统主题。AI 运营和商业化仍待建设。
3. 生图任务结果缓存在内存，服务重启后只能重新查询。
4. 「默认黑体 / 宋体 / 楷体」等系统字体依赖用户电脑，未安装时回退；9 款内置字体（思源黑体、站酷系列等）随站点部署，任何设备效果一致。
5. Element Plus 依赖的 vueuse 声明需要 Node ≥ 22，Node 20 下安装有警告但可正常运行。
6. 前端主包 JS 约 1.9MB（gzip 后约 600KB）；图标库（约 2.2MB）、pptxgenjs、jspdf、各字体分片清单均按需加载。内置字体文件约 50MB（约 1000 个分片），只在用到时按字下载。可改为按需引入 Element Plus 进一步减小主包。
7. 连线插件 `leafer-connector` 为社区维护，升级 Leafer 时需同步验证。
8. 可编辑 PPTX 中，渐变、图片、星形、流程图等以图片形式保留，不能在 PowerPoint 中改颜色；需要完全一致可选「整页图片」模式。
9. 切换主题 / AI 生成 PPT 后会依次加载各页生成缩略图，期间撤销历史会重置。

**后续规划（建议优先级）**

1. 图片库：接入 Unsplash / Pexels（后端代理并落盘）或预置一批 AI 生成的背景图。
2. 商业化：免费版 + 会员（月付 / 年付）+ AI 点数。AI 当前为内测、按账号开放（`AI_ENABLED` / `AI_BETA_ACCOUNTS`），正好可以过渡到这一模式：

    | 档位 | 权益 |
    |---|---|
    | 免费 | 编辑、模板、导出（可加水印或限制高清） |
    | 会员（月付 / 年付） | 去水印、高清导出、更多云端作品和素材空间 |
    | AI 点数 | 按次扣点，因为 AI 生图有实际成本；会员每月赠送一部分，不够可单独购买 |

    实现要点：
    - 数据：商品表、订单表、用户权益（会员到期时间、点数余额）与点数流水表。
    - 支付：回调必须验签，并按订单号幂等处理（同一笔回调只处理一次）；支持退款。
    - 扣点：AI 接口调用前预扣，失败时退回；后端统一校验权益，前端只负责展示。
    - 前端：购买页、「我的订单」、个人信息中显示会员状态与点数余额。
    - 收款渠道：个人可先用创作者平台（面包多、爱发电等）验证付费意愿；注册个体工商户后接入支付宝电脑网站支付 / 当面付与微信 Native / H5 支付（商户审核一般需要域名完成 ICP 备案）。不使用「个人收款码 + 监听到账」类免签方案。

---

## 16. 常见问题

**Q：导出时报错或导出的图片缺少图片元素？**
确认图片地址是 `/uploads/...`（同源）。外部图片链接会导致画布被跨域污染、无法导出，请先上传到本地。

**Q：刷新页面后内容还在，但不是我保存的版本？**
启动时会优先恢复本地草稿（最近一次编辑）。如需打开服务器上的版本，请从「我的作品」中打开。

**Q：删除分组会删掉里面的海报 / 图片吗？**
不会，组内内容会移到「未分组」。只有在素材库中执行「删除图片」才会真正删除文件。

**Q：把元素拖进分组后位置会变吗？**
不会，移动时会换算坐标保持原位。

**Q：流程图节点里的文字怎么改？**
双击节点直接编辑，或在右侧「流程节点」中修改；连线文字双击连线编辑，或在右侧「连线」中填写。

**Q：PPT 换主题后我改过的颜色没了？**
主题按元素角色重新着色，会覆盖版式元素的颜色；自己新加的元素（没有角色）不受影响。

**Q：放映没有全屏？**
浏览器要求全屏必须由用户点击触发，若被拦截会以页面内黑底方式放映，按 F11 也可全屏。

**Q：上传的字体在其他电脑上能显示吗？**
可以。字体文件保存在服务器，海报打开时会自动加载。
