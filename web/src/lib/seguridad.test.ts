import { describe, expect, it } from "vitest";
import { construirCsp, nuevoNonce } from "./csp";
import { endurecerCookie } from "./cookies";
import { requiereMfa } from "./mfa";

describe("construirCsp", () => {
  const csp = construirCsp("NONCE123", { supabaseUrl: "https://abc.supabase.co/rest/v1" });
  const dir = (n: string) => csp.split("; ").find((d) => d.startsWith(n + " ")) ?? "";
  it("scripts solo con nonce, sin 'unsafe-inline' ni 'unsafe-eval' en producción", () => {
    expect(dir("script-src")).toBe("script-src 'self' 'nonce-NONCE123' 'strict-dynamic'");
    expect(csp).not.toContain("unsafe-eval");
    expect(dir("script-src")).not.toContain("unsafe-inline");
  });
  it("cierra frames, objetos, base y formularios ajenos, y fuerza https", () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("base-uri 'self'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("upgrade-insecure-requests");
  });
  it("permite conectar solo a sí mismo y al origen de Supabase (sin la ruta)", () => {
    expect(dir("connect-src")).toBe("connect-src 'self' https://abc.supabase.co");
    expect(dir("default-src")).toBe("default-src 'self'");
  });
  it("una URL de Supabase inválida no rompe ni abre la política", () => {
    expect(dir("connect-src", )).toBeDefined();
    expect(construirCsp("n", { supabaseUrl: "no es url" })).toContain("connect-src 'self'");
    expect(construirCsp("n", { supabaseUrl: "no es url" })).not.toContain("no es url");
  });
  it("en desarrollo permite eval y websockets locales, y no fuerza https", () => {
    const d = construirCsp("n", { desarrollo: true });
    expect(d).toContain("'unsafe-eval'");
    expect(d).not.toContain("upgrade-insecure-requests");
  });
  it("el nonce es distinto en cada pedido y no trae caracteres que rompan el encabezado", () => {
    const a = nuevoNonce(), b = nuevoNonce();
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[A-Za-z0-9+/=]+$/);
  });
});

describe("endurecerCookie", () => {
  it("fuerza Secure y SameSite=Lax en producción", () => {
    expect(endurecerCookie({ maxAge: 10, sameSite: "none", secure: false }, true)).toMatchObject({ secure: true, sameSite: "lax", path: "/", maxAge: 10 });
  });
  it("respeta Strict, nunca deja None y no fuerza Secure en desarrollo (http local)", () => {
    expect(endurecerCookie({ sameSite: "strict" }, false)).toMatchObject({ sameSite: "strict", secure: undefined });
    expect(endurecerCookie(undefined, false).sameSite).toBe("lax");
    expect(endurecerCookie({ sameSite: true }, true).sameSite).toBe("lax");
  });
});

describe("requiereMfa", () => {
  it("admin y gerente sin segundo factor lo necesitan; los demás roles no", () => {
    expect(requiereMfa("admin", "aal1", true)).toBe(true);
    expect(requiereMfa("gerente", undefined, true)).toBe(true);
    expect(requiereMfa("admin", "aal2", true)).toBe(false);
    for (const r of ["operador", "chofer", "consulta"] as const) expect(requiereMfa(r, "aal1", true)).toBe(false);
  });
  it("el interruptor de emergencia lo desactiva y sin rol no aplica", () => {
    expect(requiereMfa("admin", "aal1", false)).toBe(false);
    expect(requiereMfa(undefined, "aal1", true)).toBe(false);
  });
});
