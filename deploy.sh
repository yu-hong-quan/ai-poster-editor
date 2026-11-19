#!/usr/bin/env bash
# 服务器部署脚本：拉取镜像并启动绘境（网站 + 独立 PostgreSQL）
# 用法：在 /home/www/ai-poster-editor 目录执行
#   ./deploy.sh            拉取最新镜像并启动
#   ./deploy.sh login      首次登录 GHCR（需 GHCR_TOKEN=<PAT>）
#   ./deploy.sh migrate    把旧的 SQLite 数据（data/poster.db）导入 PostgreSQL（可重复执行）
#   ./deploy.sh backup     备份数据库 + 上传文件到 backups/
#   ./deploy.sh admin      在当前容器数据库中创建管理员（交互输入账号与密码）
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

GHCR_USER="${GHCR_USER:-yu-hong-quan}"
IMAGE="ghcr.io/yu-hong-quan/ai-poster-editor:latest"
PORT=18090

cmd_login() {
  if [[ -z "${GHCR_TOKEN:-}" ]]; then
    echo "用法: GHCR_TOKEN=<GitHub_PAT> ./deploy.sh login"
    echo "PAT 需勾选 read:packages（GitHub → Settings → Developer settings → Personal access tokens）"
    exit 1
  fi
  echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin
  echo "==> GHCR 登录成功"
}

check_env() {
  command -v docker >/dev/null 2>&1 || { echo "错误: 未安装 docker"; exit 1; }
  docker compose version >/dev/null 2>&1 || { echo "错误: 未安装 docker compose 插件"; exit 1; }
  [[ -f docker-compose.yml ]] || { echo "错误: 当前目录缺少 docker-compose.yml"; exit 1; }
  if [[ ! -f .env ]]; then
    echo "错误: 缺少 .env，请先: cp .env.docker.example .env 并填写"
    exit 1
  fi
  local pw
  pw="$(grep -E '^POSTGRES_PASSWORD=' .env | tail -1 | cut -d= -f2- || true)"
  if [[ -z "$pw" || "$pw" == *请改* ]]; then
    echo "错误: .env 中未设置 POSTGRES_PASSWORD（数据库密码，只用字母和数字，建议 20 位以上）"
    echo "      可用此命令生成: openssl rand -hex 16"
    exit 1
  fi
  if [[ ! "$pw" =~ ^[A-Za-z0-9]+$ ]]; then
    echo "错误: POSTGRES_PASSWORD 只能包含字母和数字（特殊字符会破坏数据库连接串）"
    exit 1
  fi
}

cmd_deploy() {
  check_env
  mkdir -p data/uploads pgdata
  # 网站容器以 appuser(uid 10001) 运行，需要对 data 目录有写权限（入口脚本也会再修正一次）
  chown -R 10001:10001 data 2>/dev/null || echo "==> 警告: 无法修改 data 目录属主，请执行: sudo chown -R 10001:10001 $SCRIPT_DIR/data"

  echo "==> [ai-poster-editor] 检查能否拉取镜像 $IMAGE ..."
  if ! docker manifest inspect "$IMAGE" >/dev/null 2>&1; then
    echo ""
    echo "无法访问 GHCR 镜像（镜像为私有，需先登录）："
    echo "  GHCR_TOKEN=<GitHub_PAT> ./deploy.sh login   # PAT 勾选 read:packages，用户名 $GHCR_USER"
    echo "  ./deploy.sh"
    exit 1
  fi

  echo "==> [ai-poster-editor] 拉取镜像..."
  docker compose pull
  echo "==> [ai-poster-editor] 启动容器（数据库就绪后再启动网站）..."
  docker compose up -d

  echo "==> [ai-poster-editor] 等待启动..."
  for _ in $(seq 1 30); do
    # 后台页面也必须存在，避免误把仅包含平台端的旧镜像报告为部署成功。
    if curl -sf --max-time 5 "http://127.0.0.1:$PORT/api/health" >/dev/null \
      && curl -sf --max-time 5 "http://127.0.0.1:$PORT/admin/" >/dev/null \
      && [[ "$(curl -s --max-time 5 -o /dev/null -w '%{http_code}' "http://127.0.0.1:$PORT/api/admin/auth/me")" == "401" ]]; then
      echo "==> [ai-poster-editor] 服务与管理入口正常：http://127.0.0.1:$PORT/admin/"
      docker compose ps
      if [[ -f data/poster.db && ! -f data/.migrated ]]; then
        echo ""
        echo "==> 检测到旧的 SQLite 数据 data/poster.db，执行 ./deploy.sh migrate 导入 PostgreSQL"
      fi
      echo "==> 首次使用后台：./deploy.sh admin 创建管理员；使用现有域名的 /admin/ 访问"
      echo "==> 完成"
      return
    fi
    sleep 2
  done
  echo "==> [ai-poster-editor] 错误: 服务、后台页面或管理鉴权检查未通过，请执行: docker compose logs -f"
  docker compose ps
  return 1
}

cmd_admin() {
  check_env
  # docker compose exec 不经过容器入口，显式使用服务用户，避免 SQLite 文件被 root 创建。
  docker compose exec --user 10001:10001 ai-poster-editor python -m app.admin
}

cmd_migrate() {
  check_env
  if [[ ! -f data/poster.db ]]; then
    echo "没有找到 data/poster.db，无需迁移"
    exit 0
  fi
  echo "==> 导入 data/poster.db 到 PostgreSQL（已存在的记录会跳过，不会修改原文件）..."
  docker compose exec ai-poster-editor python -m app.migrate_sqlite
  touch data/.migrated
  echo "==> 迁移完成。原 SQLite 文件保留在 data/poster.db，确认无误后可自行删除。"
}

cmd_backup() {
  check_env
  mkdir -p backups
  local ts
  ts="$(date +%F-%H%M%S)"
  echo "==> 备份数据库..."
  docker compose exec -T db pg_dump -U huijing -d huijing --no-owner | gzip > "backups/db-$ts.sql.gz"
  echo "==> 备份上传文件..."
  tar czf "backups/uploads-$ts.tgz" data/uploads
  ls -lh "backups/db-$ts.sql.gz" "backups/uploads-$ts.tgz"
  echo "==> 完成。恢复数据库：gunzip -c backups/db-$ts.sql.gz | docker compose exec -T db psql -U huijing -d huijing"
}

case "${1:-deploy}" in
  login) cmd_login ;;
  deploy | "") cmd_deploy ;;
  migrate) cmd_migrate ;;
  backup) cmd_backup ;;
  admin) cmd_admin ;;
  *)
    echo "用法: ./deploy.sh [deploy|login|migrate|backup|admin]"
    exit 1
    ;;
esac
