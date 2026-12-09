import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Aviso, Boton, Campo, Insignia, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarRendimiento } from "@/modules/combustible/queries";
import { SeccionOdometro } from "@/modules/odometro/components/SeccionOdometro";
import { listarLecturas } from "@/modules/odometro/queries";
import { listarDocumentos } from "@/modules/documentos/queries";
import { SeccionDocumentos } from "@/modules/documentos/components/SeccionDocumentos";
import { actualizarVehiculo, anularVehiculo, darDeBajaVehiculo } from "@/modules/vehiculos/actions";
import { FormVehiculo } from "@/modules/vehiculos/components/FormVehiculo";
import { obtenerVehiculo } from "@/modules/vehiculos/queries";
import { nombreCombustibles } from "@/modules/vehiculos/schemas";

export const dynamic = "force-dynamic";

export default async function VehiculoPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const q = await searchParams;
  const v = await obtenerVehiculo(id);
  if (!v || v.anulado_at) notFound();
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  const documentos = await listarDocumentos("vehiculo", id);
  const lecturas = await listarLecturas(id);
  const rendimiento = perfil.rol === "consulta" ? [] : await listarRendimiento(id);
  const editable = escribe && v.estado !== "baja";

  return (
    <div className="space-y-8">
      <div>
        <Link href="/vehiculos" className="text-sm underline">← Vehículos</Link>
        <Titulo accion={<Insignia tono={v.estado === "activo" ? "ok" : v.estado === "baja" ? "mal" : "aviso"}>{v.estado.replace(/_/g, " ")}</Insignia>}>{v.patente} · {v.marca} {v.modelo}</Titulo>
        <p className="text-sm">Kilometraje actual: <strong>{v.km_actual.toLocaleString("es-AR")} km</strong> <span className="opacity-60">(se actualiza solo con lecturas de odómetro)</span></p>
        <p className="text-sm">Combustible: <strong>{nombreCombustibles(v.combustibles ?? [v.combustible])}</strong></p>
      </div>
      <Aviso ok={q.ok} error={q.error} />
      {editable ? <FormVehiculo accion={actualizarVehiculo.bind(null, id)} v={v} conEstado
          vtv={documentos.find((d) => d.tipo === "rto" && d.vigente)?.vencimiento ?? null} />
        : <p className="text-sm opacity-70">{v.estado === "baja" ? "Vehículo dado de baja: solo lectura." : "Solo lectura para tu rol."}</p>}
      <SeccionOdometro vehiculoId={id} lecturas={lecturas} rendimiento={rendimiento} puedeEscribir={editable} esAdmin={perfil.rol === "admin" && v.estado !== "baja"} />
      <SeccionDocumentos entidad="vehiculo" entidadId={id} documentos={documentos} puedeEscribir={editable} />
      {editable && (
        <section className="space-y-4 border-t border-black/10 pt-6 dark:border-white/15">
          <h2 className="text-lg font-semibold">Acciones irreversibles</h2>
          <form action={darDeBajaVehiculo.bind(null, id)} className="flex flex-wrap items-center gap-3 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" name="confirmar" value="si" /> Confirmo la baja definitiva</label>
            <Boton peligro>Dar de baja</Boton>
          </form>
          <form action={anularVehiculo.bind(null, id)} className="flex flex-wrap items-end gap-3">
            <Campo label="Anular alta errónea (motivo)" nombre="motivo" requerido />
            <Boton peligro>Anular</Boton>
          </form>
          <p className="text-xs opacity-60">Nada se borra: la baja y la anulación quedan registradas en el historial y la auditoría.</p>
        </section>
      )}
    </div>
  );
}
