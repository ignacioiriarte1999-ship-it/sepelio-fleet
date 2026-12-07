import { ROLES } from "./schemas";

/** Campo de contraseña: sin autocompletar con la del navegador del admin, mínimo 10 caracteres. */
export function CampoClave({ label, nombre, ayuda, nueva = true }: { label: string; nombre: string; ayuda?: string; nueva?: boolean }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}<span aria-hidden className="text-[var(--peligro)]"> *</span></span>
      <input name={nombre} type="password" required minLength={nueva ? 10 : 1} maxLength={72} autoComplete={nueva ? "new-password" : "current-password"} className="w-full" />
      {ayuda && <span className="text-xs text-[var(--tinta-2)]">{ayuda}</span>}
    </label>
  );
}

/** Selector de rol con la explicación de cada uno debajo. */
export function SelectorRol({ defecto }: { defecto?: string }) {
  return (
    <fieldset className="space-y-2 text-sm">
      <legend className="mb-1 font-medium">Rol</legend>
      {ROLES.map(([v, nombre, desc]) => (
        <label key={v} className="flex items-start gap-2 rounded-[var(--radio)] border border-[var(--linea)] px-3 py-2 has-[:checked]:border-[var(--acento)] has-[:checked]:bg-[var(--superficie-2)]">
          <input type="radio" name="rol" value={v} defaultChecked={(defecto ?? "operador") === v} required className="mt-0.5 size-4" />
          <span><span className="font-medium">{nombre}</span><span className="block text-xs text-[var(--tinta-2)]">{desc}</span></span>
        </label>
      ))}
    </fieldset>
  );
}
