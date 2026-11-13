# 绘境 Huijing — AI 设计工作台（海报 / PPT / 流程图）

<img src="web/public/icon.svg" width="72" alt="绘境 logo" />

> 完整的设计说明、API 参考、部署与维护信息见 [项目文档.md](项目文档.md)。

基于 **LeaferJS 2.x（leafer-editor）+ Vue 3** 的在线海报编辑器，后端 **FastAPI + SQLite**，AI 能力接入 **grsai**（文本：Gemini；图片：nano-banana 系列）。

## 功能

| 模块 | 功能 |
|---|---|
| 账号 | 手机号 / 邮箱 + 密码登录与注册、**随机图形滑动验证**、游客只读模式、个人信息（头像 / 昵称）、数据按账号隔离 |
| 画布 | 多种预设尺寸 / 自定义尺寸、背景（纯色/渐变/图片）、缩放平移、适应画布、多页 |
| 元素 | 文字（花字样式、竖排、9 款内置可商用中文字体、自定义字体）、6500+ 图标、矩形/圆/多边形/星形/线/箭头、装饰素材、图片（上传/拖拽/粘贴截图） |
| 编辑 | 选择、框选、多选、移动/缩放/旋转、双击编辑文字、复制粘贴、锁定/隐藏、翻转 |
| 排版 | 对齐（相对画布/选区）、等距分布、**拖拽吸附参考线**、图层面板（拖拽排序/重命名） |
| 样式 | 填充（纯色/线性/径向/图片）、描边/虚线、圆角、透明度、阴影、模糊；图片裁剪模式与焦点、**形状蒙版** |
| 分组 | 元素分组（嵌套、单元素成组、图层面板拖入拖出、进入编辑）、海报分组、模板分类、素材图片分组 |
| 文档类型 | 海报、PPT（版式 / 主题 / 母版 / 图表 / 动画与切换 / 备注 / 放映与演讲者视图 / 导出 PPTX）、流程图（流程图形 + 46 个 P&ID 符号、泳道、智能连线与拐点 / 连接点、自动排版） |
| 手势 | 触控板捏合缩放 / 双指平移；触摸屏双指缩放平移、双指变换选中元素、长按菜单；抓手工具 |
| 历史 | 撤销 / 重做（快照）、本地草稿自动保存 |
| 存储 | 我的海报（缩略图）、另存副本、保存为模板、导入/导出 JSON、**分享链接**（只读预览 / 复制为自己的作品） |
| 导出 | PNG / JPG / WEBP（1x-3x）、多页 PDF、PPTX（图表为原生图表）、draw.io（流程图） |
| AI | **一键生成海报**（文案+配色+版式+配图）、AI 文案（3 套方案）、AI 改写、AI 生图（文生图/图生图、提示词优化）、AI 配色 |

## 运行

### 1. 后端

```bash
cd server
python -m venv .venv
.venv\Scripts\activate          # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env          # 然后编辑 .env，填写 GRSAI_API_KEY
uvicorn app.main:app --port 8000 --reload
```

`.env` 主要配置：

| 变量 | 说明 |
|---|---|
| `GRSAI_API_KEY` | grsai 的 API Key（必填，否则 AI 功能不可用，其它功能正常） |
| `GRSAI_BASE_URL` | 国内节点 `https://grsai.dakka.com.cn`，海外 `https://grsaiapi.com` |
| `GRSAI_CHAT_MODEL` | 文案/版式/配色使用的文本模型，默认 `gemini-3-flash` |
| `GRSAI_IMAGE_MODEL` / `GRSAI_IMAGE_MODELS` | 默认图片模型 / 前端可选列表 |

### 2. 前端

```bash
cd web
npm install
npm run dev        # http://localhost:5173 ，/api 与 /uploads 代理到 8000
```

### 生产部署

> 服务器 Docker 部署（GitHub Actions → GHCR → Compose + Watchtower → 宝塔 Nginx）见 [DEPLOY.md](DEPLOY.md)。

```bash
cd web && npm run build      # 生成 web/dist
cd ../server && uvicorn app.main:app --host 0.0.0.0 --port 8000
```

后端检测到 `web/dist` 会直接托管前端，访问 `http://服务器:8000` 即可。

## 目录结构

```
ai-poster-editor/
├─ server/                 FastAPI 后端
│  └─ app/
│     ├─ main.py           路由：海报/模板/上传/AI
│     ├─ grsai.py          grsai 客户端（chat + 异步生图轮询 + 结果落盘）
│     ├─ prompts.py        AI 提示词（全部要求 JSON 输出）
│     ├─ db.py             SQLite
│     └─ config.py
└─ web/                    Vue 3 前端
   └─ src/
      ├─ core/             与框架无关的编辑器内核（可单独复用/测试）
      │  ├─ editor.ts      PosterEditor：App/画板/元素/选择/图层/对齐/导出
      │  ├─ history.ts     撤销重做
      │  ├─ snap.ts        吸附与参考线（editor.beforeMove 钩子）
      │  ├─ paint.ts       填充/阴影 数据转换
      │  ├─ aiLayout.ts    AI 版式 JSON → Leafer 元素
      │  ├─ templates.ts   内置模板
      │  ├─ fonts.ts       自定义字体加载
      │  └─ shortcuts.ts   快捷键
      ├─ stores/editor.ts  Pinia：文档/多页/保存/草稿
      ├─ api/              后端接口
      └─ components/       界面（顶栏、左侧面板、属性、图层、页面栏、弹窗）
```

## 设计要点

- **数据模型**：一页 = 一个 Leafer `Frame`（画板，固定在 0,0）的 `toJSON()`；文档 = `{ version, pages[], fonts[] }`。
- **图片同源**：上传和 AI 生成的图片都保存在后端 `/uploads`，并通过 Vite 代理或同域托管访问，避免画布被跨域图片“污染”而无法导出。AI 结果在 grsai 只保留 2 小时，所以生成后立即下载到本地。
- **图片即填充**：图片以 `Rect + 图片填充(cover)` 加入，拉伸边框就是裁剪；切换形状蒙版只是替换元素形状、保留填充。
- **撤销重做**：监听 `RenderEvent.END`（防抖）序列化画板，与栈顶不同则入栈；恢复后的短时间内只同步不入栈。
- **API Key** 只存在后端 `.env`，前端不接触。

## 快捷键

Ctrl+Z/Y 撤销重做 · Ctrl+C/X/V 复制剪切粘贴 · Ctrl+D 副本 · Delete 删除 · Ctrl+A 全选 · Ctrl+G / Ctrl+Shift+G 分组/解散 · Ctrl+L 锁定 · Ctrl+]/[ 层级 · Ctrl+0 适应画布 · Ctrl+S 保存 · 方向键微调 · Ctrl+滚轮缩放
