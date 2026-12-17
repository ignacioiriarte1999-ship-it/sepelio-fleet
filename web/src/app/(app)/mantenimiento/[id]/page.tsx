import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Titulo } from "@/components/ui";
import { formatoFecha, hoyAR } from "@/lib/fechas";
import { ESCRITURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { actualizarOrden, agregarItem, anularItem, anularOrden, cancelarOrden, cerrarOrden } from "@/modules/mantenimiento/actions";
import { FormOrdenEdicion } from "@/modules/mantenimiento/components/FormOrdenEdicion";
import { listarItems, obtenerOrden } from "@/modules/mantenimiento/queries";
import { listarProveedores } from "@/modules/proveedores/queries";

export const dynamic = "force-dynamic";

export default async function OrdenPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol("admin", "gerente", "operador");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const o = await obtenerOrden(id);
  if (!o) notFound();
  const items = await listarItems(id);
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  // Una orden cancelada no se corrige: no hay nada que arreglar en algo que no se hizo.
  const corregible = escribe && o.estado !== "cancelada";
  const talleres: [string, string][] = corregible
    ? (await listarProveedores()).filter((pr) => pr.activo).map((pr) => [pr.id, pr.razon_social])
    : [];
  const abierta = o.estado === "abierta" || o.estado === "en_taller";
  const sumaItems = items.reduce((a, i) => a + Number(i.subtotal), 0);
  return (
    <div className="max-w-2xl space-y-6">
      <div><Link href="/mantenimiento" className="text-sm underline">← Mantenimiento</Link>
        <Titulo accion={<Insignia tono={abierta ? "aviso" : o.estado === "cerrada" ? "ok" : "neutro"}>{o.estado.replace("_", " ")}</Insignia>}>{o.vehiculos?.patente} · {o.tipo}</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="font-medium">Descripción</dt><dd>{o.descripcion}</dd>
        <dt className="font-medium">Taller</dt><dd>{o.proveedores?.razon_social ?? "—"}</dd>
        <dt className="font-medium">Ingreso / egreso</dt><dd>{formatoFecha(o.fecha_ingreso)} / {formatoFecha(o.fecha_egreso)}</dd>
        <dt className="font-medium">Km al ingreso</dt><dd>{o.km ?? "—"}</dd>
        <dt className="font-medium">Mano de obra</dt><dd>${o.costo_mano_obra.toLocaleString("es-AR")}</dd>
        <dt className="font-medium">Repuestos</dt><dd>${o.costo_repuestos.toLocaleString("es-AR")}</dd>
        <dt className="font-medium">Comprobante</dt><dd>{o.archivo_id ? <a href={`/api/archivos/${o.archivo_id}/descargar`} className="underline">ver archivo</a> : "—"}</dd>
        <dt className="font-medium">Total</dt><dd><strong>${o.total.toLocaleString("es-AR")}</strong></dd>
      </dl>

      {corregible && (
        <details className="rounded-[var(--radio)] border border-[var(--linea)] p-3">
          <summary className="cursor-pointer text-sm font-medium">Corregir los datos de la orden</summary>
          <p className="mb-3 mt-2 text-xs text-[var(--tinta-2)]">
            El vehículo, la fecha de ingreso y el kilometraje no se pueden cambiar: el km ya quedó
            registrado en el odómetro del vehículo. Si alguno de esos está mal, anulá la orden y cargala de nuevo.
          </p>
          <FormOrdenEdicion accion={actualizarOrden.bind(null, id)} o={o} talleres={talleres} />
        </details>
      )}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Detalle de repuestos y trabajos</h2>
        <ul className="space-y-1 text-sm">
          {items.map((i) => (
            <li key={i.id} className="flex flex-wrap items-center gap-3">
              <span className="flex-1">{i.concepto} × {i.cantidad}</span><span>${Number(i.subtotal).toLocaleString("es-AR")}</span>
              {escribe && abierta && (
                <form action={anularItem.bind(null, id, i.id)} className="flex gap-1">
                  <input name="motivo" placeholder="Motivo" required minLength={5} className="w-28 rounded border border-[var(--borde-campo)] bg-transparent px-2 py-1 text-xs" />
                  <button className="text-xs underline">Anular</button>
                </form>)}
            </li>
          ))}
          {items.length === 0 && <li className="opacity-60">Sin ítems cargados.</li>}
        </ul>
        {items.length > 0 && <p className="text-xs opacity-70">Suma de ítems: ${sumaItems.toLocaleString("es-AR")} (informativo; el total de la orden es mano de obra + repuestos declarados).</p>}
        {escribe && abierta && (
          <form action={agregarItem.bind(null, id)} className="flex flex-wrap items-end gap-3">
            <Campo label="Concepto" nombre="concepto" requerido /><Campo label="Cantidad" nombre="cantidad" tipo="number" modo="decimal" paso="0.01" defecto="1" requerido />
            <Campo label="Precio unitario" nombre="precio_unitario" tipo="number" modo="decimal" paso="0.01" requerido /><Boton>Agregar</Boton>
          </form>
        )}
      </section>

      {escribe && abierta && (
        <section className="space-y-3 border-t border-black/10 pt-6 dark:border-white/15">
          <h2 className="text-lg font-semibold">Cerrar orden</h2>
          <form action={cerrarOrden.bind(null, id)} encType="multipart/form-data" className="grid gap-3 sm:grid-cols-2">
            <Campo label="Fecha de egreso" nombre="fecha_egreso" tipo="date" defecto={hoyAR()} requerido />
            <Campo label="Mano de obra final ($)" nombre="costo_mano_obra" tipo="number" modo="decimal" paso="0.01" defecto={o.costo_mano_obra} />
            <Campo label="Repuestos finales ($)" nombre="costo_repuestos" tipo="number" modo="decimal" paso="0.01" defecto={o.costo_repuestos} />
            <label className="flex flex-col gap-1 text-sm"><span>Comprobante (opcional)</span><input name="comprobante" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-sm" /></label>
            <div className="sm:col-span-2"><Boton>Cerrar y devolver el vehículo a servicio</Boton></div>
          </form>
          <form action={cancelarOrden.bind(null, id)} className="flex flex-wrap items-end gap-3"><Campo label="Cancelar orden — motivo" nombre="motivo" requerido /><Boton peligro>Cancelar</Boton></form>
        </section>
      )}
      {escribe && (
        <form action={anularOrden.bind(null, id)} className="flex flex-wrap items-end gap-3 border-t border-black/10 pt-6 dark:border-white/15">
          <Campo label="Anular (carga errónea) — motivo" nombre="motivo" requerido /><Boton peligro>Anular</Boton>
        </form>
      )}
    </div>
  );
}
