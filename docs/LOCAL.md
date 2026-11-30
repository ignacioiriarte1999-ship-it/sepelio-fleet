# Entorno local (antes de conectar Supabase)

Corre la app completa en tu computadora, con la **misma base de datos y las mismas reglas** que irán a Supabase (las 20 migraciones reales, RLS, triggers, auditoría). No usa Supabase ni ningún servicio externo.

## Qué es cada pieza
| Pieza | Qué hace | Dónde vive |
|---|---|---|
| Postgres 16 | La base, con las migraciones reales | `.tools/pgdata_local` |
| PostgREST | La misma API de datos que usa Supabase | `.tools/postgrest` |
| `scripts/local/gateway.mjs` | Inicio de sesión local y puerta única `http://127.0.0.1:54321` | solo para desarrollo |

Todo está en `.tools/` (ignorado por git). Nada de esto se sube ni se usa en producción.

## Uso
```bash
cd ~/sepelio-fleet
./scripts/local.sh iniciar          # primera vez: crea la base, aplica migraciones y carga usuarios y datos de prueba
cd web && export PATH="$HOME/sepelio-fleet/.tools/node/bin:$PATH" && npm run dev -- -p 3100
```
Otros comandos: `./scripts/local.sh estado`, `detener`, `reiniciar-datos` (borra la base local y la crea de nuevo).
`iniciar` escribe `web/.env.local` apuntando al entorno local. Si ya tenías uno propio, no lo toca.

## Usuarios de prueba (solo locales)
Correos: `admin@`, `gerente@`, `operador@`, `consulta@` y `chofer@` + `sepelio.local`. Todos con la contraseña `Sepelio-Local-2026` (definida en `supabase/local/95_semilla.sql`).
La semilla también carga 5 vehículos y 3 choferes de ejemplo, y desactiva el segundo factor (en producción debe quedar activo).

## Limitaciones del entorno local
- **Segundo factor (TOTP):** desactivado en local.
- **Archivos adjuntos (Storage):** funcionan con un almacenamiento simple en `.tools/local-storage` (subir, ver y descargar con enlace firmado). No aplica las políticas de acceso de Storage ni registra los objetos en la base: esas reglas se prueban recién en Supabase.
- **Invitar usuarios por correo:** no hay correo; los usuarios nuevos se crean en la semilla.
- **Correos y WhatsApp:** sin configurar, los envíos quedan en cola.

## Pasar a Supabase más adelante
No hay que cambiar código: se aplican las migraciones (`docs/SUPABASE_SETUP.md`) y se reemplaza `web/.env.local` por las claves del proyecto. Los datos de prueba locales no se migran.
