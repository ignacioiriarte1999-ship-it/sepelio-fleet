import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const rpc = vi.fn();
vi.mock("@/lib/supabase/server", () => ({ createServiceClient: () => ({ rpc }) }));
const { GET, POST } = await import("./route");

const SECRETO = "app_secret_de_prueba_123456";
const VERIFY = "verify_token_de_prueba_1234";
const firma = (c: string) => `sha256=${createHmac("sha256", SECRETO).update(c).digest("hex")}`;
const post = (cuerpo: string, cab: Record<string, string> = {}) => POST(new Request("https://x.test/api/webhooks/whatsapp", { method: "POST", body: cuerpo, headers: cab }));
const cuerpoOk = JSON.stringify({ entry: [{ changes: [{ value: { statuses: [{ id: "wamid.A", status: "delivered" }], messages: [{ from: "5491155550000", type: "text", text: { body: "BAJA" } }] } }] }] });

beforeEach(() => { rpc.mockReset(); rpc.mockResolvedValue({ data: true, error: null }); vi.stubEnv("WHATSAPP_APP_SECRET", SECRETO); vi.stubEnv("WHATSAPP_VERIFY_TOKEN", VERIFY); });
afterEach(() => vi.unstubAllEnvs());

describe("GET (verificación de Meta)", () => {
  const get = (q: string) => GET(new Request(`https://x.test/api/webhooks/whatsapp?${q}`));
  it("devuelve el reto solo con el token correcto", async () => {
    const ok = await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=12345`);
    expect([ok.status, await ok.text()]).toEqual([200, "12345"]);
    expect((await get(`hub.mode=subscribe&hub.verify_token=otro&hub.challenge=1`)).status).toBe(403);
    expect((await get(`hub.mode=subscribe&hub.challenge=1`)).status).toBe(403);
  });
  it("no refleja retos con caracteres peligrosos", async () => {
    const r = await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=${encodeURIComponent("<script>")}`);
    expect(await r.text()).toBe("");
  });
  it("responde 503 si el webhook no está configurado", async () => {
    vi.stubEnv("WHATSAPP_APP_SECRET", "");
    expect((await get(`hub.mode=subscribe&hub.verify_token=${VERIFY}&hub.challenge=1`)).status).toBe(503);
  });
});

describe("POST (eventos)", () => {
  it("sin firma, con firma de otro secreto o con cuerpo alterado: 401 y no toca la base", async () => {
    expect((await post(cuerpoOk)).status).toBe(401);
    expect((await post(cuerpoOk, { "x-hub-signature-256": `sha256=${"0".repeat(64)}` })).status).toBe(401);
    expect((await post(cuerpoOk + " ", { "x-hub-signature-256": firma(cuerpoOk) })).status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("con firma válida registra estados y bajas", async () => {
    const r = await post(cuerpoOk, { "x-hub-signature-256": firma(cuerpoOk) });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, estados: 1, bajas: 1 });
    expect(rpc).toHaveBeenCalledWith("registrar_estado_envio", { p_id_externo: "wamid.A", p_estado: "delivered", p_evento_id: "wamid.A:delivered", p_error: null });
    expect(rpc).toHaveBeenCalledWith("baja_whatsapp", { p_digitos: "5491155550000" });
  });
  it("con firma válida pero sin eventos reconocibles responde 200 sin usar la base", async () => {
    const vacio = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: "5491100000001", type: "text", text: { body: "hola" } }] } }] }] });
    const r = await post(vacio, { "x-hub-signature-256": firma(vacio) });
    expect([r.status, await r.json()]).toEqual([200, { ok: true, estados: 0, bajas: 0 }]);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("JSON inválido con firma válida: 400", async () => {
    expect((await post("{no-json", { "x-hub-signature-256": firma("{no-json") })).status).toBe(400);
  });
  it("cuerpo gigante: 413 antes de verificar", async () => {
    expect((await post("x".repeat(1_000_001))).status).toBe(413);
  });
  it("si la base falla responde 500 para que Meta reintente (es idempotente)", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "db caída" } });
    expect((await post(cuerpoOk, { "x-hub-signature-256": firma(cuerpoOk) })).status).toBe(500);
  });
  it("sin configuración responde 503", async () => {
    vi.stubEnv("WHATSAPP_VERIFY_TOKEN", "");
    expect((await post(cuerpoOk, { "x-hub-signature-256": firma(cuerpoOk) })).status).toBe(503);
  });
});
