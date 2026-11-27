# Seguridad y RLS

## Principios
1. **Mínimo privilegio:** `anon` no tiene acceso a nada; `authenticated` solo lo que una política permita.
2. **RLS habilitada y forzada** en las 28 tablas. Sin política, sin acceso. Nunca se desactiva para "resolver" un error.
3. **Nadie borra:** ni `authenticated` ni `service_role` tienen `DELETE`/`TRUNCATE`; además hay triggers que lo bloquean incluso al propietario.
4. **Usuario inactivo = sin rol = sin acceso** (`mi_rol()` exige `perfiles.activo`).
5. Las funciones internas no son invocables por RPC (privilegio `EXECUTE` revocado); solo los helpers de RLS están expuestos.
6. La clave `service_role` vive solo en el servidor (`createServiceClient`), jamás en `NEXT_PUBLIC_*`.

## Matriz por rol (S=ver, I=crear, U=modificar/anular; "propio" = solo lo suyo)
| Tabla / dato | admin | gerente | operador | chofer | consulta |
|---|---|---|---|---|---|
| perfiles | SU | S | propio | propio | propio |
| configuración, categorías, períodos | SIU | S (períodos) | S | — | — |
| proveedores | SIU | S | SIU | — | S |
| vehículos, lecturas | SIU | S | SIU (lectura solo `manual`) | S del vehículo asignado | S |
| choferes (operativo) | SIU | S | SIU | propio | S |
| choferes — datos personales | SIU | S | — | propio | — |
| asignaciones | SIU | S | SIU | propias | S |
| cargas de combustible | SIU | S | SIU | I/S propias en su vehículo *en curso* | — |
| mantenimiento (planes/órdenes) | SIU | S | SIU | — | S (solo planes) |
| gastos | SIU | SIU | S I | — | — |
| distribución de costos | SIU | SIU | — | — | — |
| documentos de vehículos | SIU | S | SIU | — | S |
| documentos de personas (sensibles) | SIU | S | — | propios | — |
| novedades | SIU | S | SIU | I propia en su vehículo (siempre `abierta`) | S |
| recordatorios, reglas | reglas SIU | S | S | — | — |
| notificaciones / preferencias | propias | propias | propias | propias | propias |
| envíos de notificación | S | — | — | — | — |
| auditoría | S | — | — | — | — |

Los límites de columnas que RLS no puede expresar los cubren triggers (p. ej. aprobar gastos, cambiar `rol`,
marcar solo `leida_at` en notificaciones).

## Storage
- Buckets privados, 10 MB, solo PDF/JPG/PNG/WebP. Sin políticas `UPDATE`/`DELETE`: los objetos no se pisan ni se borran por API.
- Lectura: admin/gerente todo; operador todo salvo la carpeta `choferes/` (datos personales); cada usuario lo que subió.
- Escritura: admin, gerente, operador y chofer, solo en carpetas conocidas.

## Auditoría
Tabla `auditoria` append-only (UPDATE/DELETE/TRUNCATE bloqueados) con `usuario_id`, `rol`, `accion` (INSERT/UPDATE/ANULAR),
estado antes/después, campos modificados, `request_id` (la app lo fija con `set_config('app.request_id', …, true)`)
e IP. Cada fila encadena el hash de la anterior; `verificar_cadena_auditoria_admin()` detecta manipulaciones.
Nota: los datos personales de choferes aparecen en el JSON auditado; solo el admin lee la auditoría.

## Endurecimiento aplicado (Etapa 8)
| Riesgo | Medida | Dónde se impone / prueba |
|---|---|---|
| Robo de contraseña de una cuenta con poder | **MFA (TOTP) obligatorio para admin y gerente, aplicado en la base de datos**: sin `aal2` en el JWT, `mi_rol()` devuelve «sin rol» y RLS niega todo. La pantalla solo los guía a configurarlo | migración 0019; `test_14` |
| Fuerza bruta de contraseñas | Bloqueo de 15 min tras 5 fallos por correo (y 20 por IP); claves anonimizadas (sha256), mensaje idéntico exista o no la cuenta | `login_fallo/estado/ok`; `limite.test.ts`; `test_14` |
| XSS | **CSP con nonce por pedido** (`script-src 'self' 'nonce-…' 'strict-dynamic'`, sin `unsafe-inline` ni `unsafe-eval` en producción), `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'self'` | `src/proxy.ts`, `lib/csp.ts`; verificado en servidor real y en el navegador (sin violaciones) |
| Robo/fijación de sesión | Cookies `Secure` y `SameSite=Lax` en producción (`lib/cookies.ts`); HSTS | `seguridad.test.ts` |
| CSRF en rutas JSON | Exigen `Content-Type: application/json` y `Origin` igual al `Host` | `lib/origen.ts`; `route.test.ts` |
| Carga duplicada por reintentos / modo sin conexión | Clave de idempotencia por carga (`id_cliente`, índice único) | `registrar_carga`; `test_14`, `cola.test.ts` |
| Archivos huérfanos en Storage | `huerfanos_storage()` (solo admin con MFA) para revisarlos | `test_14` |
| Dependencias vulnerables | `npm audit`: 0 vulnerabilidades (7 dependencias directas) | repetir cada trimestre |
| Inyección de fórmulas en Excel | Textos que empiezan con `= + - @` se neutralizan en el CSV | `kpi.test.ts` |
| Entrada de datos | Validación Zod en cada acción y ruta + restricciones en la base (defensa en profundidad) | pruebas SQL y Vitest |

### Decisiones y límites a conocer
- Las cookies de sesión **no son HttpOnly**: el cliente de Supabase en el navegador las necesita (flujo de MFA). La defensa es la CSP con nonce. Es el compromiso estándar de `@supabase/ssr`.
- La CSP admite `style-src 'unsafe-inline'` (React/Next usan estilos en línea); el riesgo crítico, la ejecución de scripts, queda cerrado.
- El limitador de login **falla abierto** si la base no responde (prioriza disponibilidad) y se desactiva si falta la `service_role` (solo desarrollo). `/api/health` informa `limitadorLogin` para comprobarlo en producción.
- El segundo factor lo gestiona Supabase Auth; la recuperación de un autenticador perdido es manual (ver `SALIDA_A_PRODUCCION.md` §9).
- Pendientes de decisión legal (no técnicos): política de retención, consentimiento e inscripción de la base ante la AAIP (Ley 25.326); cifrado a nivel columna de DNI/CUIL si el análisis legal lo exige.
- Recomendado antes de ampliar el uso: prueba de intrusión externa y revisión de las políticas por alguien ajeno al desarrollo.
