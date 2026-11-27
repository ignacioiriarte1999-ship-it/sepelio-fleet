# Salida a producción (Etapa 8)

Esta guía es una lista de verificación para pasar de «funciona en pruebas» a «lo usa la empresa». **No la ejecuté:** requiere tus cuentas
(Supabase, Vercel, dominio, correo). Cada paso tiene su comprobación. No avances si una comprobación falla.

> Regla de oro: **ninguna clave se pega en un chat, en el repositorio ni en un correo.** Van solo en los paneles de Supabase y Vercel.

## 0. Antes de empezar (decisiones y cuentas)
| Necesito | Detalle | Quién |
|---|---|---|
| Proyecto Supabase **plan Pro** | Backups diarios y PITR (el plan gratuito no los trae). Región São Paulo | Responsable de la empresa |
| Proyecto Vercel + dominio | HTTPS automático. Ej.: `fleet.tu-dominio.com.ar` | Responsable técnico |
| Proveedor de correo (Resend u otro) | Dominio propio con SPF, DKIM y DMARC | Responsable técnico |
| 2 administradores | Para que siempre haya respaldo si uno pierde el autenticador | Dirección |
| Política de datos personales | Retención, base inscripta ante la AAIP si corresponde (Ley 25.326) | Dirección / asesoría legal |

## 1. Base de datos (Supabase)
1. Aplicar las 19 migraciones **en orden** (`supabase/migrations/`, ver `docs/SUPABASE_SETUP.md`). Si una falla: parar y corregir, no saltearla.
2. **Authentication → Providers → Email:** desactivar «Allow new users to sign up»; contraseña mínima de 12 caracteres.
3. **Authentication → Multi-Factor:** habilitar TOTP (obligatorio: el sistema exige segundo factor a admin y gerente).
4. **Authentication → Rate limits:** dejar los límites por defecto o más estrictos (se suman al límite propio de intentos de la app).
5. **Authentication → URL Configuration:** Site URL = el dominio de producción; sin comodines.
6. Crear el primer admin (invitación + SQL, ver `SUPABASE_SETUP.md` §4) y el segundo admin.
7. Verificar (SQL Editor):
```sql
select count(*) from pg_tables t join pg_class c on c.relname=t.tablename
 where t.schemaname='public' and not (c.relrowsecurity and c.relforcerowsecurity);      -- debe dar 0
select valor from configuracion where clave in ('mfa_obligatorio','whatsapp_habilitado'); -- true / false
select id, public from storage.buckets where id in ('documentos','comprobantes');          -- public = false
```

## 2. Variables de entorno (Vercel → Settings → Environment Variables)
| Variable | Valor | Marcar «Sensitive» |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL del proyecto | no (es pública) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clave anon/publishable | no (la protege RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | clave service_role | **sí** |
| `CRON_SECRET` | `openssl rand -hex 32` | **sí** |
| `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL` | correo | key: **sí** |
| WhatsApp (5 variables) | **dejar vacías** (canal apagado) | — |

Comprobación: abrir `https://TU-DOMINIO/api/health` → `supabase: "ok"`; `configuracion.limitadorLogin: true` y `email: true`.

## 3. Despliegue y seguridad del sitio
1. Desplegar desde la rama principal. `vercel.json` programa el cron diario (08:00 Argentina).
2. Comprobar encabezados (`curl -sI https://TU-DOMINIO/login`): `content-security-policy` con `nonce-…`, `strict-transport-security`, `x-frame-options: DENY`.
3. Comprobar que `https://TU-DOMINIO/api/cron/recordatorios` **sin** el Bearer responde 401.
4. Primera ejecución manual del cron (el secreto va en tu terminal, no en un chat):
   `curl -H "Authorization: Bearer $CRON_SECRET" https://TU-DOMINIO/api/cron/recordatorios`
5. Entrar como admin: debe pedir configurar el autenticador (QR). Comprobar que **sin** el segundo paso no se ve ningún dato.
6. Probar 6 intentos de login con contraseña errónea: el 5.º debe bloquear 15 minutos.

## 4. Carga inicial de datos
1. Preparar los CSV con las plantillas de `docs/plantillas/` y seguir `docs/IMPORTACION.md` (simulacro primero, luego `--aplicar`).
2. Subir los documentos (seguro, RTO, licencias) desde la app; verificar vencimientos.
3. Cargar los planes de mantenimiento y revisar las reglas de recordatorio.
4. Dar de alta los usuarios (invitación), activarlos y asignar roles; vincular cada chofer con su usuario.

## 5. Prueba de aceptación y capacitación
- Ejecutar `docs/UAT.md` con usuarios reales de cada rol; firmar la lista de resultados.
- Entregar `docs/GUIA_USUARIOS.md` y hacer una práctica corta con los choferes (instalar la app en el celular, cargar combustible, **probar con el modo avión**).

## 6. Puesta en marcha escalonada (recomendado)
1. **Semana 1:** operadores y administración cargan en paralelo con el sistema actual (planillas). Comparar totales.
2. **Semana 2:** se suman los choferes con carga de combustible; revisar «cargas a revisar» a diario.
3. **Semana 3:** se apaga la planilla. Cerrar el primer mes contable desde *Períodos* y comparar contra el informe de costos.

## 7. Operación diaria y mensual
| Cuándo | Qué | Dónde |
|---|---|---|
| Diario | Revisar **Tablero**: vencidos, cargas/lecturas a revisar, gastos por aprobar | `/` |
| Semanal | Revisar avisos fallidos: `select * from notificacion_envios where estado='fallido'` | SQL Editor |
| Mensual | Cerrar el período contable; exportar el informe de flota (CSV) y archivarlo | *Períodos*, *Informes* |
| Mensual | Archivos huérfanos: `select * from huerfanos_storage()` (como admin con MFA) | SQL Editor |
| Mensual | Verificar la cadena de auditoría: `select * from verificar_cadena_auditoria_admin()` → `integra = true` | SQL Editor |
| Trimestral | **Prueba de restauración** de un backup en un proyecto aparte | Supabase → Backups |
| Trimestral | Rotar la `service_role` y el `CRON_SECRET`; revisar usuarios activos; `npm audit` | Supabase / Vercel |

## 8. Copias de seguridad y restauración
- **Datos:** Supabase Pro hace backups diarios y permite PITR (restaurar a un instante). Documentá quién puede ejecutarlo.
- **Archivos (Storage):** los buckets **no** están incluidos en los backups de la base. Hacé una copia periódica de `documentos` y `comprobantes` (p. ej. descarga programada desde la CLI de Supabase a un almacenamiento propio).
- **Prueba de restauración:** restaurar en un proyecto temporal, correr `./scripts/test-db.sh`-equivalentes de verificación (consultas de §1.7) y entrar con un usuario de prueba. Una copia que nunca se restauró no es una copia.

## 9. Plan de vuelta atrás (rollback)
| Problema | Acción |
|---|---|
| Despliegue defectuoso de la app | Vercel → Deployments → **Promote to Production** sobre la versión anterior (instantáneo; la base no cambia) |
| Migración defectuosa | Las migraciones **no se editan ni se revierten a mano**: se corrige con una migración nueva. Si dañó datos, PITR al instante previo (anotar la hora exacta) |
| Datos mal importados | La importación es «todo o nada» y queda auditada con su `request_id` (`importacion-AAAAMMDD-HHMMSS`): se anulan los registros (con motivo) o se restaura PITR |
| Fuga o sospecha de clave | Rotar de inmediato `service_role`, `CRON_SECRET`, token de correo; revisar `auditoria`; cerrar sesiones |
| Perdí el autenticador de un admin | Otro admin lo atiende; si no hay otro, desde el panel de Supabase → Authentication → Users → *Manage factors* → eliminar el factor; ese usuario vuelve a configurarlo |
| Emergencia con el MFA | Último recurso, solo por el responsable técnico, auditado: `update configuracion set valor='false' where clave='mfa_obligatorio';` y **volver a `true` apenas se resuelva** |
| El correo falla | La app sigue avisando dentro de la aplicación; los envíos quedan en cola con reintentos. Revisar la API key/dominio |

## 10. Respuesta ante incidentes (resumen)
1. Contener (rotar claves, desactivar usuarios: `update perfiles set activo=false`).
2. Preservar evidencia: la tabla `auditoria` es de solo agregado y verificable (`verificar_cadena_auditoria_admin()`).
3. Evaluar si hubo datos personales involucrados y notificar según corresponda (Ley 25.326 / AAIP).
4. Corregir la causa con una migración o un cambio de código; registrar qué pasó y qué se cambió.

## Lo que NO cubre este sistema (para decidir conscientemente)
- Dispositivos perdidos: la cola sin conexión guarda cargas pendientes en el celular (sin datos personales); quien pierda un celular debe avisar para cerrar sesiones.
- Apagado de energía/Internet del taller: la app web necesita conexión para operar, salvo la carga de combustible ya abierta.
- Verificación de identidad más allá de usuario, contraseña y MFA.
