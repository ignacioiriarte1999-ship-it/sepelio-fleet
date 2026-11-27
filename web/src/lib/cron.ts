import { createHash, timingSafeEqual } from "node:crypto";

/** Verifica `Authorization: Bearer <CRON_SECRET>` en tiempo constante (Vercel Cron lo envía así). */
export function autorizadoCron(request: Request, secreto: string | undefined): boolean {
  if (!secreto || secreto.length < 32) return false;
  const cabecera = request.headers.get("authorization") ?? "";
  const m = /^Bearer (.+)$/.exec(cabecera);
  if (!m) return false;
  const h = (x: string) => createHash("sha256").update(x).digest();
  return timingSafeEqual(h(m[1] as string), h(secreto));
}
