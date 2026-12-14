import { filas } from "@/lib/lectura";
import { createClient } from "@/lib/supabase/server";

/**
 * Estado de cada período contable, por mes (`AAAA-MM-01`). Un mes sin fila nunca se cerró.
 * Solo el admin ve y toca esta tabla; la autoridad es RLS.
 */
export async function estadoDePeriodos(): Promise<Map<string, "abierto" | "cerrado">> {
  const supabase = await createClient();
  const data = filas(await supabase.from("periodos_contables").select("periodo,estado"), "los períodos contables");
  return new Map(data.map((r: { periodo: string; estado: string }) => [r.periodo, r.estado as "abierto" | "cerrado"]));
}
