"use client";
import { useActionState } from "react";
import { Marca } from "@/components/Marca";
import { MarcaCipres } from "@/components/Iconos";
import { iniciarSesion } from "./actions";

export default function LoginPage() {
  const [estado, accion, pendiente] = useActionState(iniciarSesion, undefined);
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Panel de marca: sobrio, sin imágenes. Solo en pantallas anchas. */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[var(--acento)] p-12 text-[var(--sobre-acento)] md:flex">
        <MarcaCipres className="absolute -right-10 -bottom-12 size-[26rem] opacity-[0.09]" />
        <span className="inline-flex items-center gap-2.5"><MarcaCipres className="size-7" /><span className="serif text-xl font-semibold">Sepelio Fleet</span></span>
        <div className="relative max-w-md space-y-3">
          <p className="serif text-3xl leading-tight">Cada unidad, cada servicio y cada costo, registrados con cuidado.</p>
          <p className="text-sm opacity-80">Gestión de la flota para el equipo de operaciones y administración.</p>
        </div>
      </aside>

      <main className="flex min-h-dvh items-center justify-center px-5 py-10">
        <div className="w-full max-w-sm space-y-7">
          <div className="md:hidden"><Marca grande /></div>
          <div className="space-y-1">
            <h1 className="text-[1.65rem]">Ingresar</h1>
            <p className="text-sm text-[var(--tinta-2)]">Usá el correo con el que te invitaron.</p>
          </div>
          <form action={accion} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Correo</span>
              <input name="email" type="email" autoComplete="username" required className="w-full" /></label>
            <label className="flex flex-col gap-1 text-sm"><span className="font-medium">Contraseña</span>
              <input name="password" type="password" autoComplete="current-password" required className="w-full" /></label>
            {estado?.error && <p role="alert" className="rounded-[var(--radio)] border-l-4 border-[var(--peligro)] bg-[var(--peligro-fondo)] px-3 py-2 text-sm">{estado.error}</p>}
            <button disabled={pendiente} className="min-h-11 rounded-[var(--radio)] bg-[var(--acento)] px-4 font-medium text-[var(--sobre-acento)] hover:bg-[var(--acento-2)] disabled:opacity-60">
              {pendiente ? "Ingresando…" : "Ingresar"}
            </button>
          </form>
          <p className="text-xs text-[var(--tinta-2)]">Si todavía no tenés acceso, pedíselo a un administrador. No hay registro público.</p>
          {process.env.NODE_ENV !== "production" && (
            <p className="rounded-[var(--radio)] bg-[var(--aviso-fondo)] px-3 py-2 text-xs">
              Solo en desarrollo: <a href="/vista-previa" className="underline">entrar a la vista previa con datos de muestra</a> (no pide correo ni contraseña).
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
