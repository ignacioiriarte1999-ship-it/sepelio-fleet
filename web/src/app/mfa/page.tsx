import { redirect } from "next/navigation";
import { cerrarSesion } from "@/app/login/actions";
import { MfaForm } from "@/components/MfaForm";
import { MFA_ACTIVO } from "@/lib/mfa";
import { obtenerSesion } from "@/lib/sesion";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Segundo factor obligatorio para admin y gerente. Sin esto la base de datos no les concede ningún permiso. */
export default async function MfaPage() {
  if (!MFA_ACTIVO) redirect("/"); // Segundo factor apagado por ahora (ver lib/mfa.ts).
  const s = await obtenerSesion();
  if (!s) redirect("/login");
  if (!s.mfaPendiente) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase.auth.mfa.listFactors();
  const verificado = data?.totp?.[0];
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-5 px-4">
      <h1 className="text-xl font-semibold">{verificado ? "Verificación en dos pasos" : "Activá la verificación en dos pasos"}</h1>
      <MfaForm modo={verificado ? "verificar" : "enrolar"} factorId={verificado?.id} />
      <form action={cerrarSesion}><button className="text-sm underline">Salir</button></form>
      <p className="text-xs opacity-60">Si perdiste el acceso a tu autenticador, otro administrador (o el responsable técnico desde el panel de Supabase) puede restablecerlo. Ver docs/SALIDA_A_PRODUCCION.md.</p>
    </main>
  );
}
