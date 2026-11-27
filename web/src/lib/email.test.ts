import { describe, expect, it, vi } from "vitest";
import { construirEmail, enviarEmail } from "./email";

const cfg = { apiKey: "re_test_key_123456", from: "SEPELIO FLEET <avisos@ejemplo.com.ar>", appUrl: "https://fleet.ejemplo.com.ar/" };
const msg = { para: "ana@ejemplo.com", asunto: "A", texto: "t", html: "<p>t</p>", idempotencia: "envio-1" };
const resp = (status: number, body: unknown) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

describe("construirEmail", () => {
  it("escapa HTML en título y cuerpo (no se puede inyectar marcado)", () => {
    const r = construirEmail({ titulo: "<script>alert(1)</script> & \"x\"", cuerpo: "<img src=x onerror=1>", link: "/vehiculos/1" }, cfg.appUrl);
    expect(r.html).not.toContain("<script>");
    expect(r.html).not.toContain("<img");
    expect(r.html).toContain("&lt;script&gt;");
  });
  it("arma enlaces absolutos solo para rutas internas", () => {
    expect(construirEmail({ titulo: "t", cuerpo: null, link: "/vehiculos/9" }, cfg.appUrl).texto).toContain("https://fleet.ejemplo.com.ar/vehiculos/9");
    for (const malo of ["https://evil.com/x", "//evil.com", "javascript:alert(1)", "vehiculos/9"]) {
      const r = construirEmail({ titulo: "t", cuerpo: null, link: malo }, cfg.appUrl);
      expect(r.texto).not.toContain("evil");
      expect(r.html).not.toContain("javascript:");
    }
  });
  it("el asunto es «Aviso: …» y se acota a 200 caracteres", () => {
    expect(construirEmail({ titulo: "x".repeat(500), cuerpo: null, link: null }, cfg.appUrl).asunto.length).toBeLessThanOrEqual(200);
    expect(construirEmail({ titulo: "El seguro de AB123CD vence en 7 días (27/11/2026)", cuerpo: null, link: null }, cfg.appUrl).asunto)
      .toBe("Aviso: El seguro de AB123CD vence en 7 días (27/11/2026)");
  });
  it("los avisos urgentes llevan [URGENTE] en el asunto y se destacan en el cuerpo", () => {
    const u = construirEmail({ titulo: "El seguro de AB123CD vence hoy", cuerpo: "Hola.", link: "/vehiculos/1", urgente: true }, cfg.appUrl);
    expect(u.asunto).toBe("[URGENTE] Aviso: El seguro de AB123CD vence hoy");
    expect(u.texto.startsWith("URGENTE")).toBe(true);
    expect(u.html).toContain("URGENTE");
    const n = construirEmail({ titulo: "t", cuerpo: "c", link: null, urgente: false }, cfg.appUrl);
    expect(n.asunto.startsWith("[URGENTE]")).toBe(false);
    expect(n.html).not.toContain("URGENTE");
  });
  it("incluye el cuerpo, el enlace y un pie que explica cómo desactivar el correo", () => {
    const r = construirEmail({ titulo: "t", cuerpo: "Hola. Cuando lo renueves, cargá el nuevo documento.", link: "/vehiculos/9" }, cfg.appUrl);
    expect(r.texto).toContain("Hola. Cuando lo renueves");
    expect(r.texto).toContain("Abrir en SEPELIO FLEET: https://fleet.ejemplo.com.ar/vehiculos/9");
    expect(r.texto).toContain("Avisos → Preferencias");
    expect(r.html).toContain("Abrir en SEPELIO FLEET");
  });
});

describe("enviarEmail", () => {
  it("envía con la clave, el remitente y la clave de idempotencia", async () => {
    const f = vi.fn().mockResolvedValue(resp(200, { id: "msg_1" }));
    const r = await enviarEmail(msg, cfg, f as unknown as typeof fetch);
    expect(r).toEqual({ ok: true, id: "msg_1" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init.headers).toMatchObject({ Authorization: "Bearer re_test_key_123456", "Idempotency-Key": "envio-1" });
    expect(JSON.parse(init.body as string)).toMatchObject({ from: cfg.from, to: ["ana@ejemplo.com"], subject: "A" });
  });
  it("distingue errores reintentables (429/5xx/red) de definitivos (4xx)", async () => {
    for (const [status, reint] of [[429, true], [500, true], [503, true], [422, false], [401, false]] as const) {
      const r = await enviarEmail(msg, cfg, vi.fn().mockResolvedValue(resp(status, "x")) as unknown as typeof fetch);
      expect(r).toMatchObject({ ok: false, reintentable: reint });
    }
    const r = await enviarEmail(msg, cfg, vi.fn().mockRejectedValue(new Error("ECONNRESET")) as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, error: "ECONNRESET", reintentable: true });
  });
  it("el mensaje de error no incluye la clave de API", async () => {
    const r = await enviarEmail(msg, cfg, vi.fn().mockResolvedValue(resp(401, "bad")) as unknown as typeof fetch);
    expect(JSON.stringify(r)).not.toContain(cfg.apiKey);
  });
});
