import { notFound } from "next/navigation";
import type { DatosTablero } from "@/components/tablero/TableroVista";
import type { RolUsuario } from "@/types/database";

/** La vista previa existe solo en desarrollo: en producción responde 404 (y el proxy tampoco la deja pasar sin sesión). */
export function exigirDesarrollo() {
  if (process.env.NODE_ENV === "production") notFound();
}

export const ROLES: RolUsuario[] = ["admin", "gerente", "operador", "consulta", "chofer"];
export const rolDe = (v: string | undefined): RolUsuario => (ROLES.includes(v as RolUsuario) ? (v as RolUsuario) : "admin");

// Datos de MUESTRA para ver el diseño sin base de datos. No son datos reales.
export const tableroDeMuestra = (rol: RolUsuario, vacio = false): DatosTablero => ({
  rol, hoy: "2026-11-30", cumplimientoPct: vacio ? null : 72.5,
  resumen: vacio
    ? { vehiculos_activos: 11, vehiculos_en_taller: 0, vehiculos_fuera_servicio: 0, ordenes_abiertas: 0, docs_vencidos: 0, docs_por_vencer: 0, licencias_vencidas: 0, licencias_por_vencer: 0, novedades_abiertas: 0, novedades_criticas: 0, gastos_pendientes: 0, lecturas_a_revisar: 0, cargas_a_revisar: 0, servicios_hoy: 0, servicios_proximos: 0 }
    : { vehiculos_activos: 11, vehiculos_en_taller: 2, vehiculos_fuera_servicio: 1, ordenes_abiertas: 2, docs_vencidos: 2, docs_por_vencer: 5, licencias_vencidas: 1, licencias_por_vencer: 2, novedades_abiertas: 4, novedades_criticas: 1, gastos_pendientes: 3, lecturas_a_revisar: 1, cargas_a_revisar: 2, servicios_hoy: 2, servicios_proximos: 4 },
  finanzas: rol === "admin" || rol === "gerente"
    ? { mes: "2026-11", total: 18450320.5, previo: 17120000, variacion: 7.8, costoPorKm: 412.35, kmRecorridos: 44742, kmPorLitro: 6.84, disponibilidad: 91.7 }
    : null,
});

export const vehiculosDeMuestra = [
  { id: "1", patente: "AB123CD", tipo: "Coche fúnebre", unidad: "Mercedes-Benz Sprinter", km: 84210, estado: "activo" },
  { id: "2", patente: "AC456EF", tipo: "Coche fúnebre", unidad: "Ford Transit", km: 112480, estado: "activo" },
  { id: "3", patente: "AD789GH", tipo: "Unidad de traslado", unidad: "Renault Master", km: 67390, estado: "en_taller" },
  { id: "4", patente: "AE012IJ", tipo: "Camioneta", unidad: "Toyota Hilux", km: 53120, estado: "activo" },
  { id: "5", patente: "AF345KL", tipo: "Administrativo", unidad: "Volkswagen Voyage", km: 38905, estado: "activo" },
  { id: "6", patente: "AG678MN", tipo: "Coche fúnebre", unidad: "Mercedes-Benz Sprinter", km: 131770, estado: "fuera_de_servicio" },
  { id: "7", patente: "AH901OP", tipo: "Unidad de traslado", unidad: "Fiat Ducato", km: 91460, estado: "en_taller" },
  { id: "8", patente: "AI234QR", tipo: "Camioneta", unidad: "Ford Ranger", km: 29840, estado: "activo" },
] as const;
