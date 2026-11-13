#!/usr/bin/env bash
# 服务器部署脚本：拉取 GHCR 镜像并启动绘境
# 用法：在 /home/www/ai-poster-editor 目录执行 ./deploy.sh
# 首次需登录 GHCR（仓库与镜像均为私有）：GHCR_TOKEN=<PAT> ./deploy.sh login
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

GHCR_USER="${GHCR_USER:-yu-hong-quan}"
IMAGE="ghcr.io/yu-hong-quan/ai-poster-editor:latest"
PORT=8090

cmd_login() {
  if [[ -z "${GHCR_TOKEN:-}" ]]; then
    echo "用法: GHCR_TOKEN=<GitHub_PAT> ./deploy.sh login"
    echo "PAT 需勾选 read:packages（GitHub → Settings → Developer settings → Personal access tokens）"
    exit 1
  fi
  echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
  echo "==> GHCR 登录成功"
}

cmd_deploy() {
  command -v docker >/dev/null 2>&1 || { echo "错误: 未安装 docker"; exit 1; }
  docker compose version >/dev/null 2>&1 || { echo "错误: 未安装 docker compose 插件"; exit 1; }
  [[ -f docker-compose.yml ]] || { echo "错误: 当前目录缺少 docker-compose.yml"; exit 1; }
  if [[ ! -f .env ]]; then
    echo "错误: 缺少 .env，请先: cp .env.docker.example .env && vim .env（填写 GRSAI_API_KEY）"
    exit 1
  fi

  mkdir -p data/uploads
  # 容器以 appuser(uid 10001) 运行，需要对 data 目录有写权限（入口脚本也会再修正一次）
  chown -R 10001:10001 data 2>/dev/null || echo "==> 警告: 无法修改 data 目录属主，请执行: sudo chown -R 10001:10001 $SCRIPT_DIR/data"

  echo "==> [ai-poster-editor] 检查能否拉取镜像 $IMAGE ..."
  if ! docker manifest inspect "$IMAGE" >/dev/null 2>&1; then
    echo ""
    echo "无法访问 GHCR 镜像（镜像为私有，需先登录）："
    echo "  GHCR_TOKEN=<GitHub_PAT> ./deploy.sh login   # PAT 勾选 read:packages，用户名 $GHCR_USER"
    echo "  ./deploy.sh"
    echo ""
    echo "并确认 GitHub Actions「Build and Push ai-poster-editor」已成功推送。"
    exit 1
  fi

  echo "==> [ai-poster-editor] 拉取镜像..."
  docker compose pull
  echo "==> [ai-poster-editor] 启动容器..."
  docker compose up -d

  echo "==> [ai-poster-editor] 等待启动..."
  for _ in $(seq 1 15); do
    if curl -sf "http://127.0.0.1:$PORT/api/health" >/dev/null; then
      echo "==> [ai-poster-editor] /api/health 正常：http://127.0.0.1:$PORT"
      docker compose ps
      echo "==> 完成"
      return
    fi
    sleep 2
  done
  echo "==> [ai-poster-editor] 警告: /api/health 未通过，请执行: docker compose logs -f ai-poster-editor"
  docker compose ps
}

case "${1:-deploy}" in
  login) cmd_login ;;
  deploy | "") cmd_deploy ;;
  *)
    echo "用法: ./deploy.sh [deploy|login]"
    exit 1
    ;;
esac
