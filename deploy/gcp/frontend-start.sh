#!/bin/sh
set -eu
cd /opt/mainiinlut/frontend
set -a
# shellcheck disable=SC1091
. /etc/mainiinlut/frontend.env
set +a
export NODE_ENV=production
export HOST=127.0.0.1
export PORT=3000
export NUXT_PUBLIC_MAINTENANCE_MODE="${MAINTENANCE_MODE:-false}"
exec node .output/server/index.mjs
