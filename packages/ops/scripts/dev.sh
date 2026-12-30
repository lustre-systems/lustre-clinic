#!/usr/bin/env bash
# The API and Vite together. The trap stops both on Ctrl-C.
set -euo pipefail
cd "$(dirname "$0")/.."
trap 'kill 0' EXIT
bun --watch server/index.ts &
bun x vite
