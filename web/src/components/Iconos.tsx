import type { SVGProps } from "react";

/** Íconos de trazo simple (20×20) dibujados a medida: sin dependencias externas. Siempre decorativos: el texto acompaña. */
const TRAZOS: Record<string, string> = {
  tablero: "M3 3h6v6H3zM11 3h6v4h-6zM11 9h6v8h-6zM3 11h6v6H3z",
  servicios: "M4 17V3M4 4h9l-2 3 2 3H4",
  asignaciones: "M4 7h12m-3-3 3 3-3 3M16 13H4m3 3-3-3 3-3",
  vehiculos: "M3 11l1.5-4.2A2 2 0 0 1 6.4 5.5h7.2a2 2 0 0 1 1.9 1.3L17 11M2.5 11h15v4h-2v-1.5h-11V15h-2zM6 11.8h.01M14 11.8h.01",
  choferes: "M10 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM4 17c0-3 2.7-5 6-5s6 2 6 5",
  combustible: "M4 17V4.5A1.5 1.5 0 0 1 5.5 3h5A1.5 1.5 0 0 1 12 4.5V17M3 17h10M6 6h4v3H6zM12 8h2a1.5 1.5 0 0 1 1.5 1.5V14a1 1 0 0 0 2 0V8L15 5.5",
  mantenimiento: "M13.5 3a4 4 0 0 0-3.7 5.4L3.6 14.6a1.5 1.5 0 0 0 2.1 2.1l6.2-6.2A4 4 0 0 0 17 6.5l-2.4 2.4-2.2-.5-.6-2.2z",
  novedades: "M10 3 2.5 16h15zM10 8v3.5M10 14h.01",
  proveedores: "M4 17V5.5l6-2.5 6 2.5V17M3 17h14M8 8h.01M12 8h.01M8 11h.01M12 11h.01M8 14h.01M12 14h.01",
  gastos: "M3 6.5h12A2 2 0 0 1 17 8.5v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 6.5l9-3v3M13.5 11.5h1.5",
  informes: "M4 17V10m4 7V4m4 13v-5m4 5V7",
  usuarios: "M7.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM2.5 16c0-2.5 2.2-4 5-4s5 1.5 5 4M13 8.5a2 2 0 1 0 0-4M14.5 12c1.8.3 3 1.5 3 4",
  periodos: "M4 5.5h12V17H4zM4 9h12M7 3v4M13 3v4",
  recordatorios: "M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 18h3",
  avisos: "M5 14V9a5 5 0 0 1 10 0v5l1.5 2h-13zM8.5 18h3",
  salir: "M8 4H5.5A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8M12 7l3 3-3 3M15 10H8",
  menu: "M3 5.5h14M3 10h14M3 14.5h14",
  cerrar: "M5 5l10 10M15 5 5 15",
  carga: "M10 4v8m-3.5-3.5L10 12l3.5-3.5M4 15.5h12",
  inicio: "M3.5 9.5 10 4l6.5 5.5V16a1 1 0 0 1-1 1h-3.5v-4.5h-4V17H4.5a1 1 0 0 1-1-1z",
};

export function Icono({ nombre, className, ...resto }: { nombre: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false" className={className} {...resto}>
      <path d={TRAZOS[nombre] ?? TRAZOS.tablero} />
    </svg>
  );
}

/** Marca: un ciprés estilizado (el árbol de los cementerios del Río de la Plata), de una sola línea. */
export function MarcaCipres({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 2.5c3.2 3.6 5 7.6 5 11.7S15.3 21 12 22c-3.3-1-5-4.7-5-7.8S8.8 6.1 12 2.5z" />
      <path d="M12 8.5V22" />
    </svg>
  );
}
