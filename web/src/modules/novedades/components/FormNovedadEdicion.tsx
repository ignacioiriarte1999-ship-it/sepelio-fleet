import { Boton, Campo, Seleccion } from "@/components/ui";
import type { NovedadFila } from "../queries";
import { SEVERIDADES, TIPOS_NOVEDAD } from "../schemas";

/**
 * Corregir una novedad ya cargada. Sólo trae los campos que la base deja cambiar; el vehículo, la
 * fecha y el km no están porque son inmutables, y la pantalla ya los muestra arriba. El estado y la
 * resolución tampoco: van por el cambio de estado, que deja rastro en el historial.
 */
export function FormNovedadEdicion({ accion, n, choferes }: {
  accion: (f: FormData) => Promise<void>;
  n: NovedadFila;
  choferes: [string, string][];
}) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      <Seleccion label="Tipo" nombre="tipo" defecto={n.tipo} opciones={TIPOS_NOVEDAD} />
      <Seleccion label="Severidad" nombre="severidad" defecto={n.severidad} opciones={SEVERIDADES} />
      <Seleccion label="Chofer" nombre="chofer_id" defecto={n.chofer_id ?? ""}
        opciones={[["", "— sin chofer —"], ...choferes]} />
      <Campo label="Monto ($)" nombre="monto" tipo="number" paso="0.01" modo="decimal" defecto={n.monto}
        ayuda="Para multas y siniestros. Vacío si no corresponde." />
      <Campo label="Vence el pago" nombre="vencimiento_pago" tipo="date" defecto={n.vencimiento_pago} />
      <label className="flex flex-col gap-1 text-sm sm:col-span-2">
        <span className="font-medium">Descripción<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <input name="descripcion" defaultValue={n.descripcion} required maxLength={1000} className="w-full" />
      </label>
      <div className="sm:col-span-2"><Boton>Guardar cambios</Boton></div>
    </form>
  );
}
