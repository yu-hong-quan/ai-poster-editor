# syntax=docker/dockerfile:1
# 绘境：平台与管理后台统一打包，FastAPI 分别托管 / 与 /admin/。

# ---------- Stage 1：构建前端 ----------
FROM node:22-alpine AS web

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

# 后台直接引用 ../web/src 的画布和字体，因此两个前端保持与仓库一致的相对目录。
WORKDIR /app/admin-web
COPY admin-web/package.json admin-web/package-lock.json ./
RUN npm ci
COPY admin-web/ ./
RUN npm run build

# ---------- Stage 2：Python 运行时 ----------
FROM python:3.12-slim

LABEL org.opencontainers.image.source="https://github.com/yu-hong-quan/ai-poster-editor"

# FORWARDED_ALLOW_IPS：uvicorn 信任反向代理传来的 X-Forwarded-* 头（容器端口只对本机的 Nginx 开放）
ENV TZ=Asia/Shanghai \
    PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    FORWARDED_ALLOW_IPS=*

RUN useradd --uid 10001 --no-create-home --shell /usr/sbin/nologin appuser

WORKDIR /app/server
COPY server/requirements.txt ./
RUN pip install -r requirements.txt

COPY server/app ./app
COPY --from=web /app/web/dist /app/web/dist
COPY --from=web /app/admin-web/dist /app/admin-web/dist
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh

# 去掉可能的 CRLF；数据目录（SQLite + 上传文件）通过 volume 挂载到 /app/server/data
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh \
    && chmod +x /usr/local/bin/entrypoint.sh \
    && mkdir -p /app/server/data/uploads \
    && chown -R appuser:appuser /app/server/data

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=4).status == 200 else 1)"

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
# 必须单进程（--workers 1）：验证码、登录失败计数、生图任务归属保存在进程内存中
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1", "--proxy-headers"]
