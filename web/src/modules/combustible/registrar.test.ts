import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { registrarCargaCore } = await import("./registrar");

const V = "11111111-1111-4111-8111-111111111111";
const CH = "22222222-2222-4222-8222-222222222222";
const OTRO = "33333333-3333-4333-8333-333333333333";
const IDC = "44444444-4444-4444-8444-444444444444";
const base = { vehiculo_id: V, chofer_id: "", fecha_hora: "2026-11-20T10:30", km: "12345", litros: "40", importe_total: "52000", tanque_lleno: "on", medio_pago: "", proveedor_id: "", nro_comprobante: "", id_cliente: IDC };

function bd(opciones: { rpc?: { data?: unknown; error?: { message: string; code?: string } | null }; marca?: { requiere_revision: boolean; motivo_revision: string | null } } = {}) {
  const rpc = vi.fn(async () => ({ data: "carga-1", error: null, ...opciones.rpc }));
  const supabase = { rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opciones.marca ?? { requiere_revision: false, motivo_revision: null } }) }) }) }) };
  return { supabase: supabase as never, rpc };
}
const args = (rpc: ReturnType<typeof vi.fn>) => (rpc.mock.calls[0] as unknown as [string, Record<string, unknown>])[1];

describe("registrarCargaCore", () => {
  beforeEach(() => vi.clearAllMocks());

  it("valida y llama a la función SQL con la clave de idempotencia y el precio derivado", async () => {
    const { supabase, rpc } = bd();
    const r = await registrarCargaCore(supabase, base, { rolChofer: false, miChoferId: null });
    expect(r).toEqual({ ok: true, id: "carga-1", aviso: null });
    expect(rpc).toHaveBeenCalledWith("registrar_carga", expect.objectContaining({ p_id_cliente: IDC, p_vehiculo: V, p_litros: 40, p_importe: 52000, p_precio: 1300, p_km: 12345, p_lleno: true, p_fecha: "2026-11-20T13:30:00.000Z" }));
  });

  it("el rol chofer carga siempre a su nombre: se ignora el chofer que mande el cliente", async () => {
    const { supabase, rpc } = bd();
    await registrarCargaCore(supabase, { ...base, chofer_id: OTRO }, { rolChofer: true, miChoferId: CH });
    expect(args(rpc).p_chofer).toBe(CH);
  });

  it("un chofer sin ficha vinculada no puede cargar (403) y no toca la base", async () => {
    const { supabase, rpc } = bd();
    expect(await registrarCargaCore(supabase, base, { rolChofer: true, miChoferId: null })).toMatchObject({ ok: false, estado: 403 });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("sin kilometraje la carga igual llega a la base, con p_km en null", async () => {
    const { supabase, rpc } = bd();
    expect(await registrarCargaCore(supabase, { ...base, km: "" }, { rolChofer: false, miChoferId: null })).toMatchObject({ ok: true });
    expect(rpc).toHaveBeenCalledWith("registrar_carga", expect.objectContaining({ p_km: null }));
  });

  it("datos inválidos → 400 sin llamar a la base (km negativo, fecha futura, id de cliente no uuid)", async () => {
    for (const malo of [{ km: "-1" }, { fecha_hora: "2999-01-01T10:00" }, { id_cliente: "no-uuid" }, { litros: "0" }, { vehiculo_id: "x" }]) {
      const { supabase, rpc } = bd();
      expect(await registrarCargaCore(supabase, { ...base, ...malo }, { rolChofer: false, miChoferId: null })).toMatchObject({ ok: false, estado: 400 });
      expect(rpc).not.toHaveBeenCalled();
    }
  });

  it("una regla de la base (km inconsistente, sin permiso) se informa como 422 con el mensaje de la base", async () => {
    const { supabase } = bd({ rpc: { data: null, error: { message: "Kilometraje inconsistente: 100 km es menor a la lectura anterior (200 km)", code: "23514" } } });
    expect(await registrarCargaCore(supabase, base, { rolChofer: false, miChoferId: null }))
      .toEqual({ ok: false, estado: 422, error: "Kilometraje inconsistente: 100 km es menor a la lectura anterior (200 km)" });
  });

  it("si la carga queda marcada para revisión lo informa en el aviso", async () => {
    const { supabase } = bd({ marca: { requiere_revision: true, motivo_revision: "Litros (80) superan la capacidad del tanque (60)" } });
    const r = await registrarCargaCore(supabase, base, { rolChofer: false, miChoferId: null });
    expect(r).toMatchObject({ ok: true, aviso: "Carga registrada, pero queda para revisión: Litros (80) superan la capacidad del tanque (60)" });
  });

  it("acepta una carga sin clave de cliente (compatibilidad) enviando null", async () => {
    const { supabase, rpc } = bd();
    const { id_cliente: _omitido, ...sinClave } = base;
    void _omitido;
    await registrarCargaCore(supabase, sinClave, { rolChofer: false, miChoferId: null });
    expect(args(rpc).p_id_cliente).toBeNull();
  });
});
