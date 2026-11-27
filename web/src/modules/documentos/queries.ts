import { createClient } from "@/lib/supabase/server";
import type { Documento } from "@/types/database";

const COLS = "id,vehiculo_id,chofer_id,tipo,numero,emision,vencimiento,archivo_id,vigente,reemplaza_a,clasificacion,anulado_at";

export async function listarDocumentos(entidad: "vehiculo" | "chofer", id: string): Promise<Documento[]> {
  const supabase = await createClient();
  const col = entidad === "vehiculo" ? "vehiculo_id" : "chofer_id";
  const { data } = await supabase.from("documentos").select(COLS).eq(col, id).is("anulado_at", null)
    .order("vigente", { ascending: false }).order("vencimiento", { ascending: false, nullsFirst: false });
  return (data ?? []) as Documento[];
}
