import { Aviso, Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { ahoraLocalAR } from "@/lib/fechas";
import { ESCRITURA_FLOTA } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { crearServicio } from "@/modules/servicios/actions";
import { AVISO_PRIVACIDAD, TIPOS_SERVICIO } from "@/modules/servicios/schemas";

export const dynamic = "force-dynamic";

export default async function NuevoServicio({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  await exigirRol(...ESCRITURA_FLOTA);
  const q = await searchParams;
  return (
    <div className="max-w-xl">
      <Titulo>Nuevo servicio</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      <form action={crearServicio} className="grid gap-4 sm:grid-cols-2">
        <Campo label="Número de servicio" nombre="numero" requerido ayuda="El que ya usan hoy. No se puede repetir ni editar después." />
        <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_SERVICIO} />
        <Campo label="Inicio" nombre="inicio" tipo="datetime-local" defecto={ahoraLocalAR()} requerido />
        <Campo label="Fin previsto" nombre="fin" tipo="datetime-local" />
        <Campo label="Origen" nombre="origen" />
        <Campo label="Destino" nombre="destino" />
        <label className="flex flex-col gap-1 text-sm sm:col-span-2"><span>Observaciones</span>
          <textarea name="observaciones" rows={3} maxLength={500} className="rounded border border-black/20 bg-transparent px-3 py-2 text-sm dark:border-white/25" />
          <span className="text-xs text-amber-700 dark:text-amber-300">{AVISO_PRIVACIDAD}</span></label>
        <div className="sm:col-span-2"><Boton>Crear servicio</Boton></div>
      </form>
    </div>
  );
}
