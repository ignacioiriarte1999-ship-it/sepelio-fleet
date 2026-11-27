import { describe, expect, it } from "vitest";
import { detectarMime, documentoSchema, sanearNombre } from "./schemas";

const bytes = (...b: number[]) => new Uint8Array([...b, ...new Array(16).fill(0)]);

describe("detectarMime (firma real del archivo)", () => {
  it("reconoce PDF, JPEG, PNG y WebP", () => {
    expect(detectarMime(bytes(0x25, 0x50, 0x44, 0x46, 0x2d))).toBe("application/pdf");
    expect(detectarMime(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe("image/jpeg");
    expect(detectarMime(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toBe("image/png");
    expect(detectarMime(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0]))).toBe("image/webp");
  });
  it("rechaza HTML, ejecutables, SVG y archivos truncados", () => {
    const txt = (s: string) => new TextEncoder().encode(s.padEnd(20, " "));
    expect(detectarMime(txt("<html><script>alert(1)</script>"))).toBeNull();
    expect(detectarMime(txt("<svg xmlns='http://www.w3.org/2000/svg'/>"))).toBeNull();
    expect(detectarMime(bytes(0x4d, 0x5a, 0x90))).toBeNull();            // MZ (exe)
    expect(detectarMime(new Uint8Array([0x25, 0x50]))).toBeNull();
  });
});

describe("documentoSchema", () => {
  const ok = { entidad: "vehiculo", tipo: "seguro", numero: "P-1", emision: "2026-01-01", vencimiento: "2027-01-01" };
  it("valida coherencia de fechas y de tipo con el titular", () => {
    expect(documentoSchema.safeParse(ok).success).toBe(true);
    expect(documentoSchema.safeParse({ ...ok, vencimiento: "2025-01-01" }).success).toBe(false);
    expect(documentoSchema.safeParse({ ...ok, tipo: "licencia_conducir" }).success).toBe(false);
    expect(documentoSchema.safeParse({ ...ok, entidad: "chofer", tipo: "seguro" }).success).toBe(false);
    expect(documentoSchema.safeParse({ ...ok, entidad: "chofer", tipo: "licencia_conducir" }).success).toBe(true);
  });
});

describe("sanearNombre", () => {
  it("neutraliza separadores de ruta y caracteres de control", () => {
    expect(sanearNombre("../../etc/passwd")).not.toContain("/");
    expect(sanearNombre("a\\b\u0000c.pdf")).toBe("a_b_c.pdf");
  });
});
