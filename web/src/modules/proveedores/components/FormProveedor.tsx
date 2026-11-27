import { Boton, Campo, Seleccion } from "@/components/ui";
import type { Proveedor } from "@/types/database";
import { TIPOS_PROVEEDOR } from "../schemas";

export function FormProveedor({ accion, p }: { accion: (f: FormData) => Promise<void>; p?: Proveedor }) {
  return (
    <form action={accion} className="grid gap-4 sm:grid-cols-2">
      <Campo label="Razón social" nombre="razon_social" defecto={p?.razon_social} requerido />
      <Campo label="CUIT" nombre="cuit" defecto={p?.cuit} ayuda="11 dígitos, con o sin guiones" />
      <Seleccion label="Tipo" nombre="tipo" opciones={TIPOS_PROVEEDOR} defecto={p?.tipo} />
      <Campo label="Contacto" nombre="contacto" defecto={p?.contacto} />
      <Campo label="Teléfono" nombre="telefono" defecto={p?.telefono} />
      <Campo label="Correo" nombre="email" tipo="email" defecto={p?.email} />
      {p && (
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="activo" defaultChecked={p.activo} /> Proveedor activo</label>
      )}
      <div className="sm:col-span-2"><Boton>Guardar</Boton></div>
    </form>
  );
}
