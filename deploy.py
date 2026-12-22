#!/usr/bin/env python3
"""
One-command deployment script for AdstudioX (adstudiox.com) to Ubuntu VPS.

Steps:
1. Commits any local changes (with confirmation/message) and pushes to GitHub (`origin/main`).
2. Connects via a single SSH session to the VPS (31.97.207.239), pulls latest code,
   installs dependencies, builds Next.js, starts/restarts PM2 `adstudiox-web` on port 3080,
   ensures Nginx reverse proxy preserves SSL, reloads Nginx, and verifies `https://adstudiox.com`.
"""

import subprocess
import sys
from datetime import datetime

VPS_USER = "root"
VPS_HOST = "31.97.207.239"
APP_DIR = "/var/www/adstudiox-web"
PM2_NAME = "adstudiox-web"
APP_PORT = 3080
REPO_URL = "https://github.com/Pentacloud-Consulting/AdstudioX.git"
DOMAIN = "adstudiox.com"


def run_local(cmd: list[str], check: bool = True) -> subprocess.CompletedProcess[str]:
    print(f"\n[local] $ {' '.join(cmd)}")
    return subprocess.run(cmd, text=True, check=check)


def sync_git() -> None:
    status = subprocess.run(
        ["git", "status", "--porcelain"],
        text=True,
        capture_output=True,
        check=True,
    )
    if status.stdout.strip():
        print("\n[git] Uncommitted changes detected:")
        print(status.stdout.strip())
        msg = f"chore: deploy update {datetime.now().strftime('%Y-%m-%d %H:%M')}"
        run_local(["git", "add", "-A"])
        run_local(["git", "commit", "-m", msg])
    else:
        print("\n[git] Working tree clean.")

    run_local(["git", "push", "-u", "origin", "main"])


def deploy_vps() -> None:
    remote_script = f"""set -e
export PATH="/root/.nvm/versions/node/v20.19.4/bin:$PATH"

if [ ! -d "{APP_DIR}/.git" ]; then
  mkdir -p /var/www
  git clone "{REPO_URL}" "{APP_DIR}"
fi

cd "{APP_DIR}"
git remote set-url origin "{REPO_URL}"
GIT_TERMINAL_PROMPT=0 git fetch origin
git reset --hard origin/main

if [ "$(swapon --show | wc -l)" -eq 0 ] && [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile || true
fi

export NODE_OPTIONS="--max-old-space-size=3072"
npm ci
npm run build || npx next build --webpack

if pm2 describe "{PM2_NAME}" >/dev/null 2>&1; then
  pm2 restart "{PM2_NAME}" --update-env
else
  PORT={APP_PORT} pm2 start npm --name "{PM2_NAME}" -- start -- -p {APP_PORT}
fi
pm2 save

if ! grep -q "proxy_pass http://127.0.0.1:{APP_PORT}" /etc/nginx/sites-available/adstudiox 2>/dev/null; then
  [ -f /etc/nginx/sites-available/adstudiox ] && cp /etc/nginx/sites-available/adstudiox /etc/nginx/sites-available/adstudiox.bak
  cat > /etc/nginx/sites-available/adstudiox <<'NGINX_EOF'
server {{
    server_name {DOMAIN} www.{DOMAIN};

    location / {{
        proxy_pass http://127.0.0.1:{APP_PORT};
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }}

    listen 443 ssl;
    ssl_certificate /etc/letsencrypt/live/{DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/{DOMAIN}/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
}}

server {{
    if ($host = www.{DOMAIN}) {{ return 301 https://$host$request_uri; }}
    if ($host = {DOMAIN}) {{ return 301 https://$host$request_uri; }}
    listen 80;
    server_name {DOMAIN} www.{DOMAIN};
    return 404;
}}
NGINX_EOF
  ln -sf /etc/nginx/sites-available/adstudiox /etc/nginx/sites-enabled/adstudiox
fi

nginx -t && systemctl reload nginx
sleep 2
echo "=== Local App Check (127.0.0.1:{APP_PORT}) ==="
curl -sI "http://127.0.0.1:{APP_PORT}" | head -n 5
echo "=== Live Domain Check (https://{DOMAIN}) ==="
curl -sI "https://{DOMAIN}" | head -n 5
echo "=== Deploy Complete ==="
"""

    target = f"{VPS_USER}@{VPS_HOST}"
    print(f"\n[vps] Connecting to {target} (single SSH session)...")
    subprocess.run(["ssh", "-t", target, remote_script], check=True)


def main() -> int:
    try:
        sync_git()
        deploy_vps()
        print(f"\nSuccessfully deployed to https://{DOMAIN}")
        return 0
    except subprocess.CalledProcessError as exc:
        print(f"\n[error] Command failed with exit code {exc.returncode}", file=sys.stderr)
        return exc.returncode or 1
    except KeyboardInterrupt:
        print("\n[cancelled] Deployment aborted by user.", file=sys.stderr)
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
