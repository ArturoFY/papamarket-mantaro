#!/usr/bin/env bash
set -euo pipefail

# Restauración controlada de respaldo PostgreSQL
# Uso: ./infraestructura/restore-db.sh infraestructura/backups/papamarket_YYYYMMDD_HHMMSS.sql.gz

if [[ $# -ne 1 || ! -f "$1" ]]; then
  echo "Uso: $0 <ruta-al-backup.sql.gz>"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
source .env 2>/dev/null || true

gunzip -c "$1" | docker compose exec -T postgres psql \
  -U "${POSTGRES_USER:-papamarket}" \
  -d "${POSTGRES_DB:-papamarket_mantaro}"

echo "[OK] Base de datos restaurada desde $1"
