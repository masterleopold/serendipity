#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"
url="http://127.0.0.1:${SERENDIPITY_PORT:-4387}/"
if curl -fsS "${url}examples" 2>/dev/null | rg -q '"samples":'; then
  open "$url"
  exit 0
fi
command -v bun >/dev/null || { echo "Install Bun first."; exit 1; }
(sleep 1; open "$url") &
exec bun app.mjs
