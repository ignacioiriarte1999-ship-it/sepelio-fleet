"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { bloqueoVigente, claveCorreo, claveIp, ipDe, registrarExito, registrarFallo } from "@/modules/auth/limite";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

/** Cliente con service_role para el limitador. Sin esa clave (desarrollo) el límite no se aplica; /api/health lo informa. */
function servicioLimitador() {
  try { return createServiceClient(); } catch { return null; }
}

export async function iniciarSesion(_: { error?: string } | undefined, formData: FormData) {
  const parsed = schema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Revisá el correo y la contraseña." };

  const svc = servicioLimitador();
  const ip = ipDe(await headers());
  if (svc) {
    const espera = await bloqueoVigente(svc, [claveCorreo(parsed.data.email), claveIp(ip)]);
    // Mismo mensaje exista o no la cuenta: el bloqueo se basa solo en el intento, no revela nada.
    if (espera !== null) return { error: `Demasiados intentos fallidos. Probá de nuevo en ${espera} minuto(s).` };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (svc) await registrarFallo(svc, parsed.data.email, ip);
    // Mensaje genérico: no revelar si el correo existe.
    return { error: "Credenciales inválidas." };
  }
  if (svc) await registrarExito(svc, parsed.data.email);
  redirect("/");
}

export async function cerrarSesion() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
