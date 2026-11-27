import Link from "next/link";

export default function SinAcceso() {
  return (
    <main className="mx-auto max-w-md space-y-3 px-4 py-16">
      <h1 className="text-xl font-semibold">Sin acceso</h1>
      <p className="text-sm">Tu cuenta aún no está activa o no tiene permiso para esta sección. Pedí a un administrador que la revise.</p>
      <Link href="/login" className="text-sm underline">Volver</Link>
    </main>
  );
}
