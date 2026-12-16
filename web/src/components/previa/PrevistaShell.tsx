import { Shell } from "@/components/Shell";
import { navegacionPara } from "@/lib/permisos";
import { rutaPrevia } from "@/lib/vista-previa-secciones";
import { ROLES } from "@/lib/vista-previa";
import type { RolUsuario } from "@/types/database";
import { salirDemo } from "@/app/vista-previa/acciones";


/** El mismo «Shell» de la aplicación real, con datos de muestra. Cada sección del menú tiene su pantalla de muestra. */
export function PrevistaShell({ rol, ruta, children }: { rol: RolUsuario; ruta: string; children: React.ReactNode }) {
  const grupos = navegacionPara(rol).map((g) => ({ titulo: g.titulo, items: g.items.map((i) => ({ href: rutaPrevia(i.href) ?? `${ruta}#`, texto: i.texto, icono: i.icono })) }));
  return (
    <Shell grupos={grupos} esChofer={rol === "chofer"} email={`${rol}@ejemplo.com.ar`} sinLeer={Promise.resolve(3)} hrefAvisos={`${ruta}#`} salir={salirDemo}
      rutas={Object.fromEntries(["/", "/combustible/nueva", "/novedades/nueva", "/servicios"].flatMap((h) => { const r = rutaPrevia(h); return r ? [[h, r]] : []; }))}>
      <div className="no-print mb-6 flex flex-wrap items-center gap-2 rounded-[var(--radio)] bg-[var(--aviso-fondo)] px-3 py-2 text-xs">
        <strong>Vista previa de diseño</strong> con datos de muestra. Rol:
        {ROLES.map((r) => <a key={r} href={`${ruta}?rol=${r}`} className={`rounded px-1.5 py-0.5 ${r === rol ? "bg-[var(--acento)] text-[var(--sobre-acento)]" : "underline"}`} style={r === rol ? { color: "var(--sobre-acento)" } : undefined}>{r}</a>)}
        <span className="mx-1">·</span>
        <a href="/vista-previa" className="underline">tablero</a> <a href="/vista-previa/listado" className="underline">listado</a> <a href="/vista-previa/formulario" className="underline">formulario</a>
      </div>
      {children}
    </Shell>
  );
}
