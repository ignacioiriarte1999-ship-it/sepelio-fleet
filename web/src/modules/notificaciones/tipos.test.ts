import { describe, expect, it } from "vitest";
import { etiquetaTipo, filtrarAvisos, TIPOS_AVISO } from "./tipos";

const n = (tipo: string, titulo: string, leida = false) => ({ tipo, titulo, leida_at: leida ? "2026-12-01T10:00:00Z" : null });
const lista = [
  n("recordatorio", "El seguro de AB123CD vence en 7 días"),
  n("gasto", "Hay un gasto para aprobar: Seguros por $ 12.345,00", true),
  n("servicio", "El servicio SRV-7 de hoy a las 15:00 no tiene vehículo asignado"),
];

describe("avisos", () => {
  it("filtra por tipo, por no leídos y por texto", () => {
    expect(filtrarAvisos(lista, { tipo: "gasto" })).toHaveLength(1);
    expect(filtrarAvisos(lista, { sinLeer: true })).toHaveLength(2);
    expect(filtrarAvisos(lista, { q: "ab123" })).toHaveLength(1);
    expect(filtrarAvisos(lista, { q: "vehiculo", sinLeer: true }).map((x) => x.tipo)).toEqual(["servicio"]);
    expect(filtrarAvisos(lista, {})).toHaveLength(3);
  });
  it("cada tipo del filtro tiene su etiqueta y lo desconocido queda como «Aviso»", () => {
    for (const [t] of TIPOS_AVISO) expect(etiquetaTipo(t)).not.toBe("Aviso");
    expect(etiquetaTipo("otro")).toBe("Aviso");
  });
});
