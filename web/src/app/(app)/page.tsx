import Link from "next/link";
import { Insignia } from "@/components/ui";
import { Tarjeta } from "@/components/Tarjeta";
import { hoyAR } from "@/lib/fechas";
import { decimal, entero, mesDe, moneda, totalesFlota, variacionPct } from "@/lib/kpi";
import { exigirRol, obtenerSesion } from "@/lib/sesion";
import { cumplimientoPreventivo, informeFlota, resumenOperativo } from "@/modules/informes/queries";
import { contarNoLeidas } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";

export default async function Inicio() {
  const s = await obtenerSesion();
  if (!s?.perfil?.activo) {
    return <div className="space-y-2"><h1 className="text-xl font-semibold">Inicio</h1><p className="text-sm">Tu cuenta está pendiente de activación por un administrador.</p></div>;
  }
  const perfil = await exigirRol();
  const rol = perfil.rol;

  // Choferes: acciones rápidas, sin datos de la flota.
  if (rol === "chofer") {
    const sinLeer = await contarNoLeidas();
    return (
      <div className="space-y-4">
        <h1 className="text-xl font-semibold">Hola</h1>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
          <Tarjeta titulo="Cargar combustible" valor="Registrar carga" href="/combustible/nueva" />
          <Tarjeta titulo="Reportar" valor="Nueva novedad" href="/novedades/nueva" />
          <Tarjeta titulo="Mis servicios" valor="Ver" href="/servicios" />
          <Tarjeta titulo="Mis asignaciones" valor="Ver" href="/asignaciones" detalle={sinLeer > 0 ? `${sinLeer} aviso(s) sin leer` : undefined} />
        </div>
      </div>
    );
  }

  const verFinanzas = rol === "admin" || rol === "gerente";
  const hoy = hoyAR();
  const actual = `${mesDe(hoy, 0)}-01`;
  const previo = `${mesDe(hoy, 1)}-01`;
  const [r, ahora, antes, cumpl] = await Promise.all([
    resumenOperativo(),
    verFinanzas ? informeFlota(actual, actual) : Promise.resolve(null),
    verFinanzas ? informeFlota(previo, previo) : Promise.resolve(null),
    rol !== "consulta" ? cumplimientoPreventivo(`${mesDe(hoy, 2)}-01`, actual) : Promise.resolve(null),
  ]);
  const tA = ahora && !ahora.error ? totalesFlota(ahora.filas) : null;
  const tP = antes && !antes.error ? totalesFlota(antes.filas) : null;
  const variacion = tA && tP ? variacionPct(tA.costo_total, tP.costo_total) : null;
  const mesTxt = mesDe(hoy, 0);

  return (
    <div className="space-y-8">
      <h1 className="text-xl font-semibold">Tablero</h1>

      {r && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide opacity-70">Flota hoy</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <Tarjeta titulo="Vehículos activos" valor={entero(r.vehiculos_activos)} href="/vehiculos" tono="ok" />
            <Tarjeta titulo="En taller" valor={entero(r.vehiculos_en_taller)} detalle={`${entero(r.ordenes_abiertas)} orden(es) abierta(s)`} href="/mantenimiento" tono={r.vehiculos_en_taller > 0 ? "aviso" : "neutro"} />
            <Tarjeta titulo="Fuera de servicio" valor={entero(r.vehiculos_fuera_servicio)} href="/vehiculos" tono={r.vehiculos_fuera_servicio > 0 ? "aviso" : "neutro"} />
            <Tarjeta titulo="Servicios hoy" valor={entero(r.servicios_hoy)} detalle={`${entero(r.servicios_proximos)} en los próximos 7 días`} href="/servicios?estado=programado" tono={r.servicios_hoy > 0 ? "aviso" : "neutro"} />
            <Tarjeta titulo="Novedades abiertas" valor={entero(r.novedades_abiertas)} detalle={r.novedades_criticas > 0 ? `${r.novedades_criticas} de severidad alta o crítica` : "ninguna crítica"} href="/novedades?estado=abierta" tono={r.novedades_criticas > 0 ? "mal" : "neutro"} />
          </div>
        </section>
      )}

      {r && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide opacity-70">Vencimientos</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tarjeta titulo="Documentos vencidos" valor={entero(r.docs_vencidos)} href="/vehiculos" tono={r.docs_vencidos > 0 ? "mal" : "ok"} />
            <Tarjeta titulo="Documentos por vencer (30 d)" valor={entero(r.docs_por_vencer)} href="/vehiculos" tono={r.docs_por_vencer > 0 ? "aviso" : "ok"} />
            <Tarjeta titulo="Licencias vencidas" valor={entero(r.licencias_vencidas)} href="/choferes" tono={r.licencias_vencidas > 0 ? "mal" : "ok"} />
            <Tarjeta titulo="Licencias por vencer (30 d)" valor={entero(r.licencias_por_vencer)} href="/choferes" tono={r.licencias_por_vencer > 0 ? "aviso" : "ok"} />
          </div>
        </section>
      )}

      {tA && (
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide opacity-70">Costos de {mesTxt} <Insignia tono="neutro">mes en curso</Insignia></h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Tarjeta titulo="Costo total" valor={moneda(tA.costo_total)}
              detalle={variacion === null ? "sin mes anterior para comparar" : `${variacion > 0 ? "+" : ""}${decimal(variacion)} % vs. mes anterior (${moneda(tP?.costo_total ?? 0)})`}
              href={`/informes/flota?desde=${mesTxt}&hasta=${mesTxt}`} />
            <Tarjeta titulo="Costo por km" valor={tA.costo_por_km === null ? "—" : moneda(tA.costo_por_km)} detalle={`${entero(tA.km_recorridos)} km recorridos`} href={`/informes/flota?desde=${mesTxt}&hasta=${mesTxt}`} />
            <Tarjeta titulo="Rendimiento" valor={tA.km_por_litro === null ? "—" : `${decimal(tA.km_por_litro, 2)} km/l`} detalle="tanque lleno a tanque lleno" href={`/informes/flota?desde=${mesTxt}&hasta=${mesTxt}`} />
            <Tarjeta titulo="Disponibilidad" valor={tA.disponibilidad_pct === null ? "—" : `${decimal(tA.disponibilidad_pct)} %`} detalle="días fuera de taller" tono={tA.disponibilidad_pct !== null && tA.disponibilidad_pct < 90 ? "aviso" : "neutro"} href={`/informes/flota?desde=${mesTxt}&hasta=${mesTxt}`} />
          </div>
        </section>
      )}

      {r && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide opacity-70">Para revisar</h2>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {rol !== "consulta" && <Tarjeta titulo="Gastos por aprobar" valor={entero(r.gastos_pendientes)} href="/gastos?estado=pendiente" tono={r.gastos_pendientes > 0 ? "aviso" : "ok"} />}
            {rol !== "consulta" && <Tarjeta titulo="Cargas a revisar" valor={entero(r.cargas_a_revisar)} detalle="km sospechoso o litros > tanque" href="/combustible" tono={r.cargas_a_revisar > 0 ? "aviso" : "ok"} />}
            {rol !== "consulta" && <Tarjeta titulo="Lecturas de km a revisar" valor={entero(r.lecturas_a_revisar)} tono={r.lecturas_a_revisar > 0 ? "aviso" : "ok"} detalle="en la ficha de cada vehículo" />}
            {cumpl && <Tarjeta titulo="Mantenimiento preventivo" valor={cumpl.pct === null ? "—" : `${decimal(cumpl.pct)} %`} detalle={`${cumpl.a_tiempo} a tiempo · ${cumpl.vencidos} vencido(s) · últimos 3 meses`} href="/mantenimiento/planes" tono={cumpl.pct !== null && cumpl.pct < 80 ? "aviso" : "neutro"} />}
          </div>
        </section>
      )}

      {verFinanzas && <p className="text-sm"><Link href="/informes" className="underline">Ver informes completos y exportar →</Link></p>}
      <p className="text-xs opacity-60">Cada número se calcula en la base de datos y se puede rastrear hasta sus registros desde Informes.</p>
    </div>
  );
}
