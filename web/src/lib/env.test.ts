import { afterEach, describe, expect, it, vi } from "vitest";
import { estadoConfiguracion, publicEnv, serverEnv } from "./env";

afterEach(() => vi.unstubAllEnvs());

describe("env", () => {
  it("rechaza variables públicas ausentes", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "");
    expect(() => publicEnv()).toThrow();
    expect(estadoConfiguracion().supabasePublico).toBe(false);
  });

  it("acepta variables públicas válidas", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://ejemplo.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "x".repeat(40));
    expect(publicEnv().NEXT_PUBLIC_SUPABASE_URL).toBe("https://ejemplo.supabase.co");
    expect(estadoConfiguracion().supabasePublico).toBe(true);
  });

  it("exige un CRON_SECRET largo y la service role en el servidor", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "y".repeat(40));
    vi.stubEnv("CRON_SECRET", "corto");
    expect(() => serverEnv()).toThrow();
    vi.stubEnv("CRON_SECRET", "z".repeat(40));
    expect(serverEnv().CRON_SECRET).toHaveLength(40);
  });

  it("la clave service_role nunca figura entre las variables públicas", () => {
    const src = Object.keys(process.env).filter((k) => k.startsWith("NEXT_PUBLIC_"));
    expect(src.some((k) => /SERVICE|SECRET/i.test(k))).toBe(false);
  });
});
