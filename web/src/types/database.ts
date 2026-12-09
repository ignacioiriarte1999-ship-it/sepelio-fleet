/**
 * Tipos de la base de datos (a mano hasta generar los oficiales):
 *   npx supabase gen types typescript --project-id <ID> > src/types/database.ts
 */
export type RolUsuario = "admin" | "gerente" | "operador" | "chofer" | "consulta";
export type TipoVehiculo = "funebre" | "traslado" | "camioneta" | "administrativo";
export type EstadoVehiculo = "activo" | "en_taller" | "fuera_de_servicio" | "baja";
export type TipoCombustible = "nafta" | "gasoil" | "gnc";
export type EstadoChofer = "activo" | "suspendido" | "baja";
export type TipoProveedor = "taller" | "estacion" | "aseguradora" | "gestoria" | "otro";
export type TipoDocumento =
  | "seguro" | "rto" | "cedula_verde" | "habilitacion" | "patente"
  | "licencia_conducir" | "libreta_sanitaria" | "otro";

export interface Perfil {
  id: string;
  email: string;
  nombre: string | null;
  apellido: string | null;
  rol: RolUsuario;
  activo: boolean;
}

export interface Vehiculo {
  id: string;
  patente: string;
  tipo: TipoVehiculo;
  marca: string;
  modelo: string;
  anio: number | null;
  vin: string | null;
  nro_motor: string | null;
  combustible: TipoCombustible;
  /** Uno o más (p. ej. nafta + GNC). `combustible` es el principal: el primero de esta lista. */
  combustibles: TipoCombustible[];
  /** Litros del tanque de nafta o gasoil; null si el vehículo usa solo GNC. */
  capacidad_tanque_l: number | null;
  /** Lo que carga el equipo de GNC, en m³; null si no usa GNC. */
  capacidad_gnc_m3: number | null;
  estado: EstadoVehiculo;
  fecha_alta: string;
  fecha_baja: string | null;
  km_actual: number;
  anulado_at: string | null;
}

export interface Chofer {
  id: string;
  perfil_id: string | null;
  legajo: string | null;
  nombre: string;
  apellido: string;
  estado: EstadoChofer;
  fecha_ingreso: string | null;
  licencia_categoria: string | null;
  licencia_numero: string | null;
  licencia_vencimiento: string | null;
  anulado_at: string | null;
}

export interface ChoferDatosPersonales {
  id: string;
  chofer_id: string;
  dni: string | null;
  cuil: string | null;
  domicilio: string | null;
  telefono: string | null;
  fecha_nacimiento: string | null;
}

export interface Proveedor {
  id: string;
  razon_social: string;
  cuit: string | null;
  tipo: TipoProveedor;
  contacto: string | null;
  telefono: string | null;
  email: string | null;
  activo: boolean;
  anulado_at: string | null;
}

export interface Documento {
  id: string;
  vehiculo_id: string | null;
  chofer_id: string | null;
  tipo: TipoDocumento;
  numero: string | null;
  emision: string | null;
  vencimiento: string | null;
  archivo_id: string | null;
  vigente: boolean;
  reemplaza_a: string | null;
  clasificacion: "normal" | "sensible";
  anulado_at: string | null;
}
