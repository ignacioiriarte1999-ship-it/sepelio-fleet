import type { NextRequest } from "next/server";
import { actualizarSesion } from "@/lib/supabase/middleware";

// Next 16: "proxy" reemplaza a "middleware". Refresca la sesión y exige login.
export async function proxy(request: NextRequest) {
  return actualizarSesion(request);
}

export const config = {
  // Todo salvo estáticos de Next e imágenes.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
