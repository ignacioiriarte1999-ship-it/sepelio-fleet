#!/usr/bin/env bash
# Regenera web/src/types/database.generado.ts desde las migraciones, sin tocar la base de producción:
# levanta un Postgres temporal, le aplica el stub de Supabase + todas las migraciones, y corre la CLI.
# Correlo después de cada migración nueva: así TypeScript avisa cuando el código y la base se separan.
set -euo pipefail
RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
PG="$RAIZ/.tools/pg/bin"
PGDATA="$RAIZ/.tools/pgdata_tipos"
SOCKET="$RAIZ/.tools/run"
PUERTO=54331
SALIDA="$RAIZ/web/src/types/database.generado.ts"
export PATH="$RAIZ/.tools/node/bin:$PATH"

limpiar() {
  "$PG/pg_ctl" -D "$PGDATA" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$PGDATA"
}
trap limpiar EXIT

[ -x "$PG/initdb" ] || { echo "Falta Postgres local en .tools/pg. Ver docs/PRUEBAS.md" >&2; exit 2; }
rm -rf "$PGDATA"; mkdir -p "$SOCKET"
"$PG/initdb" -D "$PGDATA" -U postgres --auth=trust -E UTF8 >/dev/null
"$PG/pg_ctl" -D "$PGDATA" -w -l "$RAIZ/.tools/pg_tipos.log" start \
  -o "-p $PUERTO -k $SOCKET -c listen_addresses=localhost" >/dev/null

"$RAIZ/.tools/venv/bin/python" - "$RAIZ" "$PUERTO" "$SOCKET" <<'PY'
import pathlib, sys, psycopg2
raiz, puerto, socket = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
base = f"postgresql://postgres@/postgres?host={socket}&port={puerto}"
admin = psycopg2.connect(base); admin.autocommit = True
admin.cursor().execute("create database sf_tipos"); admin.close()
with psycopg2.connect(base.replace("/postgres?", "/sf_tipos?")) as c:
    c.autocommit = True
    cur = c.cursor()
    cur.execute((raiz / "supabase/tests/_supabase_stub.sql").read_text())
    for m in sorted((raiz / "supabase/migrations").glob("*.sql")):
        try:
            cur.execute(m.read_text())
        except Exception as e:
            raise SystemExit(f"Falla en {m.name}: {e}")
print("migraciones aplicadas")
PY

# La CLI lee supabase/config.toml del directorio actual y rechaza major_version 16:
# se la corre desde una carpeta vacía, que no es asunto suyo.
VACIA=$(mktemp -d)
(cd "$VACIA" && npx --yes supabase@latest gen types typescript \
  --db-url "postgresql://postgres@localhost:$PUERTO/sf_tipos" --schema public) > "$SALIDA"
rmdir "$VACIA"
echo "generado: $SALIDA ($(wc -l < "$SALIDA" | tr -d ' ') líneas)"
