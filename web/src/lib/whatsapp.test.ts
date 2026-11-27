import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { enviarWhatsApp, esPedidoDeBaja, firmaMetaValida, interpretarWebhook, limpiarVariable, normalizarTelefonoAR, tokenVerificacionValido } from "./whatsapp";

const cfg = { token: "EAAG_token_de_prueba_123", phoneNumberId: "1029384756", idioma: "es_AR" };
const msg = { telefono: "+5491155550000", plantilla: "recordatorio_vencimiento", variables: ["Documento seguro", "AB123CD", "vence en 7 días (27/11/2026)"] };
const resp = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

describe("enviarWhatsApp", () => {
  it("envía una plantilla con las variables en orden, al número sin '+'", async () => {
    const f = vi.fn().mockResolvedValue(resp(200, { messages: [{ id: "wamid.XYZ" }] }));
    expect(await enviarWhatsApp(msg, cfg, f as unknown as typeof fetch)).toEqual({ ok: true, id: "wamid.XYZ" });
    const [url, init] = f.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://graph.facebook.com/v21.0/1029384756/messages");
    expect(init.headers).toMatchObject({ Authorization: "Bearer EAAG_token_de_prueba_123" });
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ messaging_product: "whatsapp", to: "5491155550000", type: "template" });
    expect(body.template).toMatchObject({ name: "recordatorio_vencimiento", language: { code: "es_AR" } });
    expect(body.template.components[0].parameters.map((p: { text: string }) => p.text)).toEqual(msg.variables);
  });
  it("rechaza teléfonos inválidos sin llamar a la API", async () => {
    const f = vi.fn();
    for (const t of ["", "abc", "123", "+54 9 11 5555 0000 99999999"]) expect(await enviarWhatsApp({ ...msg, telefono: t }, cfg, f as unknown as typeof fetch)).toMatchObject({ ok: false, reintentable: false });
    expect(f).not.toHaveBeenCalled();
  });
  it("clasifica errores: límites de tasa y 5xx se reintentan; plantilla/número inválido no", async () => {
    const caso = async (status: number, code?: number) =>
      enviarWhatsApp(msg, cfg, vi.fn().mockResolvedValue(resp(status, { error: { code, message: "x" } })) as unknown as typeof fetch);
    expect(await caso(429)).toMatchObject({ reintentable: true });
    expect(await caso(500)).toMatchObject({ reintentable: true });
    expect(await caso(400, 130429)).toMatchObject({ reintentable: true });
    expect(await caso(400, 131026)).toMatchObject({ reintentable: false });
    expect(await caso(400, 132001)).toMatchObject({ reintentable: false });
    expect(await caso(401, 190)).toMatchObject({ reintentable: false });
  });
  it("una respuesta 200 sin id de mensaje se trata como fallo (no se da por enviado)", async () => {
    expect(await enviarWhatsApp(msg, cfg, vi.fn().mockResolvedValue(resp(200, {})) as unknown as typeof fetch)).toMatchObject({ ok: false });
  });
  it("falla de red: reintentable, y el error nunca incluye el token", async () => {
    const r = await enviarWhatsApp(msg, cfg, vi.fn().mockRejectedValue(new Error("ETIMEDOUT")) as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, error: "ETIMEDOUT", reintentable: true });
    const r2 = await enviarWhatsApp(msg, cfg, vi.fn().mockResolvedValue(resp(400, { error: { code: 1, message: "bad" } })) as unknown as typeof fetch);
    expect(JSON.stringify(r2)).not.toContain(cfg.token);
  });
});

describe("limpiarVariable", () => {
  it("quita saltos de línea, tabulaciones y espacios repetidos (Meta los rechaza) y evita vacíos", () => {
    expect(limpiarVariable("a\nb\t\tc    d")).toBe("a b c d");
    expect(limpiarVariable("")).toBe("-");
    expect(limpiarVariable(null)).toBe("-");
    expect(limpiarVariable("x".repeat(900))).toHaveLength(500);
  });
});

describe("firma y token del webhook", () => {
  const secreto = "app_secret_de_prueba_123456";
  const cuerpo = JSON.stringify({ entry: [] });
  const firma = (c: string, s = secreto) => `sha256=${createHmac("sha256", s).update(c).digest("hex")}`;
  it("acepta solo la firma HMAC exacta del cuerpo crudo", () => {
    expect(firmaMetaValida(cuerpo, firma(cuerpo), secreto)).toBe(true);
    expect(firmaMetaValida(cuerpo + " ", firma(cuerpo), secreto)).toBe(false);          // cuerpo alterado
    expect(firmaMetaValida(cuerpo, firma(cuerpo, "otro_secreto_distinto_1"), secreto)).toBe(false);
    for (const mala of [null, "", "sha256=", "sha256=zz", "md5=abc", firma(cuerpo).slice(0, -2)]) expect(firmaMetaValida(cuerpo, mala, secreto)).toBe(false);
  });
  it("compara el token de verificación en tiempo constante y rechaza vacíos/distinto largo", () => {
    expect(tokenVerificacionValido("abcdefghijklmnop", "abcdefghijklmnop")).toBe(true);
    expect(tokenVerificacionValido("abcdefghijklmnoq", "abcdefghijklmnop")).toBe(false);
    expect(tokenVerificacionValido("corto", "abcdefghijklmnop")).toBe(false);
    expect(tokenVerificacionValido(null, "abcdefghijklmnop")).toBe(false);
  });
});

describe("normalizarTelefonoAR", () => {
  it.each([
    ["+54 9 11 5555-0000", "+5491155550000"], ["+5491155550000", "+5491155550000"], ["005491155550000", "+5491155550000"],
    ["5491155550000", "+5491155550000"], ["541155550000", "+5491155550000"], ["1155550000", "+5491155550000"],
    ["(221) 444-5555", "+5492214445555"], ["+1 (415) 555-2671", "+14155552671"],
  ])("%s → %s", (entrada, esperado) => expect(normalizarTelefonoAR(entrada)).toEqual({ ok: true, telefono: esperado }));
  it.each(["011 15 5555 0000", "15 5555 0000", "abc", "", "+0123456789", "+12", "123"])("pide formato internacional para %s", (entrada) =>
    expect(normalizarTelefonoAR(entrada)).toMatchObject({ ok: false }));
});

describe("interpretarWebhook", () => {
  const payload = (value: unknown) => ({ entry: [{ changes: [{ value }] }] });
  it("extrae estados con su id de evento y el motivo de los fallos", () => {
    const r = interpretarWebhook(payload({ statuses: [
      { id: "wamid.A", status: "delivered" }, { id: "wamid.B", status: "failed", errors: [{ code: 131026, title: "Message undeliverable" }] }, { id: "wamid.C", status: "raro" }, { status: "read" }] }));
    expect(r.estados).toEqual([
      { id: "wamid.A", estado: "delivered", evento: "wamid.A:delivered", error: null },
      { id: "wamid.B", estado: "failed", evento: "wamid.B:failed", error: "131026: Message undeliverable" }]);
  });
  it("detecta pedidos de baja en mensajes entrantes (sin duplicar) e ignora el resto", () => {
    const r = interpretarWebhook(payload({ messages: [
      { from: "5491155550000", type: "text", text: { body: " Baja. " } }, { from: "5491155550000", type: "text", text: { body: "STOP" } },
      { from: "5491100000001", type: "text", text: { body: "hola" } }, { from: "no-numero", type: "text", text: { body: "BAJA" } }, { from: "5491100000002", type: "image" }] }));
    expect(r.bajas).toEqual(["5491155550000"]);
  });
  it("tolera payloads malformados", () => {
    for (const p of [null, undefined, {}, { entry: "x" }, { entry: [null, { changes: "x" }, { changes: [null, {}] }] }, "texto", 42]) expect(interpretarWebhook(p)).toEqual({ estados: [], bajas: [] });
  });
  it("acota la cantidad de eventos por pedido", () => {
    const statuses = Array.from({ length: 500 }, (_, i) => ({ id: `w${i}`, status: "sent" }));
    expect(interpretarWebhook(payload({ statuses })).estados).toHaveLength(200);
  });
});

describe("esPedidoDeBaja", () => {
  it.each(["BAJA", "baja", " Baja! ", "STOP", "Cancelar", "detener", "BASTA", "báscula".replace("báscula", "BAJÁ")])("reconoce %s", (t) => expect(esPedidoDeBaja(t)).toBe(true));
  it.each(["no me den de baja", "dar de baja", "hola", "", "bajar", "stop por favor"])("no confunde %s", (t) => expect(esPedidoDeBaja(t)).toBe(false));
});
