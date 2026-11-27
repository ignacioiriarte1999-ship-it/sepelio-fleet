-- =============================================================================
-- SEPELIO FLEET V1.0 · 0015 · WhatsApp: consentimiento, plantilla, estados de entrega y baja
-- =============================================================================
-- Principios:
--   * Opt-in explícito: sin consentimiento registrado NO se envía nada por WhatsApp.
--   * Minimización: el mensaje usa una plantilla con 3 variables y NUNCA incluye datos personales
--     (para personas se dice "un integrante del equipo"; los detalles se ven dentro de la app).
--   * Los estados de entrega (sent/delivered/read/failed) llegan por webhook; se procesan de forma
--     idempotente y sin retroceder (entregado nunca vuelve a enviado). Si el estado llega antes de
--     que registremos el id del mensaje, queda pendiente y se aplica al registrarlo.

alter table public.notificacion_envios add column plantilla text;
alter table public.notificacion_envios add column variables jsonb;
alter table public.notificacion_envios add constraint envios_plantilla_ck
  check (canal <> 'whatsapp' or (plantilla is not null and jsonb_typeof(variables) = 'array'));

-- Eventos de webhook recibidos (idempotencia por evento).
create table public.webhook_eventos (
  id          uuid primary key default gen_random_uuid(),
  proveedor   text not null check (proveedor in ('whatsapp')),
  evento_id   text not null,
  id_externo  text not null,
  estado      text not null check (estado in ('sent','delivered','read','failed')),
  error       text,
  aplicado    boolean not null default false,
  recibido_at timestamptz not null default now(),
  constraint webhook_eventos_uq unique (proveedor, evento_id)
);
create index webhook_eventos_pend_ix on public.webhook_eventos (id_externo) where not aplicado;
alter table public.webhook_eventos enable row level security;
alter table public.webhook_eventos force row level security;      -- sin políticas: solo service_role
grant select, insert, update on public.webhook_eventos to service_role;
create trigger t20_no_delete before delete on public.webhook_eventos
  for each row execute function public.trg_bloquear_delete();
create trigger t21_no_truncate before truncate on public.webhook_eventos
  for each statement execute function public.trg_bloquear_truncate();

-- ---- Consentimiento: cada usuario administra SOLO su número y su opt-in ------------
create or replace function public.guardar_whatsapp(p_telefono text, p_acepta boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_tel text := nullif(btrim(p_telefono), '');
begin
  if v_uid is null or public.mi_rol() is null then
    raise exception 'Sesión inválida o cuenta inactiva' using errcode = 'insufficient_privilege';
  end if;
  if p_acepta and (v_tel is null or v_tel !~ '^\+[1-9][0-9]{7,14}$') then
    raise exception 'Ingresá el número en formato internacional (ej. +5491155550000)' using errcode = 'check_violation';
  end if;
  if v_tel is not null and v_tel !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'Número inválido: usá formato internacional (ej. +5491155550000)' using errcode = 'check_violation';
  end if;

  update public.perfiles set telefono_whatsapp = v_tel where id = v_uid;

  insert into public.preferencias_notificacion (usuario_id, canal, tipo, habilitado, consentimiento_at)
  values (v_uid, 'whatsapp', '*', p_acepta, case when p_acepta then now() end)
  on conflict (usuario_id, canal, tipo) do update
     set habilitado = excluded.habilitado,
         consentimiento_at = case when excluded.habilitado then
                                 case when public.preferencias_notificacion.habilitado
                                       and public.preferencias_notificacion.consentimiento_at is not null
                                      then public.preferencias_notificacion.consentimiento_at else now() end
                               else public.preferencias_notificacion.consentimiento_at end;
end $$;

-- Baja por respuesta "BAJA" (webhook): se compara por dígitos del número.
create or replace function public.baja_whatsapp(p_digitos text) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  if p_digitos is null or p_digitos !~ '^[0-9]{8,15}$' then return 0; end if;
  update public.preferencias_notificacion pr set habilitado = false
   where pr.canal = 'whatsapp' and pr.habilitado and pr.anulado_at is null
     and pr.usuario_id in (select p.id from public.perfiles p
                            where regexp_replace(coalesce(p.telefono_whatsapp, ''), '\D', '', 'g') = p_digitos);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---- Estados de entrega -------------------------------------------------------------
create or replace function public.aplicar_eventos_envio(p_id_externo text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare ev record; v_n integer;
begin
  for ev in select * from public.webhook_eventos
             where id_externo = p_id_externo and not aplicado order by recibido_at, id loop
    if ev.estado = 'sent' then
      update public.notificacion_envios set estado = 'enviado'
       where id_externo = p_id_externo and canal = 'whatsapp' and estado = 'en_cola';
    elsif ev.estado in ('delivered', 'read') then
      update public.notificacion_envios set estado = 'entregado'
       where id_externo = p_id_externo and canal = 'whatsapp' and estado in ('en_cola', 'enviado');
    else
      update public.notificacion_envios set estado = 'fallido', error = left(coalesce(ev.error, 'falló la entrega'), 500)
       where id_externo = p_id_externo and canal = 'whatsapp' and estado in ('en_cola', 'enviado');
    end if;
    -- Se da por aplicado solo si el envío existe (si no, queda pendiente hasta que se registre su id).
    select count(*) into v_n from public.notificacion_envios where id_externo = p_id_externo and canal = 'whatsapp';
    if v_n > 0 then update public.webhook_eventos set aplicado = true where id = ev.id; end if;
  end loop;
end $$;

create or replace function public.registrar_estado_envio(p_id_externo text, p_estado text, p_evento_id text, p_error text default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  insert into public.webhook_eventos (proveedor, evento_id, id_externo, estado, error)
  values ('whatsapp', p_evento_id, p_id_externo, p_estado, left(p_error, 500))
  on conflict (proveedor, evento_id) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then return false; end if;               -- evento repetido (Meta reintenta): sin efecto
  perform public.aplicar_eventos_envio(p_id_externo);
  return true;
end $$;

-- marcar_envio ahora también aplica estados que hayan llegado antes que el id del mensaje.
create or replace function public.marcar_envio(p_id uuid, p_ok boolean, p_id_externo text, p_error text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_int integer;
begin
  select intentos into v_int from public.notificacion_envios where id = p_id and anulado_at is null;
  if not found then raise exception 'Envío inexistente' using errcode = 'P0001'; end if;
  if p_ok then
    update public.notificacion_envios set estado = 'enviado', id_externo = p_id_externo, error = null where id = p_id;
    if p_id_externo is not null then perform public.aplicar_eventos_envio(p_id_externo); end if;
  elsif v_int >= 5 then
    update public.notificacion_envios set estado = 'fallido', error = left(p_error, 500) where id = p_id;
  else
    update public.notificacion_envios
       set proximo_intento = now() + (power(2, v_int)::integer || ' minutes')::interval, error = left(p_error, 500)
     where id = p_id;
  end if;
end $$;

-- ---- reclamar_envios con filtro de canales (la app solo reclama los que tiene configurados) ----
drop function public.reclamar_envios(integer);
create or replace function public.reclamar_envios(p_limite integer default 20, p_canales canal_notificacion[] default null)
returns table (id uuid, notificacion_id uuid, canal canal_notificacion, destino text,
               titulo text, cuerpo text, link text, intentos integer, plantilla text, variables jsonb)
language sql security definer set search_path = public, pg_temp as $$
  with c as (
    select e.id from public.notificacion_envios e
     where e.estado = 'en_cola' and e.anulado_at is null and e.proximo_intento <= now()
       and (p_canales is null or e.canal = any (p_canales))
     order by e.proximo_intento, e.id limit greatest(p_limite, 0)
       for update skip locked
  ), u as (
    update public.notificacion_envios e
       set intentos = e.intentos + 1, proximo_intento = now() + interval '10 minutes'
      from c where e.id = c.id
    returning e.id, e.notificacion_id, e.canal, e.destino, e.intentos, e.plantilla, e.variables
  )
  select u.id, u.notificacion_id, u.canal, u.destino, n.titulo, n.cuerpo, n.link, u.intentos, u.plantilla, u.variables
    from u join public.notificaciones n on n.id = u.notificacion_id
$$;

-- ---- emitir_notificaciones: agrega el canal WhatsApp (opt-in + plantilla mínima) ----------
create or replace function public.emitir_notificaciones(p_vehiculo uuid default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record; v_titulo text; v_cuerpo text; v_link text; v_sujeto text; v_objeto text; v_sujeto_wa text;
  v_chofer uuid; v_veh uuid; v_perfil_chofer uuid; v_doc_de_persona boolean; v_nuevas integer; v_total integer := 0;
begin
  for r in
    select rc.*, rg.roles_destino, rg.canales
      from public.recordatorios rc join public.recordatorio_reglas rg on rg.id = rc.regla_id
     where rc.estado = 'pendiente' and rc.anulado_at is null and (p_vehiculo is null or rc.vehiculo_id = p_vehiculo)
     order by rc.creado_at, rc.id
       for update of rc skip locked
  loop
    v_chofer := null; v_doc_de_persona := false; v_link := '/';
    if r.entidad_tipo = 'documento' then
      select 'Documento ' || d.tipo::text, d.vehiculo_id, d.chofer_id,
             coalesce(v.patente, c.apellido || ', ' || c.nombre)
        into v_objeto, v_veh, v_chofer, v_sujeto
        from public.documentos d left join public.vehiculos v on v.id = d.vehiculo_id left join public.choferes c on c.id = d.chofer_id
       where d.id = r.entidad_id;
      v_doc_de_persona := v_chofer is not null;
      v_sujeto_wa := case when v_chofer is not null then 'un integrante del equipo' else v_sujeto end;
      v_link := case when v_chofer is not null then '/choferes/' || v_chofer else '/vehiculos/' || r.vehiculo_id end;
    elsif r.entidad_tipo = 'chofer' then
      select 'Licencia de conducir', c.id, c.apellido || ', ' || c.nombre into v_objeto, v_chofer, v_sujeto
        from public.choferes c where c.id = r.entidad_id;
      v_sujeto_wa := 'un integrante del equipo';
      v_link := '/choferes/' || v_chofer;
    else
      select 'Mantenimiento «' || p.tarea || '»', v.patente into v_objeto, v_sujeto
        from public.planes_mantenimiento p join public.vehiculos v on v.id = r.vehiculo_id where p.id = r.entidad_id;
      v_sujeto_wa := v_sujeto;
      v_link := '/vehiculos/' || r.vehiculo_id;
    end if;
    select perfil_id into v_perfil_chofer from public.choferes where id = v_chofer;
    v_titulo := v_objeto || ' de ' || v_sujeto || ': ' || public.texto_hito(r.hito, r.fecha_objetivo, r.km_objetivo);
    v_cuerpo := 'Recordatorio automático (' || r.hito || '). Ingresá a SEPELIO FLEET para gestionarlo.';

    insert into public.notificaciones (usuario_id, recordatorio_id, tipo, titulo, cuerpo, link, dedupe_key)
    select p.id, r.id, 'recordatorio', v_titulo, v_cuerpo, v_link, r.dedupe_key
      from public.perfiles p
     where p.activo and p.anulado_at is null
       and ((p.rol <> 'chofer' and p.rol = any (r.roles_destino)
             and not (v_doc_de_persona and p.rol in ('operador','consulta')))
         or (p.rol = 'chofer' and 'chofer' = any (r.roles_destino) and p.id = v_perfil_chofer))
    on conflict (usuario_id, dedupe_key) do nothing;
    get diagnostics v_nuevas = row_count; v_total := v_total + v_nuevas;

    if 'email' = any (r.canales) then
      insert into public.notificacion_envios (notificacion_id, canal, destino)
      select n.id, 'email', p.email
        from public.notificaciones n join public.perfiles p on p.id = n.usuario_id
       where n.recordatorio_id = r.id and p.email like '%_@_%'
         and not exists (select 1 from public.preferencias_notificacion pr
                          where pr.usuario_id = p.id and pr.canal = 'email' and not pr.habilitado
                            and pr.anulado_at is null and pr.tipo in ('*', 'recordatorio'))
      on conflict do nothing;
    end if;

    -- WhatsApp: SOLO con opt-in vigente (habilitado + consentimiento registrado) y número cargado.
    if 'whatsapp' = any (r.canales) then
      insert into public.notificacion_envios (notificacion_id, canal, destino, plantilla, variables)
      select n.id, 'whatsapp', p.telefono_whatsapp, 'recordatorio_vencimiento',
             jsonb_build_array(v_objeto, v_sujeto_wa, public.texto_hito(r.hito, r.fecha_objetivo, r.km_objetivo))
        from public.notificaciones n join public.perfiles p on p.id = n.usuario_id
       where n.recordatorio_id = r.id and p.telefono_whatsapp is not null
         and exists (select 1 from public.preferencias_notificacion pr
                      where pr.usuario_id = p.id and pr.canal = 'whatsapp' and pr.habilitado
                        and pr.consentimiento_at is not null and pr.anulado_at is null and pr.tipo in ('*', 'recordatorio'))
      on conflict do nothing;
    end if;

    update public.recordatorios set estado = 'emitido', emitido_at = now() where id = r.id;
  end loop;
  return v_total;
end $$;

-- ---- Privilegios ------------------------------------------------------------------
revoke all on function public.guardar_whatsapp(text, boolean), public.baja_whatsapp(text),
  public.aplicar_eventos_envio(text), public.registrar_estado_envio(text, text, text, text),
  public.reclamar_envios(integer, canal_notificacion[]), public.marcar_envio(uuid, boolean, text, text),
  public.emitir_notificaciones(uuid) from public, anon, authenticated;
grant execute on function public.guardar_whatsapp(text, boolean) to authenticated;
grant execute on function public.baja_whatsapp(text), public.registrar_estado_envio(text, text, text, text),
  public.reclamar_envios(integer, canal_notificacion[]), public.marcar_envio(uuid, boolean, text, text),
  public.emitir_notificaciones(uuid) to service_role;
