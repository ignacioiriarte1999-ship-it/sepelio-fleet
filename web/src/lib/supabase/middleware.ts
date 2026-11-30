import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { construirCsp, nuevoNonce } from "@/lib/csp";
import { endurecerCookie } from "@/lib/cookies";

// /api/cron/* y /api/webhooks/* no usan sesión: cada endpoint se autentica con su propio secreto
// (Bearer CRON_SECRET en lib/cron.ts; firma HMAC de Meta en lib/whatsapp.ts).
const PUBLICAS = ["/login", "/api/health", "/api/cron", "/api/webhooks", "/manifest.webmanifest", "/sw.js", "/icons"];

/** Refresca la sesión, exige login y fija la CSP (con nonce) en el pedido y en la respuesta. */
export async function actualizarSesion(request: NextRequest) {
  const nonce = nuevoNonce();
  const csp = construirCsp(nonce, { supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL, desarrollo: process.env.NODE_ENV !== "production" });

  // Next lee el nonce del encabezado CSP del PEDIDO para etiquetar sus propios scripts.
  const siguiente = () => {
    const h = new Headers(request.headers);
    h.set("x-nonce", nonce);
    h.set("content-security-policy", csp);
    const r = NextResponse.next({ request: { headers: h } });
    r.headers.set("Content-Security-Policy", csp);
    return r;
  };
  const redirigir = (ruta: string) => {
    const r = NextResponse.redirect(new URL(ruta, request.url));
    r.headers.set("Content-Security-Policy", csp);
    return r;
  };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // La vista previa de diseño (datos de muestra) solo se sirve en desarrollo.
  const publicas = process.env.NODE_ENV === "production" ? PUBLICAS : [...PUBLICAS, "/vista-previa"];
  const esPublica = publicas.some((p) => request.nextUrl.pathname === p || request.nextUrl.pathname.startsWith(p + "/"));
  if (!url || !key) {
    // Sin configuración no se puede autenticar: solo se sirven las rutas públicas.
    return esPublica ? siguiente() : redirigir("/login");
  }

  let response = siguiente();
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => request.cookies.set(name, value));
        response = siguiente();
        list.forEach(({ name, value, options }) => response.cookies.set(name, value, endurecerCookie(options)));
      },
    },
  });

  // getUser() valida el token contra Auth; no confiar en getSession() en el servidor.
  const { data } = await supabase.auth.getUser();
  if (!data.user && !esPublica) return redirigir("/login");
  return response;
}
