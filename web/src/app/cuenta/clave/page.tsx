import Link from "next/link";
import { redirect } from "next/navigation";
import { cerrarSesion } from "@/app/login/actions";
import { Aviso, Boton } from "@/components/ui";
import { obtenerSesion } from "@/lib/sesion";
import { cambiarMiClave } from "@/modules/usuarios/actions";
import { CampoClave } from "@/modules/usuarios/components";

export const dynamic = "force-dynamic";

/** Cambio de la propia contraseña. Obligatorio cuando un admin puso una temporal. */
export default async function CambiarClavePage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  const q = await searchParams;
  const obligatorio = s.debeCambiarClave;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-4 py-10">
      {!obligatorio && <Link href="/" className="text-sm underline">← Volver al tablero</Link>}
      <div>
        <h1 className="text-xl font-semibold">{obligatorio ? "Elegí tu contraseña" : "Cambiar contraseña"}</h1>
        <p className="mt-1 text-sm text-[var(--tinta-2)]">
          {obligatorio ? "Entraste con una contraseña temporal. Antes de seguir, elegí una que solo sepas vos." : s.user.email}
        </p>
      </div>
      <Aviso ok={q.ok} error={q.error} />
      {q.ok && !obligatorio ? (
        <Link href="/" className="text-sm underline">Ir al tablero</Link>
      ) : (
        <form action={cambiarMiClave} className="space-y-4">
          <CampoClave label={obligatorio ? "Contraseña temporal" : "Contraseña actual"} nombre="actual" nueva={false} />
          <CampoClave label="Contraseña nueva" nombre="clave" ayuda="Mínimo 10 caracteres, con letras y números." />
          <CampoClave label="Repetí la contraseña nueva" nombre="repetir" />
          <Boton>Guardar contraseña</Boton>
        </form>
      )}
      {obligatorio && <form action={cerrarSesion}><button className="text-sm underline">Salir</button></form>}
    </main>
  );
}
