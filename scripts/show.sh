#!/bin/sh
# Puts the checked, built version on http://localhost:5183, with a game of its own. Work goes on at :5184 (npm run dev --
# --port 5184), so a half-saved file or a test run never shows on the screen being watched. sh scripts/show.sh
set -e
cd "$(dirname "$0")/.."
npx tsc -b && npx vite build --outDir dist >/dev/null
mkdir -p .wrangler/show && rsync -a --delete dist/ .wrangler/show/
lsof -nP -tiTCP:5183 -sTCP:LISTEN >/dev/null || (nohup npx wrangler dev --config .wrangler/show/hacho_game_3d/wrangler.json --port 5183 --ip 0.0.0.0 --persist-to .wrangler/show-state >.wrangler/show.log 2>&1 &)
for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do sleep 1; curl -sf -o /dev/null localhost:5183/screen3d && echo "on :5183" && exit 0; done
tail -20 .wrangler/show.log; exit 1
