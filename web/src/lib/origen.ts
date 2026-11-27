/**
 * Defensa CSRF para rutas JSON que usan la sesión por cookie: exige JSON y un `Origin` igual al `Host`.
 * (Un formulario ajeno no puede enviar application/json sin preflight CORS, y el Origin delata el sitio de origen.)
 */
export function pedidoDelMismoSitio(request: Request): boolean {
  const tipo = request.headers.get("content-type") ?? "";
  if (!/^application\/json(\s*;|$)/i.test(tipo)) return false;
  const origen = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origen || !host) return false;
  try { return new URL(origen).host === host; } catch { return false; }
}
