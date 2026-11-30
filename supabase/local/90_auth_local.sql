-- SOLO DESARROLLO LOCAL. Verificación de contraseña para el servidor de autenticación local.
-- Solo la ejecuta service_role (el servidor local); anon y authenticated no pueden.
create function public.dev_login(p_email text, p_password text) returns uuid
language sql security definer set search_path = public, auth, extensions, pg_temp as $$
  select u.id from auth.users u
  where lower(u.email) = lower(p_email) and u.encrypted_password = extensions.crypt(p_password, u.encrypted_password)
$$;
revoke execute on function public.dev_login(text, text) from public, anon, authenticated;
grant execute on function public.dev_login(text, text) to service_role;

create function public.dev_usuario(p_id uuid) returns jsonb
language sql security definer set search_path = public, auth, pg_temp as $$
  select jsonb_build_object('id', u.id, 'email', u.email) from auth.users u where u.id = p_id
$$;
revoke execute on function public.dev_usuario(uuid) from public, anon, authenticated;
grant execute on function public.dev_usuario(uuid) to service_role;
