"""同一服务托管平台与后台：先挂载具体后台路径，再挂载平台根路径。"""
from pathlib import Path
import re

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException


class FrontendFiles(StaticFiles):
    """入口不缓存，带内容哈希的资源可长期缓存；仅作用于公开静态页面，不影响管理接口。"""

    async def get_response(self, path, scope):
        try:
            response = await super().get_response(path, scope)
        except HTTPException as error:
            # 避免代理缓存更新过程中的资源 404，造成部署完成后仍持续加载失败。
            if error.status_code == 404:
                error.headers = {**(error.headers or {}), "Cache-Control": "no-store"}
            raise
        normalized = path.replace("\\", "/")
        is_html = normalized in ("", ".", "index.html") or normalized.endswith(".html") or response.headers.get("content-type", "").startswith("text/html")
        if is_html:
            response.headers["Cache-Control"] = "no-store"
        elif normalized.startswith("assets/") and re.search(r"-[A-Za-z0-9_-]{8,}\.", Path(path).name):
            response.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        else:
            response.headers["Cache-Control"] = "no-cache"
        return response


def mount_frontends(app: FastAPI, project_root: Path) -> None:
    """仅挂载已构建的页面；接口须先注册，避免根路径静态服务遮蔽管理接口。"""
    for prefix, directory, name in (("/admin", "admin-web", "admin-web"), ("/", "web", "web")):
        dist = project_root / directory / "dist"
        if (dist / "index.html").is_file():
            if prefix == "/admin":
                # 根目录静态服务会先匹配 /admin，显式跳转可确保不带末尾斜杠的入口也可访问。
                app.add_api_route("/admin", _admin_entry, methods=["GET"], include_in_schema=False)
            app.mount(prefix, FrontendFiles(directory=dist, html=True), name=name)


def _admin_entry() -> RedirectResponse:
    return RedirectResponse("/admin/", status_code=307)
