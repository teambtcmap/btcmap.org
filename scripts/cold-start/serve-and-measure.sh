#!/usr/bin/env bash
# Serves a built checkout with `vite preview` and measures it.
#   scripts/cold-start/serve-and-measure.sh <checkout dir> <port> <out.json>
set -euo pipefail
dir=$1 port=$2 out=$3
scripts=$(cd "$(dirname "$0")" && pwd)

(cd "$dir" && pnpm preview --port "$port" > "$out.preview.log" 2>&1 &)
timeout 60 bash -c "until curl -sf http://127.0.0.1:$port/ > /dev/null; do sleep 1; done"
node "$scripts/measure.mjs" --base-url "http://127.0.0.1:$port" --out "$out"
