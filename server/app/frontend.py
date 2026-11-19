"""同一服务托管平台与后台：先挂载具体后台路径，再挂载平台根路径。"""
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles


def mount_frontends(app: FastAPI, project_root: Path) -> None:
    """仅挂载已构建的页面；接口须先注册，避免根路径静态服务遮蔽管理接口。"""
    for prefix, directory, name in (("/admin", "admin-web", "admin-web"), ("/", "web", "web")):
        dist = project_root / directory / "dist"
        if (dist / "index.html").is_file():
            if prefix == "/admin":
                # 根目录静态服务会先匹配 /admin，显式跳转可确保不带末尾斜杠的入口也可访问。
                app.add_api_route("/admin", _admin_entry, methods=["GET"], include_in_schema=False)
            app.mount(prefix, StaticFiles(directory=dist, html=True), name=name)


def _admin_entry() -> RedirectResponse:
    return RedirectResponse("/admin/", status_code=307)
