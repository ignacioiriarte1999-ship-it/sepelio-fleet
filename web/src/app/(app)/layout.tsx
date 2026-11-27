import Link from "next/link";
import { redirect } from "next/navigation";
import { cerrarSesion } from "@/app/login/actions";
import { NAVEGACION } from "@/lib/permisos";
import { obtenerSesion } from "@/lib/sesion";
import { contarNoLeidas } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await obtenerSesion();
  if (s?.mfaPendiente) redirect("/mfa");
  const rol = s?.perfil?.activo ? s.perfil.rol : undefined;
  const sinLeer = rol ? await contarNoLeidas() : 0;
  return (
    <div className="min-h-dvh">
      <header className="border-b border-black/10 dark:border-white/15">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3">
          <strong>SEPELIO FLEET</strong>
          <nav className="flex flex-wrap gap-4 text-sm">
            {NAVEGACION.filter((n) => rol && n.roles.includes(rol)).map((n) => (
              <Link key={n.href} href={n.href} className="hover:underline">{n.texto}</Link>
            ))}
          </nav>
          {rol && (
            <Link href="/notificaciones" className="ml-auto text-sm hover:underline" aria-label={`Notificaciones, ${sinLeer} sin leer`}>
              Avisos{sinLeer > 0 && <span className="ml-1 rounded-full bg-red-700 px-1.5 py-0.5 text-xs text-white">{sinLeer > 99 ? "99+" : sinLeer}</span>}
            </Link>
          )}
          <form action={cerrarSesion}>
            <button className="text-sm underline">Salir</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
