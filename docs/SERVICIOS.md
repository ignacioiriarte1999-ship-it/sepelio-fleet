# Servicios fúnebres (etapa de producto 2)

## Qué es y qué NO es
Un **servicio** es un evento operativo (inhumación, cremación, traslado, velatorio u otro) para el que se usan vehículos y choferes.
El sistema registra **solo datos operativos**: número, tipo, fechas, origen/destino, vehículos, choferes y costos.

> **Privacidad por diseño.** La tabla `servicios_funebres` **no tiene campos para fallecidos ni familiares** (datos personales sensibles).
> El único campo libre es «Observaciones» y la pantalla advierte: *no escribas nombres*. Si el negocio necesitara un identificador del servicio,
> se usa el **número** que ya manejan hoy. Una prueba automática impide que se agreguen columnas con nombres de personas sin que alguien lo decida a propósito.
> Si en el futuro se decidiera guardar datos de personas, hay que evaluar antes la base legal (Ley 25.326), el acceso por rol y el cifrado.

## Decisiones tomadas (podés cambiarlas)
| Tema | Decisión | Motivo |
|---|---|---|
| Datos | Solo operativos | Menos riesgo y menos obligaciones legales |
| Número | Lo carga el usuario (el que ya usan), en mayúsculas, **único entre los vigentes** y no editable | Evita duplicar numeraciones; si fue un error, se anula y se carga de nuevo (el número queda libre) |
| Costos | Directos + combustible durante la asignación + parte de gastos generales | Costo por servicio verificable de punta a punta |

## Ciclo de vida
```
programado ──▶ en_curso ──▶ finalizado
    └────────────┴────────▶ cancelado          (finalizado y cancelado son terminales: solo se pueden anular)
```
- Siempre **nace programado** (aunque alguien intente enviar otro estado).
- **Finalizar** exige la hora de fin y que **no haya asignaciones en curso** (hay que cerrarlas antes).
- **Cancelar** exige confirmación, tampoco admite asignaciones en curso, y **cancela las asignaciones programadas** (libera vehículos y choferes). Lo ya cerrado se conserva.
- **No se asigna** a un servicio cerrado, cancelado, anulado o inexistente.
- Un servicio puede usar **varios vehículos a la vez** (por ejemplo, coche fúnebre y acompañamiento); cada asignación respeta las reglas de siempre (sin superposición, licencia vigente, vehículo disponible).

## Cómo se imputan los costos
| Concepto | Regla |
|---|---|
| **Combustible** | Cargas del vehículo realizadas **mientras estuvo asignado** al servicio (asignación en curso o cerrada). Como un vehículo no puede tener dos asignaciones superpuestas, **cada carga va a un solo servicio**. Lo cargado fuera de una asignación a servicio queda como costo del vehículo |
| **Gastos directos** | Los gastos «directos» **aprobados** con ese servicio (pueden llevar también vehículo). Pendientes o rechazados no suman |
| **Gastos generales** | Se distribuyen a **vehículos o a servicios (uno u otro, nunca ambos)**. A servicios: entre los **finalizados cuyo inicio cae en el período**, por **partes iguales** o **proporcional a sus km** (asignaciones cerradas). Reparto al centavo por «mayor resto»: la suma es exactamente el gasto |
| **Mantenimiento** | No se imputa a servicios (es del vehículo) |

Por eso los **costos por vehículo no cambian** con esta etapa: lo distribuido a servicios no entra en `v_costos`, y viceversa (hay una prueba que lo verifica).

## Informe «Costo por servicio» (admin y gerente)
`Informes → Costo por servicio`, con exportación CSV e impresión. Período: servicios no anulados cuyo **inicio** cae en los meses elegidos (hora argentina, máx. 36).
Por servicio: tipo, estado, horas, vehículos usados, km (asignaciones cerradas), combustible, gastos directos, parte de generales, **costo total** y **costo por km**.
El costo incluye **todo** lo imputado al servicio aunque se haya cargado en otro mes. En la ficha del servicio se ve el **detalle**: cada importe con su enlace al registro de origen, y la suma coincide exactamente con el total.

## Pantallas
- **Servicios** (`/servicios`): listado por estado. Todos los roles lo ven; el **chofer solo ve los servicios en los que está asignado**. Alta y edición: admin y operador.
- **Ficha del servicio:** datos, iniciar / finalizar / cancelar / anular, vehículos y choferes (con acceso directo a «Asignar vehículo y chofer»), costos (solo admin/gerente) y «Cargar gasto del servicio».
- **Asignaciones:** ahora se elige el servicio de una lista (el texto libre «referencia» queda solo en lo histórico).
- **Gastos:** un gasto directo puede imputarse a un servicio; al distribuir un gasto general se elige entre vehículos o servicios.
- **Tablero:** «Servicios hoy» y «próximos 7 días».

## Permisos
| Rol | Servicios |
|---|---|
| admin, operador | ver, crear, editar, cambiar estado, anular |
| gerente, consulta | ver (el gerente además ve costos e informe) |
| chofer | solo los suyos (por asignación), sin costos |

Todo queda **auditado**, nada se borra (anulación con motivo) y las reglas viven en la base de datos (migración 0020), no solo en la pantalla.

## Límites conocidos
- El combustible solo se atribuye si el vehículo tiene la asignación **en curso o cerrada** al momento de la carga; cargas hechas antes de iniciar la asignación van al vehículo.
- No hay (todavía) vínculo de documentos o archivos a servicios, ni facturación al cliente: el sistema es de **flota y costos**, no administrativo.
- La distribución de gastos generales a servicios usa solo servicios **finalizados** del período.
