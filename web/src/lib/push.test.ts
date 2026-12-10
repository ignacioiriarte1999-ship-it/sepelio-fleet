import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { armarPayload } = await import("./push");

describe("armarPayload", () => {
  it("arma el contenido corto que lee el service worker", () => {
    expect(JSON.parse(armarPayload({ titulo: "Seguro vence", cuerpo: "AB123CD", link: "/vehiculos/1", tag: "n1" })))
      .toEqual({ t: "Seguro vence", b: "AB123CD", u: "/vehiculos/1", g: "n1" });
  });
  it("solo admite rutas propias y recorta textos largos", () => {
    const d = JSON.parse(armarPayload({ titulo: "x".repeat(300), cuerpo: null, link: "https://otro.sitio/phishing", tag: "n2" }));
    expect(d.u).toBe("/notificaciones");
    expect(d.t).toHaveLength(120);
    expect(d.b).toBe("");
    expect(JSON.parse(armarPayload({ titulo: "a", cuerpo: null, link: "//otro.sitio", tag: "n" })).u).toBe("/notificaciones");
  });
});
