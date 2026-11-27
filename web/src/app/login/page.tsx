"use client";
import { useActionState } from "react";
import { iniciarSesion } from "./actions";

export default function LoginPage() {
  const [estado, accion, pendiente] = useActionState(iniciarSesion, undefined);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4">
      <h1 className="text-2xl font-semibold">SEPELIO FLEET</h1>
      <form action={accion} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          Correo
          <input name="email" type="email" autoComplete="username" required className="rounded border border-black/20 bg-transparent px-3 py-2" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Contraseña
          <input name="password" type="password" autoComplete="current-password" required className="rounded border border-black/20 bg-transparent px-3 py-2" />
        </label>
        {estado?.error && <p role="alert" className="text-sm text-red-600">{estado.error}</p>}
        <button disabled={pendiente} className="rounded bg-[var(--acento)] px-3 py-2 font-medium text-white disabled:opacity-60">
          {pendiente ? "Ingresando…" : "Ingresar"}
        </button>
      </form>
    </main>
  );
}
