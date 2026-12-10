import { afterEach, describe, expect, it, vi } from "vitest";
import { diagnosticoPush, pushEnv } from "./env";

const PUB = "B" + "x".repeat(86);
const PRIV = "p".repeat(43);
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
  });
});
