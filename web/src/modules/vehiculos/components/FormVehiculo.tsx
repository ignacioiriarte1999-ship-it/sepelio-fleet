import { Boton, Campo, Seleccion } from "@/components/ui";
import type { Vehiculo } from "@/types/database";
import { COMBUSTIBLES, TIPOS_VEHICULO } from "../schemas";

export function FormVehiculo({ accion, v, conEstado }: { accion: (f: FormData) => Promise<void>; v?: Vehiculo; conEstado?: boolean }) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      <Campo label="Patente" nombre="patente" defecto={v?.patente} requerido ayuda="AAA123 o AA123BB" />
      <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_VEHICULO} defecto={v?.tipo} />
      <Campo label="Marca" nombre="marca" defecto={v?.marca} requerido />
      <Campo label="Modelo" nombre="modelo" defecto={v?.modelo} requerido />
      <Campo label="Año" nombre="anio" tipo="number" defecto={v?.anio} />
      <Seleccion label="Combustible" nombre="combustible" opciones={COMBUSTIBLES} defecto={v?.combustible} />
      <Campo label="Capacidad del tanque (litros)" nombre="capacidad_tanque_l" tipo="number" defecto={v?.capacidad_tanque_l} requerido />
      <Campo label="VIN / chasis" nombre="vin" defecto={v?.vin} />
      <Campo label="Nº de motor" nombre="nro_motor" defecto={v?.nro_motor} />
      {!v && <Campo label="Kilómetros actuales" nombre="km_inicial" tipo="number" ayuda="Lectura del odómetro hoy. Queda registrada como primera lectura." />}
      {conEstado && (
        <Seleccion label="Estado" nombre="estado" defecto={v?.estado === "fuera_de_servicio" ? "fuera_de_servicio" : "activo"}
          opciones={[["activo", "Activo"], ["fuera_de_servicio", "Fuera de servicio"]]} />
      )}
      <div className="sm:col-span-2"><Boton>Guardar</Boton></div>
    </form>
  );
}
