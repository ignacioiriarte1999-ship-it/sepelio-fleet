import { Boton, Campo, Seleccion } from "@/components/ui";
import type { OrdenFila } from "../queries";

/**
 * Corregir una orden ya cargada. Sólo trae los campos que la base deja cambiar; el vehículo, la
 * fecha de ingreso y el km no están porque son inmutables, y la pantalla ya los muestra arriba.
 * El estado y la fecha de egreso tienen su propio camino: cerrar o cancelar la orden.
 */
export function FormOrdenEdicion({ accion, o, talleres }: {
  accion: (f: FormData) => Promise<void>;
  o: OrdenFila;
  talleres: [string, string][];
}) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      <Seleccion label="Tipo" nombre="tipo" defecto={o.tipo}
        opciones={[["preventivo", "Preventivo"], ["correctivo", "Correctivo"]]} />
      <Seleccion label="Taller" nombre="proveedor_id" defecto={o.proveedor_id ?? ""}
        opciones={[["", "— sin taller —"], ...talleres]} />
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        <span className="font-medium">Descripción<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <input name="descripcion" defaultValue={o.descripcion} required maxLength={500} className="w-full" />
      </label>
      <Campo label="Mano de obra ($)" nombre="costo_mano_obra" tipo="number" paso="0.01" modo="decimal" defecto={o.costo_mano_obra} />
      <Campo label="Repuestos ($)" nombre="costo_repuestos" tipo="number" paso="0.01" modo="decimal" defecto={o.costo_repuestos}
        ayuda="Los repuestos cargados como ítems se suman aparte, en el total." />
      <div className="sm:col-span-2"><Boton>Guardar cambios</Boton></div>
    </form>
  );
}
