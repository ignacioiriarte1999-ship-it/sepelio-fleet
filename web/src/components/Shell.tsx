"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, use, useState, type ReactNode } from "react";
import { Icono } from "@/components/Iconos";
import { Marca } from "@/components/Marca";

export interface ItemShell { href: string; texto: string; icono: string }
export interface GrupoShell { titulo: string; items: ItemShell[] }
interface Props {
  grupos: GrupoShell[];
  esChofer: boolean;
  email: string;
  /** Promesa: el menú se dibuja sin esperarla y el número entra cuando llega. */
  sinLeer: Promise<number>;
  hrefAvisos: string;
  salir: () => void | Promise<void>;
  /** Solo la vista previa: reemplaza el destino de los accesos del chofer (href real → href de muestra). */
  rutas?: Record<string, string>;
  children: ReactNode;
}

const esActivo = (pathname: string, href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/"));

function Enlace({ item, pathname }: { item: ItemShell; pathname: string }) {
  const activo = esActivo(pathname, item.href);
  return (
    <Link
      href={item.href}
      aria-current={activo ? "page" : undefined}
      className={`group relative flex items-center gap-3 rounded-[var(--radio)] px-3 py-2 text-[0.9rem] ${activo ? "bg-[var(--lichen)] font-medium text-[var(--acento)]" : "text-[var(--tinta)] hover:bg-[var(--superficie-2)]"}`}
    >
      {activo && <span aria-hidden className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-[var(--acento)]" />}
      <Icono nombre={item.icono} className={activo ? "" : "text-[var(--tinta-2)] group-hover:text-[var(--tinta)]"} />
      {item.texto}
    </Link>
  );
}

function Navegacion({ grupos, pathname }: { grupos: GrupoShell[]; pathname: string }) {
  return (
    <nav aria-label="Principal" className="space-y-5">
      {grupos.map((g) => (
        <div key={g.titulo}>
          <p className="mb-1 px-3 text-xs font-medium text-[var(--tinta-2)]">{g.titulo}</p>
          <ul className="space-y-0.5">{g.items.map((i) => <li key={i.texto}><Enlace item={i} pathname={pathname} /></li>)}</ul>
        </div>
      ))}
    </nav>
  );
}

/** El globito rojo. Suspende hasta que la cuenta llega; el enlace ya está dibujado alrededor. */
function Globito({ sinLeer }: { sinLeer: Promise<number> }) {
  const n = use(sinLeer);
  if (n === 0) return null;
  return (
    <>
      <span className="min-w-5 rounded-full bg-[var(--peligro)] px-1.5 text-center text-xs font-semibold leading-5 text-[var(--sobre-peligro)]">{n > 99 ? "99+" : n}</span>
      {/* El aria-label del enlace se arma antes de saber el número, así que la cuenta se anuncia acá. */}
      <span className="sr-only">{n === 1 ? "1 sin leer" : `${n} sin leer`}</span>
    </>
  );
}

function Avisos({ hrefAvisos, sinLeer, compacto }: { hrefAvisos: string; sinLeer: Promise<number>; compacto?: boolean }) {
  return (
    <Link href={hrefAvisos} className="relative inline-flex items-center gap-2 rounded-[var(--radio)] px-2.5 py-1.5 text-sm hover:bg-[var(--superficie-2)]" aria-label="Avisos">
      <Icono nombre="avisos" className="text-[var(--tinta-2)]" />
      {!compacto && "Avisos"}
      <Suspense fallback={null}><Globito sinLeer={sinLeer} /></Suspense>
    </Link>
  );
}

export function Shell({ grupos, esChofer, email, sinLeer, hrefAvisos, salir, rutas, children }: Props) {
  const pathname = usePathname();
  // El menú móvil guarda en qué pantalla se abrió: al navegar a otra, se cierra solo (sin efectos ni estado extra).
  const [abiertoEn, setAbiertoEn] = useState<string | null>(null);
  const abierto = abiertoEn === pathname;

  return (
    <div className="min-h-dvh md:grid md:grid-cols-[var(--lateral)_minmax(0,1fr)]">
      <aside className="no-print sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto border-r border-[var(--linea)] bg-[var(--superficie)] px-3 py-5 md:flex">
        <div className="px-3"><Link href="/" aria-label="Ir al tablero"><Marca /></Link></div>
        <div className="flex-1"><Navegacion grupos={grupos} pathname={pathname} /></div>
        <div className="space-y-2 border-t border-[var(--linea)] pt-4">
          <Avisos hrefAvisos={hrefAvisos} sinLeer={sinLeer} />
          <p className="truncate px-3 text-xs text-[var(--tinta-2)]" title={email}>{email}</p>
          <Link href="/cuenta/clave" className="block px-3 text-xs text-[var(--tinta-2)] underline hover:text-[var(--tinta)]">Cambiar contraseña</Link>
          <form action={salir}>
            <button className="flex w-full items-center gap-3 rounded-[var(--radio)] px-3 py-2 text-left text-sm text-[var(--tinta-2)] hover:bg-[var(--superficie-2)] hover:text-[var(--tinta)]">
              <Icono nombre="salir" />Salir
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-[var(--linea)] bg-[var(--superficie)] px-4 md:hidden">
          <Link href="/" aria-label="Ir al tablero"><Marca /></Link>
          <span className="flex-1" />
          <Avisos hrefAvisos={hrefAvisos} sinLeer={sinLeer} compacto />
          <button type="button" onClick={() => setAbiertoEn(pathname)} aria-label="Abrir el menú" aria-expanded={abierto}
            className="inline-flex size-10 items-center justify-center rounded-[var(--radio)] hover:bg-[var(--superficie-2)]"><Icono nombre="menu" width={22} height={22} /></button>
        </header>

        {abierto && (
          <div className="fixed inset-0 z-40 md:hidden" onKeyDown={(e) => { if (e.key === "Escape") setAbiertoEn(null); }}>
            <button type="button" aria-label="Cerrar el menú" className="absolute inset-0 bg-black/45" onClick={() => setAbiertoEn(null)} />
            <div role="dialog" aria-modal="true" aria-label="Menú" className="panel-lateral absolute inset-y-0 right-0 flex w-[min(20rem,88vw)] flex-col gap-5 overflow-y-auto bg-[var(--superficie)] px-3 py-4 shadow-xl">
              <div className="flex items-center justify-between px-2"><span className="text-sm text-[var(--tinta-2)]">Menú</span>
                <button type="button" autoFocus onClick={() => setAbiertoEn(null)} aria-label="Cerrar el menú" className="inline-flex size-10 items-center justify-center rounded-[var(--radio)] hover:bg-[var(--superficie-2)]"><Icono nombre="cerrar" width={22} height={22} /></button></div>
              <div className="flex-1"><Navegacion grupos={grupos} pathname={pathname} /></div>
              <div className="space-y-2 border-t border-[var(--linea)] pt-3">
                <p className="truncate px-3 text-xs text-[var(--tinta-2)]">{email}</p>
                <Link href="/cuenta/clave" className="flex min-h-11 items-center px-3 text-sm underline">Cambiar contraseña</Link>
                <form action={salir}><button className="flex w-full items-center gap-3 rounded-[var(--radio)] px-3 py-2.5 text-left text-sm hover:bg-[var(--superficie-2)]"><Icono nombre="salir" />Salir</button></form>
              </div>
            </div>
          </div>
        )}

        <main className={`mx-auto w-full max-w-6xl px-4 py-6 md:px-9 md:py-9 ${esChofer ? "pb-28" : "pb-10"} md:pb-9`}>{children}</main>

        {esChofer && (
          <nav aria-label="Acciones del chofer" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-[var(--linea)] bg-[var(--superficie)] pb-[env(safe-area-inset-bottom)] md:hidden">
            {[{ href: "/", texto: "Inicio", icono: "inicio" }, { href: "/combustible/nueva", texto: "Cargar", icono: "combustible" },
              { href: "/novedades/nueva", texto: "Novedad", icono: "novedades" }, { href: "/servicios", texto: "Servicios", icono: "servicios" }].map((i) => {
              const activo = esActivo(pathname, i.href);
              return (
                <Link key={i.href} href={rutas?.[i.href] ?? i.href} aria-current={activo ? "page" : undefined}
                  className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${activo ? "text-[var(--acento)]" : "text-[var(--tinta-2)]"}`}>
                  <Icono nombre={i.icono} width={22} height={22} />{i.texto}
                </Link>
              );
            })}
          </nav>
        )}
      </div>
    </div>
  );
}
