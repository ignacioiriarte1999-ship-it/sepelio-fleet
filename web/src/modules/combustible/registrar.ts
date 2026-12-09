import "server-only";
import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mensajeDeError } from "@/lib/acciones";
import { cargaSchema } from "./schemas";

export type ResultadoCarga = { ok: true; id: string; aviso: string | null } | { ok: false; error: string; estado: 422 | 400 | 403 };

/**
 * Registra una carga con las mismas reglas para la pantalla y la cola sin conexión.
 * `miChoferId` lo resuelve quien llama (solo para el rol chofer, que carga siempre a su nombre).
 * La clave `id_cliente` hace el reintento idempotente: repetirla devuelve la misma carga.
 */
export async function registrarCargaCore(
  supabase: SupabaseClient,
  entrada: unknown,
  o: { rolChofer: boolean; miChoferId: string | null },
): Promise<ResultadoCarga> {
  const p = cargaSchema.safeParse(entrada);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos", estado: 400 };
  const d = p.data;
  let choferId = d.chofer_id;
  if (o.rolChofer) {
    if (!o.miChoferId) return { ok: false, error: "Tu usuario no está vinculado a una ficha de chofer. Avisá a un administrador.", estado: 403 };
    choferId = o.miChoferId;                                              // se ignora lo que mande el cliente
  }
  const { data: id, error } = await supabase.rpc("registrar_carga", {
    p_request_id: randomUUID(), p_vehiculo: d.vehiculo_id, p_chofer: choferId, p_fecha: d.fecha_hora,
    p_litros: d.litros, p_precio: d.precio_litro, p_importe: d.importe_total, p_km: d.km,
    p_lleno: d.tanque_lleno, p_proveedor: d.proveedor_id, p_medio: d.medio_pago, p_comprobante: d.nro_comprobante, p_id_cliente: d.id_cliente,
    p_combustible: d.combustible,
  });
  if (error) return { ok: false, error: mensajeDeError(error), estado: 422 };
  const { data: c } = await supabase.from("cargas_combustible").select("requiere_revision,motivo_revision").eq("id", id as string).maybeSingle();
  const marca = c as { requiere_revision: boolean; motivo_revision: string | null } | null;
  return { ok: true, id: id as string, aviso: marca?.requiere_revision ? `Carga registrada, pero queda para revisión: ${marca.motivo_revision}` : null };
}
