-- =============================================================================
-- SEPELIO FLEET · Crear el PRIMER administrador (una sola vez)
-- =============================================================================
-- Antes: Supabase → Authentication → Users → «Invite user» con el correo del administrador, y que él defina su contraseña.
-- Después: pegá esto en el SQL Editor (corre como «postgres», fuera de la API), REEMPLAZANDO el correo de abajo.
-- Es el único camino para crear el primer admin: ningún usuario puede ascenderse a sí mismo (RLS + trigger).
--
-- Repetilo con el correo del SEGUNDO administrador (respaldo por si uno pierde su autenticador).

update public.perfiles
   set rol = 'admin', activo = true
 where lower(email) = lower('REEMPLAZAR@correo-del-admin.com.ar')       -- ← cambiá esto
returning id, email, rol, activo;
-- Debe devolver UNA fila. Si devuelve 0, el usuario aún no existe en Authentication o el correo no coincide.
