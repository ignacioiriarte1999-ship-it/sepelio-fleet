import type { RolUsuario } from "@/types/database";

type Tono = "ok" | "aviso" | "mal" | "neutro";
export interface SeccionMuestra { titulo: string; nota: string; columnas: string[]; filas: (string | [string, Tono])[][]; derecha?: number[] }

/** Datos de MUESTRA para recorrer el diseño de cada sección sin base de datos. No son datos reales. */
export const SECCIONES: Record<string, SeccionMuestra> = {
  servicios: { titulo: "Servicios", nota: "Eventos operativos del día y próximos.", columnas: ["Número", "Tipo", "Fecha", "Vehículos", "Estado"],
    filas: [["S-2026-0412", "Inhumación", "30/11 10:00", "2", ["Programado", "neutro"]], ["S-2026-0411", "Cremación", "30/11 14:30", "1", ["En curso", "aviso"]], ["S-2026-0409", "Traslado", "28/11 09:00", "1", ["Finalizado", "ok"]], ["S-2026-0408", "Velatorio", "27/11 18:00", "1", ["Cancelado", "mal"]]] },
  asignaciones: { titulo: "Asignaciones", nota: "Quién usa cada vehículo y cuándo.", columnas: ["Vehículo", "Chofer", "Servicio", "Inicio", "Estado"],
    filas: [["AB123CD", "Marcos Pereyra", "S-2026-0412", "30/11 08:30", ["Programada", "neutro"]], ["AC456EF", "Lucía Benítez", "S-2026-0411", "30/11 13:00", ["En curso", "aviso"]], ["AE012IJ", "Darío Funes", "—", "28/11 07:45", ["Cerrada", "ok"]]] },
  choferes: { titulo: "Choferes", nota: "Legajo y vencimiento de licencia.", columnas: ["Legajo", "Nombre", "Licencia vence", "Estado"],
    filas: [["101", "Marcos Pereyra", "12/03/2027", ["Activo", "ok"]], ["102", "Lucía Benítez", "05/12/2026", ["Por vencer", "aviso"]], ["103", "Darío Funes", "18/11/2026", ["Vencida", "mal"]]] },
  combustible: { titulo: "Combustible", nota: "Cargas registradas.", columnas: ["Fecha", "Vehículo", "Litros", "Importe", "Control"], derecha: [2, 3],
    filas: [["29/11", "AB123CD", "58,4", "$ 71.230", ["Normal", "ok"]], ["29/11", "AC456EF", "82,0", "$ 99.990", ["Revisar", "aviso"]], ["27/11", "AE012IJ", "44,1", "$ 53.800", ["Normal", "ok"]]] },
  mantenimiento: { titulo: "Mantenimiento", nota: "Órdenes de trabajo.", columnas: ["Orden", "Vehículo", "Tipo", "Taller", "Estado"],
    filas: [["OT-0231", "AD789GH", "Preventivo", "Taller Sur", ["En taller", "aviso"]], ["OT-0230", "AH901OP", "Correctivo", "Frenos del Oeste", ["En taller", "aviso"]], ["OT-0227", "AB123CD", "Preventivo", "Taller Sur", ["Cerrada", "ok"]]] },
  novedades: { titulo: "Novedades", nota: "Fallas, incidentes y multas.", columnas: ["Fecha", "Vehículo", "Tipo", "Severidad", "Estado"],
    filas: [["29/11", "AG678MN", "Falla", ["Crítica", "mal"], ["Abierta", "aviso"]], ["28/11", "AC456EF", "Multa", ["Baja", "neutro"], ["Resuelta", "ok"]]] },
  proveedores: { titulo: "Proveedores", nota: "Talleres y estaciones de servicio.", columnas: ["Nombre", "Rubro", "Teléfono", "Estado"],
    filas: [["Taller Sur", "Taller", "11 5555-0101", ["Activo", "ok"]], ["Frenos del Oeste", "Taller", "11 5555-0144", ["Activo", "ok"]], ["Estación Central", "Combustible", "11 5555-0190", ["Activo", "ok"]]] },
  gastos: { titulo: "Gastos", nota: "Gastos directos y generales.", columnas: ["Fecha", "Concepto", "Imputación", "Importe", "Estado"], derecha: [3],
    filas: [["28/11", "Peajes", "Servicio S-2026-0409", "$ 8.400", ["Aprobado", "ok"]], ["27/11", "Seguro mensual", "General", "$ 410.000", ["Pendiente", "aviso"]], ["26/11", "Lavado", "AB123CD", "$ 12.000", ["Rechazado", "mal"]]] },
  informes: { titulo: "Informes", nota: "Costos y rendimiento por período.", columnas: ["Informe", "Período", "Formato"],
    filas: [["Costos por vehículo", "Nov 2026", "Pantalla, CSV"], ["Costo por servicio", "Nov 2026", "Pantalla, CSV"], ["Cumplimiento preventivo", "Últimos 3 meses", "Pantalla"]] },
  "configuracion-usuarios": { titulo: "Usuarios", nota: "Altas, roles y desactivación.", columnas: ["Correo", "Rol", "Segundo factor", "Estado"],
    filas: [["admin@ejemplo.com.ar", "admin", ["Activo", "ok"], ["Activo", "ok"]], ["gerencia@ejemplo.com.ar", "gerente", ["Activo", "ok"], ["Activo", "ok"]], ["nuevo@ejemplo.com.ar", "—", ["Pendiente", "aviso"], ["Invitado", "neutro"]]] },
  "configuracion-periodos": { titulo: "Períodos", nota: "Cierre contable por mes.", columnas: ["Mes", "Estado"],
    filas: [["Noviembre 2026", ["Abierto", "aviso"]], ["Octubre 2026", ["Cerrado", "ok"]], ["Septiembre 2026", ["Cerrado", "ok"]]] },
  "configuracion-recordatorios": { titulo: "Recordatorios", nota: "Avisos automáticos por vencimiento.", columnas: ["Regla", "Anticipación", "Canal", "Estado"],
    filas: [["Documentos del vehículo", "30 días", "Aviso y correo", ["Activa", "ok"]], ["Licencia de conducir", "30 días", "Aviso y correo", ["Activa", "ok"]], ["Mantenimiento preventivo", "500 km", "Aviso", ["Activa", "ok"]]] },
};

/** href real de la navegación → ruta de la vista previa. */
export const slugDe = (href: string) => href.replace(/^\//, "").replace(/\//g, "-");
export const rutaPrevia = (href: string) => {
  const mapa: Record<string, string> = { "/": "/vista-previa", "/vehiculos": "/vista-previa/listado", "/vehiculos/nuevo": "/vista-previa/formulario" };
  if (mapa[href]) return mapa[href];
  return SECCIONES[slugDe(href)] ? `/vista-previa/${slugDe(href)}` : undefined;
};
export type { RolUsuario };
