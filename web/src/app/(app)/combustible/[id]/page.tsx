import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Seleccion, Titulo } from "@/components/ui";
import { formatoFechaHora } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { actualizarCarga, anularCarga, marcarRevisada } from "@/modules/combustible/actions";
import { obtenerCarga } from "@/modules/combustible/queries";
import { MEDIOS_PAGO, unidad } from "@/modules/combustible/schemas";
import { listarProveedores } from "@/modules/proveedores/queries";

export const dynamic = "force-dynamic";

const NOMBRE: Record<string, string> = { nafta: "nafta", gasoil: "gasoil", gnc: "GNC" };

export default async function CargaPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const perfil = await exigirRol("admin", "gerente", "operador", "chofer");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const c = await obtenerCarga(id);
  if (!c) notFound();

  const corrige = perfil.rol === "admin" || perfil.rol === "operador";
  const proveedores: [string, string][] = corrige
    ? (await listarProveedores()).filter((p) => p.activo).map((p) => [p.id, p.razon_social])
    : [];
  const u = unidad(c.combustible);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <Link href="/combustible" className="text-sm underline">← Combustible</Link>
        <Titulo accion={c.requiere_revision ? <Insignia tono="aviso">revisar</Insignia> : null}>
          {c.vehiculos?.patente ?? "—"} · {c.litros.toLocaleString("es-AR")} {u} de {NOMBRE[c.combustible] ?? c.combustible}
        </Titulo>
      </div>
      <Aviso ok={q.ok} error={q.error} />

      <dl className="grid grid-cols-2 gap-2 text-sm">
        <dt className="font-medium">Fecha</dt><dd>{formatoFechaHora(c.fecha_hora)}</dd>
        <dt className="font-medium">Chofer</dt><dd>{c.choferes ? `${c.choferes.apellido}, ${c.choferes.nombre}` : "—"}</dd>
        <dt className="font-medium">Cantidad</dt><dd>{c.litros.toLocaleString("es-AR")} {u} {c.tanque_lleno && <Insignia tono="neutro">tanque lleno</Insignia>}</dd>
        <dt className="font-medium">Precio por {u}</dt><dd>${c.precio_litro.toLocaleString("es-AR")}</dd>
        <dt className="font-medium">Importe</dt><dd><strong>${c.importe_total.toLocaleString("es-AR")}</strong></dd>
        <dt className="font-medium">Kilometraje</dt>
        <dd>{c.km === null ? <span className="opacity-60">esta carga no informó kilometraje</span> : c.km.toLocaleString("es-AR")}</dd>
        <dt className="font-medium">Proveedor</dt><dd>{c.proveedores?.razon_social ?? "—"}</dd>
        <dt className="font-medium">Comprobante</dt>
        <dd>{c.nro_comprobante ?? "—"} {c.archivo_id && <a href={`/api/archivos/${c.archivo_id}/descargar`} className="underline">ver archivo</a>}</dd>
      </dl>

      {c.requiere_revision && (
        <section className="rounded-[var(--radio)] border border-[var(--aviso)] p-3 text-sm">
          <p className="font-medium">Marcada para revisar</p>
          <p className="mt-1 text-[var(--tinta-2)]">{c.motivo_revision}</p>
          {corrige && (
            <form action={marcarRevisada.bind(null, id)} className="mt-2">
              <button className="min-h-11 underline md:min-h-0">Está bien, dar por revisada</button>
            </form>
          )}
        </section>
      )}

      {corrige && (
        <details className="rounded-[var(--radio)] border border-[var(--linea)] p-3">
          <summary className="cursor-pointer text-sm font-medium">Corregir los datos de la carga</summary>
          <p className="mb-3 mt-2 text-xs text-[var(--tinta-2)]">
            El vehículo, el chofer, la fecha, los {u}, el importe y el kilometraje no se pueden
            cambiar: son el consumo en sí, que los informes ya contaron, y el km ya quedó registrado
            en el odómetro del vehículo. Si alguno de esos está mal, anulá la carga y cargala de nuevo.
          </p>
          <form action={actualizarCarga.bind(null, id)} className="grid gap-4 sm:grid-cols-2">
            <Seleccion label="Proveedor" nombre="proveedor_id" defecto={c.proveedor_id ?? ""}
              opciones={[["", "— sin proveedor —"], ...proveedores]} />
            <Seleccion label="Medio de pago" nombre="medio_pago" defecto={c.medio_pago ?? ""}
              opciones={[["", "—"], ...MEDIOS_PAGO]} />
            <Campo label="N.º de comprobante" nombre="nro_comprobante" defecto={c.nro_comprobante} />
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="tanque_lleno" defaultChecked={c.tanque_lleno} /> Llenó el tanque
            </label>
            <div className="sm:col-span-2"><Boton>Guardar cambios</Boton></div>
          </form>
        </details>
      )}

      {corrige && (
        <section className="space-y-2 border-t border-black/10 pt-6 dark:border-white/15">
          <h2 className="text-lg font-semibold">Acciones irreversibles</h2>
          <p className="text-sm text-[var(--tinta-2)]">
            Anular la carga también anula su lectura de odómetro. No se puede deshacer.
          </p>
          <form action={anularCarga.bind(null, id)} className="flex flex-wrap items-center gap-2">
            <input name="motivo" placeholder="Motivo (mín. 5 letras)" required minLength={5} className="min-w-0 flex-1" />
            <Boton peligro>Anular carga</Boton>
          </form>
        </section>
      )}
    </div>
  );
}
