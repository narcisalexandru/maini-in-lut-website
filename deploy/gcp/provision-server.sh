#!/bin/bash
set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

if [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

apt-get update
apt-get upgrade -y
apt-get install -y ca-certificates curl xz-utils gnupg ufw fail2ban nginx postgresql postgresql-contrib build-essential python3 certbot python3-certbot-nginx

if ! command -v node >/dev/null 2>&1 || ! node -v | grep -q '^v20\.'; then
  curl -fsSL https://nodejs.org/dist/v20.19.5/node-v20.19.5-linux-x64.tar.xz | tar -xJ -C /usr/local --strip-components=1
fi

install -d -m 750 -o root -g maini_in_lut /etc/mainiinlut
install -d -m 755 -o maini_in_lut -g maini_in_lut /opt/mainiinlut

sshd_config=/etc/ssh/sshd_config
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' "${sshd_config}"
sed -i 's/^#\?KbdInteractiveAuthentication.*/KbdInteractiveAuthentication no/' "${sshd_config}"
systemctl reload ssh || systemctl reload sshd

ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

install -d /etc/fail2ban/jail.d
cat >/etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled = true
port = 22
maxretry = 5
bantime = 1h
EOF
systemctl enable --now fail2ban

pg_conf="$(find /etc/postgresql -name postgresql.conf | head -n 1)"
if [[ -n "${pg_conf}" ]]; then
  sed -i "s/^#\?listen_addresses.*/listen_addresses = 'localhost'/" "${pg_conf}"
fi
systemctl restart postgresql
systemctl enable postgresql

if [[ ! -f /etc/mainiinlut/backend.env ]]; then
  owner_password="$(openssl rand -hex 24)"
  app_password="$(openssl rand -hex 24)"
  jwt_secret="$(openssl rand -hex 48)"
  admin_one="Aa$(openssl rand -hex 4)12!"
  admin_two="Bb$(openssl rand -hex 4)12!"
  sudo -u postgres psql -v ON_ERROR_STOP=1 \
    -v owner_password="${owner_password}" \
    -v app_password="${app_password}" <<'SQL'
SELECT format('CREATE ROLE maini_owner LOGIN PASSWORD %L', :'owner_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maini_owner') \gexec
SELECT format('CREATE ROLE maini_app LOGIN PASSWORD %L', :'app_password')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'maini_app') \gexec
SELECT 'CREATE DATABASE maini_in_lut OWNER maini_owner'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'maini_in_lut') \gexec
SQL
  sudo -u postgres psql -d maini_in_lut -v ON_ERROR_STOP=1 <<'SQL'
REVOKE ALL ON DATABASE maini_in_lut FROM PUBLIC;
GRANT CONNECT ON DATABASE maini_in_lut TO maini_app;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
  cat >/etc/mainiinlut/backend.env <<EOF
NODE_ENV=production
PORT=4000
DATABASE_HOST=127.0.0.1
DATABASE_PORT=5432
DATABASE_USER=maini_app
DATABASE_PASSWORD=${app_password}
DATABASE_NAME=maini_in_lut
DATABASE_SSL=false
DATABASE_MIGRATION_USER=maini_owner
DATABASE_MIGRATION_PASSWORD=${owner_password}
FRONTEND_URL=https://mainiinlut.ro
BACKEND_URL=https://mainiinlut.ro
JWT_SECRET=${jwt_secret}
COOKIE_SAMESITE=lax
COOKIE_SECURE=true
COOKIE_DOMAIN=.mainiinlut.ro
MAINTENANCE_MODE=true
ADMIN_ALLOWLIST=cazacu.narcis02@gmail.com,maini.in.lut@gmail.com
ADMIN_BOOTSTRAP_PASSWORDS=cazacu.narcis02@gmail.com=${admin_one}||maini.in.lut@gmail.com=${admin_two}
NETOPIA_IS_LIVE=false
SMARTBILL_DRAFT=true
SMARTBILL_AUTO_ISSUE=false
EOF
  cat >/etc/mainiinlut/frontend.env <<'EOF'
NODE_ENV=production
MAINTENANCE_MODE=true
BACKEND_URL=http://127.0.0.1:4000
EOF
  chown root:maini_in_lut /etc/mainiinlut/backend.env /etc/mainiinlut/frontend.env
  chmod 640 /etc/mainiinlut/backend.env /etc/mainiinlut/frontend.env
fi

echo "provision-base-done"
node -v
