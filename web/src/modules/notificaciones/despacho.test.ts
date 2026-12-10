import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { despacharEnvios } = await import("./despacho");

const cfg = { apiKey: "re_test_key_123456", from: "avisos@ejemplo.com.ar", appUrl: "https://fleet.ejemplo.com.ar" };
const envio = (o = {}) => ({ id: "e1", notificacion_id: "n1", canal: "email", destino: "ana@ejemplo.com", titulo: "Seguro vence", cuerpo: "c", link: "/vehiculos/1", intentos: 1, ...o });

function bd(lote: unknown[]) {
  const llamadas: { fn: string; args: Record<string, unknown> }[] = [];
  const supabase = { rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => { llamadas.push({ fn, args }); return fn === "reclamar_envios" ? { data: lote, error: null } : { data: null, error: null }; }) };
  return { supabase: supabase as never, llamadas };
}
const fetchOk = () => vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: "msg_9" }), { status: 200 }));

describe("despacharEnvios", () => {
  it("sin proveedor configurado no reclama nada (no gasta intentos)", async () => {
    const { supabase, llamadas } = bd([envio()]);
    expect(await despacharEnvios(supabase, { email: null, whatsapp: null })).toMatchObject({ omitido: "sin_canales_configurados", reclamados: 0 });
    expect(llamadas).toHaveLength(0);
  });
  it("envía y marca ok con el id externo; usa el id del envío como idempotencia", async () => {
    const { supabase, llamadas } = bd([envio()]);
    const f = fetchOk();
    expect(await despacharEnvios(supabase, { email: cfg, whatsapp: null }, 20, f as unknown as typeof fetch)).toEqual({ reclamados: 1, enviados: 1, fallidos: 0 });
    expect(llamadas[0]).toEqual({ fn: "reclamar_envios", args: { p_limite: 20, p_canales: ["email"] } });
    expect(llamadas[1]).toEqual({ fn: "marcar_envio", args: { p_id: "e1", p_ok: true, p_id_externo: "msg_9", p_error: null } });
    expect((f.mock.calls[0] as [string, RequestInit])[1].headers).toMatchObject({ "Idempotency-Key": "e1" });
  });
  it("si el proveedor falla lo marca con el error para que la BD reintente", async () => {
    const { supabase, llamadas } = bd([envio()]);
    const f = vi.fn().mockResolvedValue(new Response("boom", { status: 500 }));
    expect(await despacharEnvios(supabase, { email: cfg, whatsapp: null }, 20, f as unknown as typeof fetch)).toMatchObject({ enviados: 0, fallidos: 1 });
    expect(llamadas[1]?.args).toMatchObject({ p_ok: false, p_id_externo: null });
    expect(String(llamadas[1]?.args.p_error)).toContain("500");
  });
  it("un envío de WhatsApp nunca sale por el canal de email", async () => {
    const { supabase, llamadas } = bd([envio({ canal: "whatsapp", destino: "+5491100000000", plantilla: "p", variables: [] })]);
    const f = fetchOk();
    expect(await despacharEnvios(supabase, { email: cfg, whatsapp: null }, 20, f as unknown as typeof fetch)).toMatchObject({ fallidos: 1 });
    expect(f).not.toHaveBeenCalled();
    expect(String(llamadas[1]?.args.p_error)).toContain("no disponible");
  });
  it("procesa varios y sigue aunque uno falle", async () => {
    const { supabase } = bd([envio({ id: "a" }), envio({ id: "b" }), envio({ id: "c" })]);
    const f = vi.fn().mockResolvedValueOnce(new Response("x", { status: 500 })).mockResolvedValue(new Response(JSON.stringify({ id: "m" }), { status: 200 }));
    expect(await despacharEnvios(supabase, { email: cfg, whatsapp: null }, 20, f as unknown as typeof fetch)).toEqual({ reclamados: 3, enviados: 2, fallidos: 1 });
  });
});

describe("despacharEnvios · WhatsApp", () => {
  const wa = { token: "EAAG_token_de_prueba_123", phoneNumberId: "1029384756", idioma: "es_AR" };
  const envioWa = (o = {}) => envio({ id: "w1", canal: "whatsapp", destino: "+5491155550000", plantilla: "recordatorio_vencimiento", variables: ["Documento seguro", "AB123CD", "vence hoy"], ...o });

  it("reclama solo los canales configurados", async () => {
    const a = bd([]); await despacharEnvios(a.supabase, { email: cfg, whatsapp: wa });
    expect(a.llamadas[0]?.args).toEqual({ p_limite: 20, p_canales: ["email", "whatsapp"] });
    const b = bd([]); await despacharEnvios(b.supabase, { email: null, whatsapp: wa });
    expect(b.llamadas[0]?.args).toEqual({ p_limite: 20, p_canales: ["whatsapp"] });
  });
  it("envía la plantilla y registra el id del mensaje", async () => {
    const { supabase, llamadas } = bd([envioWa()]);
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ messages: [{ id: "wamid.OK" }] }), { status: 200 }));
    expect(await despacharEnvios(supabase, { email: null, whatsapp: wa }, 20, f as unknown as typeof fetch)).toEqual({ reclamados: 1, enviados: 1, fallidos: 0 });
    expect(llamadas[1]).toEqual({ fn: "marcar_envio", args: { p_id: "w1", p_ok: true, p_id_externo: "wamid.OK", p_error: null } });
    expect(JSON.parse((f.mock.calls[0] as [string, RequestInit])[1].body as string).template.name).toBe("recordatorio_vencimiento");
  });
  it("un envío sin plantilla se marca con error y no llama a la API", async () => {
    const { supabase, llamadas } = bd([envioWa({ plantilla: null })]);
    const f = vi.fn();
    expect(await despacharEnvios(supabase, { email: null, whatsapp: wa }, 20, f as unknown as typeof fetch)).toMatchObject({ fallidos: 1 });
    expect(f).not.toHaveBeenCalled();
    expect(String(llamadas[1]?.args.p_error)).toContain("sin plantilla");
  });
  it("mezcla de canales: cada uno sale por su proveedor", async () => {
    const { supabase } = bd([envio({ id: "e" }), envioWa()]);
    const f = vi.fn().mockImplementation(async (url: string) =>
      new Response(JSON.stringify(url.includes("resend") ? { id: "re_1" } : { messages: [{ id: "wamid.2" }] }), { status: 200 }));
    expect(await despacharEnvios(supabase, { email: cfg, whatsapp: wa }, 20, f as unknown as typeof fetch)).toEqual({ reclamados: 2, enviados: 2, fallidos: 0 });
    expect(f.mock.calls.map((c) => (c as [string])[0])).toEqual(["https://api.resend.com/emails", "https://graph.facebook.com/v21.0/1029384756/messages"]);
  });
});

describe("despacharEnvios · urgencia en el correo", () => {
  it("el asunto del correo lleva [URGENTE] cuando el aviso lo es", async () => {
    const { supabase } = bd([envio({ id: "u1", titulo: "El seguro de AB123CD vence hoy", urgente: true }), envio({ id: "u2", titulo: "El seguro de CD456EF vence en 7 días", urgente: false })]);
    const f = fetchOk();
    await despacharEnvios(supabase, { email: cfg, whatsapp: null }, 20, f as unknown as typeof fetch);
    const asuntos = f.mock.calls.map((c) => JSON.parse((c as [string, RequestInit])[1].body as string).subject);
    expect(asuntos).toEqual(["[URGENTE] Aviso: El seguro de AB123CD vence hoy", "Aviso: El seguro de CD456EF vence en 7 días"]);
  });
});

describe("despacharEnvios · push", () => {
  const push = { publicKey: "B".repeat(87), privateKey: "p".repeat(43), subject: "https://fleet.ejemplo.com.ar" };
  const sub = { id: "s1", endpoint: "https://fcm.googleapis.com/fcm/send/x", p256dh: "B".repeat(87), auth: "a".repeat(22) };
  const envioPush = (o = {}) => envio({ id: "p1", canal: "push", destino: "s1", urgente: true, ...o });
  function bdPush(lote: unknown[], subs: unknown[]) {
    const { supabase, llamadas } = bd(lote);
    const filtros: unknown[] = [];
    const q = { select: () => q, in: (_c: string, v: unknown) => { filtros.push(v); return q; }, is: async () => ({ data: subs, error: null }) };
    (supabase as unknown as { from: unknown }).from = vi.fn(() => q);
    return { supabase, llamadas, filtros };
  }

  it("sin claves no reclama push (esperan en cola)", async () => {
    const { supabase, llamadas } = bdPush([envioPush()], [sub]);
    expect(await despacharEnvios(supabase, { email: null, whatsapp: null, push: null })).toMatchObject({ omitido: "sin_canales_configurados" });
    expect(llamadas).toHaveLength(0);
  });
  it("envía al dispositivo con el texto del aviso y registra el envío", async () => {
    const { supabase, llamadas, filtros } = bdPush([envioPush()], [sub]);
    const enviar = vi.fn().mockResolvedValue({ ok: true });
    expect(await despacharEnvios(supabase, { email: null, whatsapp: null, push }, 20, fetch, enviar)).toEqual({ reclamados: 1, enviados: 1, fallidos: 0 });
    expect(llamadas[0]?.args).toEqual({ p_limite: 20, p_canales: ["push"] });
    expect(filtros).toEqual([["s1"]]);
    expect(enviar).toHaveBeenCalledWith({ ...sub }, { titulo: "Seguro vence", cuerpo: "c", link: "/vehiculos/1", tag: "n1", urgente: true }, push);
    expect(llamadas.slice(1)).toEqual([
      { fn: "resultado_suscripcion_push", args: { p_id: "s1", p_vigente: true } },
      { fn: "marcar_envio", args: { p_id: "p1", p_ok: true, p_id_externo: null, p_error: null } },
    ]);
  });
  it("dispositivo vencido (410): se da de baja y no se reintenta", async () => {
    const { supabase, llamadas } = bdPush([envioPush()], [sub]);
    const enviar = vi.fn().mockResolvedValue({ ok: false, vencida: true, error: "dispositivo dado de baja (410)" });
    expect(await despacharEnvios(supabase, { email: null, whatsapp: null, push }, 20, fetch, enviar)).toMatchObject({ fallidos: 1 });
    expect(llamadas.slice(1)).toEqual([{ fn: "resultado_suscripcion_push", args: { p_id: "s1", p_vigente: false } }]);
  });
  it("falla pasajera: queda para reintentar y no toca el dispositivo", async () => {
    const { supabase, llamadas } = bdPush([envioPush()], [sub]);
    const enviar = vi.fn().mockResolvedValue({ ok: false, vencida: false, error: "servicio de notificaciones respondió 503" });
    await despacharEnvios(supabase, { email: null, whatsapp: null, push }, 20, fetch, enviar);
    expect(llamadas.slice(1)).toEqual([{ fn: "marcar_envio", args: { p_id: "p1", p_ok: false, p_id_externo: null, p_error: "servicio de notificaciones respondió 503" } }]);
  });
  it("si el dispositivo ya fue dado de baja no se envía nada", async () => {
    const { supabase } = bdPush([envioPush()], []);
    const enviar = vi.fn();
    expect(await despacharEnvios(supabase, { email: null, whatsapp: null, push }, 20, fetch, enviar)).toMatchObject({ fallidos: 1 });
    expect(enviar).not.toHaveBeenCalled();
  });
});
