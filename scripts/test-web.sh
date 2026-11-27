#!/usr/bin/env bash
# Verificación del frontend: tipos estrictos, lint, pruebas y build de producción.
set -euo pipefail
export PATH="$(cd "$(dirname "$0")/.." && pwd)/.tools/node/bin:$PATH"
cd "$(dirname "$0")/../web"
npm run typecheck
npm run lint
npm test
npm run build
