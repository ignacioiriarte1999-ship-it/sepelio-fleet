# Arquitectura (Etapa 1)

## Visión general
Monolito modular. Next.js (App Router) en Vercel habla con Supabase (Postgres + Auth + Storage).
Las reglas críticas se aplican **en la base de datos**; la app es una capa de presentación y orquestación.

```
Navegador/PWA ──▶ Next.js (Server Components, Server Actions, Route Handlers)
                     │  cliente con sesión del usuario  → RLS siempre activa
                     │  cliente service_role (solo cron/sistema, solo servidor)
                     ▼
                  Supabase: Postgres (tablas, RLS, triggers) · Auth · Storage privado
```

Todo esto corre igual en la máquina de quien desarrolla, sin Supabase ni ninguna cuenta: `./scripts/local.sh iniciar` levanta un Postgres con **las migraciones reales** y una API equivalente, y carga usuarios, maestros y tres meses de operación de muestra (`supabase/local/`). Como las reglas son las mismas, una regla de la base se prueba ahí antes de que exista un proyecto remoto. Detalle y límites en [LOCAL.md](LOCAL.md).

## Organización del código (`web/src`)
| Carpeta | Contenido |
|---|---|
| `app/` | Rutas. Hoy: `/login`, `/` (verificación), `/api/health`, `manifest` PWA |
| `modules/<funcionalidad>/` | Un módulo por dominio: `schemas.ts` → `queries.ts` → `actions.ts` (+ `components/`). Lo que comparten dos módulos va a `lib/`, no se importa de uno a otro |
| `lib/env.ts` | Validación Zod de variables; separa públicas de secretas |
| `lib/supabase/` | `client.ts` (navegador), `server.ts` (sesión + `createServiceClient`), `middleware.ts`. Los tres clientes van tipados con `Database`, así que un nombre de tabla o de columna equivocado no compila |
| `lib/lectura.ts` | `filas()` y `fila()`: toda lectura pasa por acá. Separan «no hay nada» de «no se pudo averiguar» (ver más abajo) |
| `proxy.ts` (middleware en Next 16) | Refresca sesión y exige login salvo rutas públicas |
| `types/database.generado.ts` | Tipos de la base, generados desde las migraciones por `./scripts/generar-tipos.sh`. No se edita |
| `types/database.ts` | Nombres cómodos derivados de los generados (`Vehiculo`, `RolUsuario`, …). Sin tipos de tabla escritos a mano |

## Modelo de datos (28 tablas)
- **Identidad/config:** `perfiles`, `configuracion`, `proveedores`, `categorias_gasto`, `periodos_contables`, `archivos`
- **Flota:** `vehiculos`, `lecturas_odometro`, `choferes`, `choferes_datos_personales`, `asignaciones`
- **Operación y costos:** `cargas_combustible`, `planes_mantenimiento`, `ordenes_mantenimiento`, `orden_items`, `gastos`, `distribuciones_costo`, `distribucion_costo_items`
- **Documentación y novedades:** `documentos`, `novedades`, `novedad_historial`, `novedad_archivos`
- **Avisos:** `recordatorio_reglas`, `recordatorios`, `notificaciones`, `notificacion_envios`, `preferencias_notificacion`
- **Trazabilidad:** `auditoria`

### Convenciones
- Claves primarias `uuid`; todas las FK son `RESTRICT` (nunca `CASCADE`).
- **Sin borrado físico:** `DELETE` y `TRUNCATE` están bloqueados por trigger y sin privilegio para ningún rol.
  Se anula con `motivo_anulacion` (≥ 5 caracteres); un registro anulado es inmutable.
- Todas las tablas llevan sello: `creado_*`, `actualizado_*`, `version`, `anulado_*` (completados por trigger; el cliente no puede falsificarlos).
- Campos críticos inmutables (importes, km, fechas): se corrige anulando y cargando de nuevo.

## Reglas de integridad en la base (migración 0008)
| Regla | Mecanismo |
|---|---|
| Km nunca decrece y respeta vecinas en el tiempo | `lecturas_odometro` + trigger con bloqueo de fila del vehículo |
| Salto de km/día sospechoso → revisión | parámetro `max_km_por_dia` en `configuracion` |
| `km_actual` no se edita a mano | trigger + sincronización desde el libro de lecturas |
| Carga/orden/novedad/asignación con km pasan por el libro | triggers `registrar_lectura`; anular el evento anula su lectura |
| Sin asignaciones superpuestas (vehículo y chofer) | `EXCLUDE USING gist` sobre `tstzrange` |
| Vehículo disponible, chofer activo y con licencia vigente | trigger de validación |
| Gasto general vs directo | `CHECK` de imputación; `servicio_id` reservado para servicios fúnebres |
| Distribución de gastos generales suma exactamente el gasto y 100 % | validación al confirmar; luego inmutable |
| Aprobación solo admin/gerente y no del propio gasto | trigger |
| Períodos contables cerrados no admiten cargas | trigger + `periodos_contables` |
| Documento vigente único por titular/tipo; renovación versionada | índice parcial + `reemplaza_a` |
| Recordatorios/notificaciones/envíos sin duplicados | `UNIQUE` (`dedupe_key`, idempotencia por canal/destino) |

## Preparado para la etapa 2 (servicios fúnebres)
`asignaciones.servicio_id` y `gastos.servicio_id` ya existen (sin FK). Al crear `servicios_funebres`
se agregarán las FK y los gastos directos podrán imputarse al servicio; la distribución de costos se extenderá
con un criterio por servicio. No hay que migrar datos existentes.

## Decisiones tomadas en esta etapa
- Una sola empresa (sin `org_id`). Los choferes pueden tener usuario propio (rol `chofer`, acceso restringido).
- Datos personales de choferes separados en `choferes_datos_personales` (lectura solo admin/gerente y el titular).
- "Permanente" es una custodia: no impide que el chofer conduzca otra unidad, pero sí ocupa el vehículo.
- Alta de usuarios: nacen **inactivos** con rol `consulta`; un admin los activa y asigna el rol.

## Etapa 2 — maestros de flota
- **Patrón de módulo:** `schemas.ts` (Zod) → `queries.ts` (lecturas con la sesión del usuario) → `actions.ts` (Server Actions: `exigirRol` → validar → escribir → redirigir con `?ok=`/`?error=`) → páginas finas en `app/(app)/…`.
- **Doble barrera:** la app oculta/rechaza por rol (`lib/permisos.ts`), pero la autoridad es RLS: una acción sin permiso devuelve 0 filas y la app lo informa.
- **Vacío no es falla** (`lib/lectura.ts`): las lecturas pasan por `filas()` o `fila()`. Sin resultados devuelven `[]` o `null` —puede no haber registros, o RLS no dejar ver ninguno, y eso es una respuesta válida—, pero si la consulta trae `error` cortan con `ErrorDeLectura`: la pantalla de error avisa y el registro del servidor dice qué se quiso leer y por qué no se pudo. Antes el error se descartaba y una consulta rota se veía igual que una tabla vacía. Única excepción, explicada donde está: el último ingreso de la lista de usuarios, que decora la lista sin cambiar si es correcta, se registra y se sigue.
- **Vehículos:** alta/edición, estados `activo`/`fuera de servicio` (taller lo gestiona mantenimiento), baja irreversible con confirmación, anulación con motivo. `km_actual` es de solo lectura (lo mueve el libro de odómetro).
- **Choferes:** datos operativos + licencia; datos personales en tabla aparte (admin escribe, admin/gerente leen); vínculo con usuario solo admin (trigger 0011).
- **Documentos:** subida con validación de firma real del archivo (no del nombre/Content-Type), 10 MB, ruta generada por el servidor (`vehiculos|choferes/<id>/<uuid>.<ext>`), SHA-256 registrado, renovación automática (el vigente anterior pasa al historial), descarga por URL firmada de 60 s con la sesión del usuario.
- **Usuarios:** el admin activa cuentas y asigna roles; la BD impide quedarse sin admin.
- **Limitación conocida:** si falla el registro de metadatos tras subir el objeto, queda un archivo huérfano en Storage (la API no permite borrar, a propósito). Se detecta cruzando `storage.objects` con `archivos` en una tarea de mantenimiento.
- **Auditoría y `request_id`:** PostgREST no mantiene transacción entre llamadas; se resolvió en la etapa 3 con funciones RPC (ver abajo) que fijan `app.request_id` dentro de la misma transacción.

## Etapa 3 — núcleo operativo
- **RPC transaccionales** (migración 0012, `SECURITY INVOKER`: corren con la RLS del usuario): `registrar_carga`, `iniciar_asignacion`, `cerrar_asignacion`, `cancelar_asignacion`. Fijan `app.request_id` (un UUID por pedido) y operan en una sola transacción, de modo que la carga, su lectura de odómetro y la actualización del vehículo quedan correlacionadas en `auditoria`. Los alta/anulaciones simples siguen siendo inserts/updates directos (auditados, sin `request_id`).
- **Combustible:** formulario móvil (teclado numérico, fecha en hora argentina). El chofer solo carga a su nombre y en su vehículo *en curso* (la app fuerza `chofer_id`; RLS lo garantiza). El precio por litro se deriva de importe/litros. Si la carga queda marcada (km sospechoso o litros > tanque) se avisa en el momento y figura como *revisar*.
- **Rendimiento:** vista `v_rendimiento_combustible` (tanque lleno a tanque lleno; excluye anuladas; `security_invoker`). Entrega km recorridos, litros, km/l y $/km.
- **Asignaciones:** alta *programada*; iniciar (registra km de salida) y cerrar (km de llegada) solo admin/operador. Solapes, disponibilidad del vehículo, estado del chofer y licencia los impone la base; la app traduce los errores.
- **Odómetro:** en la ficha del vehículo se ven las últimas lecturas con su origen y marca de revisión; admin/operador cargan lecturas manuales y solo admin anula las manuales (las demás se corrigen anulando su carga o asignación).
- **Decisión:** el chofer no inicia ni cierra su propia asignación (lo hace un operador). Si querés que el chofer lo haga desde el celular, es un cambio pequeño en la política y la acción.

## Etapa 4 — mantenimiento, gastos y novedades
- **Mantenimiento:** órdenes (abrir → ítems → cerrar con egreso, costos finales y comprobante). Abrirla pone el vehículo «en taller» y cerrarla (si no quedan otras abiertas) lo devuelve a «activo», por trigger. `total` es columna generada (mano de obra + repuestos); los ítems son detalle informativo. Planes por vehículo o tipo con intervalo en km y/o días (los recordatorios se activan en la etapa de notificaciones).
- **Gastos:** generales (de la empresa) o directos (de un vehículo). Los carga operador/gerente/admin con comprobante opcional; solo admin/gerente aprueban, y nadie aprueba lo propio salvo admin (trigger). El comprobante se sube *antes* del alta con un id generado por el servidor, porque el operador no puede editar el gasto después.
- **Distribución** (`distribuir_gasto`, migración 0013): partes iguales, proporcional a km del período (a partir del libro de odómetro) o manual. Reparto por «mayor resto»: la suma de ítems es exactamente el gasto. Todo en una transacción y confirmada en el mismo paso; una vez confirmada es inmutable y solo se corrige anulándola.
- **`v_costos`** (vista, `security_invoker`): fuente única de costos por vehículo y mes, sin doble conteo (combustible + mantenimiento + gastos directos aprobados + distribuciones confirmadas). El mes se calcula en hora argentina. El informe `/informes/costos` suma en centavos enteros y su total concilia con las fuentes (verificado en pruebas SQL y Vitest).
- **Novedades:** el chofer reporta sobre su vehículo (siempre «abierta»); operador/admin cambian el estado y para resolver/cerrar se exige resolución. El historial lo escribe un trigger.
- **Períodos contables:** el admin cierra/reabre meses (reabrir exige motivo); un mes cerrado bloquea nuevas cargas de combustible, gastos y órdenes.
- **Descarga de archivos:** `/api/archivos/[id]/descargar` (URL firmada de 60 s con la sesión del usuario) sirve los comprobantes.
- **Fuera de alcance aquí:** adjuntar archivos a novedades, imputación de gastos a servicios fúnebres (el `servicio_id` queda reservado) y los informes/indicadores completos (etapa 7).

## Etapa 5 — recordatorios y notificaciones
Detalle completo en [NOTIFICACIONES.md](NOTIFICACIONES.md). Resumen:
- **Motor en SQL** (migración 0014): `generar_recordatorios`, `emitir_notificaciones`, `reclamar_envios`, `marcar_envio`; solo `service_role`. Deduplicación garantizada por `UNIQUE` en tres niveles; hito más urgente por vencimiento; ciclos al renovar o cerrar servicios.
- **Disparo por km:** trigger sobre `lecturas_odometro` (aislado: un error del motor no bloquea el odómetro).
- **App:** `lib/email.ts` (Resend, idempotencia, escape de HTML, enlaces solo internos), `modules/notificaciones/despacho.ts` (reclamar → enviar → marcar), endpoints `/api/cron/recordatorios` y `/api/cron/despacho` protegidos por `CRON_SECRET` en tiempo constante.
- **UI:** contador de avisos en la cabecera, bandeja, preferencias de correo y reglas editables por el admin.

## Etapa 6 — WhatsApp
Detalle en [WHATSAPP.md](WHATSAPP.md). Resumen: migración 0015 agrega `guardar_whatsapp` (cada usuario gestiona solo su número y consentimiento, con fecha y auditoría), plantilla con 3 variables sin datos de personas, `webhook_eventos` + `registrar_estado_envio`/`baja_whatsapp` (idempotentes, sin retroceso de estado) y `reclamar_envios` con filtro de canales. La app suma `lib/whatsapp.ts` (Cloud API de Meta con plantillas, firma HMAC, normalización de teléfonos AR), el webhook `/api/webhooks/whatsapp` y el despacho multicanal (cada canal sin configurar espera en cola sin gastar intentos).

### Etapa 6 — ajuste: WhatsApp apagado por defecto
Migración 0016: `configuracion.whatsapp_habilitado = false`, función `whatsapp_habilitado()` (legible por usuarios autenticados para decidir qué mostrar), `guardar_whatsapp` rechaza nuevos consentimientos y `emitir_notificaciones` no encola WhatsApp mientras esté apagado. La interfaz oculta el canal. Los canales vigentes son **aviso en la app + correo**.

### Etapa 6 — ajuste: textos de los avisos
Migración 0017: redacción cercana («El seguro de AB123CD vence en 7 días (27/11/2026)»), `notificaciones.urgente` (vence hoy, vencido, km superado), `texto_hito_largo` y `reclamar_envios` que informa la urgencia. El correo usa asunto «Aviso: …» con `[URGENTE]` cuando corresponde, botón y pie de baja; la bandeja destaca los urgentes. Detalle en [NOTIFICACIONES.md](NOTIFICACIONES.md).

## Etapa 7 — tablero e informes
Detalle y definiciones en [INFORMES.md](INFORMES.md). Migración 0018: `v_costos_detalle` (cada importe con su origen), `km_recorridos`, `informe_flota`, `resumen_operativo`, `cumplimiento_preventivo`, `novedades_por_chofer`; todas `SECURITY INVOKER` (RLS del usuario) y las financieras/de personas restringidas a admin/gerente. App: tablero por rol con tarjetas enlazadas, informe de flota con detalle trazable, exportación CSV segura (anti-inyección de fórmulas, BOM UTF-8) e impresión. `lib/kpi.ts` concentra la lógica pura (totales en centavos, validación de períodos, CSV) y está cubierta por pruebas.

## Etapa 8 — endurecimiento y salida
Detalle en [SEGURIDAD_Y_RLS.md](SEGURIDAD_Y_RLS.md) (tabla de riesgos y medidas) y [SALIDA_A_PRODUCCION.md](SALIDA_A_PRODUCCION.md). Migración 0019: `mi_rol()` exige `aal2` a admin/gerente (interruptor `mfa_obligatorio`), `intentos_login` + `login_*`, `registrar_carga` idempotente (`id_cliente`) y `huerfanos_storage()`. App: `proxy.ts` fija la CSP con nonce y refresca la sesión; `/mfa` (alta y verificación TOTP), límite de login en la acción de ingreso, `/api/combustible/registrar` (JSON, defensa CSRF, idempotente) y `CargaForm` con cola en IndexedDB (`lib/offline`). `scripts/importar_csv.py` carga datos históricos (simulacro, todo o nada, auditado).

## Servicios fúnebres (etapa de producto 2)
Detalle en [SERVICIOS.md](SERVICIOS.md). Migración 0020: tabla `servicios_funebres` (solo datos operativos), FK desde `asignaciones.servicio_id` y `gastos.servicio_id`, máquina de estados con triggers (cancelar cancela lo programado; no se cierra con asignaciones en curso; no se asigna a servicios cerrados), RLS (el chofer ve solo los suyos), `v_costos_servicio_detalle`, `distribuir_gasto_servicios` (reparto al centavo; un gasto general va a vehículos **o** servicios), `informe_servicios` y contadores del tablero. `v_costos` y `v_costos_detalle` se redefinieron para excluir lo distribuido a servicios. App: módulo `servicios`, selector de servicio en asignaciones y gastos, informe `/informes/servicios` con CSV y tarjetas del tablero.
