#!/usr/bin/env bash
# Same-day go-live after the ICP filing (备案) is approved.
#
#   sudo bash deploy/aliyun/go-live.sh <domain> <email> <备案号>
#   e.g. sudo bash deploy/aliyun/go-live.sh cards.example.com me@example.com 豫ICP备2026000001号-1
#
# What it does, in order:
#   1. checks DNS for <domain> points at this server's public IP
#   2. installs this server's site into nginx under <domain>
#   3. issues a Let's Encrypt cert and turns on the 80 -> 443 redirect
#   4. records the filing number in .env.production, rebuilds (NEXT_PUBLIC_*
#      is inlined at build time, a restart alone is not enough), restarts
#   5. verifies https + the footer link
#
# Run `deploy/aliyun/setup.sh`-style rebuilds afterwards with pnpm build; this
# script only adds the build-time env var and the nginx/TLS config.
set -euo pipefail

DOMAIN="${1:-}"
EMAIL="${2:-}"
BEIAN="${3:-}"
APP_USER=cards
APP_DIR=/srv/christmas-cards
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SITE=/etc/nginx/sites-available/christmas-cards

log() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
die() { printf '\n\033[1;31m%s\033[0m\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || die "run this with sudo"
[[ -n "$DOMAIN" && -n "$EMAIL" ]] || die "usage: sudo bash $0 <domain> <email> <备案号>"

log "preflight: DNS for ${DOMAIN}"
RESOLVED="$(getent hosts "$DOMAIN" | awk '{print $1; exit}' || true)"
PUBLIC_IP="$(curl -fsS --max-time 8 https://api.ipify.org || true)"
printf '  %s -> %s (this host: %s)\n' "$DOMAIN" "${RESOLVED:-<none>}" "${PUBLIC_IP:-<unknown>}"
[[ -n "$RESOLVED" ]] || die "DNS 未解析：先在阿里云解析加 A 记录 ${DOMAIN} -> ${PUBLIC_IP:-本机公网IP}"
[[ -z "$PUBLIC_IP" || "$RESOLVED" = "$PUBLIC_IP" ]] || die "DNS 指向 $RESOLVED，不是本机 $PUBLIC_IP"

log "nginx 站点 (${DOMAIN})"
install -d /etc/nginx/sites-available /etc/nginx/sites-enabled
# Keep a dated backup of whatever was serving before (likely default_server).
cp -a /etc/nginx/sites-available/christmas-cards "/etc/nginx/sites-available/christmas-cards.bak.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
sed "s/cards\.example\.com/${DOMAIN}/g" "$SRC_DIR/deploy/aliyun/nginx.conf" > "$SITE"
ln -sf "$SITE" /etc/nginx/sites-enabled/christmas-cards
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

log "证书 (Let's Encrypt, HTTP-01)"
export DEBIAN_FRONTEND=noninteractive
command -v certbot >/dev/null || { apt-get update -qq && apt-get install -y -qq certbot python3-certbot-nginx; }
certbot --nginx \
  -d "$DOMAIN" -d "www.${DOMAIN}" \
  --redirect --agree-tos --non-interactive -m "$EMAIL" || {
    echo
    echo "certbot 失败。常见原因：" >&2
    echo "  1. 阿里云安全组还没放行 80/443（入方向 0.0.0.0/0）" >&2
    echo "  2. ${DOMAIN} 的 A 记录没生效，或 www.${DOMAIN} 没有解析（去掉 -d www 重跑）" >&2
    exit 1
  }
systemctl enable --now certbot.timer >/dev/null 2>&1 || true

if [[ -n "$BEIAN" ]]; then
  log "页脚备案号 (${BEIAN}) + 重建"
  ENV_FILE="$APP_DIR/.env.production"
  touch "$ENV_FILE"
  # Replace any previous value instead of appending duplicates.
  grep -v '^NEXT_PUBLIC_ICP_BEIAN=' "$ENV_FILE" > "$ENV_FILE.tmp" || true
  printf 'NEXT_PUBLIC_ICP_BEIAN="%s"\n' "$BEIAN" >> "$ENV_FILE.tmp"
  mv "$ENV_FILE.tmp" "$ENV_FILE"
  chown "$APP_USER":"$APP_USER" "$ENV_FILE"
  sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && pnpm build"
  systemctl restart christmas-cards
  sleep 2
  systemctl is-active christmas-cards
fi

log "验证"
curl -fsS -o /dev/null -w '  http://%{url_effective} -> %{http_code}\n' "http://${DOMAIN}/" || true
curl -fsS -o /dev/null -w '  https://%{url_effective} -> %{http_code}\n' "https://${DOMAIN}/" || true
if [[ -n "$BEIAN" ]]; then
  curl -fsS "https://${DOMAIN}/" | grep -q "$BEIAN" && echo "  页脚已出现备案号" || echo "  ⚠ 页面上没找到备案号（检查构建是否生效）"
fi

cat <<EOF

完成。还剩两件事（自勾）：
  [ ] 页面标题与备案名称保持一致（管局抽查项）
  [ ] 30 天内在 https://beian.gov.cn 做公安备案
证书自动续期由 certbot.timer 负责，无需再登录服务器。
EOF
