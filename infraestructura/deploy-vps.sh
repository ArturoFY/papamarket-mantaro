#!/usr/bin/env bash
set -euo pipefail

# Script de despliegue idempotente para PapaMarket Mantaro en VPS Ubuntu (CES03N2)
# Uso: ./infraestructura/deploy-vps.sh [--tls]

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ ! -f .env ]]; then
  echo "[ERROR] No existe archivo .env. Copie .env.example a .env y configure contraseñas y JWT_SECRET_KEY."
  exit 1
fi

mkdir -p infraestructura/backups

echo "[1/4] Validando configuración de Docker Compose..."
docker compose config >/dev/null

echo "[2/4] Construyendo imágenes de producción (backend + frontend)..."
docker compose build --pull

if [[ "${1:-}" == "--tls" ]]; then
  echo "[3/4] Levantando pila completa con Caddy HTTPS (puertos 80/443)..."
  docker compose --profile tls up -d --remove-orphans
else
  echo "[3/4] Levantando pila estándar PapaMarket (PostgreSQL + Backend + Frontend)..."
  docker compose up -d --remove-orphans
fi

echo "[4/4] Verificando salud de los contenedores..."
sleep 6
docker compose ps
docker compose exec -T backend curl -fsS http://127.0.0.1:8000/api/v1/health && echo ""
echo "[OK] Despliegue de PapaMarket Mantaro finalizado."
