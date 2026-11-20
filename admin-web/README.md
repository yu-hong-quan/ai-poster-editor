# 绘境 · 管理后台

位于平台仓库 `admin-web/` 的管理前端，与 `web/`、`server/` 同级，使用 Vue 3 + TypeScript + Vite + Element Plus。核心是按用户管理设计作品，查看实际设计效果。

## 已实现

- 独立管理员登录、退出、8 小时服务端会话与登录失败限流；平台用户令牌不能访问管理接口。
- 用户列表、脱敏账号、作品数量；从用户进入其全部设计。
- 海报 / PPT / 流程图筛选、作品名称查询、服务端分页。
- 缩略图卡片和真实画板只读预览，支持多页切换、缩放与平移；复用平台渲染内核。
- 为指定用户新增空白作品。
- 修改作品名称与所属分组，**不修改用户设计的文字、图片、排版、页面、母版或缩略图**。
- 删除填写原因并移入回收站，可恢复原设计；原分享链接撤销且恢复时不会自动重新公开。
- 个人模板真实画板预览、素材原图查看、真实资源数量与访问统计。
- 预览和写操作审计；写操作与审计同事务；修改/删除校验更新时间，防止覆盖用户的新版本。

已支持菜单管理、后台用户管理、角色管理和权限管理，角色授权同时控制导航、按钮和服务端接口。AI 配置、审计查询页、官方模板运营与商业化仍为后续规划。

## 首次启动

建议 Node.js 22+、npm 10+，Python 依赖使用现有平台 server 的虚拟环境。

1. 在平台 `ai-poster-editor/server` 目录创建管理员（密码在终端隐藏输入，不提供默认账号密码）：

```powershell
.venv\Scripts\python.exe -m app.admin
```

该命令使用平台现有数据库配置，增建管理表，不覆盖已有管理员。

2. 启动包含本次新增管理路由的平台后端：

```powershell
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

3. 确保仓库内平台前端 `web/` 已安装依赖，供共享渲染内核解析字体与画布依赖；然后启动后台：

```powershell
cd D:\xiaoyu-study-project\ai-poster-editor\admin-web
npm ci
npm run dev
```

访问 `http://127.0.0.1:5174`，必须使用管理员账号登录。后台仅从管理接口加载业务数据，不提供演示入口或模拟数据回退。管理员令牌保存在当前页签的 sessionStorage 中，刷新后先向服务端验证会话并重新获取权限和菜单，再恢复当前页面；不缓存密码或授权快照。服务端会话过期、主动退出或本人重设密码后需要重新登录。

复制 `.env.example` 为 `.env.local` 可配置 `API_TARGET`，默认 `http://127.0.0.1:8000`。开发时代理 `/api` 和 `/uploads`。

## 检查与发布

线上与平台端使用同一 Docker 镜像，后台入口为 `/admin/`。完整流程、Nginx 配置与超管创建命令见 [平台与后台部署流程](../docs/部署流程.md)。

```powershell
npm run test:session
npm run typecheck
npm run build
npm run preview
```

后端回归在平台 server 目录执行：

```powershell
.venv\Scripts\python.exe -m unittest discover -s tests -p test_admin.py -v
```

测试只创建临时 SQLite，不连接现有业务数据库。生产部署需构建 `dist`，通过 HTTPS 和同源反向代理访问 `/api`、`/uploads`；Vite 开发代理不包含在构建产物中。预览字体与流程连线随平台内核一起打包。后台与平台源码在同一仓库中管理，打包前须安装 `web/` 和 `admin-web/` 各自的依赖。

角色授权与主题操作详见 [后台权限与主题](../docs/后台权限与主题.md)。

## 主要文件

- `src/views/ManagedDesignsView.vue`：用户列表、作品卡片、新增、元信息修改、删除及回收站。
- `src/components/DesignPreview.vue`：只读多页真实设计预览。
- `src/views/ResourcesView.vue`：用户模板、素材真实查询与预览。
- `src/api/admin.ts`、`src/api/request.ts`：管理接口与独立令牌。
- `src/views/SystemManagementView.vue`：菜单、后台用户、角色与权限管理。
- `src/theme.ts`：浅色、深色与跟随系统的主题偏好。
- `../server/app/admin_access.py`、`../server/app/admin_system.py`：角色授权与系统管理接口。
- `../server/app/admin.py`：管理接口、事务审计、管理员初始化命令。
- `docs/管理后台规划.md`：功能边界、后续分期和验收。
- `docs/管理接口契约.md`：当前真实接口与待建契约。
- `docs/验证记录.md`：本次验证范围与限制。
