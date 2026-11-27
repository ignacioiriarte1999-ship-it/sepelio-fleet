-- =============================================================================
-- SEPELIO FLEET V1.0 · 0019 · Endurecimiento para producción
-- =============================================================================
--  1) MFA obligatorio para admin y gerente, aplicado en la BASE DE DATOS (no solo en la pantalla).
--  2) Límite de intentos de inicio de sesión (por correo y por IP), con bloqueo temporal.
--  3) Carga de combustible idempotente (clave del cliente) para trabajar sin conexión sin duplicar.
--  4) Detección de archivos huérfanos en Storage.

-- ---------------------------------------------------------------------------
-- 1) MFA en los permisos
-- ---------------------------------------------------------------------------
-- Un admin o gerente cuya sesión NO pasó el segundo factor (aal2) se comporta como un usuario sin rol:
-- RLS le niega todo, aunque tenga la contraseña. Puede ver su propio perfil para ir a configurar el MFA.
-- Interruptor de emergencia: configuracion.mfa_obligatorio = false (queda auditado).
insert into public.configuracion (clave, valor, descripcion) values
  ('mfa_obligatorio', 'true', 'Exige segundo factor (TOTP) a admin y gerente. Dejar en true en producción.')
on conflict (clave) do nothing;

create or replace function public.mfa_obligatorio() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (c.valor #>> '{}')::boolean from public.configuracion c
                    where c.clave = 'mfa_obligatorio' and c.anulado_at is null), true)
$$;

create or replace function public.mi_rol() returns rol_usuario
language sql stable security definer set search_path = public, pg_temp as $$
  select p.rol from public.perfiles p
   where p.id = auth.uid() and p.activo and p.anulado_at is null
     and (p.rol not in ('admin', 'gerente')
          or not public.mfa_obligatorio()
          or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2')
$$;

revoke all on function public.mfa_obligatorio() from public, anon;
grant execute on function public.mfa_obligatorio() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2) Límite de intentos de login
-- ---------------------------------------------------------------------------
-- La app envía una clave ya anonimizada (sha256 del correo o de la IP): la base nunca guarda correos ni IPs en claro.
create table public.intentos_login (
  clave           text primary key check (length(clave) between 16 and 128),
  fallos          integer not null default 0 check (fallos >= 0),
  primer_fallo    timestamptz,
  bloqueado_hasta timestamptz,
  actualizado_at  timestamptz not null default now()
);
alter table public.intentos_login enable row level security;
alter table public.intentos_login force row level security;          -- sin políticas: solo service_role
grant select, insert, update on public.intentos_login to service_role;
create trigger t20_no_delete before delete on public.intentos_login
  for each row execute function public.trg_bloquear_delete();
create trigger t21_no_truncate before truncate on public.intentos_login
  for each statement execute function public.trg_bloquear_truncate();

-- ¿Está bloqueada? Devuelve hasta cuándo, o NULL si puede intentar.
create or replace function public.login_estado(p_clave text) returns timestamptz
language sql stable security definer set search_path = public, pg_temp as $$
  select i.bloqueado_hasta from public.intentos_login i where i.clave = p_clave and i.bloqueado_hasta > now()
$$;

-- Registra un fallo. Ventana deslizante desde el primer fallo; al llegar al máximo bloquea.
create or replace function public.login_fallo(p_clave text, p_max integer default 5, p_ventana_min integer default 15, p_bloqueo_min integer default 15)
returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare v public.intentos_login%rowtype;
begin
  insert into public.intentos_login (clave, fallos, primer_fallo) values (p_clave, 0, now()) on conflict (clave) do nothing;
  select * into v from public.intentos_login where clave = p_clave for update;
  if v.bloqueado_hasta is not null and v.bloqueado_hasta > now() then return v.bloqueado_hasta; end if;   -- ya bloqueada
  if v.primer_fallo is null or v.primer_fallo < now() - make_interval(mins => p_ventana_min) or v.bloqueado_hasta is not null then
    v.fallos := 0; v.primer_fallo := now(); v.bloqueado_hasta := null;                                      -- ventana nueva
  end if;
  v.fallos := v.fallos + 1;
  if v.fallos >= p_max then v.bloqueado_hasta := now() + make_interval(mins => p_bloqueo_min); end if;
  update public.intentos_login set fallos = v.fallos, primer_fallo = v.primer_fallo, bloqueado_hasta = v.bloqueado_hasta, actualizado_at = now()
   where clave = p_clave;
  return v.bloqueado_hasta;
end $$;

create or replace function public.login_ok(p_clave text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.intentos_login set fallos = 0, primer_fallo = null, bloqueado_hasta = null, actualizado_at = now() where clave = p_clave
$$;

revoke all on function public.login_estado(text), public.login_fallo(text, integer, integer, integer), public.login_ok(text) from public, anon, authenticated;
grant execute on function public.login_estado(text), public.login_fallo(text, integer, integer, integer), public.login_ok(text) to service_role;

-- ---------------------------------------------------------------------------
-- 3) Carga de combustible idempotente (para reintentos y modo sin conexión)
-- ---------------------------------------------------------------------------
alter table public.cargas_combustible add column id_cliente uuid;
create unique index cargas_id_cliente_uq on public.cargas_combustible (id_cliente) where id_cliente is not null;

drop function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text);
create or replace function public.registrar_carga(
  p_request_id text, p_vehiculo uuid, p_chofer uuid, p_fecha timestamptz,
  p_litros numeric, p_precio numeric, p_importe numeric, p_km integer,
  p_lleno boolean, p_proveedor uuid, p_medio text, p_comprobante text, p_id_cliente uuid default null)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  -- Reintento de una carga ya registrada (p. ej. se cortó la señal tras enviarla): devuelve la misma, sin duplicar.
  if p_id_cliente is not null then
    select id into v_id from public.cargas_combustible where id_cliente = p_id_cliente;
    if found then return v_id; end if;
  end if;
  insert into public.cargas_combustible
    (vehiculo_id, chofer_id, fecha_hora, litros, precio_litro, importe_total, km,
     tanque_lleno, proveedor_id, medio_pago, nro_comprobante, id_cliente)
  values (p_vehiculo, p_chofer, p_fecha, p_litros, p_precio, p_importe, p_km,
          p_lleno, p_proveedor, p_medio, nullif(btrim(p_comprobante), ''), p_id_cliente)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text, uuid) from public, anon;
grant execute on function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 4) Archivos huérfanos: objetos en Storage sin su registro en `archivos`
-- ---------------------------------------------------------------------------
-- Storage no permite borrar por API (a propósito). Si se subió un objeto y falló el registro, queda huérfano:
-- esta función los lista (solo admin) para revisarlos y, si corresponde, limpiarlos desde el panel de Supabase.
create or replace function public.huerfanos_storage()
returns table (bucket text, ruta text, creado_at timestamptz)
language plpgsql stable security invoker set search_path = public, pg_temp as $$
begin
  if not public.es_rol('admin') then
    raise exception 'Solo admin' using errcode = 'insufficient_privilege';
  end if;
  return query
  select o.bucket_id::text, o.name::text, o.created_at
    from storage.objects o
   where o.bucket_id in ('documentos', 'comprobantes')
     and not exists (select 1 from public.archivos a where a.bucket = o.bucket_id and a.path = o.name)
   order by o.created_at;
end $$;
revoke all on function public.huerfanos_storage() from public, anon;
grant execute on function public.huerfanos_storage() to authenticated;
