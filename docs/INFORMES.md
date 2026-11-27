# Tablero e informes (Etapa 7)

## Principio: cada número se puede verificar
Los indicadores **no se calculan en la pantalla**: salen de funciones y vistas SQL (migración 0018) que corren con
los permisos del usuario (RLS). Las pruebas fijan cifras exactas con datos de ejemplo y comprueban que **concilian**:
`suma del informe = suma de v_costos = suma del detalle = suma de las tablas de origen`.

## Definiciones
| Indicador | Cómo se calcula |
|---|---|
| **Km recorridos** | último km antes del fin del período − último km antes del inicio (si no hay previo, el primero del período) |
| **Costo total** | combustible + mantenimiento + gastos directos **aprobados** + partes de gastos generales con distribución **confirmada** |
| **Costo por km** | costo total ÷ km recorridos (vacío si no hubo km) |
| **Rendimiento (km/l)** | Σ km ÷ Σ litros, de tramos tanque lleno a tanque lleno que terminan en el período |
| **Disponibilidad** | 1 − días en taller ÷ días vigentes (hasta hoy); un día cuenta como taller si una orden no cancelada lo cubre; órdenes superpuestas no se cuentan dos veces |
| **Inmovilización media** | promedio de (egreso − ingreso) de las órdenes **cerradas** con egreso en el período (ponderado por cantidad en los totales) |
| **Cumplimiento preventivo** | ciclos de plan resueltos sin llegar a «vencido» ÷ (resueltos a tiempo + vencidos); depende de que el cron de recordatorios corra |
| **Multas / siniestros / incidentes por chofer** | novedades vigentes del tipo, con chofer, en el período; importe = suma de montos |

**Qué no entra:** registros anulados, gastos pendientes o rechazados, órdenes canceladas y gastos imputados solo a un servicio fúnebre (etapa 2).
**Período:** meses completos en **hora argentina** (máx. 36). Una carga del 30/04 23:30 es de abril aunque en UTC sea de mayo.

## Qué hay en la app
- **Tablero** (`/`), según rol: admin/gerente ven flota, vencimientos, costos del mes con variación contra el mes anterior, costo por km, rendimiento, disponibilidad y pendientes; el operador ve lo operativo (sin finanzas); consulta ve flota y vencimientos; el chofer ve accesos rápidos. Cada tarjeta enlaza al listado que la respalda.
- **Informes** (`/informes`, admin y gerente):
  - **Flota por vehículo:** todos los indicadores por unidad y totales. Cada importe es un enlace al **detalle**: los registros que lo componen, cada uno con enlace a su origen, y cuya suma es exactamente esa cifra.
  - **Por chofer:** multas, siniestros e incidentes (datos de personas: solo admin y gerente).
- **Exportar:** CSV del informe y del detalle (`;` como separador y coma decimal, abre bien en Excel en español, con acentos). Los textos que empiezan con `=`, `+`, `-` o `@` se neutralizan para evitar «inyección de fórmulas». **Imprimir:** botón que oculta menús y formularios (se puede guardar como PDF desde el navegador).

## Permisos
- `informe_flota` y `novedades_por_chofer`: solo admin/gerente (la propia función lo verifica, además de la RLS).
- `cumplimiento_preventivo`: admin/gerente/operador. `resumen_operativo`: cualquier usuario activo, y cada contador respeta su RLS (p. ej. «consulta» no ve gastos, órdenes ni datos de personas).
- Las rutas `/api/informes/*` devuelven 403 a otros roles y 400 ante un período inválido.

## Límites conocidos
- Los días «fuera de servicio» no se registran históricamente (solo el estado actual): la disponibilidad cuenta únicamente taller.
- El rendimiento necesita al menos dos cargas con tanque lleno; con una sola no hay dato (se muestra «—»).
- Los gastos generales solo suman cuando están **aprobados y distribuidos**: un gasto general sin distribuir no aparece en costos por vehículo.
- No hay PDF generado por el servidor: se usa Imprimir → Guardar como PDF.
