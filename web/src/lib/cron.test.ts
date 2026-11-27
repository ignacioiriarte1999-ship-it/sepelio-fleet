import { describe, expect, it } from "vitest";
import { autorizadoCron } from "./cron";

const SECRETO = "s".repeat(40);
const req = (auth?: string) => new Request("https://x.test/api/cron/recordatorios", { headers: auth ? { authorization: auth } : {} });

describe("autorizadoCron", () => {
  it("acepta solo el Bearer exacto", () => {
    expect(autorizadoCron(req(`Bearer ${SECRETO}`), SECRETO)).toBe(true);
    expect(autorizadoCron(req(`Bearer ${SECRETO}x`), SECRETO)).toBe(false);
    expect(autorizadoCron(req(`Bearer ${"t".repeat(40)}`), SECRETO)).toBe(false);
    expect(autorizadoCron(req(SECRETO), SECRETO)).toBe(false);
    expect(autorizadoCron(req(), SECRETO)).toBe(false);
  });
  it("rechaza todo si el secreto no está configurado o es corto", () => {
    expect(autorizadoCron(req("Bearer "), "")).toBe(false);
    expect(autorizadoCron(req("Bearer x"), undefined)).toBe(false);
    expect(autorizadoCron(req("Bearer corto"), "corto")).toBe(false);
  });
});
