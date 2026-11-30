import type { ResumenOperativo } from "@/modules/informes/queries";
import type { RolUsuario } from "@/types/database";

/** «1 documento» / «3 documentos». */
export const plural = (n: number, singular: string, plural: string) => `${n.toLocaleString("es-AR")} ${n === 1 ? singular : plural}`;
/** Solo la palabra en la forma correcta («documento» / «documentos»): la cifra se muestra aparte, en grande. */
export const forma = (n: number, singular: string, plural: string) => (n === 1 ? singular : plural);

export type TonoAgenda = "mal" | "aviso" | "neutro";
export interface ItemAgenda { clave: string; tono: TonoAgenda; texto: string; href: string; cantidad: number; valor: string }

const ORDEN: Record<TonoAgenda, number> = { mal: 0, aviso: 1, neutro: 2 };

/**
 * «Para atender hoy»: lo que requiere una acción, de lo más urgente a lo informativo. Solo aparece lo que tiene cantidad > 0
 * y lo que el rol puede resolver: «consulta» solo mira (sin aprobaciones ni revisiones) y las aprobaciones de gastos son de admin y gerente.
 */
export function construirAgenda(r: ResumenOperativo, rol: RolUsuario, cumplimientoPct: number | null = null): ItemAgenda[] {
  const puedeActuar = rol !== "consulta";
  const puedeAprobar = rol === "admin" || rol === "gerente";
  const item = (clave: string, tono: TonoAgenda, cantidad: number, texto: string, href: string, valor = cantidad.toLocaleString("es-AR")): ItemAgenda | null =>
    cantidad > 0 ? { clave, tono, cantidad, texto, href, valor } : null;
  const items: (ItemAgenda | null)[] = [
    item("docs-venc", "mal", r.docs_vencidos, forma(r.docs_vencidos, "documento vencido", "documentos vencidos"), "/vehiculos"),
    item("lic-venc", "mal", r.licencias_vencidas, forma(r.licencias_vencidas, "licencia de conducir vencida", "licencias de conducir vencidas"), "/choferes"),
    item("nov-crit", "mal", r.novedades_criticas, `${forma(r.novedades_criticas, "novedad de severidad alta o crítica", "novedades de severidad alta o crítica")} sin resolver`, "/novedades?estado=abierta"),
    item("srv-hoy", "neutro", r.servicios_hoy, `${forma(r.servicios_hoy, "servicio programado", "servicios programados")} para hoy`, "/servicios?estado=programado"),
    item("docs-prox", "aviso", r.docs_por_vencer, `${forma(r.docs_por_vencer, "documento vence", "documentos vencen")} en los próximos 30 días`, "/vehiculos"),
    item("lic-prox", "aviso", r.licencias_por_vencer, `${forma(r.licencias_por_vencer, "licencia vence", "licencias vencen")} en los próximos 30 días`, "/choferes"),
    puedeAprobar ? item("gastos", "aviso", r.gastos_pendientes, `${forma(r.gastos_pendientes, "gasto espera", "gastos esperan")} aprobación`, "/gastos?estado=pendiente") : null,
    puedeActuar ? item("cargas", "aviso", r.cargas_a_revisar, `${forma(r.cargas_a_revisar, "carga de combustible para revisar", "cargas de combustible para revisar")} (km sospechoso o litros mayores al tanque)`, "/combustible") : null,
    puedeActuar ? item("lecturas", "aviso", r.lecturas_a_revisar, forma(r.lecturas_a_revisar, "lectura de kilometraje para revisar", "lecturas de kilometraje para revisar"), "/vehiculos") : null,
    puedeActuar && cumplimientoPct !== null && cumplimientoPct < 80
      ? item("prev", "aviso", 1, "de los mantenimientos preventivos se hicieron a tiempo en los últimos 3 meses", "/mantenimiento/planes", `${cumplimientoPct.toLocaleString("es-AR", { maximumFractionDigits: 1 })} %`) : null,
  ];
  return items.filter((i): i is ItemAgenda => i !== null).sort((a, b) => ORDEN[a.tono] - ORDEN[b.tono]);
}

/** Proporciones de la barra de estado de la flota (mínimo 1 punto para que un segmento chico siga visible). */
export function segmentosFlota(r: Pick<ResumenOperativo, "vehiculos_activos" | "vehiculos_en_taller" | "vehiculos_fuera_servicio">) {
  const total = r.vehiculos_activos + r.vehiculos_en_taller + r.vehiculos_fuera_servicio;
  const seg = (clave: string, etiqueta: string, cantidad: number, color: string) => ({ clave, etiqueta, cantidad, color, flex: Math.max(cantidad, 0) });
  return { total, segmentos: [
    seg("activos", "Activos", r.vehiculos_activos, "var(--ok)"),
    seg("taller", "En taller", r.vehiculos_en_taller, "var(--aviso)"),
    seg("fuera", "Fuera de servicio", r.vehiculos_fuera_servicio, "var(--neutro)"),
  ].filter((s) => s.cantidad > 0) };
}
