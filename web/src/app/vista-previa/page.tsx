import { rutaPrevia } from "@/lib/vista-previa-secciones";
import { InicioChofer, TableroVista } from "@/components/tablero/TableroVista";
import { PrevistaShell } from "@/components/previa/PrevistaShell";
import { exigirDesarrollo, rolDe, tableroDeMuestra } from "@/lib/vista-previa";

export const dynamic = "force-dynamic";

export default async function Previa({ searchParams }: { searchParams: Promise<{ rol?: string; vacio?: string }> }) {
  exigirDesarrollo();
  const q = await searchParams;
  const rol = rolDe(q.rol);
  return <PrevistaShell rol={rol} ruta="/vista-previa">{rol === "chofer" ? <InicioChofer sinLeer={3} resolver={(h) => rutaPrevia(h) ?? h} /> : <TableroVista datos={tableroDeMuestra(rol, q.vacio === "1")} />}</PrevistaShell>;
}
