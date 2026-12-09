import { Boton, Campo, Seleccion } from "@/components/ui";
import type { Vehiculo } from "@/types/database";
import { TIPOS_VEHICULO } from "../schemas";
import { CombustibleYTanques } from "./CombustibleYTanques";

/** vtv: vencimiento de la VTV vigente (solo en la edición). */
export function FormVehiculo({ accion, v, conEstado, vtv }: { accion: (f: FormData) => Promise<void>; v?: Vehiculo; conEstado?: boolean; vtv?: string | null }) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      <Campo label="Patente" nombre="patente" defecto={v?.patente} requerido ayuda="AAA123 o AA123BB" />
      <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_VEHICULO} defecto={v?.tipo} />
      <Campo label="Marca" nombre="marca" defecto={v?.marca} requerido />
      <Campo label="Modelo" nombre="modelo" defecto={v?.modelo} requerido />
      <Campo label="Año" nombre="anio" tipo="number" defecto={v?.anio} />
      <Campo label="VIN / chasis" nombre="vin" defecto={v?.vin} />
      <Campo label="Nº de motor" nombre="nro_motor" defecto={v?.nro_motor} />
      <CombustibleYTanques inicial={v?.combustibles ?? (v ? [v.combustible] : [])} tanqueL={v?.capacidad_tanque_l} gncM3={v?.capacidad_gnc_m3} />
      <fieldset className="grid gap-4 rounded-md border border-[var(--linea)] p-4 sm:col-span-2 sm:grid-cols-2">
        <legend className="px-1 text-sm font-medium">VTV</legend>
        <Campo label="Vencimiento de la VTV" nombre="vtv_vencimiento" tipo="date" defecto={vtv}
          ayuda={v ? "Si cargás una fecha nueva, queda como renovación y la anterior pasa al historial de documentos."
            : "Si todavía no la necesita (por ejemplo, un 0 km), dejalo vacío. La app avisa antes de que venza."} />
      </fieldset>
      {!v && <Campo label="Kilómetros actuales" nombre="km_inicial" tipo="number" ayuda="Lectura del odómetro hoy. Queda registrada como primera lectura." />}
      {conEstado && (
        <Seleccion label="Estado" nombre="estado" defecto={v?.estado === "fuera_de_servicio" ? "fuera_de_servicio" : "activo"}
          opciones={[["activo", "Activo"], ["fuera_de_servicio", "Fuera de servicio"]]} />
      )}
      <div className="sm:col-span-2"><Boton>Guardar</Boton></div>
    </form>
  );
}
