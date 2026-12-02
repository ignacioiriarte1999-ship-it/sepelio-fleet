# Configurar Supabase (paso a paso)

**Qué hace cada parte.** Yo (Claude) no tengo acceso a tu cuenta de Supabase ni debo recibir tus claves: los pasos de abajo los hacés vos, en tu panel.
Yo dejé listo y probado: las 25 migraciones, una **verificación en SQL** que te dice si quedó bien configurado, y el SQL para crear al primer administrador.
Si algo falla, **pegame el mensaje de error** (nunca claves ni contraseñas) y lo resolvemos.

> Regla de oro: las claves viven **solo** en el panel de Supabase, en `web/.env.local` (ignorado por git) y en Vercel. Nunca en un chat, en el repositorio ni en un correo.

## Antes de empezar
- Cuenta en https://supabase.com (con tu correo de trabajo).
- Para producción, **plan Pro** (backups diarios y PITR; el gratuito no tiene backups restaurables). Para probar alcanza el gratuito.
- Node local del proyecto (solo si usás la CLI): `export PATH="$PWD/.tools/node/bin:$PATH"` desde `~/sepelio-fleet`.

## 1. Crear el proyecto
1. *New project* → nombre `sepelio-fleet` → región **South America (São Paulo)** → una contraseña de base **larga y única** (guardala en un gestor de contraseñas; la pide la CLI).
2. Esperá a que el proyecto termine de crearse. Anotá el **Project ref** (aparece en la URL del panel y en *Settings → General*).

## 2. Aplicar las 25 migraciones (en orden, sin saltear ninguna)
### Opción A — CLI (recomendada)
```bash
cd ~/sepelio-fleet
npx supabase login
npx supabase link --project-ref <TU_PROJECT_REF>      # te pide la contraseña de la base
npx supabase db push
```
`db push` aplica solo lo que falta y se detiene en el primer error. Revisá que liste las 25 migraciones.

### Opción B — SQL Editor (a mano)
*SQL Editor → New query*; pegá y ejecutá **una por una y en este orden** el contenido de cada archivo de `supabase/migrations/` (el prefijo numérico marca el orden):
```
 1. 20270101000100_base.sql
 2. 20270101000200_identidad_catalogos.sql
 3. 20270101000300_flota.sql
 4. 20270101000400_operacion_costos.sql
 5. 20270101000500_documentos_novedades.sql
 6. 20270101000600_recordatorios_notificaciones.sql
 7. 20270101000700_auditoria.sql
 8. 20270101000800_reglas_integridad.sql
 9. 20270101000900_rls.sql
10. 20270101001000_storage.sql
11. 20270102000100_vinculo_chofer_usuario.sql
12. 20270103000100_rpc_operativas_rendimiento.sql
13. 20270104000100_distribucion_y_costos.sql
14. 20270105000100_motor_recordatorios.sql
15. 20270106000100_whatsapp.sql
16. 20270107000100_whatsapp_interruptor.sql
17. 20270108000100_textos_y_urgencia.sql
18. 20270109000100_indicadores.sql
19. 20270110000100_endurecimiento.sql
20. 20270111000100_servicios_funebres.sql
21. 20270112000100_chofer_ve_vehiculos_de_sus_asignaciones.sql
22. 20270113000100_avisos_con_dias_reales.sql
23. 20270114000100_archivos_sensibles_ocultos_al_operador.sql
24. 20270115000100_consulta_ve_documentos_de_vehiculos.sql
25. 20270116000100_no_baja_con_asignaciones_pendientes.sql
```
Es el orden **alfabético por nombre de archivo** (el mismo de `ls supabase/migrations`). Si una falla: **detenete**, no sigas con las siguientes.

### Si algo falla (casos conocidos)
| Mensaje | Qué hacer |
|---|---|
| `must be owner of table objects` / error en `20270101001000_storage.sql` | Ejecutar ese archivo desde el **SQL Editor** (corre como `postgres`) en vez de la CLI |
| `must be owner of relation users` (trigger sobre `auth.users`) | Ejecutar `20270101000200_identidad_catalogos.sql` desde el SQL Editor |
| `extension "btree_gist" is not available` | *Database → Extensions* → habilitar `btree_gist` (esquema `extensions`) y repetir |
| `type "..." already exists` / `relation "..." already exists` | Esa migración ya se aplicó parcialmente: **pegame el mensaje**; no la repitas a ciegas |

## 3. Verificar que quedó bien (importante)
1. *SQL Editor* → pegá y ejecutá **`supabase/verificacion/post_migracion.sql`**.
2. Debe devolver filas con `ok = true` en **todas** las de `seguridad` (12) y `configuracion` (4). Las de `arranque` quedan en `false` hasta el paso 5: es normal.
3. Si alguna de `seguridad` da `false`, **no cargues datos**: copiame la fila (control + detalle).
4. Opcional: *Advisors → Security Advisor*. Es esperable que marque como informativas `webhook_eventos` e `intentos_login` («RLS habilitada sin políticas»): es **intencional** (solo las usa el servidor).

## 4. Autenticación
*Authentication* en el panel:
1. **Sign In / Providers → Email:** habilitado; **desactivar «Allow new users to sign up»** (el alta es solo por invitación); contraseña mínima de **12** caracteres; «Confirm email» activado.
2. **Multi-Factor:** habilitar **TOTP**. El sistema exige segundo factor a admin y gerente.
3. **URL Configuration:** *Site URL* = el dominio de producción (o `http://localhost:3000` mientras probás). Sin comodines.
4. **SMTP (importante):** el correo integrado de Supabase tiene un tope muy bajo (unos pocos correos por hora) y alcanza apenas para probar. Para las **invitaciones** configurá **SMTP propio** (por ejemplo el de Resend con tu dominio verificado). Sin esto, invitar usuarios puede fallar.
5. **Rate limits:** dejá los valores por defecto o más estrictos (se suman al límite de intentos propio de la app).
6. **Settings → API → Exposed schemas:** solo `public` (y `graphql_public` si aparece). No agregues otros.

## 5. Crear los administradores
1. *Authentication → Users → Invite user* con el correo del **primer** administrador; que abra la invitación y defina su contraseña.
2. *SQL Editor* → abrí **`supabase/verificacion/primer_admin.sql`**, **reemplazá el correo** de la plantilla y ejecutalo. Debe devolver **una fila** con `rol = admin`.
3. Repetí con el **segundo** administrador (respaldo por si uno pierde el autenticador).
4. Volvé a ejecutar `post_migracion.sql`: las filas de `arranque` deben pasar a `true`.
> Es el único camino para crear el primer admin: ningún usuario puede ascenderse a sí mismo. Los demás usuarios se activan y reciben rol desde la app (*Usuarios*).

## 6. Obtener las claves y configurar la app en tu computadora
En el panel: *Settings → API* (o *API Keys*).
| Qué | Dónde se usa | ¿Es secreta? |
|---|---|---|
| **Project URL** | `NEXT_PUBLIC_SUPABASE_URL` | no |
| Clave **anon / publishable** | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | no (la protege RLS) |
| Clave **service_role / secret** | `SUPABASE_SERVICE_ROLE_KEY` | **SÍ**: salta RLS, solo servidor |
| `CRON_SECRET` | lo inventás: `openssl rand -hex 32` | **SÍ** |

```bash
cd ~/sepelio-fleet/web
cp .env.example .env.local        # completalo vos en tu editor; NO me pegues los valores
export PATH="$HOME/sepelio-fleet/.tools/node/bin:$PATH"
npm run dev
```
Probá en el navegador:
1. `http://localhost:3000/api/health` → `supabase: "ok"` y `configuracion.limitadorLogin: true`.
2. `http://localhost:3000/login` con el correo del primer admin → debe llevarte a **configurar el autenticador** (QR) y, recién después, al tablero.
3. En el tablero cargá un vehículo de prueba y comprobá que aparece.

## 7. Qué dejar configurado antes de la salida
- **Backups/PITR:** *Database → Backups* (plan Pro). Anotá quién puede restaurar.
- **Storage:** los buckets **no** entran en los backups de la base: planificá una copia aparte (ver `SALIDA_A_PRODUCCION.md` §8).
- **SSL:** *Database → Settings* → «Enforce SSL» activado.
- Seguí con `docs/SALIDA_A_PRODUCCION.md` (Vercel, correo, cron, UAT).

## Notas operativas
- Los usuarios de Auth **no se pueden borrar** si tienen perfil (FK `RESTRICT`): se desactivan. Es intencional.
- Los parámetros (`mfa_obligatorio`, `max_km_por_dia`, etc.) se editan en la tabla `configuracion` (solo admin con MFA; cada cambio queda auditado). `whatsapp_habilitado` debe seguir en `false`.
- Rotá la `service_role` si alguna vez se expone (*Settings → API*), y actualizala en Vercel y en tu `.env.local`.
- Perdí el autenticador de un admin: ver `SALIDA_A_PRODUCCION.md` §9.
