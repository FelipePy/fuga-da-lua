#!/usr/bin/env bash
# Inicia o jogo (Linux / Mac). Uso: ./iniciar.sh   (ou ./iniciar.sh --no-tunnel para só rede local)
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Precisa instalar o Node.js primeiro: https://nodejs.org (versão LTS)"
  exit 1
fi
[ -d node_modules ] || { echo "Instalando o jogo (só na primeira vez)..."; npm install; }
exec node server/index.js "$@"
