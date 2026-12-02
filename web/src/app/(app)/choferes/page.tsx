import Link from "next/link";
import { Aviso, Insignia, Titulo, enlace, enlacePrincipal } from "@/components/ui";
import { estadoVencimiento, formatoFecha, hoyAR } from "@/lib/fechas";
import { ESCRITURA_FLOTA, LECTURA_FLOTA, puede } from "@/lib/permisos";
import { exigirRol } from "@/lib/sesion";
import { listarChoferes } from "@/modules/choferes/queries";

export const dynamic = "force-dynamic";
const tono = { vencido: "mal", por_vencer: "aviso", vigente: "ok", sin_fecha: "neutro" } as const;
const texto = { vencido: "vencida", por_vencer: "por vencer", vigente: "vigente", sin_fecha: "sin dato" } as const;

export default async function ChoferesPage({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const perfil = await exigirRol(...LECTURA_FLOTA);
  const q = await searchParams;
  const lista = await listarChoferes();
  const hoy = hoyAR();
  return (
    <>
      <Titulo accion={puede(perfil.rol, ESCRITURA_FLOTA) ? <Link href="/choferes/nuevo" className={enlacePrincipal}>Nuevo chofer</Link> : null}>Choferes</Titulo>
      <div className="mb-3"><Aviso ok={q.ok} error={q.error} /></div>
      <div className="overflow-x-auto">
        <table className="oc-2 w-full text-left text-sm">
          <thead><tr className="border-b border-black/15 dark:border-white/20"><th className="py-2">Nombre</th><th>Legajo</th><th>Licencia</th><th>Vence</th><th>Estado</th></tr></thead>
          <tbody>
            {lista.map((c) => {
              const est = estadoVencimiento(c.licencia_vencimiento, hoy);
              return (
                <tr key={c.id} className="fila-enlace border-b border-black/5 dark:border-white/10">
                  <td className="py-2"><Link href={`/choferes/${c.id}`} className="underline">{c.apellido}, {c.nombre}</Link></td>
                  <td>{c.legajo ?? "—"}</td>
                  <td><Insignia tono={tono[est]}>{texto[est]}</Insignia></td>
                  <td>{formatoFecha(c.licencia_vencimiento)}</td>
                  <td><Insignia tono={c.estado === "activo" ? "ok" : "aviso"}>{c.estado}</Insignia></td>
                </tr>
              );
            })}
            {lista.length === 0 && <tr><td colSpan={5} className="py-6 text-center opacity-60">Todavía no hay choferes cargados.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
