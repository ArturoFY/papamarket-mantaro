#!/usr/bin/env bash
set -euo pipefail

# Respaldo lógico diario de PostgreSQL con retención de 14 días (CES03N2 / CES02N2)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"
source .env 2>/dev/null || true

BACKUP_DIR="$ROOT_DIR/infraestructura/backups"
mkdir -p "$BACKUP_DIR"

TIMESTAMP="$(TZ=America/Lima date +%Y%m%d_%H%M%S)"
OUT_FILE="$BACKUP_DIR/papamarket_${TIMESTAMP}.sql.gz"

docker compose exec -T postgres pg_dump \
  -U "${POSTGRES_USER:-papamarket}" \
  -d "${POSTGRES_DB:-papamarket_mantaro}" \
  --clean --if-exists | gzip > "$OUT_FILE"

find "$BACKUP_DIR" -name "papamarket_*.sql.gz" -mtime +14 -delete
echo "[OK] Respaldo generado: $OUT_FILE"
