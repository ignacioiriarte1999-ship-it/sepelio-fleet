import type { RolUsuario } from "@/types/database";

/**
 * Espejo de las políticas RLS, SOLO para decidir qué mostrar en pantalla.
 * La seguridad real la impone la base de datos: ocultar un botón no protege nada.
 */
export const LECTURA_FLOTA: RolUsuario[] = ["admin", "gerente", "operador", "consulta"];
export const ESCRITURA_FLOTA: RolUsuario[] = ["admin", "operador"];
export const CARGA_COMBUSTIBLE: RolUsuario[] = ["admin", "operador", "chofer"];
export const VE_DATOS_PERSONALES: RolUsuario[] = ["admin", "gerente"];

export const puede = (rol: RolUsuario | undefined, permitidos: RolUsuario[]) =>
  rol !== undefined && permitidos.includes(rol);

export interface ItemNav { href: string; texto: string; roles: RolUsuario[]; grupo: GrupoNav; icono: string }
export type GrupoNav = "Operación" | "Registro" | "Costos" | "Administración";
export const GRUPOS_NAV: GrupoNav[] = ["Operación", "Registro", "Costos", "Administración"];

const TODOS: RolUsuario[] = ["admin", "gerente", "operador", "chofer", "consulta"];

export const NAVEGACION: ItemNav[] = [
  { href: "/", texto: "Tablero", roles: TODOS, grupo: "Operación", icono: "tablero" },
  { href: "/servicios", texto: "Servicios", roles: TODOS, grupo: "Operación", icono: "servicios" },
  { href: "/asignaciones", texto: "Asignaciones", roles: TODOS, grupo: "Operación", icono: "asignaciones" },
  { href: "/vehiculos", texto: "Vehículos", roles: LECTURA_FLOTA, grupo: "Operación", icono: "vehiculos" },
  { href: "/choferes", texto: "Choferes", roles: LECTURA_FLOTA, grupo: "Operación", icono: "choferes" },
  { href: "/combustible", texto: "Combustible", roles: ["admin", "gerente", "operador", "chofer"], grupo: "Registro", icono: "combustible" },
  { href: "/mantenimiento", texto: "Mantenimiento", roles: ["admin", "gerente", "operador"], grupo: "Registro", icono: "mantenimiento" },
  { href: "/novedades", texto: "Novedades", roles: TODOS, grupo: "Registro", icono: "novedades" },
  { href: "/proveedores", texto: "Proveedores", roles: LECTURA_FLOTA, grupo: "Registro", icono: "proveedores" },
  { href: "/gastos", texto: "Gastos", roles: ["admin", "gerente", "operador"], grupo: "Costos", icono: "gastos" },
  { href: "/informes", texto: "Informes", roles: ["admin", "gerente"], grupo: "Costos", icono: "informes" },
  { href: "/configuracion/usuarios", texto: "Usuarios", roles: ["admin"], grupo: "Administración", icono: "usuarios" },
  { href: "/configuracion/periodos", texto: "Períodos", roles: ["admin"], grupo: "Administración", icono: "periodos" },
  { href: "/configuracion/recordatorios", texto: "Recordatorios", roles: ["admin"], grupo: "Administración", icono: "recordatorios" },
];

/** Navegación visible para un rol, agrupada y en orden. */
export function navegacionPara(rol: RolUsuario | undefined): { titulo: GrupoNav; items: ItemNav[] }[] {
  if (!rol) return [];
  return GRUPOS_NAV.map((titulo) => ({ titulo, items: NAVEGACION.filter((n) => n.grupo === titulo && n.roles.includes(rol)) })).filter((g) => g.items.length > 0);
}
