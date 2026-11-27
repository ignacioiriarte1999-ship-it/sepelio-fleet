import { Aviso, Boton, Campo, Seleccion, Titulo } from "@/components/ui";
import { hoyAR } from "@/lib/fechas";
import { exigirRol } from "@/lib/sesion";
import { crearGasto } from "@/modules/gastos/actions";
import { listarCategorias } from "@/modules/gastos/queries";
import { listarProveedores } from "@/modules/proveedores/queries";
import { listarServiciosActivos } from "@/modules/servicios/queries";
import { listarVehiculos } from "@/modules/vehiculos/queries";

export const dynamic = "force-dynamic";

export default async function NuevoGasto({ searchParams }: { searchParams: Promise<{ error?: string; servicio?: string }> }) {
  await exigirRol("admin", "gerente", "operador");
  const q = await searchParams;
  const [categorias, proveedores, vehiculos, servicios] = await Promise.all([listarCategorias(), listarProveedores(), listarVehiculos(), listarServiciosActivos()]);
  return (
    <div className="max-w-xl">
      <Titulo>Nuevo gasto</Titulo>
      <div className="mb-3"><Aviso error={q.error} /></div>
      <form action={crearGasto} encType="multipart/form-data" className="grid gap-4 sm:grid-cols-2">
        <Seleccion label="Tipo" nombre="tipo_gasto" defecto={q.servicio ? "directo" : undefined} opciones={[["directo", "Directo (de un vehículo o servicio)"], ["general", "General (de la empresa, se distribuye)"]]} />
        <Seleccion label="Categoría" nombre="categoria_id" opciones={categorias.map((c) => [c.id, `${c.nombre} (${c.tipo_default})`])} />
        <Seleccion label="Vehículo (gastos directos)" nombre="vehiculo_id" opciones={[["", "—"], ...vehiculos.filter((v) => v.estado !== "baja").map((v): [string, string] => [v.id, v.patente])]} />
        <Seleccion label="Servicio fúnebre (solo gastos directos)" nombre="servicio_id" defecto={servicios.some((s) => s.id === q.servicio) ? q.servicio : ""}
          opciones={[["", "—"], ...servicios.map((s): [string, string] => [s.id, s.numero])]} />
        <Campo label="Fecha" nombre="fecha" tipo="date" defecto={hoyAR()} requerido />
        <Campo label="Importe ($)" nombre="importe" tipo="number" modo="decimal" paso="0.01" requerido />
        <Seleccion label="Proveedor" nombre="proveedor_id" opciones={[["", "—"], ...proveedores.filter((p) => p.activo).map((p): [string, string] => [p.id, p.razon_social])]} />
        <div className="sm:col-span-2"><Campo label="Descripción" nombre="descripcion" requerido /></div>
        <Campo label="Nº de comprobante" nombre="nro_comprobante" />
        <label className="flex flex-col gap-1 text-sm"><span>Comprobante (PDF o imagen)</span><input name="comprobante" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="text-sm" /></label>
        <p className="text-xs opacity-60 sm:col-span-2">El gasto queda pendiente hasta que un gerente o admin lo apruebe. No se puede aprobar un gasto propio (salvo admin).</p>
        <div className="sm:col-span-2"><Boton>Registrar gasto</Boton></div>
      </form>
    </div>
  );
}
