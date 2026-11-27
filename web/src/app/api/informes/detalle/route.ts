import { NextResponse } from "next/server";
import { z } from "zod";
import { obtenerSesion } from "@/lib/sesion";
import { aCsv, columnasDetalle, rangoMeses, respuestaCsv } from "@/modules/informes/csv";
import { detalleCostos, patentesPorId, TIPOS_COSTO } from "@/modules/informes/queries";

export const dynamic = "force-dynamic";

/** CSV del detalle de costos (cada importe con su registro de origen). Solo admin/gerente. */
export async function GET(request: Request) {
  const s = await obtenerSesion();
  if (!s?.perfil?.activo || s.mfaPendiente || !["admin", "gerente"].includes(s.perfil.rol)) return new NextResponse("No autorizado", { status: 403 });
  const q = new URL(request.url).searchParams;
  const rango = rangoMeses(q.get("desde") ?? undefined, q.get("hasta") ?? undefined);
  if (!rango) return new NextResponse("Período inválido", { status: 400 });
  const v = q.get("vehiculo"), t = q.get("tipo");
  const vehiculoId = v && z.string().uuid().safeParse(v).success ? v : null;
  const tipo = t && (TIPOS_COSTO as readonly string[]).includes(t) ? t : null;
  const filas = await detalleCostos({ desde: rango.desde, hasta: rango.hasta, vehiculoId, tipo });
  const patentes = await patentesPorId(filas.map((f) => f.vehiculo_id));
  return respuestaCsv(`detalle-costos_${rango.desde.slice(0, 7)}_${rango.hasta.slice(0, 7)}.csv`, aCsv(columnasDetalle(patentes), filas));
}
