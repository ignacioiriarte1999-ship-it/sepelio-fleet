import { Boton, Campo, Seleccion } from "@/components/ui";
import type { Chofer } from "@/types/database";

export function FormChofer({ accion, c }: { accion: (f: FormData) => Promise<void>; c?: Chofer }) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      <Campo label="Nombre" nombre="nombre" defecto={c?.nombre} requerido />
      <Campo label="Apellido" nombre="apellido" defecto={c?.apellido} requerido />
      <Campo label="Legajo" nombre="legajo" defecto={c?.legajo} />
      <Campo label="Fecha de ingreso" nombre="fecha_ingreso" tipo="date" defecto={c?.fecha_ingreso} />
      <Campo label="Categoría de licencia" nombre="licencia_categoria" defecto={c?.licencia_categoria} />
      <Campo label="Nº de licencia" nombre="licencia_numero" defecto={c?.licencia_numero} />
      <Campo label="Vencimiento de la licencia" nombre="licencia_vencimiento" tipo="date" defecto={c?.licencia_vencimiento}
        ayuda="Sin licencia vigente no se puede asignar a un vehículo" />
      {c && <Seleccion label="Estado" nombre="estado" defecto={c.estado} opciones={[["activo", "Activo"], ["suspendido", "Suspendido"], ["baja", "Baja"]]} />}
      <div className="sm:col-span-2"><Boton>Guardar</Boton></div>
    </form>
  );
}
