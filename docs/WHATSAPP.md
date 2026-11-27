# WhatsApp (Etapa 6) — EN PAUSA

> **Decisión vigente:** por ahora los avisos se emiten **dentro de la aplicación y por correo**. WhatsApp quedó
> instalado pero **apagado**: el interruptor `configuracion.whatsapp_habilitado` viene en `false`.
> Mientras esté apagado: la pantalla de preferencias y la regla no lo ofrecen, nadie puede dar consentimiento
> (la baja siempre se permite) y el sistema no encola ningún mensaje de WhatsApp aunque quedara una regla con ese canal.
> No hace falta ninguna variable de WhatsApp para operar.
>
> **Para activarlo en el futuro:** 1) completar «Qué tenés que preparar» y las variables de abajo; 2) en el SQL Editor:
> `update public.configuracion set valor = 'true' where clave = 'whatsapp_habilitado';`
> 3) tildar «Enviar por WhatsApp» en las reglas que quieras. Para apagarlo de nuevo, el mismo comando con `'false'`.

> **Estado:** la integración está completa y probada con simulaciones (proveedor y webhook simulados),
> **pero no se probó contra Meta real** porque requiere tu cuenta, un número y plantillas aprobadas.
> Mientras no configures las variables de WhatsApp el sistema sigue funcionando igual (aviso en la app + correo).

## Cómo funciona
- **Opt-in obligatorio.** Cada usuario carga su celular y acepta expresamente en *Avisos → Preferencias*. La base registra la fecha del consentimiento (y la auditoría guarda cada cambio). Sin consentimiento vigente **no se encola ningún mensaje**, aunque la regla incluya WhatsApp y el usuario tenga número.
- **Baja en cualquier momento:** desde la misma pantalla o respondiendo `BAJA`, `STOP`, `CANCELAR`, `DETENER` o `BASTA` al número del sistema (el webhook lo procesa y deshabilita el canal).
- **Solo plantillas aprobadas** (categoría *Utilidad*), por lo que funcionan fuera de la ventana de 24 h.
- **Minimización de datos:** el mensaje lleva 3 variables y **nunca datos de personas**. Para choferes dice «un integrante del equipo»; el detalle se ve dentro de la app.
- **Canal por regla:** el admin habilita WhatsApp regla por regla en *Configuración → Recordatorios*; solo les llega a quienes aceptaron.
- **Estados de entrega** (enviado / entregado / leído / fallido) llegan por webhook y se procesan de forma **idempotente y sin retroceder** (un «entregado» nunca vuelve a «enviado»). Si un estado llega antes de que registremos el id del mensaje, queda pendiente y se aplica después.

## Plantilla a presentar en Meta
- **Nombre:** `recordatorio_vencimiento` · **Categoría:** Utilidad · **Idioma:** Español (Argentina) `es_AR`
- **Cuerpo:**
  ```
  SEPELIO FLEET: {{1}} de {{2}} {{3}}. Ingresá a la app para gestionarlo.
  ```
- **Ejemplos para la aprobación:** `{{1}}` = Documento seguro · `{{2}}` = AB123CD · `{{3}}` = vence en 7 días (27/11/2026)
- Si Meta pide otro nombre, cambialo en la columna `plantilla` que genera `emitir_notificaciones` (migración 0015) o decime y lo parametrizo.

## Qué tenés que preparar (externo a este proyecto)
1. Cuenta de **Meta Business** verificada y una **app** con el producto *WhatsApp*.
2. Un **número dedicado** (que no esté usándose en la app común de WhatsApp) registrado en la Cloud API.
3. La **plantilla** de arriba **aprobada**. La aprobación puede demorar horas o días.
4. Un **usuario del sistema** con token **permanente** (no el token temporal de pruebas).
5. Costos: Meta cobra por conversación/plantilla según categoría y país; revisá su tarifa vigente para Argentina.

## Configuración (variables, solo servidor; marcalas *Sensitive* en Vercel)
| Variable | Qué es | Dónde se obtiene |
|---|---|---|
| `WHATSAPP_TOKEN` | Token permanente del usuario del sistema | Meta Business → Usuarios del sistema |
| `WHATSAPP_PHONE_NUMBER_ID` | Id del número (solo dígitos) | Meta → WhatsApp → Configuración de la API |
| `WHATSAPP_TEMPLATE_LANG` | Idioma de la plantilla (`es_AR`) | el de la plantilla aprobada |
| `WHATSAPP_APP_SECRET` | App secret (firma de webhooks) | Meta → Configuración de la app → Básica |
| `WHATSAPP_VERIFY_TOKEN` | Cadena aleatoria de 16+ caracteres **inventada por vos** | `openssl rand -hex 24` |

**Webhook:** en Meta → WhatsApp → Configuración → Webhook, cargá la URL `https://TU-APP/api/webhooks/whatsapp`, el mismo `WHATSAPP_VERIFY_TOKEN` y suscribite al campo `messages` (trae estados y respuestas).

## Seguridad del webhook
- `GET`: devuelve el reto solo si el token coincide (comparación en tiempo constante) y el reto es alfanumérico.
- `POST`: exige `X-Hub-Signature-256` (HMAC-SHA256 del cuerpo crudo con tu app secret, tiempo constante). Sin firma válida: 401 y no se toca la base. Límite de 1 MB y 200 eventos por pedido.
- Si falla algo interno responde 500 para que Meta reintente; todo es idempotente (clave única por evento).
- Las funciones `registrar_estado_envio` y `baja_whatsapp` solo las ejecuta `service_role`; `webhook_eventos` no es accesible para usuarios (RLS forzada, sin políticas).

## Límites conocidos
- La Cloud API **no ofrece clave de idempotencia**. Si el servidor cayera exactamente entre enviar y registrar el id, el reintento podría duplicar ese mensaje. Es una ventana de milisegundos mitigada por el reclamo exclusivo de la cola; no se puede eliminar del todo con esta API.
- Números argentinos: el sistema guarda `+549…`. Si un usuario ingresa «15…» o «0xx» se le pide el formato internacional para no adivinar mal.
- Las respuestas libres de los usuarios (que no sean una baja) se ignoran: el número es solo de avisos.
