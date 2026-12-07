"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Modo = "enrolar" | "verificar";

/** Segundo factor con aplicación autenticadora (TOTP). Se usa el cliente del navegador, como indica Supabase. */
export function MfaForm({ modo, factorId }: { modo: Modo; factorId?: string }) {
  const router = useRouter();
  const [factor, setFactor] = useState<string | undefined>(factorId);
  const [qr, setQr] = useState<string | null>(null);
  const [secreto, setSecreto] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function iniciar() {
    setOcupado(true); setError(null);
    const supabase = createClient();
    // Si quedó un alta a medias (sin verificar), se descarta para poder empezar de nuevo.
    const { data: lista } = await supabase.auth.mfa.listFactors();
    for (const f of lista?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `SEPELIO FLEET ${new Date().toISOString().slice(0, 10)}` });
    setOcupado(false);
    if (e || !data) { setError("No se pudo iniciar la configuración. Probá de nuevo."); return; }
    setFactor(data.id); setQr(data.totp.qr_code); setSecreto(data.totp.secret);
  }

  async function verificar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!factor) return;
    setOcupado(true); setError(null);
    const { error: e } = await createClient().auth.mfa.challengeAndVerify({ factorId: factor, code: codigo.replace(/\s/g, "") });
    setOcupado(false);
    if (e) { setError("Código incorrecto o vencido. Revisá la hora de tu teléfono y probá con el código nuevo."); setCodigo(""); return; }
    router.replace("/");
    router.refresh();
  }

  const campo = (
    <form onSubmit={verificar} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">Código de 6 dígitos
        <input value={codigo} onChange={(e) => setCodigo(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus
          className="rounded border border-black/20 bg-transparent px-3 py-2 text-lg tracking-widest dark:border-white/25" />
      </label>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button disabled={ocupado} className="rounded bg-[var(--acento)] px-3 py-2 font-medium text-[var(--sobre-acento)] disabled:opacity-60">{ocupado ? "Verificando…" : "Verificar"}</button>
    </form>
  );

  if (modo === "verificar") return campo;
  if (!qr) {
    return (
      <div className="flex flex-col gap-3 text-sm">
        <p>Para proteger los datos de la flota, las cuentas de administración necesitan un segundo paso con una aplicación autenticadora (Google Authenticator, Microsoft Authenticator, Authy, 1Password…).</p>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        <button onClick={iniciar} disabled={ocupado} className="rounded bg-[var(--acento)] px-3 py-2 font-medium text-[var(--sobre-acento)] disabled:opacity-60">{ocupado ? "Preparando…" : "Configurar autenticador"}</button>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 text-sm">
      <p>1. Escaneá este código con tu aplicación autenticadora.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} alt="Código QR para la aplicación autenticadora" width={200} height={200} className="self-center rounded bg-white p-2" />
      <details><summary className="cursor-pointer">¿No podés escanear? Ingresá la clave a mano</summary><code className="mt-2 block break-all rounded bg-black/10 p-2 dark:bg-white/10">{secreto}</code></details>
      <p>2. Escribí el código de 6 dígitos que muestra la aplicación.</p>
      {campo}
    </div>
  );
}
