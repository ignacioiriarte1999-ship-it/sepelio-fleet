import { beforeEach, describe, expect, it, vi } from "vitest";
import { pedidoDelMismoSitio } from "@/lib/origen";

vi.mock("server-only", () => ({}));
const sesion = vi.fn();
const core = vi.fn();
vi.mock("@/lib/sesion", () => ({ obtenerSesion: () => sesion(), obtenerMiChoferId: async () => "chofer-1" }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({}) }));
vi.mock("@/modules/combustible/registrar", () => ({ registrarCargaCore: (...a: unknown[]) => core(...a) }));
const { POST } = await import("./route");

const cuerpo = JSON.stringify({ vehiculo_id: "v", km: "100" });
const pedido = (o: { body?: string; tipo?: string | null; origen?: string | null; host?: string } = {}) => {
  const h: Record<string, string> = {};
  if (o.tipo !== null) h["content-type"] = o.tipo ?? "application/json";
  if (o.origen !== null) h.origin = o.origen ?? "https://fleet.ejemplo.com.ar";
  h.host = o.host ?? "fleet.ejemplo.com.ar";
  return new Request("https://fleet.ejemplo.com.ar/api/combustible/registrar", { method: "POST", headers: h, body: o.body ?? cuerpo });
};
const con = (rol: string, extra: object = {}) => sesion.mockResolvedValue({ perfil: { rol, activo: true }, mfaPendiente: false, ...extra });

describe("pedidoDelMismoSitio (defensa CSRF)", () => {
  const r = (h: Record<string, string>) => pedidoDelMismoSitio(new Request("https://x.test/a", { method: "POST", headers: h }));
  it("exige JSON y Origin igual al Host", () => {
    expect(r({ "content-type": "application/json", origin: "https://a.com", host: "a.com" })).toBe(true);
    expect(r({ "content-type": "application/json; charset=utf-8", origin: "https://a.com", host: "a.com" })).toBe(true);
    expect(r({ "content-type": "application/x-www-form-urlencoded", origin: "https://a.com", host: "a.com" })).toBe(false);
    expect(r({ "content-type": "text/plain", origin: "https://a.com", host: "a.com" })).toBe(false);
    expect(r({ "content-type": "application/json", origin: "https://evil.com", host: "a.com" })).toBe(false);
    expect(r({ "content-type": "application/json", host: "a.com" })).toBe(false);
    expect(r({ "content-type": "application/json", origin: "no-es-url", host: "a.com" })).toBe(false);
    expect(r({ "content-type": "application/json", origin: "https://a.com.evil.com", host: "a.com" })).toBe(false);
  });
});

describe("POST /api/combustible/registrar", () => {
  beforeEach(() => { vi.clearAllMocks(); core.mockResolvedValue({ ok: true, id: "c1", aviso: null }); });

  it("rechaza pedidos de otro origen o sin JSON (403) antes de mirar la sesión", async () => {
    for (const p of [pedido({ origen: "https://evil.com" }), pedido({ tipo: "text/plain" }), pedido({ origen: null })]) expect((await POST(p)).status).toBe(403);
    expect(sesion).not.toHaveBeenCalled();
  });
  it("sin sesión: 401 (la cola local conserva la carga)", async () => {
    sesion.mockResolvedValue(null);
    expect((await POST(pedido())).status).toBe(401);
  });
  it("sin permiso: 403 para consulta/gerente, cuentas inactivas y admin sin segundo factor", async () => {
    for (const rol of ["consulta", "gerente"]) { con(rol); expect((await POST(pedido())).status).toBe(403); }
    sesion.mockResolvedValue({ perfil: { rol: "operador", activo: false }, mfaPendiente: false }); expect((await POST(pedido())).status).toBe(403);
    con("admin", { mfaPendiente: true }); expect((await POST(pedido())).status).toBe(403);
    expect(core).not.toHaveBeenCalled();
  });
  it("registra para admin, operador y chofer; el chofer se identifica con su ficha", async () => {
    for (const rol of ["admin", "operador"]) { con(rol); const r = await POST(pedido()); expect([r.status, await r.json()]).toEqual([200, { ok: true, id: "c1", aviso: null }]); }
    con("chofer"); await POST(pedido());
    expect(core).toHaveBeenLastCalledWith(expect.anything(), { vehiculo_id: "v", km: "100" }, { rolChofer: true, miChoferId: "chofer-1" });
  });
  it("traduce los resultados: rechazada → 422/400 con el motivo (la cola NO reintenta)", async () => {
    con("operador");
    core.mockResolvedValue({ ok: false, error: "Kilometraje inconsistente", estado: 422 });
    const r = await POST(pedido());
    expect([r.status, await r.json()]).toEqual([422, { ok: false, error: "Kilometraje inconsistente" }]);
    core.mockResolvedValue({ ok: false, error: "Datos inválidos", estado: 400 });
    expect((await POST(pedido())).status).toBe(400);
  });
  it("JSON inválido, arreglo o cuerpo enorme: 400/413 sin llamar al núcleo", async () => {
    con("operador");
    expect((await POST(pedido({ body: "{roto" }))).status).toBe(400);
    expect((await POST(pedido({ body: "[1,2]" }))).status).toBe(400);
    expect((await POST(pedido({ body: "null" }))).status).toBe(400);
    expect((await POST(pedido({ body: "x".repeat(10_001) }))).status).toBe(413);
    expect(core).not.toHaveBeenCalled();
  });
  it("un error inesperado devuelve 500 genérico (reintentable) sin filtrar detalles", async () => {
    con("operador");
    const espia = vi.spyOn(console, "error").mockImplementation(() => undefined);
    core.mockRejectedValue(new Error("password=secreta en la cadena de conexión"));
    const r = await POST(pedido());
    expect(r.status).toBe(500);
    expect(JSON.stringify(await r.json())).not.toContain("secreta");
    espia.mockRestore();
  });
});
