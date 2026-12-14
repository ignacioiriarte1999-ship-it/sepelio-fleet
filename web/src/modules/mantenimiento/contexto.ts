"use server";
import { z } from "zod";
import { hoyAR } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import type { TipoVehiculo } from "@/types/database";
import { anticipacionDeReglas, calcularVencimiento, porUrgencia, type ReglaAviso, type Vencimiento } from "./vencimiento";

export interface PlanDelVehiculo {
  id: string; tarea: string; propio: boolean;
  intervalo_km: number | null; intervalo_dias: number | null;
  ultimo: { fecha: string; km: number | null } | null;
  venc: Vencimiento;
}

/** Lo que el formulario de orden completa o muestra al elegir el vehículo. */
export interface ContextoVehiculo {
  vehiculo: { id: string; patente: string; tipo: TipoVehiculo; marca: string; modelo: string; anio: number | null; km_actual: number; estado: string };
  ordenAbierta: { id: string; fecha_ingreso: string; descripcion: string } | null;
  ultimaOrden: { fecha_ingreso: string; descripcion: string; taller: string | null } | null;
  /** Taller de la última orden que tuvo uno. */
  tallerSugerido: string | null;
  planes: PlanDelVehiculo[];
}

interface OrdenFila {
  id: string; plan_id: string | null; estado: string; fecha_ingreso: string; fecha_egreso: string | null;
  km: number | null; descripcion: string; proveedor_id: string | null; proveedores: { razon_social: string } | null;
}

/** Fin del día en Argentina (como `fin_de_dia` en la base): hasta dónde mirar el odómetro de un service sin km. */
const finDeDia = (fecha: string) => `${fecha}T23:59:59-03:00`;

export async function contextoVehiculo(vehiculoId: string): Promise<ContextoVehiculo | null> {
  await exigirRol("admin", "operador");
  if (!z.string().uuid().safeParse(vehiculoId).success) return null;
  const supabase = await createClient();

  const { data: v } = await supabase.from("vehiculos").select("id,patente,tipo,marca,modelo,anio,km_actual,estado,fecha_alta")
    .eq("id", vehiculoId).is("anulado_at", null).maybeSingle();
  if (!v) return null;

  const [planesR, ordenesR, primeraR, reglasR] = await Promise.all([
    supabase.from("planes_mantenimiento").select("id,vehiculo_id,tarea,intervalo_km,intervalo_dias")
      .eq("activo", true).is("anulado_at", null)
      .or(`vehiculo_id.eq.${v.id},and(vehiculo_id.is.null,tipo_vehiculo.eq.${v.tipo})`).order("tarea"),
    supabase.from("ordenes_mantenimiento").select("id,plan_id,estado,fecha_ingreso,fecha_egreso,km,descripcion,proveedor_id,proveedores(razon_social)")
      .eq("vehiculo_id", v.id).is("anulado_at", null)
      .order("fecha_ingreso", { ascending: false }).order("creado_at", { ascending: false }).limit(300),
    supabase.from("lecturas_odometro").select("km").eq("vehiculo_id", v.id).is("anulado_at", null)
      .order("km", { ascending: true }).limit(1).maybeSingle(),
    // Con qué anticipación avisa hoy el sistema: lo decide el admin en /configuracion/recordatorios.
    supabase.from("recordatorio_reglas").select("base,anticipaciones_dias,anticipacion_km")
      .eq("tipo_objeto", "plan_mantenimiento").eq("activa", true).is("anulado_at", null),
  ]);
  const ordenes = (ordenesR.data ?? []) as OrdenFila[]; // `total` es calculada; ver mantenimiento/queries.ts.
  const planes = (planesR.data ?? []) as { id: string; vehiculo_id: string | null; tarea: string; intervalo_km: number | null; intervalo_dias: number | null }[];
  const kmInicial = (primeraR.data as { km: number } | null)?.km ?? null;
  const anticipacion = anticipacionDeReglas((reglasR.data ?? []) as ReglaAviso[]);

  // Último service cerrado de cada plan (por fecha de egreso, como el motor de recordatorios).
  const cerradas = ordenes.filter((o) => o.estado === "cerrada" && o.plan_id && o.fecha_egreso)
    .sort((a, b) => (b.fecha_egreso! < a.fecha_egreso! ? -1 : b.fecha_egreso! > a.fecha_egreso! ? 1 : 0));
  const hoy = hoyAR();
  const planesDelVehiculo = await Promise.all(planes.map(async (p): Promise<PlanDelVehiculo> => {
    const ult = cerradas.find((o) => o.plan_id === p.id) ?? null;
    let ultKm = ult?.km ?? null;
    if (ult && ultKm == null) {
      const { data } = await supabase.from("lecturas_odometro").select("km").eq("vehiculo_id", v.id).is("anulado_at", null)
        .lte("fecha_hora", finDeDia(ult.fecha_egreso!)).order("km", { ascending: false }).limit(1).maybeSingle();
      ultKm = (data as { km: number } | null)?.km ?? 0;
    }
    const venc = calcularVencimiento(p, { ultFecha: ult?.fecha_egreso ?? null, ultKm, fechaAlta: v.fecha_alta, kmInicial, kmActual: v.km_actual }, hoy, anticipacion);
    return { id: p.id, tarea: p.tarea, propio: p.vehiculo_id === v.id, intervalo_km: p.intervalo_km, intervalo_dias: p.intervalo_dias,
      ultimo: ult ? { fecha: ult.fecha_egreso!, km: ultKm } : null, venc };
  }));

  const abierta = ordenes.find((o) => o.estado === "abierta" || o.estado === "en_taller") ?? null;
  const ultima = ordenes.find((o) => o.estado !== "cancelada") ?? null;
  return {
    vehiculo: { id: v.id, patente: v.patente, tipo: v.tipo, marca: v.marca, modelo: v.modelo, anio: v.anio, km_actual: v.km_actual, estado: v.estado },
    ordenAbierta: abierta ? { id: abierta.id, fecha_ingreso: abierta.fecha_ingreso, descripcion: abierta.descripcion } : null,
    ultimaOrden: ultima ? { fecha_ingreso: ultima.fecha_ingreso, descripcion: ultima.descripcion, taller: ultima.proveedores?.razon_social ?? null } : null,
    tallerSugerido: ordenes.find((o) => o.proveedor_id && o.estado !== "cancelada")?.proveedor_id ?? null,
    planes: planesDelVehiculo.sort(porUrgencia),
  };
}
