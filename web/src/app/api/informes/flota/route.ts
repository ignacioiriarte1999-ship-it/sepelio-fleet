import { NextResponse } from "next/server";
import { obtenerSesion } from "@/lib/sesion";
import { aCsv, COLUMNAS_FLOTA, rangoMeses, respuestaCsv } from "@/modules/informes/csv";
import { informeFlota } from "@/modules/informes/queries";

export const dynamic = "force-dynamic";

/** CSV del informe de flota. Solo admin/gerente (además, la función SQL lo vuelve a verificar). */
export async function GET(request: Request) {
  const s = await obtenerSesion();
  if (!s?.perfil?.activo || s.mfaPendiente || !["admin", "gerente"].includes(s.perfil.rol)) return new NextResponse("No autorizado", { status: 403 });
  const q = new URL(request.url).searchParams;
  const rango = rangoMeses(q.get("desde") ?? undefined, q.get("hasta") ?? undefined);
  if (!rango) return new NextResponse("Período inválido", { status: 400 });
  const { filas, error } = await informeFlota(rango.desde, rango.hasta);
  if (error) return new NextResponse("No se pudo generar el informe", { status: 500 });
  return respuestaCsv(`flota_${rango.desde.slice(0, 7)}_${rango.hasta.slice(0, 7)}.csv`, aCsv(COLUMNAS_FLOTA, filas));
}
