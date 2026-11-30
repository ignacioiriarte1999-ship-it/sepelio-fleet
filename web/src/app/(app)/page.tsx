import { InicioChofer, TableroVista, type DatosTablero } from "@/components/tablero/TableroVista";
import { hoyAR } from "@/lib/fechas";
import { mesDe, totalesFlota, variacionPct } from "@/lib/kpi";
import { exigirRol, obtenerSesion } from "@/lib/sesion";
import { cumplimientoPreventivo, informeFlota, resumenOperativo } from "@/modules/informes/queries";
import { contarNoLeidas } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const s = await obtenerSesion();
  if (!s?.perfil?.activo) {
    return <div className="space-y-2"><h1 className="text-[1.65rem]">Cuenta pendiente</h1><p className="text-sm text-[var(--tinta-2)]">Tu cuenta todavía no está activa. Pedile a un administrador que la habilite y asigne tu rol.</p></div>;
  }
  const perfil = await exigirRol();
  if (perfil.rol === "chofer") return <InicioChofer sinLeer={await contarNoLeidas()} />;

  const verFinanzas = perfil.rol === "admin" || perfil.rol === "gerente";
  const hoy = hoyAR();
  const actual = mesDe(hoy, 0), previo = mesDe(hoy, 1);
  const [r, ahora, antes, cumpl] = await Promise.all([
    resumenOperativo(),
    verFinanzas ? informeFlota(`${actual}-01`, `${actual}-01`) : Promise.resolve(null),
    verFinanzas ? informeFlota(`${previo}-01`, `${previo}-01`) : Promise.resolve(null),
    perfil.rol !== "consulta" ? cumplimientoPreventivo(`${mesDe(hoy, 2)}-01`, `${actual}-01`) : Promise.resolve(null),
  ]);
  if (!r) return <p className="text-sm">No se pudo cargar el tablero. Probá de nuevo en un momento.</p>;

  const tA = ahora && !ahora.error ? totalesFlota(ahora.filas) : null;
  const tP = antes && !antes.error && antes.filas.length > 0 ? totalesFlota(antes.filas) : null;
  const datos: DatosTablero = {
    rol: perfil.rol, hoy, resumen: r, cumplimientoPct: cumpl?.pct ?? null,
    finanzas: tA ? {
      mes: actual, total: tA.costo_total, previo: tP?.costo_total ?? null, variacion: tP ? variacionPct(tA.costo_total, tP.costo_total) : null,
      costoPorKm: tA.costo_por_km, kmRecorridos: tA.km_recorridos, kmPorLitro: tA.km_por_litro, disponibilidad: tA.disponibilidad_pct,
    } : null,
  };
  return <TableroVista datos={datos} />;
}
