import { createClient } from "@/lib/supabase/server";
import type { Proveedor } from "@/types/database";

const COLS = "id,razon_social,cuit,tipo,contacto,telefono,email,activo,anulado_at";

export async function listarProveedores(): Promise<Proveedor[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("proveedores").select(COLS).is("anulado_at", null).order("razon_social");
  return (data ?? []) as Proveedor[];
}

export async function obtenerProveedor(id: string): Promise<Proveedor | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("proveedores").select(COLS).eq("id", id).maybeSingle();
  return (data as Proveedor | null) ?? null;
}
