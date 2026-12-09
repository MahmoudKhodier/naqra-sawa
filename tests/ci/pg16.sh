#!/usr/bin/env bash
# CI only (.github/workflows/tests.yml): make sure PostgreSQL 16's programs are at $PG_BIN and install any
# extra apt packages named as arguments (e.g. poppler-utils). The runner image usually has PostgreSQL 16
# already. The tests start their own throwaway clusters on private sockets, so the package's own server
# is stopped.
#
#   bash tests/ci/pg16.sh [package ...]
set -euo pipefail
PG_BIN="${PG_BIN:-/usr/lib/postgresql/16/bin}"
pkgs=("$@")
[ -x "$PG_BIN/initdb" ] || pkgs+=(postgresql-16)
if [ "${#pkgs[@]}" -gt 0 ]; then
  sudo apt-get update -qq
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends "${pkgs[@]}"
fi
sudo systemctl stop postgresql >/dev/null 2>&1 || true
"$PG_BIN/postgres" --version
