import Link from "next/link";
import { PrevistaShell } from "@/components/previa/PrevistaShell";
import { Aviso, Boton, Campo, Seccion, Seleccion, Titulo } from "@/components/ui";
import { exigirDesarrollo, rolDe } from "@/lib/vista-previa";

export const dynamic = "force-dynamic";

export default async function PreviaFormulario({ searchParams }: { searchParams: Promise<{ rol?: string; error?: string }> }) {
  exigirDesarrollo();
  const q = await searchParams;
  return (
    <PrevistaShell rol={rolDe(q.rol)} ruta="/vista-previa/formulario">
      <div className="max-w-2xl space-y-8">
        <div><Link href="/vista-previa/listado" className="text-sm">← Vehículos</Link>
          <Titulo>Nuevo vehículo</Titulo></div>
        {q.error && <Aviso error="La patente no es válida: usá el formato AAA123 o AA123BB." />}
        <form className="grid gap-4 sm:grid-cols-2">
          <Campo label="Patente" nombre="patente" requerido ayuda="AAA123 o AA123BB" />
          <Seleccion label="Tipo" nombre="tipo" opciones={[["funebre", "Coche fúnebre"], ["traslado", "Unidad de traslado"], ["camioneta", "Camioneta"]]} />
          <Campo label="Marca" nombre="marca" requerido /><Campo label="Modelo" nombre="modelo" requerido />
          <Campo label="Año" nombre="anio" tipo="number" /><Seleccion label="Combustible" nombre="combustible" opciones={[["gasoil", "Gasoil"], ["nafta", "Nafta"], ["gnc", "GNC"]]} />
          <Campo label="Kilómetros actuales" nombre="km_inicial" tipo="number" ayuda="Lectura del odómetro hoy. Queda registrada como primera lectura." />
          <div className="flex gap-3 sm:col-span-2"><Boton>Guardar vehículo</Boton><a href="/vista-previa/formulario?error=1" className="inline-flex items-center text-sm">Ver un error</a></div>
        </form>
        <Seccion titulo="Acciones irreversibles">
          <p className="text-sm text-[var(--tinta-2)]">Nada se borra: la baja y la anulación quedan registradas en el historial.</p>
          <div className="flex flex-wrap gap-3"><Boton peligro>Dar de baja</Boton><Boton peligro>Anular alta errónea</Boton></div>
        </Seccion>
      </div>
    </PrevistaShell>
  );
}
