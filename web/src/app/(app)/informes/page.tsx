import Link from "next/link";
import { Titulo } from "@/components/ui";
import { hoyAR } from "@/lib/fechas";
import { mesDe } from "@/lib/kpi";
import { exigirRol } from "@/lib/sesion";

export const dynamic = "force-dynamic";

export default async function InformesPage() {
  await exigirRol("admin", "gerente");
  const hoy = hoyAR();
  const q = `desde=${mesDe(hoy, 2)}&hasta=${mesDe(hoy, 0)}`;
  return (
    <>
      <Titulo>Informes</Titulo>
      <ul className="space-y-3 text-sm">
        <li><Link href={`/informes/flota?${q}`} className="font-medium underline">Flota por vehículo</Link><div className="opacity-70">Km, costos por rubro, costo por km, rendimiento, disponibilidad e inmovilización. Cada cifra abre su detalle y se exporta a CSV.</div></li>
        <li><Link href={`/informes/choferes?${q}`} className="font-medium underline">Multas, siniestros e incidentes por chofer</Link><div className="opacity-70">Cantidades e importes del período (datos de personas: solo admin y gerente).</div></li>
      </ul>
    </>
  );
}
