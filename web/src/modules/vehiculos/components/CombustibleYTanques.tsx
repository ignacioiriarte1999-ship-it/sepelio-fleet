"use client";

import { useState } from "react";
import { COMBUSTIBLES } from "../schemas";

/** Casillas de combustible y, según lo marcado, la capacidad del tanque de líquido (litros) y la de GNC (m³). */
export function CombustibleYTanques({ inicial, tanqueL, gncM3 }: { inicial: string[]; tanqueL?: number | null; gncM3?: number | null }) {
  const [marcados, setMarcados] = useState(inicial);
  const liquido = marcados.includes("nafta") || marcados.includes("gasoil");
  const gnc = marcados.includes("gnc");
  const cambiar = (c: string, si: boolean) => setMarcados((m) => (si ? [...m, c] : m.filter((x) => x !== c)));

  return (
    <fieldset className="grid gap-4 rounded-md border border-[var(--linea)] p-4 sm:col-span-2 sm:grid-cols-2">
      <legend className="px-1 text-sm font-medium">Combustible y tanque</legend>
      <div className="flex flex-col gap-1 text-sm sm:col-span-2">
        <span className="font-medium">¿Qué combustible usa?<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {COMBUSTIBLES.map(([c, t]) => (
            <label key={c} className="flex min-h-11 items-center gap-2 md:min-h-9">
              <input type="checkbox" name="combustibles" value={c} checked={marcados.includes(c)} onChange={(e) => cambiar(c, e.target.checked)} className="size-4" />{t}
            </label>
          ))}
        </div>
        <span className="text-xs text-[var(--tinta-2)]">Podés marcar más de uno (por ejemplo, nafta y GNC).</span>
      </div>
      {liquido && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Tanque de {marcados.includes("gasoil") && !marcados.includes("nafta") ? "gasoil" : marcados.includes("nafta") && !marcados.includes("gasoil") ? "nafta" : "nafta o gasoil"} (litros)<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
          <input name="capacidad_tanque_l" type="number" step="any" min="0" inputMode="decimal" defaultValue={tanqueL ?? ""} required className="w-full" />
        </label>
      )}
      {gnc && (
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Capacidad de GNC (m³)<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
          <input name="capacidad_gnc_m3" type="number" step="any" min="0" inputMode="decimal" defaultValue={gncM3 ?? ""} required className="w-full" />
          <span className="text-xs text-[var(--tinta-2)]">Lo que entra en el equipo con el tanque lleno, en m³ (como lo cobra la estación).</span>
        </label>
      )}
      {!liquido && !gnc && <p className="text-xs text-[var(--tinta-2)] sm:col-span-2">Marcá el combustible para cargar la capacidad del tanque.</p>}
    </fieldset>
  );
}
