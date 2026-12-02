import Link from "next/link";

/** Página 404 de toda la aplicación (también la usan las fichas con un identificador inexistente). */
export default function NoEncontrada() {
  return (
    <main className="mx-auto max-w-md space-y-3 px-4 py-16">
      <h1 className="text-xl font-semibold">No encontramos esa página</h1>
      <p className="text-sm">El enlace puede estar mal escrito, o el registro ya no existe o fue anulado.</p>
      <Link href="/" className="inline-block text-sm underline">Volver al inicio</Link>
    </main>
  );
}
