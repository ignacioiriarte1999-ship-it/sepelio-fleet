#!/usr/bin/env bash
# Corre las pruebas SQL (migraciones reales sobre un Postgres temporal con stub de Supabase).
set -euo pipefail
cd "$(dirname "$0")/../supabase/tests"
exec ../../.tools/venv/bin/python -m pytest "$@"
