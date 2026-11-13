#!/bin/sh
# 容器启动入口：以 root 修正挂载的数据目录属主，再降权为 appuser 运行服务。
# 宿主机 ./data 常由 root 创建（docker 自动创建或 watchtower 更新时未执行 deploy.sh），
# 不修正会导致数据库写入 / 图片上传报 permission denied。
set -e

DATA_DIR=/app/server/data

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR/uploads"
  chown -R appuser:appuser "$DATA_DIR" || echo "WARNING: chown $DATA_DIR failed"
  exec setpriv --reuid=10001 --regid=10001 --init-groups "$@"
fi

exec "$@"
