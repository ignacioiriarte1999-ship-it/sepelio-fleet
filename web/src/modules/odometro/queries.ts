import { filas } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";

export interface LecturaFila {
  id: string; km: number; fecha_hora: string; origen: "combustible" | "mantenimiento" | "asignacion" | "novedad" | "manual";
  requiere_revision: boolean; motivo_revision: string | null;
}

export async function listarLecturas(vehiculoId: string, limite = 12): Promise<LecturaFila[]> {
  const supabase = await createClient();
  const data = filas(await supabase.from("lecturas_odometro").select("id,km,fecha_hora,origen,requiere_revision,motivo_revision")
    .eq("vehiculo_id", vehiculoId).is("anulado_at", null).order("fecha_hora", { ascending: false }).order("km", { ascending: false }).limit(limite), "las lecturas del odómetro");
  return data as LecturaFila[];
}
