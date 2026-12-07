import { redirect } from "next/navigation";
import { cerrarSesion } from "@/app/login/actions";
import { Shell } from "@/components/Shell";
import { navegacionPara } from "@/lib/permisos";
import { obtenerSesion } from "@/lib/sesion";
import { contarNoLeidas } from "@/modules/notificaciones/queries";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await obtenerSesion();
  if (s?.mfaPendiente) redirect("/mfa");
  if (s?.debeCambiarClave) redirect("/cuenta/clave");
  const rol = s?.perfil?.activo ? s.perfil.rol : undefined;
  const sinLeer = rol ? await contarNoLeidas() : 0;
  return (
    <Shell grupos={navegacionPara(rol)} esChofer={rol === "chofer"} email={s?.user.email ?? ""} sinLeer={sinLeer} hrefAvisos="/notificaciones" salir={cerrarSesion}>
      {children}
    </Shell>
  );
}
