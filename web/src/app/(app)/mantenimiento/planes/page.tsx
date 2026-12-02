import Link from "next/link";
import { Aviso, Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { anularPlan, crearPlan } from "@/modules/mantenimiento/actions";
import { listarPlanes } from "@/modules/mantenimiento/queries";
import { TIPOS_VEHICULO } from "@/modules/vehiculos/schemas";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function PlanesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const q = await searchParams;
  const planes = await listarPlanes();
  const escribe = puede(perfil.rol, ESCRITURA_FLOTA);
  const vehiculos = escribe ? (await listarVehiculos()).filter((v) => v.estado !== "baja") : [];
  return (
    <div className="space-y-6">
      <div><Link href="/mantenimiento" className="text-sm underline">← Mantenimiento</Link><Titulo>Planes de mantenimiento</Titulo></div>
      <Aviso ok={q.ok} error={q.error} />
      <p className="text-sm opacity-70">Los planes definen cada cuántos km o días corresponde una tarea. Cuando un vehículo se acerca al kilometraje o a la fecha de un plan, la aplicación genera un aviso automático.</p>
      <ul className="space-y-2 text-sm">
        {planes.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 rounded border border-black/10 px-3 py-2 dark:border-white/15">
            <strong>{p.tarea}</strong><span>{p.vehiculos?.patente ?? `todos los ${p.tipo_vehiculo}`}</span>
            <span>cada {[p.intervalo_km && `${p.intervalo_km.toLocaleString("es-AR")} km`, p.intervalo_dias && `${p.intervalo_dias} días`].filter(Boolean).join(" o ")}</span>
            {escribe && <form action={anularPlan.bind(null, p.id)} className="ml-auto flex gap-1"><input name="motivo" placeholder="Motivo" required minLength={5} className="w-28 rounded border border-black/20 bg-transparent px-2 py-1 text-xs dark:border-white/25" /><button className="text-xs underline">Anular</button></form>}
          </li>
        ))}
        {planes.length === 0 && <li className="opacity-60">Sin planes definidos.</li>}
      </ul>
      {escribe && (
        <form action={crearPlan} className="grid gap-3 rounded border border-black/10 p-3 sm:grid-cols-2 dark:border-white/15">
          <Campo label="Tarea" nombre="tarea" requerido />
          <Seleccion label="Vehículo (o dejar vacío y elegir tipo)" nombre="vehiculo_id" opciones={[["", "—"], ...vehiculos.map((v): [string, string] => [v.id, v.patente])]} />
          <Seleccion label="Tipo de vehículo" nombre="tipo_vehiculo" opciones={[["", "—"], ...TIPOS_VEHICULO]} />
          <Campo label="Cada (km)" nombre="intervalo_km" tipo="number" modo="numeric" paso="1" />
          <Campo label="Cada (días)" nombre="intervalo_dias" tipo="number" modo="numeric" paso="1" />
          <div className="sm:col-span-2"><Boton>Crear plan</Boton></div>
        </form>
      )}
    </div>
  );
}
