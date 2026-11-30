import { MarcaCipres } from "@/components/Iconos";

export function Marca({ grande = false }: { grande?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5 text-[var(--acento)]">
      <MarcaCipres className={grande ? "size-8" : "size-[22px]"} />
      <span className={`${grande ? "text-2xl" : "text-[1.05rem]"} serif font-semibold tracking-tight text-[var(--tinta)]`}>Sepelio Fleet</span>
    </span>
  );
}
