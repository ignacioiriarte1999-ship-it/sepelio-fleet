-- =============================================================================
-- SEPELIO FLEET · Notificaciones push (Web Push) en el celular o la computadora
-- =============================================================================
-- Cada usuario activa las notificaciones en SU dispositivo (el navegador pide permiso) y se guarda la
-- suscripción. Cada aviso nuevo de la bandeja se encola además por el canal «push», una vez por cada
-- dispositivo activo del destinatario; el despacho lo envía y, si el dispositivo ya no existe, lo da de baja.

alter type public.canal_notificacion add value if not exists 'push';

create table public.suscripciones_push (
  id              uuid primary key default gen_random_uuid(),
  usuario_id      uuid not null references public.perfiles(id),
  endpoint        text not null,
  p256dh          text not null,
  auth            text not null,
  dispositivo     text,                 -- descripción corta (p. ej. «Android · Chrome») para reconocerlo
  ultimo_envio_at timestamptz,
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint suscripciones_push_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint suscripciones_push_endpoint_ck check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  constraint suscripciones_push_claves_ck check (length(p256dh) between 20 and 200 and length(auth) between 8 and 100),
  constraint suscripciones_push_dispositivo_ck check (dispositivo is null or length(dispositivo) <= 120)
);
-- Un dispositivo (endpoint) pertenece a un solo usuario a la vez.
create unique index suscripciones_push_endpoint_uq on public.suscripciones_push (endpoint) where anulado_at is null;
create index suscripciones_push_usuario_ix on public.suscripciones_push (usuario_id) where anulado_at is null;

create trigger t10_sello before insert or update on public.suscripciones_push
  for each row execute function public.trg_sello();
create trigger t20_no_delete before delete on public.suscripciones_push
  for each row execute function public.trg_bloquear_delete();
create trigger t21_no_truncate before truncate on public.suscripciones_push
  for each statement execute function public.trg_bloquear_truncate();
create trigger t90_auditoria after insert or update on public.suscripciones_push
  for each row execute function public.trg_auditoria();

-- Cada uno ve solo sus dispositivos. Las altas y bajas van por las funciones de abajo.
alter table public.suscripciones_push enable row level security;
alter table public.suscripciones_push force row level security;
grant select on public.suscripciones_push to authenticated;
create policy suscripciones_push_select on public.suscripciones_push for select to authenticated
  using (usuario_id = (select auth.uid()));

-- ---- Alta / baja desde la app (usuario logueado y activo) -------------------------------------------
create or replace function public.registrar_suscripcion_push(p_endpoint text, p_p256dh text, p_auth text, p_dispositivo text default null)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_dueno uuid;
begin
  if v_uid is null or public.mi_rol() is null then
    raise exception 'Necesitás una sesión activa para activar las notificaciones' using errcode = 'insufficient_privilege';
  end if;
  select id, usuario_id into v_id, v_dueno from public.suscripciones_push where endpoint = p_endpoint and anulado_at is null;
  if found and v_dueno = v_uid then
    update public.suscripciones_push set p256dh = p_p256dh, auth = p_auth, dispositivo = left(p_dispositivo, 120) where id = v_id;
    return v_id;
  end if;
  if found then
    -- El mismo navegador ahora lo usa otra persona: deja de avisarle al usuario anterior.
    update public.suscripciones_push set motivo_anulacion = 'El dispositivo pasó a otro usuario' where id = v_id;
  end if;
  insert into public.suscripciones_push (usuario_id, endpoint, p256dh, auth, dispositivo)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_dispositivo, 120)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.quitar_suscripcion_push(p_endpoint text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then return; end if;
  update public.suscripciones_push set motivo_anulacion = 'Desactivada por el usuario'
   where endpoint = p_endpoint and usuario_id = auth.uid() and anulado_at is null;
  update public.notificacion_envios e set estado = 'fallido', error = 'Notificaciones desactivadas en el dispositivo'
    from public.suscripciones_push s
   where e.canal = 'push' and e.estado = 'en_cola' and e.destino = s.id::text
     and s.endpoint = p_endpoint and s.usuario_id = auth.uid();
end $$;

-- Aviso de prueba para uno mismo (botón «Enviar una prueba»).
create or replace function public.probar_push() returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  if auth.uid() is null or public.mi_rol() is null then
    raise exception 'Necesitás una sesión activa' using errcode = 'insufficient_privilege';
  end if;
  insert into public.notificaciones (usuario_id, tipo, titulo, cuerpo, link, dedupe_key)
  values (auth.uid(), 'prueba', 'Notificación de prueba',
          'Si ves esto en el celular, las notificaciones de Sepelio Fleet funcionan.',
          '/notificaciones', 'prueba-push-' || extract(epoch from clock_timestamp())::text)
  returning id into v_id;
  return v_id;
end $$;

-- ---- Despacho (solo servidor) ------------------------------------------------------------------------
-- Dispositivo que ya no existe (el servicio respondió 404/410) o enviado con éxito.
create or replace function public.resultado_suscripcion_push(p_id uuid, p_vigente boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_vigente then
    update public.suscripciones_push set ultimo_envio_at = now() where id = p_id and anulado_at is null;
  else
    update public.suscripciones_push set motivo_anulacion = 'El dispositivo ya no recibe notificaciones'
     where id = p_id and anulado_at is null;
    update public.notificacion_envios set estado = 'fallido', error = 'El dispositivo ya no recibe notificaciones'
     where canal = 'push' and destino = p_id::text and estado = 'en_cola';
  end if;
end $$;

-- ---- Encolar el push de cada aviso nuevo ----------------------------------------------------------------
-- Un fallo acá nunca impide que el aviso quede en la bandeja.
create or replace function public.trg_notificacion_push() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  begin
    insert into public.notificacion_envios (notificacion_id, canal, destino)
    select new.id, 'push', s.id::text
      from public.suscripciones_push s
     where s.usuario_id = new.usuario_id and s.anulado_at is null
       and not exists (select 1 from public.preferencias_notificacion pr
                        where pr.usuario_id = new.usuario_id and pr.canal = 'push' and not pr.habilitado
                          and pr.anulado_at is null and pr.tipo in ('*', new.tipo))
    on conflict do nothing;
  exception when others then
    raise warning 'No se pudo encolar el push del aviso %: %', new.id, sqlerrm;
  end;
  return null;
end $$;

create trigger t40_push after insert on public.notificaciones
  for each row when (new.anulado_at is null and new.leida_at is null)
  execute function public.trg_notificacion_push();

revoke all on function public.registrar_suscripcion_push(text, text, text, text), public.quitar_suscripcion_push(text),
  public.probar_push(), public.resultado_suscripcion_push(uuid, boolean), public.trg_notificacion_push()
  from public, anon, authenticated;
grant execute on function public.registrar_suscripcion_push(text, text, text, text), public.quitar_suscripcion_push(text),
  public.probar_push() to authenticated;
grant execute on function public.resultado_suscripcion_push(uuid, boolean) to service_role;
