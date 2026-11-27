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

export interface ItemNav { href: string; texto: string; roles: RolUsuario[] }

export const NAVEGACION: ItemNav[] = [
  { href: "/", texto: "Tablero", roles: ["admin", "gerente", "operador", "chofer", "consulta"] },
  { href: "/vehiculos", texto: "Vehículos", roles: LECTURA_FLOTA },
  { href: "/choferes", texto: "Choferes", roles: LECTURA_FLOTA },
  { href: "/asignaciones", texto: "Asignaciones", roles: ["admin", "gerente", "operador", "chofer", "consulta"] },
  { href: "/servicios", texto: "Servicios", roles: ["admin", "gerente", "operador", "chofer", "consulta"] },
  { href: "/combustible", texto: "Combustible", roles: ["admin", "gerente", "operador", "chofer"] },
  { href: "/proveedores", texto: "Proveedores", roles: LECTURA_FLOTA },
  { href: "/mantenimiento", texto: "Mantenimiento", roles: ["admin", "gerente", "operador"] },
  { href: "/gastos", texto: "Gastos", roles: ["admin", "gerente", "operador"] },
  { href: "/novedades", texto: "Novedades", roles: ["admin", "gerente", "operador", "chofer", "consulta"] },
  { href: "/informes", texto: "Informes", roles: ["admin", "gerente"] },
  { href: "/configuracion/usuarios", texto: "Usuarios", roles: ["admin"] },
  { href: "/configuracion/periodos", texto: "Períodos", roles: ["admin"] },
  { href: "/configuracion/recordatorios", texto: "Recordatorios", roles: ["admin"] },
];
