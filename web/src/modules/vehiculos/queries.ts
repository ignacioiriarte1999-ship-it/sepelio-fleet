import { createClient } from "@/lib/supabase/server";
import type { Vehiculo } from "@/types/database";

const COLS = "id,patente,tipo,marca,modelo,anio,vin,nro_motor,combustible,combustibles,capacidad_tanque_l,capacidad_gnc_m3,estado,fecha_alta,fecha_baja,km_actual,anulado_at";

export async function listarVehiculos(): Promise<Vehiculo[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("vehiculos").select(COLS).is("anulado_at", null).order("patente");
  return (data ?? []) as Vehiculo[];
}

export async function obtenerVehiculo(id: string): Promise<Vehiculo | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("vehiculos").select(COLS).eq("id", id).maybeSingle();
  return (data as Vehiculo | null) ?? null;
}
