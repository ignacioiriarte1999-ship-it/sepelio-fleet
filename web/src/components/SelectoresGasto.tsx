"use client";
import { useState } from "react";

interface Opcion { id: string; texto: string }
interface Props {
  categorias: (Opcion & { tipo: "directo" | "general" })[];
  vehiculos: Opcion[];
  servicios: Opcion[];
  tipoInicial: "directo" | "general";
  servicioInicial: string;
}

/**
 * Tipo, categoría, vehículo y servicio del gasto, ligados entre sí:
 * la categoría ofrece solo las del tipo elegido y un gasto general no se imputa a vehículo ni servicio.
 */
export function SelectoresGasto({ categorias, vehiculos, servicios, tipoInicial, servicioInicial }: Props) {
  const [tipo, setTipo] = useState(tipoInicial);
  const deTipo = categorias.filter((c) => c.tipo === tipo);
  const general = tipo === "general";
  const etiqueta = "flex flex-col gap-1 text-sm";
  return (
    <>
      <label className={etiqueta}><span className="font-medium">Tipo</span>
        <select name="tipo_gasto" value={tipo} onChange={(e) => setTipo(e.target.value as "directo" | "general")} className="w-full">
          <option value="directo">Directo (de un vehículo o servicio)</option>
          <option value="general">General (de la empresa, se distribuye)</option>
        </select></label>
      {/* key: al cambiar el tipo se vuelve a la primera categoría que corresponde */}
      <label className={etiqueta}><span className="font-medium">Categoría</span>
        <select key={tipo} name="categoria_id" className="w-full">{deTipo.map((c) => <option key={c.id} value={c.id}>{c.texto}</option>)}</select></label>
      <label className={etiqueta}><span className="font-medium">Vehículo (gastos directos)</span>
        <select name="vehiculo_id" disabled={general} className="w-full"><option value="">—</option>{vehiculos.map((v) => <option key={v.id} value={v.id}>{v.texto}</option>)}</select></label>
      <label className={etiqueta}><span className="font-medium">Servicio fúnebre (solo gastos directos)</span>
        <select name="servicio_id" disabled={general} defaultValue={servicioInicial} className="w-full"><option value="">—</option>{servicios.map((s) => <option key={s.id} value={s.id}>{s.texto}</option>)}</select></label>
      {general && <p className="text-xs text-[var(--tinta-2)] sm:col-span-2">Un gasto general no se asigna a un vehículo ni a un servicio: se reparte después, desde su ficha.</p>}
    </>
  );
}
