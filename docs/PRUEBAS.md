# Pruebas y verificación

## Pruebas de base de datos (308)
Aplican las migraciones **reales** sobre un Postgres temporal con un *stub* mínimo de Supabase
(`supabase/tests/_supabase_stub.sql`: roles `anon/authenticated/service_role`, `auth.users`, `auth.uid()`, `storage`).
Cada prueba corre en una transacción que se revierte.

```bash
./scripts/test-db.sh            # todas
./scripts/test-db.sh -k rls -v  # solo RLS, detallado
```
Requiere `.tools/pg` (PostgreSQL 16 con contrib: necesita `btree_gist`) y `.tools/venv` (psycopg2, pytest).
Si no los tenés: descargá binarios de PostgreSQL 16 en `.tools/pg` y `python3 -m venv .tools/venv && .tools/venv/bin/pip install psycopg2-binary pytest`.

| Archivo | Cubre |
|---|---|
| `test_01_esquema` | RLS forzada en todas las tablas, PK, FK sin cascade ni sin índice, privilegios (anon/delete), buckets privados |
| `test_02_kilometraje` | km monótono, vecinas en el tiempo, fecha futura, salto sospechoso, `km_actual` protegido, combustible, concurrencia |
| `test_03_asignaciones` | solapes de vehículo/chofer, canceladas/anuladas, disponibilidad, licencia, km, lecturas por estado |
| `test_04_costos` | gasto general/directo, aprobación, distribución, períodos cerrados, órdenes de mantenimiento |
| `test_05_rls` | políticas por rol, escalada de privilegios, inactivos, anon, datos personales, Storage |
| `test_06_auditoria` | auditoría, cadena de hash, sin DELETE/TRUNCATE, sello no falsificable |
| `test_08_operativas` | RPC con `request_id` en auditoría y RLS, ciclo iniciar/cerrar/cancelar asignación, rendimiento tanque lleno a tanque lleno |
| `test_09_distribucion_costos` | reparto exacto al centavo (iguales, por km, manual), borrador vs confirmada, permisos, conciliación de `v_costos` con las tablas de origen, mes por hora argentina |
| `test_10_recordatorios` | hitos y escalada, deduplicación (job repetido), ciclos y renovaciones, planes por km/fecha/tipo, emisión por rol y privacidad, preferencias, disparo por odómetro, cola de envíos (alquiler, reintentos, fallo definitivo), permisos |
| `test_11_whatsapp` | opt-in y baja, formato E.164, plantilla mínima sin datos de personas, estados de entrega idempotentes y sin retroceso, eventos adelantados, filtro por canal, permisos y tabla de webhooks inaccesible |
| `test_12_textos_avisos` | redacción de títulos y cuerpos por tipo, hitos (mañana/hoy/vencido), nombres de persona en licencias, separador de miles en km, marca de urgencia y su llegada al correo |
| `test_13_indicadores` | cifras exactas del informe de flota, conciliación con `v_costos` y el detalle, límites de mes en hora argentina, km sin lectura previa, disponibilidad sin doble conteo, bajas, períodos inválidos, permisos, cumplimiento preventivo, novedades por chofer, resumen operativo y RLS |
| `test_14_endurecimiento` | MFA aplicado en permisos (aal1 sin rol, interruptor de emergencia), límite de login (bloqueo, ventana, claves independientes, permisos), carga idempotente, huérfanos de Storage |
| `test_15_importador` | validación por archivo y línea, filas de ejemplo rechazadas, no pisa lo existente, todo o nada, km inicial en el libro, trazabilidad, sin `DATABASE_URL` no corre |
| `test_16_servicios` | número único y en mayúsculas, estados y transiciones, cancelación en cascada, asignaciones a servicios cerrados, varios vehículos por servicio, permisos (el chofer solo ve los suyos), sin campos de personas, atribución exacta del combustible, gasto directo aprobado, distribución a servicios al centavo, vehículos o servicios (nunca ambos), informe con cifras exactas y conciliación, tablero |
| `test_17_verificacion` | la verificación SQL que se ejecuta en Supabase (`supabase/verificacion/post_migracion.sql`) da «todo bien» sobre un esquema correcto y **detecta** RLS sin forzar, bucket público, privilegio de borrado, función interna expuesta, MFA apagado, WhatsApp encendido y auditoría alterada; y el SQL del primer admin promueve solo al correo indicado |
| `test_07_…` | documentos versionados, novedades, archivos, deduplicación de recordatorios/notificaciones |

## Pruebas del frontend (unitarias)
```bash
./scripts/test-web.sh     # typecheck + lint + vitest + next build
```
Vitest cubre los esquemas Zod de cada módulo (vehículos, choferes, proveedores, documentos), CUIT/CUIL con dígito
verificador, patentes argentinas, detección del tipo real de archivo por su firma (rechaza HTML/SVG/EXE),
estados de vencimiento y el espejo de permisos de la interfaz. **Las acciones contra Supabase (altas, subida de
archivos, RLS vista desde la app) solo se pueden probar de punta a punta con tu proyecto real**: ver la lista
manual de abajo.

## Prueba manual de la etapa 2 (con tu Supabase)
1. Entrá como admin → *Vehículos → Nuevo*: crear AB123CD; intentar otra con la misma patente (debe rechazar).
2. En el vehículo, subir un PDF como *Seguro* con vencimiento; subir un `.html` renombrado a `.pdf` (debe rechazar).
3. Subir un segundo *Seguro*: el anterior pasa al historial. Probar "Ver archivo" (descarga por URL firmada de 60 s).
4. *Choferes → Nuevo* → completar licencia y datos personales (DNI/CUIL con verificador).
5. Con un usuario *operador*: puede editar vehículos/choferes pero no ve datos personales ni documentos de choferes.
6. Con *consulta*: todo en solo lectura, sin botones de edición.
7. *Usuarios*: activar un usuario nuevo y asignarle rol; intentar quitarle el rol al único admin (debe rechazar).

## Verificar contra tu Supabase real
1. Tras `db push` y crear el primer admin (SUPABASE_SETUP.md), corré en el SQL Editor:
```sql
-- 28 tablas, todas con RLS forzada (debe devolver 0 filas)
select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r' and not (c.relrowsecurity and c.relforcerowsecurity);
-- buckets privados (public = false en ambos)
select id, public, file_size_limit from storage.buckets where id in ('documentos','comprobantes');
-- nadie tiene DELETE (debe devolver 0 filas)
select grantee, table_name from information_schema.role_table_grants
where table_schema='public' and privilege_type in ('DELETE','TRUNCATE') and grantee in ('anon','authenticated','service_role');
```
2. `cd web && cp .env.example .env.local` (completar) → `npm run dev` → abrir `http://localhost:3000/api/health`
   (debe responder `supabase: "ok"`), iniciar sesión en `/login` y ver tu rol en `/`.
3. Probar que el borrado está bloqueado (en el SQL Editor, debe fallar con "Eliminación física no permitida"):
```sql
delete from public.configuracion;
```

## Prueba manual de la etapa 3 (con tu Supabase)
1. Como admin, crear un vehículo y un chofer activo con licencia vigente. Crear una asignación *programada* para ahora.
2. Crear otra asignación del mismo vehículo que se superponga: debe rechazar con "ya hay una asignación en ese horario".
3. Abrir la asignación → *Iniciar* con el km de salida → el vehículo muestra ese km. Probar *Cerrar* con un km menor: debe rechazar.
4. Vincular un usuario con rol *chofer* a la ficha (Choferes → Usuario de acceso). Entrar como ese chofer desde el celular:
   *Combustible → Registrar carga* solo ofrece su vehículo en curso. Registrar una carga con tanque lleno; repetir otra más tarde con tanque lleno
   y ver el rendimiento (km/l) en la ficha del vehículo (vista de admin/operador/gerente).
5. Registrar una carga con km menor al último: debe rechazar. Con un salto enorme de km: se acepta y queda marcada *revisar*.
6. Anular la carga (admin/operador): su lectura de odómetro se anula y el km del vehículo se recalcula.
7. En Supabase (SQL Editor), `select request_id, tabla, accion from auditoria order by id desc limit 10;` debe mostrar el mismo `request_id`
   en todas las filas de una misma operación (carga + lectura + vehículo).

## Prueba manual de la etapa 4 (con tu Supabase)
1. *Mantenimiento → Nueva orden* para un vehículo: debe pasar a «en taller» y no aparecer al crear asignaciones. Agregar ítems, *Cerrar* con comprobante PDF: vuelve a «activo».
2. *Gastos → Nuevo*: cargar como **operador** un gasto general; intentar aprobarlo con ese mismo usuario (no puede). Aprobarlo como **gerente**.
3. En el gasto aprobado: *Distribuir* en partes iguales. Verificar que los importes suman exactamente el gasto. Probar *manual* con una suma incorrecta (debe rechazar).
4. *Costos* (admin/gerente): el total del período debe coincidir con la suma de combustible + mantenimiento + gastos directos aprobados + distribuciones confirmadas. Un gasto pendiente NO debe sumar.
5. *Períodos*: cerrar el mes anterior e intentar cargar un gasto con fecha de ese mes (debe rechazar). Reabrir exige motivo.
6. *Novedades*: como chofer, reportar una falla de su vehículo; como operador, pasarla a «en proceso» y luego «resuelta» (pide resolución). Ver el historial.

## Prueba manual de la etapa 5 (con tu Supabase)
1. Cargá un documento de un vehículo que venza en ~5 días. Ejecutá el cron a mano (con tu `CRON_SECRET`, sin pegarlo en ningún chat ni repo):
   `curl -H "Authorization: Bearer $CRON_SECRET" https://TU-APP/api/cron/recordatorios` → debe responder `recordatorios_nuevos: 1`.
2. Entrá como admin y como operador: ambos ven el aviso en **Avisos** con contador. Como consulta o gerente: no (la regla es admin y operador).
3. Volvé a ejecutar el mismo comando: `recordatorios_nuevos: 0` (sin duplicados).
4. Renová el documento (subí uno nuevo del mismo tipo): al próximo cron el aviso viejo pasa a «atendido».
5. Con un plan por km (p. ej. cada 10.000 km) cargá una lectura manual que quede a menos de 1.000 km del vencimiento: el aviso aparece **al instante**.
6. Configurá Resend y repetí: el correo llega con el título y el enlace; desde *Preferencias* desactivalo y verificá que ya no llega (la notificación en la app sí).
7. Llamá al endpoint sin el Bearer o con uno incorrecto: debe responder 401.

## Prueba manual de la etapa 6 (solo cuando se active WhatsApp: primero encender el interruptor, ver WHATSAPP.md)
1. Cargá las 5 variables de `docs/WHATSAPP.md` y suscribí el webhook; Meta debe aceptar la verificación (GET).
2. En *Avisos → Preferencias* activá WhatsApp con tu celular (formato internacional) y aceptá el consentimiento.
3. En *Configuración → Recordatorios* tildá «Enviar por WhatsApp» en una regla y generá un vencimiento cercano; ejecutá el cron (ver NOTIFICACIONES.md).
4. Debe llegarte la plantilla (sin nombres de personas). En la tabla `notificacion_envios` el envío pasa de `enviado` a `entregado` cuando Meta avisa por webhook.
5. Respondé `BAJA` al número: tu preferencia debe quedar deshabilitada y no recibir más.
6. Probá el webhook sin firma (curl sin `X-Hub-Signature-256`): debe responder 401.

## Verificar que WhatsApp está apagado (estado actual)
1. `select whatsapp_habilitado();` → `false`.
2. *Avisos → Preferencias* muestra solo «Correo»; *Configuración → Recordatorios* no muestra «Enviar por WhatsApp».
3. Un vencimiento cercano genera la **notificación en la app** y el **correo** (si configuraste Resend); `select count(*) from notificacion_envios where canal='whatsapp';` → `0`.

## Verificar los textos nuevos (con tu Supabase)
1. Cargá un seguro que venza en 7 días y ejecutá el cron: la bandeja debe decir «El seguro de <patente> vence en 7 días (fecha)».
2. Cargá otro que venza hoy: aparece con borde rojo y etiqueta «urgente»; su correo trae el asunto «[URGENTE] Aviso: …».
3. En el correo verificá el botón «Abrir en SEPELIO FLEET» y el pie con cómo desactivarlo.

## Prueba manual de la etapa 7 (con tu Supabase)
1. Entrá como gerente: el **Tablero** muestra costos del mes con la variación contra el mes anterior. Entrá como operador: no ve finanzas. Como chofer: solo accesos rápidos.
2. *Informes → Flota por vehículo*: elegí un rango con datos. Tocá un importe (p. ej. Combustible de una unidad): el detalle debe sumar **exactamente** ese importe.
3. Compará el total del informe con la suma de tus cargas, órdenes, gastos aprobados y distribuciones del período: deben coincidir al centavo.
4. Cargá una carga con fecha 30/04 23:30 y otra 01/05 00:30: la primera cuenta en abril y la segunda en mayo.
5. *Exportar CSV* y abrilo en Excel (acentos y coma decimal correctos). Probá cargar un gasto cuya descripción empiece con `=1+1`: en el CSV debe verse con apóstrofo, sin ejecutarse.
6. Como operador abrí `/informes/flota` directamente: debe redirigir a «sin acceso». `/api/informes/flota?desde=2025-03&hasta=2025-04` devuelve 403.

## Pruebas de la etapa 8
- **Automáticas:** las de arriba más Vitest (CSP, cookies, `requiereMfa`, límite de login con claves anonimizadas, cola sin conexión: orden, corte por red, rechazo sin reintento, aislamiento por usuario y purga, ruta de alta con defensa CSRF y permisos).
- **Manual y de aceptación:** `docs/UAT.md` (casos A–H con resultado esperado; los marcados ★ son críticos para aprobar la salida).
- **Verificado en servidor real:** encabezados de seguridad, nonce en cada script y ausencia de violaciones de CSP en el navegador.
- **No se pudo verificar aquí:** el registro del service worker (el navegador integrado del entorno de desarrollo no lo permite, tampoco en un servidor de control sin CSP), el flujo de MFA contra Supabase Auth real y el modo avión en un celular real: están en el UAT (A1–A2, D4–D5).

## Prueba manual de servicios fúnebres (con tu Supabase)
1. Operador: *Servicios → Nuevo* con número propio (p. ej. `SRV-2027-0001`). Repetir el número: debe rechazar. La pantalla advierte no escribir nombres.
2. En la ficha: *Asignar vehículo y chofer* (dos vehículos). Iniciar las asignaciones y el servicio; cargar combustible desde el celular del chofer **durante** la asignación.
3. Cargar un gasto directo del servicio (viáticos), aprobarlo como gerente.
4. Intentar *Finalizar* con una asignación todavía en curso: debe rechazar. Cerrar las asignaciones y finalizar.
5. Como gerente: la ficha muestra el combustible de la asignación, el gasto aprobado y el total; abrir *Informes → Costo por servicio* y comprobar que el total coincide.
6. Distribuir un gasto general **a servicios** y verificar que el reparto suma exactamente el gasto y que **no** aparece en los costos por vehículo.
7. Cancelar un servicio programado con asignaciones programadas: deben quedar canceladas. Como chofer: solo ves los servicios donde estás asignado.

## Verificar el esquema real de Supabase
Después de aplicar las migraciones ejecutá `supabase/verificacion/post_migracion.sql` en el SQL Editor (ver `SUPABASE_SETUP.md` §3): son los mismos controles que se probaron acá, ahora sobre tu base real. Es de solo lectura.
