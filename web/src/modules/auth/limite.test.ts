import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { bloqueoVigente, claveCorreo, claveIp, ipDe, MAX_POR_CORREO, MAX_POR_IP, minutosRestantes, registrarExito, registrarFallo } = await import("./limite");

const svc = (impl: (fn: string, a: Record<string, unknown>) => { data?: unknown; error?: { message: string } | null }) => {
  const llamadas: { fn: string; args: Record<string, unknown> }[] = [];
  return { cliente: { rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => { llamadas.push({ fn, args }); return { data: null, error: null, ...impl(fn, args) }; }) } as never, llamadas };
};

describe("claves anonimizadas", () => {
  it("son hashes sha256 y el correo se normaliza", () => {
    expect(claveCorreo(" Ana@Correo.com ")).toBe(claveCorreo("ana@correo.com"));
    expect(claveCorreo("ana@correo.com")).toMatch(/^[0-9a-f]{64}$/);
    expect(claveCorreo("ana@correo.com")).not.toContain("ana");
    expect(claveIp("1.2.3.4")).not.toBe(claveCorreo("1.2.3.4"));
  });
});

describe("ipDe", () => {
  const h = (o: Record<string, string>) => ({ get: (n: string) => o[n] ?? null });
  it("usa x-real-ip, luego el primer x-forwarded-for, y agrupa lo raro como desconocida", () => {
    expect(ipDe(h({ "x-real-ip": "203.0.113.5" }))).toBe("203.0.113.5");
    expect(ipDe(h({ "x-forwarded-for": "198.51.100.7, 10.0.0.1" }))).toBe("198.51.100.7");
    expect(ipDe(h({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
    for (const raro of ["<script>", "", "a".repeat(100), "1.2.3.4; drop"]) expect(ipDe(h({ "x-real-ip": raro }))).toBe("desconocida");
    expect(ipDe(h({}))).toBe("desconocida");
  });
});

describe("bloqueoVigente", () => {
  it("devuelve los minutos que faltan (el mayor de todas las claves) o null", async () => {
    const ahora = new Date("2026-11-27T12:00:00Z");
    const { cliente } = svc((_, a) => ({ data: a.p_clave === "a" ? "2026-11-27T12:10:30Z" : "2026-11-27T12:03:00Z" }));
    expect(await bloqueoVigente(cliente, ["a", "b"], ahora)).toBe(11);
    expect(await bloqueoVigente(svc(() => ({ data: null })).cliente, ["a"], ahora)).toBeNull();
  });
  it("si la base falla no bloquea a todos (falla abierto) y lo registra sin datos personales", async () => {
    const espia = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await bloqueoVigente(svc(() => ({ error: { message: "db caída" } })).cliente, ["a"])).toBeNull();
    expect(espia).toHaveBeenCalled();
    espia.mockRestore();
  });
  it("minutosRestantes nunca baja de 1", () => expect(minutosRestantes("2026-11-27T12:00:10Z", new Date("2026-11-27T12:00:00Z"))).toBe(1));
});

describe("registrarFallo / registrarExito", () => {
  it("cuenta el fallo por correo (máx. 5) y por IP (máx. 20) con claves hash", async () => {
    const { cliente, llamadas } = svc(() => ({}));
    await registrarFallo(cliente, "Ana@Correo.com", "203.0.113.5");
    expect(llamadas).toEqual([
      { fn: "login_fallo", args: { p_clave: claveCorreo("ana@correo.com"), p_max: MAX_POR_CORREO, p_ventana_min: 15, p_bloqueo_min: 15 } },
      { fn: "login_fallo", args: { p_clave: claveIp("203.0.113.5"), p_max: MAX_POR_IP, p_ventana_min: 15, p_bloqueo_min: 15 } },
    ]);
    expect(JSON.stringify(llamadas)).not.toMatch(/correo|@/i);       // ni el correo ni su dominio viajan a la base
    expect(JSON.stringify(llamadas)).not.toContain("203.0.113.5");
    expect([MAX_POR_CORREO, MAX_POR_IP]).toEqual([5, 20]);
  });
  it("un login correcto reinicia solo el contador del correo", async () => {
    const { cliente, llamadas } = svc(() => ({}));
    await registrarExito(cliente, "ana@correo.com");
    expect(llamadas).toEqual([{ fn: "login_ok", args: { p_clave: claveCorreo("ana@correo.com") } }]);
  });
});
