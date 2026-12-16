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
  // Sin await: el menú no tiene por qué esperar a que se cuenten los avisos. Se pasa la promesa y el
  // número aparece solo cuando llega, dentro de su propio Suspense. Eran unos 150 ms de ida y vuelta
  // a la base delante de CADA pantalla. Si la cuenta falla, el menú igual se dibuja: un globito no
  // vale romper la navegación.
  const sinLeer = rol ? contarNoLeidas().catch(() => 0) : Promise.resolve(0);
  return (
    <Shell grupos={navegacionPara(rol)} esChofer={rol === "chofer"} email={s?.user.email ?? ""} sinLeer={sinLeer} hrefAvisos="/notificaciones" salir={cerrarSesion}>
      {children}
    </Shell>
  );
}
