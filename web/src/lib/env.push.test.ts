import { createECDH } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { contactoPush, diagnosticoPush, pushEnv } from "./env";

const par = createECDH("prime256v1"); par.generateKeys();
const PUB = par.getPublicKey().toString("base64url");
const PRIV = par.getPrivateKey().toString("base64url");
const otro = createECDH("prime256v1"); otro.generateKeys();
afterEach(() => vi.unstubAllEnvs());
function env(o: Record<string, string | undefined>) {
  for (const k of ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "APP_URL", "VERCEL_PROJECT_PRODUCTION_URL"]) vi.stubEnv(k, o[k] ?? "");
}

describe("pushEnv", () => {
  it("lee las claves y usa APP_URL como contacto", () => {
    env({ VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: PRIV, APP_URL: "https://fleet.ejemplo.com.ar" });
    expect(pushEnv()).toEqual({ publicKey: PUB, privateKey: PRIV, subject: "https://fleet.ejemplo.com.ar" });
  });
  it("tolera comillas, espacios, «NOMBRE=» adelante y la URL sin https://", () => {
    env({ VAPID_PUBLIC_KEY: ` "VAPID_PUBLIC_KEY=${PUB}" `, VAPID_PRIVATE_KEY: `'${PRIV}'\n`, VERCEL_PROJECT_PRODUCTION_URL: "web.vercel.app" });
    expect(pushEnv()).toEqual({ publicKey: PUB, privateKey: PRIV, subject: "https://web.vercel.app" });
  });
  it("explica qué falta sin mostrar valores", () => {
    env({});
    expect(diagnosticoPush()).toBe("faltan_claves");
    env({ VAPID_PUBLIC_KEY: "corta", VAPID_PRIVATE_KEY: PRIV, APP_URL: "https://a.b" });
    expect(diagnosticoPush()).toBe("clave_publica_invalida");
    env({ VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: "con espacios en el medio de la clave privada xx", APP_URL: "https://a.b" });
    expect(diagnosticoPush()).toBe("clave_privada_invalida");
    env({ VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: PRIV });
    expect(diagnosticoPush()).toBe("falta_contacto");
    env({ VAPID_PUBLIC_KEY: PUB, VAPID_PRIVATE_KEY: otro.getPrivateKey().toString("base64url"), APP_URL: "https://a.b" });
    expect(diagnosticoPush()).toBe("claves_no_coinciden");
    env({ VAPID_PUBLIC_KEY: PRIV.padEnd(87, "A"), VAPID_PRIVATE_KEY: PUB, APP_URL: "https://a.b" });
    expect(diagnosticoPush()).not.toBe("ok");
  });
});

describe("contactoPush", () => {
  it("usa el dominio de producción de Vercel antes que APP_URL, sin ruta ni puerto", () => {
    env({ VERCEL_PROJECT_PRODUCTION_URL: "web-sepelio-fleet.vercel.app", APP_URL: "http://localhost:3000" });
    expect(contactoPush()).toBe("https://web-sepelio-fleet.vercel.app");
    env({ APP_URL: "https://fleet.ejemplo.com.ar/login?x=1" });
    expect(contactoPush()).toBe("https://fleet.ejemplo.com.ar");
  });
  it("descarta localhost, IPs y mailto inválidos (Apple los rechaza)", () => {
    env({ APP_URL: "http://localhost:3000" });
    expect(contactoPush()).toBe("");
    env({ VAPID_SUBJECT: "mailto:sin-arroba", APP_URL: "http://127.0.0.1:3100" });
    expect(contactoPush()).toBe("");
    env({ VAPID_SUBJECT: "mailto:avisos@ejemplo.com.ar", APP_URL: "https://a.b" });
    expect(contactoPush()).toBe("mailto:avisos@ejemplo.com.ar");
  });
});
