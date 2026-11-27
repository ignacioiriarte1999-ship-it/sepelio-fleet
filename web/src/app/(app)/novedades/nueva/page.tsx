import { Aviso, Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { ahoraLocalAR } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { listarChoferes } from "@/modules/choferes/queries";
import { crearNovedad } from "@/modules/novedades/actions";
import { SEVERIDADES, TIPOS_NOVEDAD } from "@/modules/novedades/schemas";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevaNovedad({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const perfil = await exigirRol("admin", "operador", "chofer");
  const q = await searchParams;
  const esChofer = perfil.rol === "chofer";
  const vehiculos = (await listarVehiculos()).filter((v) => v.estado !== "baja");
  const choferes = esChofer ? [] : (await listarChoferes()).filter((c) => c.estado === "activo");
  return (
    <div className="mx-auto max-w-lg">
      <Titulo>Reportar novedad</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      <form action={crearNovedad} className="grid gap-4">
        <Seleccion label="Vehículo" nombre="vehiculo_id" opciones={vehiculos.map((v) => [v.id, `${v.patente} · ${v.marca} ${v.modelo}`])} />
        {!esChofer && <Seleccion label="Chofer involucrado" nombre="chofer_id" opciones={[["", "—"], ...choferes.map((c): [string, string] => [c.id, `${c.apellido}, ${c.nombre}`])]} />}
        <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_NOVEDAD} />
        <Seleccion label="Severidad" nombre="severidad" defecto="media" opciones={SEVERIDADES} />
        <Campo label="Fecha y hora" nombre="fecha_hora" tipo="datetime-local" defecto={ahoraLocalAR()} requerido />
        <Campo label="Km del tablero (opcional)" nombre="km" tipo="number" modo="numeric" paso="1" />
        <label className="flex flex-col gap-1 text-sm"><span>Descripción *</span>
          <textarea name="descripcion" required rows={4} className="rounded border border-black/20 bg-transparent px-3 py-2 text-sm dark:border-white/25" /></label>
        {!esChofer && <><Campo label="Monto (multas o daños, $)" nombre="monto" tipo="number" modo="decimal" paso="0.01" /><Campo label="Vencimiento de pago" nombre="vencimiento_pago" tipo="date" /></>}
        <Boton>Registrar novedad</Boton>
      </form>
    </div>
  );
}
