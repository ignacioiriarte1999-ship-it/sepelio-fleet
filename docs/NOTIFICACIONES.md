# Recordatorios y notificaciones (Etapa 5)

## Qué hace
Detecta vencimientos y mantenimientos próximos, avisa **dentro de la aplicación** y por **correo**, sin duplicar avisos.
(WhatsApp está construido pero **apagado** por decisión: ver [WHATSAPP.md](WHATSAPP.md).)

| Origen | Se evalúa por | Hitos |
|---|---|---|
| Documentos de vehículos y de choferes | fecha de vencimiento | `D-30`, `D-15`, `D-7`, `D-1`, `D-0` y `VENCIDO` (configurables) |
| Licencias de conducir | fecha de vencimiento | ídem |
| Planes de mantenimiento | fecha, kilometraje o ambos | `D-n`/`VENCIDO` y `KM-<anticipación>`/`KM-VENCIDO` |

## Flujo (todo en la base de datos, migración 0014)
```
generar_recordatorios()  →  emitir_notificaciones()  →  reclamar_envios() / marcar_envio()   (la app envía el email)
```
1. **Generar.** Por cada vencimiento crea el hito **más urgente ya alcanzado**. Si el sistema no corrió unos días no manda ráfagas de avisos atrasados.
2. **Sin duplicados.** Cada hito se emite una sola vez: `UNIQUE(dedupe_key)` en recordatorios, `UNIQUE(usuario, dedupe_key)` en notificaciones y `UNIQUE(notificación, canal, destino)` en envíos. Correr el job 10 veces seguidas no cambia nada.
3. **Ciclos.** Renovar un documento, cambiar la licencia o cerrar el servicio de un plan **atiende** los recordatorios viejos y abre un ciclo nuevo.
4. **Km en caliente.** Cada lectura de odómetro reevalúa ese vehículo en el momento (trigger); un fallo del motor nunca bloquea la carga del km.
5. **Emitir.** Crea una notificación por usuario activo del rol configurado y encola el email (salvo que el usuario lo haya desactivado).
6. **Enviar.** La app reclama un lote (`FOR UPDATE SKIP LOCKED`, lo "alquila" 10 minutos), envía y registra el resultado. Reintenta con espera exponencial (2, 4, 8, 16 min) y tras 5 intentos queda `fallido`. El `Idempotency-Key` del proveedor es el id del envío, así un reintento tras una caída no manda dos correos.

## Cómo se redactan los avisos (tono cercano)
Los textos los arma la base de datos (migración 0017), así que son iguales en la bandeja y en el correo.

| Caso | Título | Urgente |
|---|---|---|
| Faltan días | El seguro de AB123CD vence en 7 días (27/11/2026) | no |
| Mañana | El seguro de AB123CD vence mañana (27/11/2026) | no |
| Hoy | El seguro de AB123CD vence hoy | **sí** |
| Vencido | El seguro de AB123CD venció el 20/11/2026 | **sí** |
| Licencia | La licencia de conducir de Pérez, Ana vence en 15 días (…) | según hito |
| Mantenimiento por km | El mantenimiento «Cambio de aceite» de AB123CD se acerca al kilometraje programado (11.000 km) | no |
| Km superado | El mantenimiento «…» de AB123CD superó el kilometraje programado (11.000 km) | **sí** |

- **Cuerpo:** «Hola. <frase completa con fecha y días que faltan>. <qué hacer>.» Si ya pasó el límite agrega «Ya pasó el límite: regularizalo cuanto antes.»
- **Qué hacer:** documentos → «Cuando lo renueves, cargá el nuevo documento en la app y el aviso se cierra solo.»; licencias → «…actualizá la fecha en la ficha del chofer…»; mantenimiento → «Coordiná el servicio y, cuando cierres la orden de mantenimiento, el aviso se cierra solo.»
- **Correo:** asunto «Aviso: <título>» (con `[URGENTE] ` al frente si corresponde), cuerpo con el texto, botón «Abrir en SEPELIO FLEET» y un pie que explica cómo desactivar el correo.
- **Bandeja:** los urgentes sin leer se destacan con borde rojo y la etiqueta «urgente».
- **Para cambiar una redacción:** se edita la función `emitir_notificaciones` (frases) o `texto_hito`/`texto_hito_largo` (hitos) con una migración nueva; el armado del correo está en `web/src/lib/email.ts`. Los avisos ya emitidos conservan su texto.

## Privacidad
- Documentos de **personas** (libreta sanitaria, etc.) solo se notifican a admin/gerente según la regla; **nunca** a operador ni consulta.
- El rol `chofer` solo recibe lo suyo (su licencia).
- El correo incluye solo el título y un enlace a la app; **no adjunta documentos ni datos personales**. Los enlaces aceptan únicamente rutas internas.
- Las funciones del motor solo las ejecuta `service_role` (el servidor): ningún usuario puede invocarlas por RPC.

## Puesta en marcha
1. **Proveedor de correo (decisión pendiente tuya).** El código usa **Resend** (API simple, con clave de idempotencia). Hace falta un **dominio propio verificado** (SPF, DKIM, DMARC) y una API key. Para otro proveedor solo hay que cambiar `lib/email.ts`.
2. Variables en Vercel (marcá las secretas como *Sensitive*): `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL`, además de `CRON_SECRET` y `SUPABASE_SERVICE_ROLE_KEY`.
3. **Cron.** `vercel.json` programa `/api/cron/recordatorios` una vez por día (11:00 UTC = 08:00 Argentina); ese endpoint genera, emite **y** despacha. En el plan gratuito de Vercel el mínimo es diario. Con plan Pro podés agregar `/api/cron/despacho` cada 10–15 minutos para reintentos más rápidos. Alternativa sin Vercel Cron: `pg_cron` de Supabase llamando a esos endpoints.
4. Sin proveedor configurado el sistema **no pierde nada**: las notificaciones en la app funcionan y los emails quedan en cola sin gastar intentos.

## Seguridad de los endpoints
`/api/cron/*` no usa sesión de usuario: exigen `Authorization: Bearer <CRON_SECRET>` (comparación en tiempo constante; el secreto debe tener 32+ caracteres). Vercel Cron lo envía automáticamente. Los errores se registran sin datos personales.

## Pantallas
- **Avisos** (cabecera con contador) → `/notificaciones`: lista, marcar leída/todas.
- `/notificaciones/preferencias`: activar o desactivar el correo (la app siempre avisa).
- `/configuracion/recordatorios` (admin): anticipaciones en días, anticipación en km, roles destinatarios, correo sí/no, regla activa.

## Reglas por defecto
Documentos (30/15/7/1/0 → admin, operador) · Licencias (→ admin, operador, chofer titular) · Mantenimiento programado (15/7/0 días y 1000 km → admin, operador). El admin las ajusta; cada cambio queda auditado.

## Límites conocidos
- `VENCIDO` se avisa una vez (no insiste cada semana). Se puede agregar un re-aviso periódico si lo querés.
- Los planes sin historial toman como base la fecha de alta del vehículo y su primera lectura de km.
- El estado "entregado" del correo requiere el webhook del proveedor (etapa de WhatsApp/webhooks).
