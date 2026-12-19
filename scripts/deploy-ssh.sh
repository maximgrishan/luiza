#!/usr/bin/env bash
set -euo pipefail

HOST="${SSH_HOST:?Set SSH_HOST}"
USER="${SSH_USER:?Set SSH_USER}"
PORT="${SSH_PORT:-22}"
REMOTE_WEB="${REMOTE_WEB:-/home/gmglobal/luiza.gmglobal.by}"
REMOTE_API="${REMOTE_API:-/home/gmglobal/luiza.gmglobal.by/api}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DIST="$ROOT/dist"

if [[ ! -f "$DIST/index.html" || ! -f "$DIST/api/index.js" ]]; then
  echo "dist/ is incomplete — run pnpm build first" >&2
  exit 1
fi

RSH=(ssh -p "$PORT" -o StrictHostKeyChecking=accept-new)
RSYNC_SSH="ssh -p ${PORT} -o StrictHostKeyChecking=accept-new"

rsync -az --delete \
  --exclude 'api/' \
  --exclude '.htaccess' \
  --exclude '.env' \
  --exclude 'cgi-bin/' \
  --exclude '.well-known/' \
  -e "$RSYNC_SSH" \
  "$DIST/" \
  "${USER}@${HOST}:${REMOTE_WEB}/"

rsync -az \
  --exclude '.env' \
  --exclude '.htaccess' \
  --exclude 'tmp/' \
  --exclude 'node_modules/' \
  -e "$RSYNC_SSH" \
  "$DIST/api/" \
  "${USER}@${HOST}:${REMOTE_API}/"

"${RSH[@]}" "${USER}@${HOST}" bash -s -- "$REMOTE_API" <<'EOF'
set -euo pipefail
APP_ROOT="$1"
mkdir -p "$APP_ROOT/tmp"
touch "$APP_ROOT/tmp/restart.txt"
if command -v cloudlinux-selector >/dev/null 2>&1; then
  cloudlinux-selector restart --json --interpreter nodejs --app-root "$APP_ROOT"
fi
EOF

echo "deployed to ${USER}@${HOST}"
