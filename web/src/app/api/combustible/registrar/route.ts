import { NextResponse } from "next/server";
import { pedidoDelMismoSitio } from "@/lib/origen";
import { obtenerMiChoferId, obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";
import { registrarCargaCore } from "@/modules/combustible/registrar";

export const dynamic = "force-dynamic";
const MAX_BYTES = 10_000;

/**
 * Alta de carga desde la pantalla y desde la cola sin conexión. Idempotente por `id_cliente`.
 * 401 = sin sesión (la cola conserva la carga) · 403 = sin permiso · 400/422 = rechazada (la cola NO reintenta) · 5xx = reintentable.
 */
export async function POST(request: Request) {
  if (!pedidoDelMismoSitio(request)) return NextResponse.json({ ok: false, error: "Pedido no permitido" }, { status: 403 });
  const s = await obtenerSesion();
  if (!s) return NextResponse.json({ ok: false, error: "Sesión vencida" }, { status: 401 });
  const perfil = s.perfil;
  if (!perfil?.activo || s.mfaPendiente || s.debeCambiarClave || !["admin", "operador", "chofer"].includes(perfil.rol)) return NextResponse.json({ ok: false, error: "Sin permiso" }, { status: 403 });

  const crudo = await request.text();
  if (crudo.length > MAX_BYTES) return NextResponse.json({ ok: false, error: "Pedido demasiado grande" }, { status: 413 });
  let cuerpo: unknown;
  try { cuerpo = JSON.parse(crudo); } catch { return NextResponse.json({ ok: false, error: "JSON inválido" }, { status: 400 }); }
  if (typeof cuerpo !== "object" || cuerpo === null || Array.isArray(cuerpo)) return NextResponse.json({ ok: false, error: "Datos inválidos" }, { status: 400 });

  try {
    const supabase = await createClient();
    const r = await registrarCargaCore(supabase, cuerpo, { rolChofer: perfil.rol === "chofer", miChoferId: perfil.rol === "chofer" ? await obtenerMiChoferId() : null });
    return r.ok ? NextResponse.json({ ok: true, id: r.id, aviso: r.aviso }) : NextResponse.json({ ok: false, error: r.error }, { status: r.estado });
  } catch (err) {
    console.error("[combustible/registrar]", err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, error: "Error del servidor" }, { status: 500 });
  }
}
