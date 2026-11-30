import Link from "next/link";

/** `motivo=rol`: la cuenta está activa pero la sección no es de su rol. Sin motivo: la cuenta todavía no está activada. */
export default async function SinAcceso({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const porRol = (await searchParams).motivo === "rol";
  return (
    <main className="mx-auto max-w-md space-y-3 px-4 py-16">
      <h1 className="text-xl font-semibold">{porRol ? "Esta sección no es para tu rol" : "Tu cuenta aún no está activa"}</h1>
      <p className="text-sm">
        {porRol
          ? "Con tu usuario no podés ver esta pantalla. Si la necesitás para tu trabajo, pedí a un administrador que revise tu rol."
          : "Un administrador tiene que activar tu cuenta y asignarte un rol antes de que puedas usar la aplicación."}
      </p>
      <Link href={porRol ? "/" : "/login"} className="text-sm underline">{porRol ? "Volver al inicio" : "Volver al ingreso"}</Link>
    </main>
  );
}
