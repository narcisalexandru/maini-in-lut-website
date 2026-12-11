#!/bin/bash
# First boot for the Compute Engine VM (Ubuntu 24.04). GCP firewall stays the outer gate.
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Run this script as root on the Ubuntu server."
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get upgrade -y
apt-get install -y ca-certificates curl gnupg ufw fail2ban nginx postgresql postgresql-contrib

if ! id deploy >/dev/null 2>&1; then
  adduser --disabled-password --gecos "" deploy
fi
usermod -aG sudo deploy
install -d -m 700 -o deploy -g deploy /home/deploy/.ssh
if [[ -f /root/.ssh/authorized_keys ]]; then
  cp /root/.ssh/authorized_keys /home/deploy/.ssh/authorized_keys
  chown deploy:deploy /home/deploy/.ssh/authorized_keys
  chmod 600 /home/deploy/.ssh/authorized_keys
fi

install -d -m 750 -o root -g deploy /etc/mainiinlut
install -d -m 755 -o deploy -g deploy /opt/mainiinlut

mem_kb="$(awk '/MemTotal/ { print $2 }' /proc/meminfo)"
if [[ "${mem_kb}" -le 2500000 ]] && [[ ! -f /swapfile ]]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

sshd_config="/etc/ssh/sshd_config"
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' "${sshd_config}"
sed -i 's/^#\?KbdInteractiveAuthentication.*/KbdInteractiveAuthentication no/' "${sshd_config}"
sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin prohibit-password/' "${sshd_config}"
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

if [[ ! -f /etc/apt/sources.list.d/nodesource.list ]]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

sudo -u postgres psql -v ON_ERROR_STOP=1 <<'SQL'
SELECT 'ok';
SQL

pg_conf="$(find /etc/postgresql -name postgresql.conf | head -n 1)"
if [[ -n "${pg_conf}" ]]; then
  sed -i "s/^#\?listen_addresses.*/listen_addresses = 'localhost'/" "${pg_conf}"
fi
systemctl restart postgresql

rm -f /etc/nginx/sites-enabled/default
if [[ -f /opt/mainiinlut/deploy/gcp/nginx-mainiinlut.conf ]]; then
  install -m 644 /opt/mainiinlut/deploy/gcp/nginx-mainiinlut.conf /etc/nginx/sites-available/mainiinlut
  ln -sfn /etc/nginx/sites-available/mainiinlut /etc/nginx/sites-enabled/mainiinlut
  nginx -t
  systemctl reload nginx
fi

if [[ -f /opt/mainiinlut/deploy/gcp/mainiinlut-backend.service ]]; then
  install -m 644 /opt/mainiinlut/deploy/gcp/mainiinlut-backend.service /etc/systemd/system/mainiinlut-backend.service
  install -m 644 /opt/mainiinlut/deploy/gcp/mainiinlut-frontend.service /etc/systemd/system/mainiinlut-frontend.service
  systemctl daemon-reload
fi

echo "Base packages are installed. Copy the application, write /etc/mainiinlut/*.env, build, then enable the services."
