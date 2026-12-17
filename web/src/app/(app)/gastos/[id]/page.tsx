import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Seleccion, Titulo } from "@/components/ui";
import { formatoFecha, formatoFechaHora } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { listarProveedores } from "@/modules/proveedores/queries";
import { actualizarGasto, anularDistribucion, anularGasto, aprobarGasto, distribuirGasto, rechazarGasto } from "@/modules/gastos/actions";
import { obtenerDistribucion, obtenerGasto } from "@/modules/gastos/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function GastoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const g = await obtenerGasto(id);
  if (!g) notFound();
  const decide = perfil.rol === "admin" || perfil.rol === "gerente";
  const dist = decide && g.tipo_gasto === "general" ? await obtenerDistribucion(id) : null;
  const vehiculos = decide && g.tipo_gasto === "general" && !dist && g.estado_aprobacion === "aprobado"
    ? (await listarVehiculos()).filter((v) => v.estado !== "baja") : [];
  const corrige = perfil.rol === "admin" || perfil.rol === "operador";
  const proveedores: [string, string][] = corrige
    ? (await listarProveedores()).filter((pr) => pr.activo).map((pr) => [pr.id, pr.razon_social])
    : [];
  const mes = g.fecha.slice(0, 7);
  const desdeDef = `${mes}-01`;
  const hastaDef = new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10);

  return (
    <div className="max-w-2xl space-y-6">
      <div><Link href="/gastos" className="text-sm underline">← Gastos</Link>
        <Titulo accion={<Insignia tono={g.estado_aprobacion === "aprobado" ? "ok" : g.estado_aprobacion === "pendiente" ? "aviso" : "mal"}>{g.estado_aprobacion}</Insignia>}>{g.descripcion}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="font-medium">Tipo</dt><dd>{g.tipo_gasto}</dd>
        <dt className="font-medium">Categoría</dt><dd>{g.categorias_gasto?.nombre}</dd>
        <dt className="font-medium">Imputación</dt><dd>{[g.vehiculos?.patente, g.servicios_funebres && `Servicio ${g.servicios_funebres.numero}`].filter(Boolean).join(" · ") || "Se distribuye (vehículos o servicios)"}</dd>
        <dt className="font-medium">Fecha</dt><dd>{formatoFecha(g.fecha)}</dd>
        <dt className="font-medium">Importe</dt><dd><strong>${g.importe.toLocaleString("es-AR")}</strong></dd>
        <dt className="font-medium">Proveedor</dt><dd>{g.proveedores?.razon_social ?? "—"}</dd>
        <dt className="font-medium">Comprobante</dt><dd>{g.nro_comprobante ?? "—"} {g.archivo_id && <a href={`/api/archivos/${g.archivo_id}/descargar`} className="underline">ver archivo</a>}</dd>
      </dl>

      {corrige && (
        <details className="rounded-[var(--radio)] border border-[var(--linea)] p-3">
          <summary className="cursor-pointer text-sm font-medium">Corregir los datos del gasto</summary>
          <p className="mb-3 mt-2 text-xs text-[var(--tinta-2)]">
            El tipo, la categoría, la fecha, el importe y la imputación no se pueden cambiar: son los
            que deciden a qué costo pertenece esta plata, y moverlos cambiaría informes ya mirados.
            Si alguno de esos está mal, anulá el gasto y cargalo de nuevo.
          </p>
          <form action={actualizarGasto.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm sm:col-span-2">
              <span className="font-medium">Descripción<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
              <input name="descripcion" defaultValue={g.descripcion} required maxLength={300} className="w-full" />
            </label>
            <Seleccion label="Proveedor" nombre="proveedor_id" defecto={g.proveedor_id ?? ""}
              opciones={[["", "— sin proveedor —"], ...proveedores]} />
            <Campo label="N.º de comprobante" nombre="nro_comprobante" defecto={g.nro_comprobante} />
            <div className="sm:col-span-2"><Boton>Guardar cambios</Boton></div>
          </form>
        </details>
      )}

      {decide && g.estado_aprobacion === "pendiente" && (
        <div className="flex gap-3">
          <form action={aprobarGasto.bind(null, id)}><Boton>Aprobar</Boton></form>
          <form action={rechazarGasto.bind(null, id)}><Boton peligro>Rechazar</Boton></form>
        </div>
      )}

      {dist && (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Distribución a {dist.destino} ({dist.criterio.replace("_", " ")}) <Insignia tono={dist.confirmada_at ? "ok" : "aviso"}>{dist.confirmada_at ? `confirmada ${formatoFechaHora(dist.confirmada_at)}` : "borrador"}</Insignia></h2>
          <p className="text-sm opacity-70">Período {formatoFecha(dist.periodo_desde)} a {formatoFecha(dist.periodo_hasta)}</p>
          <ul className="space-y-1 text-sm">
            {dist.distribucion_costo_items.filter((i) => !("anulado_at" in i && i.anulado_at)).map((i) => (
              <li key={i.vehiculo_id ?? i.servicio_id} className="flex gap-3"><span className="w-24 font-medium">{i.vehiculos?.patente ?? i.servicios_funebres?.numero}</span><span>${Number(i.importe).toLocaleString("es-AR", { minimumFractionDigits: 2 })}</span><span className="opacity-60">{Number(i.porcentaje)}%</span></li>
            ))}
          </ul>
          <form action={anularDistribucion.bind(null, id, dist.id)} className="flex flex-wrap items-end gap-3">
            <Campo label="Anular distribución — motivo" nombre="motivo" requerido /><Boton peligro>Anular distribución</Boton>
          </form>
        </section>
      )}

      {decide && g.tipo_gasto === "general" && !dist && g.estado_aprobacion === "aprobado" && (
        <section className="space-y-3 border-t border-black/10 pt-6 dark:border-white/15">
          <h2 className="text-lg font-semibold">Distribuir entre vehículos</h2>
          <form action={distribuirGasto.bind(null, id)} className="grid gap-3 sm:grid-cols-2">
            <Seleccion label="Distribuir entre" nombre="destino" opciones={[["vehiculos", "Vehículos"], ["servicios", "Servicios finalizados del período"]]} />
            <Seleccion label="Criterio" nombre="criterio" opciones={[["partes_iguales", "Partes iguales"], ["por_km", "Proporcional a los km del período"], ["manual", "Manual entre vehículos (completar importes abajo)"]]} />
            <Campo label="Desde" nombre="desde" tipo="date" defecto={desdeDef} requerido />
            <Campo label="Hasta" nombre="hasta" tipo="date" defecto={hastaDef} requerido />
            <details className="sm:col-span-2 text-sm"><summary className="cursor-pointer">Importes manuales (solo si el criterio es «manual»; deben sumar ${g.importe.toLocaleString("es-AR")})</summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">{vehiculos.map((v) => <Campo key={v.id} label={v.patente} nombre={`imp_${v.id}`} tipo="number" modo="decimal" paso="0.01" />)}</div></details>
            <div className="sm:col-span-2"><Boton>Distribuir y confirmar</Boton></div>
          </form>
          <p className="text-xs opacity-60">El reparto es exacto al centavo. Solo los gastos aprobados con distribución confirmada suman a los costos por vehículo.</p>
        </section>
      )}

      {decide && (
        <form action={anularGasto.bind(null, id)} className="flex flex-wrap items-end gap-3 border-t border-black/10 pt-6 dark:border-white/15">
          <Campo label="Anular gasto — motivo" nombre="motivo" requerido /><Boton peligro>Anular</Boton>
        </form>
      )}
    </div>
  );
}
