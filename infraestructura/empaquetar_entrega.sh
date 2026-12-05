#!/usr/bin/env bash
set -euo pipefail

# Genera el paquete entregable AGROCONECTA_MANTARO.zip con la estructura exacta de Posible_Estructura.jpeg
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
STAGE="/tmp/AGROCONECTA_MANTARO_STAGE"
OUT_ZIP="$ROOT_DIR/AGROCONECTA_MANTARO.zip"

rm -rf "$STAGE" "$OUT_ZIP"
mkdir -p "$STAGE/02_Codigo_Fuente" "$STAGE/03_Base_de_Datos" "$STAGE/08_Evidencias_Multimedia"

cp "$ROOT_DIR/documentacion/pdf/01_Informe_Tecnico.pdf" "$STAGE/01_Informe_Tecnico.pdf"
rsync -a --exclude='.venv' --exclude='__pycache__' --exclude='.pytest_cache' --exclude='*.db' "$ROOT_DIR/backend" "$STAGE/02_Codigo_Fuente/"
rsync -a --exclude='node_modules' --exclude='dist' "$ROOT_DIR/frontend" "$STAGE/02_Codigo_Fuente/"
cp "$ROOT_DIR/docker-compose.yml" "$ROOT_DIR/.env.example" "$STAGE/02_Codigo_Fuente/"
cp -r "$ROOT_DIR/infraestructura" "$STAGE/02_Codigo_Fuente/"

cp -r "$ROOT_DIR/database/"* "$STAGE/03_Base_de_Datos/"
cp "$ROOT_DIR/documentacion/pdf/04_Pruebas_y_Evidencias.pdf" "$STAGE/04_Pruebas_y_Evidencias.pdf"
cp "$ROOT_DIR/presentacion/05_Presentacion.pptx" "$STAGE/05_Presentacion.pptx"
cp "$ROOT_DIR/documentacion/pdf/06_Aportes_Individuales.pdf" "$STAGE/06_Aportes_Individuales.pdf"
cp "$ROOT_DIR/documentacion/pdf/07_Declaracion_de_Herramientas.pdf" "$STAGE/07_Declaracion_de_Herramientas.pdf"
cp -r "$ROOT_DIR/evidencias/"* "$STAGE/08_Evidencias_Multimedia/"
cp "$ROOT_DIR/README.md" "$STAGE/README.md"
cp "$ROOT_DIR/Enlace_Repositorio_GitHub.txt" "$STAGE/Enlace_Repositorio_GitHub.txt"

if command -v zip >/dev/null 2>&1; then
  (cd "$STAGE" && zip -qr "$OUT_ZIP" .)
else
  python3 - "$STAGE" "$OUT_ZIP" <<'PYEOF'
import os, sys, zipfile
stage, out_zip = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(out_zip, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, _, files in os.walk(stage):
        for f in sorted(files):
            full = os.path.join(root, f)
            zf.write(full, os.path.relpath(full, stage))
PYEOF
fi
rm -rf "$STAGE"
echo "[OK] Paquete oficial generado en: $OUT_ZIP"
ls -lh "$OUT_ZIP"
