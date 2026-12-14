/**
 * Nombres cómodos para los tipos de la base. Los de verdad se generan desde las migraciones:
 *   ./scripts/generar-tipos.sh   →   src/types/database.generado.ts
 * No escribir tipos de tablas a mano acá: lo que diga la base manda.
 */
import type { Database } from "./database.generado";

export type Tablas = Database["public"]["Tables"];
export type Vistas = Database["public"]["Views"];
type Enums = Database["public"]["Enums"];

/** Fila de una tabla o de una vista, tal como la devuelve la base. */
export type Fila<T extends keyof Tablas> = Tablas[T]["Row"];
/** Lo que se le pasa a `insert`. */
export type Insercion<T extends keyof Tablas> = Tablas[T]["Insert"];

export type RolUsuario = Enums["rol_usuario"];
export type TipoVehiculo = Enums["tipo_vehiculo"];
export type EstadoVehiculo = Enums["estado_vehiculo"];
export type TipoCombustible = Enums["tipo_combustible"];
export type EstadoChofer = Enums["estado_chofer"];
export type TipoProveedor = Enums["tipo_proveedor"];
export type TipoDocumento = Enums["tipo_documento"];
export type EstadoServicio = Enums["estado_servicio"];
export type EstadoAsignacion = Enums["estado_asignacion"];
export type EstadoNovedad = Enums["estado_novedad"];
export type EstadoAprobacion = Enums["estado_aprobacion"];
export type TipoGasto = Enums["tipo_gasto"];
export type EstadoOrden = Enums["estado_orden"];
export type TipoMantenimiento = Enums["tipo_mantenimiento"];

export type Perfil = Pick<Fila<"perfiles">, "id" | "email" | "nombre" | "apellido" | "rol" | "activo">;
export type Vehiculo = Fila<"vehiculos">;
export type Chofer = Fila<"choferes">;
export type ChoferDatosPersonales = Fila<"choferes_datos_personales">;
export type Proveedor = Fila<"proveedores">;
export type Documento = Fila<"documentos">;

/**
 * Tablas que se anulan con un motivo (ver `lib/anular.ts`). Anular no borra: el registro queda
 * en el historial y en la auditoría. Si una tabla no está acá, la base no la deja anular así.
 */
export type TablaAnulable =
  | "vehiculos" | "choferes" | "proveedores" | "documentos" | "novedades" | "servicios_funebres"
  | "asignaciones" | "cargas_combustible" | "lecturas_odometro" | "gastos" | "distribuciones_costo"
  | "ordenes_mantenimiento" | "orden_items" | "planes_mantenimiento";
