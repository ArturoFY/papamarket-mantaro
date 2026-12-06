#!/usr/bin/env bash
set -euo pipefail

# Endurecimiento básico de firewall perimetral UFW en VPS Ubuntu (CES03N2 / CG04N2)
# Ejecutar con privilegios sudo en el servidor VPS.

sudo ufw default deny incoming
sudo ufw default allow outgoing

# Permitir SSH (limitar fuerza bruta), HTTP y HTTPS
sudo ufw limit 22/tcp comment 'SSH con proteccion rate-limit'
sudo ufw allow 80/tcp comment 'HTTP / ACME Let's Encrypt'
sudo ufw allow 443/tcp comment 'HTTPS TLS'
# Descomentar solo si despliega sin dominio/Caddy en puerto 8090:
# sudo ufw allow 8090/tcp comment 'AgroMantaro HTTP temporal'

sudo ufw --force enable
sudo ufw status verbose
