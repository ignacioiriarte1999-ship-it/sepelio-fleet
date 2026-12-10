"use client";
import { useState } from "react";

export interface UsuarioPrecarga { id: string; email: string; nombre: string | null; apellido: string | null }

/**
 * Alta de chofer: elegir un usuario que ya existe completa nombre y apellido con sus datos
 * y deja la ficha vinculada a ese usuario al guardar. Los campos siguen siendo editables.
 */
export function PrecargaUsuario({ usuarios }: { usuarios: UsuarioPrecarga[] }) {
  const [elegido, setElegido] = useState("");

  function elegir(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    setElegido(id);
    const u = usuarios.find((x) => x.id === id);
    const form = e.target.form;
    if (!u || !form) return;
    for (const campo of ["nombre", "apellido"] as const) {
      const input = form.elements.namedItem(campo);
      if (input instanceof HTMLInputElement && u[campo]) input.value = u[campo];
    }
  }

  return (
    <fieldset className="grid gap-2 rounded-md border border-[var(--linea)] p-4 sm:col-span-2">
      <legend className="px-1 text-sm font-medium">Usuario de acceso</legend>
      <label className="flex flex-col gap-1 text-sm">
        <span>¿El chofer ya tiene un usuario creado?</span>
        <select name="perfil_id" value={elegido} onChange={elegir} className="w-full sm:max-w-md">
          <option value="">No, cargar los datos a mano</option>
          {usuarios.map((u) => (
            <option key={u.id} value={u.id}>
              {[u.apellido, u.nombre].filter(Boolean).join(", ") || "Sin nombre"} ({u.email})
            </option>
          ))}
        </select>
      </label>
      <span className="text-xs text-[var(--tinta-2)]">
        {elegido
          ? "Completamos nombre y apellido con los datos del usuario (podés corregirlos). Al guardar, la ficha queda vinculada a ese usuario y se copia su teléfono a los datos personales."
          : "Se listan los usuarios con rol chofer que todavía no tienen ficha."}
      </span>
    </fieldset>
  );
}
