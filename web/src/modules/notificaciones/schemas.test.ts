import { describe, expect, it } from "vitest";
import { leerRegla, parsearDias, suscripcionPushSchema } from "./schemas";

const form = (o: Record<string, string | string[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) for (const x of Array.isArray(v) ? v : [v]) f.append(k, x);
  return f;
};

describe("parsearDias", () => {
  it("ordena, deduplica y tolera espacios", () => expect(parsearDias(" 30, 15,7 ,1,0,7")).toEqual([0, 1, 7, 15, 30]));
  it("rechaza vacío, negativos, decimales, texto y > 365", () => {
    for (const v of ["", " , ", "-1", "1.5", "a,2", "366", "7;15"]) expect(parsearDias(v)).toBeNull();
  });
});

describe("leerRegla", () => {
  const ok = { anticipaciones: "30,7,0", roles: ["admin", "operador"], email: "on", whatsapp: "on", activa: "on" };
  it("convierte el formulario", () => {
    const r = leerRegla(form(ok));
    expect(r.success && r.data).toMatchObject({ anticipaciones: [0, 7, 30], roles: ["admin", "operador"], email: true, whatsapp: true, activa: true, anticipacion_km: null });
  });
  it("exige al menos un rol y rechaza roles desconocidos", () => {
    expect(leerRegla(form({ ...ok, roles: [] })).success).toBe(false);
    expect(leerRegla(form({ ...ok, roles: ["root"] })).success).toBe(false);
  });
  it("valida la anticipación en km si viene", () => {
    expect(leerRegla(form({ ...ok, anticipacion_km: "1000" })).success).toBe(true);
    for (const km of ["0", "-5", "1.5", "abc"]) expect(leerRegla(form({ ...ok, anticipacion_km: km })).success).toBe(false);
  });
  it("los checkboxes ausentes son falsos", () => {
    const r = leerRegla(form({ anticipaciones: "7", roles: ["admin"] }));
    expect(r.success && [r.data.email, r.data.whatsapp, r.data.activa]).toEqual([false, false, false]);
  });
});

describe("suscripcionPushSchema", () => {
  const ok = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "B".repeat(87), auth: "a_b-".repeat(6) }, dispositivo: "Android · Chrome" };
  it("acepta la suscripción que entrega el navegador", () => expect(suscripcionPushSchema.safeParse(ok).success).toBe(true));
  it("rechaza endpoints sin https, claves raras o faltantes", () => {
    expect(suscripcionPushSchema.safeParse({ ...ok, endpoint: "http://fcm.googleapis.com/x" }).success).toBe(false);
    expect(suscripcionPushSchema.safeParse({ ...ok, keys: { ...ok.keys, auth: "<script>" } }).success).toBe(false);
    expect(suscripcionPushSchema.safeParse({ endpoint: ok.endpoint }).success).toBe(false);
  });
});
