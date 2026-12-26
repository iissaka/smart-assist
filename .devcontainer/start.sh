#!/usr/bin/env bash
# Lance Smart Assist dans un Codespace GitHub et rend l'adresse visible sans compte GitHub.
set -u
cd "$(dirname "$0")/.."

if [ -n "${CODESPACE_NAME:-}" ]; then
  export APP_URL="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-app.github.dev}"
  # Le relais de GitHub transmet l'adresse réelle du visiteur : elle sert aux limites d'envoi.
  export TRUST_PROXY=true
fi

[ -d .next ] || npm run build
pkill -f "next start" 2>/dev/null || true
# Détaché du script : GitHub arrête les programmes encore attachés quand le démarrage se termine.
setsid nohup npm start > /tmp/smart-assist.log 2>&1 < /dev/null &

for _ in $(seq 1 60); do curl -s -o /dev/null http://localhost:3000/ && break; sleep 1; done
curl -s -o /dev/null http://localhost:3000/c/airtel || true

if [ -n "${CODESPACE_NAME:-}" ]; then
  gh codespace ports visibility 3000:public -c "$CODESPACE_NAME" >/dev/null 2>&1 \
    || echo "Pour partager l'adresse : onglet PORTS, clic droit sur 3000, Port Visibility, Public."
fi

echo
echo "Smart Assist est lancé : ${APP_URL:-http://localhost:3000}"
[ -f .data/reel-acces.txt ] && { echo "Accès de l'administration :"; cat .data/reel-acces.txt; }
