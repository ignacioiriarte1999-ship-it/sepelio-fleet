import { createServerClient } from "@supabase/ssr";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { endurecerCookie } from "@/lib/cookies";
import type { Database } from "@/types/database.generado";
import { publicEnv, serverEnv } from "@/lib/env";

/** Cliente del servidor con la sesión del usuario (RLS aplica siempre). */
export async function createClient() {
  const env = publicEnv();
  const cookieStore = await cookies();
  return createServerClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (list) => {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, endurecerCookie(options)));
        } catch {
          // Llamado desde un Server Component: el middleware refresca la sesión.
        }
      },
    },
  });
}

/**
 * Cliente con service_role: SALTEA RLS. Solo para tareas de sistema en el servidor
 * (cron de recordatorios, envío de notificaciones). Jamás exponerlo ni usarlo por pedido de un usuario.
 */
export function createServiceClient() {
  const pub = publicEnv();
  const srv = serverEnv();
  return createAdminClient<Database>(pub.NEXT_PUBLIC_SUPABASE_URL, srv.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
