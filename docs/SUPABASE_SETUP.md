# Configurar Supabase

Necesitás: cuenta en supabase.com y (más adelante) Vercel. **No pegues claves en el chat ni las subas al repo.**

## 1. Crear el proyecto
1. *New project* → región cercana (São Paulo) → guardá la contraseña de la base en un gestor de contraseñas.
2. Recomendado plan **Pro** para producción: incluye backups diarios y PITR (el plan gratuito no tiene backups restaurables).

## 2. Aplicar las migraciones (en orden)
**Opción A: CLI de Supabase (recomendada)**
```bash
npx supabase login
npx supabase link --project-ref <REF_DEL_PROYECTO>
npx supabase db push
```
**Opción B: SQL Editor.** Pegá y ejecutá, una por una y en orden, los archivos de `supabase/migrations/`
(`20270101000100_…` hasta `20270101001000_…`). Si una falla, no sigas: corregí la causa y avisá.

> La migración 0010 (storage) crea políticas sobre `storage.objects`. Si tu rol no puede, ejecutala desde el SQL Editor.

## 3. Autenticación
- *Authentication → Providers → Email*: dejá habilitado; **desactivá "Allow new users to sign up"** (alta solo por invitación).
- *Authentication → Policies*: contraseña mínima de 12 caracteres.
- *Authentication → MFA*: habilitá TOTP (obligatorio para admin y gerente en la etapa de endurecimiento).
- *URL Configuration*: Site URL = tu dominio (o `http://localhost:3000` en desarrollo).

## 4. Crear el primer administrador (una sola vez)
1. *Authentication → Users → Invite user* con el correo del primer admin; que defina su contraseña.
2. En el **SQL Editor** (corre como `postgres`, fuera de la API):
```sql
update public.perfiles set rol = 'admin', activo = true where email = '<correo-del-admin>';
```
Es el único camino para crear el primer admin: ningún usuario puede ascenderse a sí mismo (RLS + trigger).
Después los demás usuarios se activan y se les asigna rol desde la app/admin.

## 5. Storage
La migración crea dos buckets **privados**: `documentos` y `comprobantes` (10 MB, PDF/JPG/PNG/WebP).
Verificá en *Storage* que ambos figuren como *Private*. Los archivos se sirven con URL firmada de vida corta desde el servidor.
Convención de ruta: `<carpeta>/<uuid-entidad>/<archivo>` con carpeta ∈ `vehiculos|choferes|gastos|combustible|mantenimiento|novedades`.

## 6. Variables de entorno
```bash
cp web/.env.example web/.env.local     # completá con TUS valores
```
| Variable | Dónde se obtiene | Notas |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Settings → API → Project URL | pública |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Settings → API → anon/publishable | pública (RLS protege) |
| `SUPABASE_SERVICE_ROLE_KEY` | Settings → API → service_role | **secreta**, solo servidor |
| `CRON_SECRET` | `openssl rand -hex 32` | **secreta** |

En Vercel: *Settings → Environment Variables*, marcando las secretas como *Sensitive*; nunca con prefijo `NEXT_PUBLIC_`.

## 7. Verificar
Ver [PRUEBAS.md](PRUEBAS.md), sección "Verificar contra tu Supabase real".

## Notas operativas
- Los usuarios de Auth **no se pueden borrar** si tienen perfil (FK `RESTRICT`): se desactivan (`activo = false`). Es intencional.
- Los parámetros (`max_km_por_dia`, etc.) se editan en la tabla `configuracion` (solo admin; cada cambio queda auditado).
- Rotá la `service_role` si alguna vez se expone; está en *Settings → API*.
