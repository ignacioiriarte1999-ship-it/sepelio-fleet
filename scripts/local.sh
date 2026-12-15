#!/usr/bin/env bash
# Entorno LOCAL de desarrollo: Postgres con las migraciones reales + API (PostgREST) + inicio de sesión local.
# Uso: ./scripts/local.sh iniciar | detener | reiniciar-datos | estado
# Todo vive en .tools/ (ignorado por git). No toca Supabase ni ningún servicio externo.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
T="$RAIZ/.tools"; PG="$T/pg/bin"; DATA="$T/pgdata_local"; RUN="$T/run"; LOG="$T/local-logs"
PUERTO_PG=54330; PUERTO_REST=54322; PUERTO_API=54321
export PATH="$T/node/bin:$PATH"
export DYLD_FALLBACK_LIBRARY_PATH="$T/pg/lib"
SECRETO_FILE="$T/local-jwt-secret"
mkdir -p "$RUN" "$LOG"

sql() { "$T/venv/bin/python" - "$@" <<'PY'
import sys, psycopg2, pathlib
uri = f"postgresql://postgres@/{sys.argv[1]}?host={sys.argv[2]}&port={sys.argv[3]}"
c = psycopg2.connect(uri); c.autocommit = True
for f in sys.argv[4:]:
    try: c.cursor().execute(pathlib.Path(f).read_text())
    except Exception as e: sys.exit(f"Falla en {pathlib.Path(f).name}: {e}")
PY
}

pg_arriba() { "$PG/pg_ctl" -D "$DATA" status >/dev/null 2>&1; }

crear_base() {
  rm -rf "$DATA"
  "$PG/initdb" -D "$DATA" -U postgres --auth=trust -E UTF8 >/dev/null
  "$PG/pg_ctl" -D "$DATA" -w -l "$LOG/postgres.log" start -o "-p $PUERTO_PG -k $RUN -c listen_addresses=''" >/dev/null
  "$PG/psql" -h "$RUN" -p $PUERTO_PG -U postgres -c "create database sepelio_local" >/dev/null 2>&1 \
    || "$T/venv/bin/python" -c "import psycopg2;c=psycopg2.connect('postgresql://postgres@/postgres?host=$RUN&port=$PUERTO_PG');c.autocommit=True;c.cursor().execute('create database sepelio_local')"
  echo "Aplicando migraciones…"
  sql sepelio_local "$RUN" $PUERTO_PG "$RAIZ/supabase/local/00_base_local.sql" "$RAIZ"/supabase/migrations/*.sql \
      "$RAIZ/supabase/local/90_auth_local.sql" "$RAIZ/supabase/local/95_semilla.sql" \
      "$RAIZ/supabase/local/96_movimiento.sql"
}

case "${1:-}" in
  iniciar)
    [ -f "$SECRETO_FILE" ] || { openssl rand -hex 32 > "$SECRETO_FILE"; chmod 600 "$SECRETO_FILE"; }
    SECRETO="$(cat "$SECRETO_FILE")"
    if [ ! -d "$DATA" ]; then crear_base; elif ! pg_arriba; then
      "$PG/pg_ctl" -D "$DATA" -w -l "$LOG/postgres.log" start -o "-p $PUERTO_PG -k $RUN -c listen_addresses=''" >/dev/null; fi
    if ! lsof -ti tcp:$PUERTO_REST >/dev/null 2>&1; then
      PGRST_DB_URI="postgres://authenticator:local-dev-authenticator@/sepelio_local?host=$RUN&port=$PUERTO_PG" \
      PGRST_DB_SCHEMAS=public PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SECRETO" \
      PGRST_SERVER_HOST=127.0.0.1 PGRST_SERVER_PORT=$PUERTO_REST PGRST_DB_MAX_ROWS=1000 \
        "$T/postgrest/postgrest" >"$LOG/postgrest.log" 2>&1 & disown
    fi
    if ! lsof -ti tcp:$PUERTO_API >/dev/null 2>&1; then
      JWT_SECRET="$SECRETO" node "$RAIZ/scripts/local/gateway.mjs" >"$LOG/gateway.log" 2>&1 & disown
    fi
    sleep 2
    CLAVES="$(JWT_SECRET="$SECRETO" node "$RAIZ/scripts/local/gateway.mjs" claves)"
    ANON="$(echo "$CLAVES" | python3 -c 'import json,sys;print(json.load(sys.stdin)["anon"])')"
    SERV="$(echo "$CLAVES" | python3 -c 'import json,sys;print(json.load(sys.stdin)["service"])')"
    ENV="$RAIZ/web/.env.local"
    if [ ! -f "$ENV" ] || grep -q "^# ENTORNO LOCAL" "$ENV"; then
      cat > "$ENV" <<EOF
# ENTORNO LOCAL (generado por scripts/local.sh; se regenera solo). No apunta a Supabase.
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:$PUERTO_API
NEXT_PUBLIC_SUPABASE_ANON_KEY=$ANON
SUPABASE_SERVICE_ROLE_KEY=$SERV
CRON_SECRET=$(openssl rand -hex 32)
APP_URL=http://localhost:3100
EOF
      echo "Escribí web/.env.local (entorno local)."
    else
      echo "AVISO: web/.env.local ya existe y no es del entorno local; no lo toqué."
    fi
    echo "Listo: API local en http://127.0.0.1:$PUERTO_API. Ahora: cd web && npm run dev -- -p 3100"
    ;;
  detener)
    pkill -f "scripts/local/gateway.mjs" 2>/dev/null || true
    pkill -f ".tools/postgrest/postgrest" 2>/dev/null || true
    pg_arriba && "$PG/pg_ctl" -D "$DATA" -m fast stop >/dev/null
    echo "Detenido." ;;
  reiniciar-datos)
    "$0" detener; rm -rf "$DATA"; "$0" iniciar ;;
  estado)
    pg_arriba && echo "Postgres: arriba" || echo "Postgres: detenido"
    lsof -ti tcp:$PUERTO_REST >/dev/null 2>&1 && echo "API de datos: arriba" || echo "API de datos: detenida"
    lsof -ti tcp:$PUERTO_API >/dev/null 2>&1 && echo "Inicio de sesión: arriba" || echo "Inicio de sesión: detenido" ;;
  *) echo "Uso: $0 iniciar | detener | reiniciar-datos | estado"; exit 2 ;;
esac
