/**
 * Content-Security-Policy con nonce por pedido. `strict-dynamic` permite que los scripts con nonce carguen
 * a los demás (Next los inyecta); sin nonce válido, ningún script en línea se ejecuta (mitiga XSS).
 */
export function construirCsp(nonce: string, o: { supabaseUrl?: string; desarrollo?: boolean } = {}): string {
  let supabase = "";
  try { supabase = o.supabaseUrl ? new URL(o.supabaseUrl).origin : ""; } catch { supabase = ""; }
  const dev = o.desarrollo === true;
  const directivas = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",                       // Next/React usan estilos en línea; el riesgo de scripts es el que importa
    "img-src 'self' data: blob:",                             // data: para el QR del autenticador
    "font-src 'self'",
    `connect-src 'self'${supabase ? ` ${supabase}` : ""}${dev ? " ws: http://localhost:*" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (!dev) directivas.push("upgrade-insecure-requests");
  return directivas.join("; ");
}

export function nuevoNonce(): string {
  return btoa(crypto.randomUUID());
}
