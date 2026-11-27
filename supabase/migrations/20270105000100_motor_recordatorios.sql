-- =============================================================================
-- SEPELIO FLEET V1.0 · 0014 · Motor de recordatorios, notificaciones y cola de envíos
-- =============================================================================
-- Flujo:  generar_recordatorios()  →  emitir_notificaciones()  →  reclamar_envios()/marcar_envio()
--   1. generar:  detecta vencimientos (documentos, licencias) y mantenimientos por fecha/km y crea
--                `recordatorios`. Solo se crea el hito MÁS URGENTE alcanzado (si el job no corrió unos días
--                no se envían ráfagas) y cada hito una sola vez gracias a UNIQUE(dedupe_key).
--   2. emitir:   convierte cada recordatorio pendiente en notificaciones por usuario (idempotente por
--                (usuario, dedupe_key)) y encola los envíos por email según preferencias.
--   3. enviar:   la app reclama lotes con FOR UPDATE SKIP LOCKED y marca resultados con reintentos.
-- Todo se ejecuta solo con service_role (cron del servidor); ningún usuario puede invocarlo por RPC.

alter table public.recordatorios add column vehiculo_id uuid references public.vehiculos(id);
create index recordatorios_vehiculo_ix on public.recordatorios (vehiculo_id) where vehiculo_id is not null;

create or replace function public.hoy_ar() returns date
language sql stable set search_path = public, pg_temp as $$
  select (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;

-- Hito de fecha más urgente alcanzado: 'VENCIDO', 'D-<n>' (n = menor anticipación ya alcanzada) o NULL.
create or replace function public.hito_fecha(p_dias integer[], p_hoy date, p_venc date) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case when p_hoy > p_venc then 'VENCIDO'
              else (select 'D-' || n from unnest(p_dias) n where p_hoy >= p_venc - n order by n limit 1) end
$$;

-- Ciclo de un plan para un vehículo: 1 + servicios cerrados que lo cumplieron.
create or replace function public.ciclo_plan(p_plan uuid, p_vehiculo uuid) returns integer
language sql stable set search_path = public, pg_temp as $$
  select 1 + count(*)::integer from public.ordenes_mantenimiento
   where plan_id = p_plan and vehiculo_id = p_vehiculo and estado = 'cerrada' and anulado_at is null
$$;

-- Texto legible del hito.
create or replace function public.texto_hito(p_hito text, p_fecha date, p_km integer) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_hito = 'VENCIDO' then 'está vencido (venció el ' || to_char(p_fecha, 'DD/MM/YYYY') || ')'
    when p_hito = 'D-0' then 'vence hoy'
    when p_hito = 'D-1' then 'vence mañana'
    when p_hito like 'D-%' then 'vence en ' || substr(p_hito, 3) || ' días (' || to_char(p_fecha, 'DD/MM/YYYY') || ')'
    when p_hito = 'KM-VENCIDO' then 'superó el kilometraje programado (' || p_km || ' km)'
    when p_hito like 'KM-%' then 'está por alcanzar el kilometraje programado (' || p_km || ' km)'
    else p_hito end
$$;

-- ---------------------------------------------------------------------------
-- 1) GENERAR
-- ---------------------------------------------------------------------------
create or replace function public.generar_recordatorios(p_hoy date default null, p_vehiculo uuid default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare v_hoy date := coalesce(p_hoy, public.hoy_ar()); v_n integer; v_total integer := 0;
begin
  -- Cierre de los que ya se resolvieron (renovación, servicio hecho, anulación).
  if p_vehiculo is null then
    update public.recordatorios r set estado = 'atendido', atendido_at = now()
     where r.estado in ('pendiente','emitido') and r.anulado_at is null and r.entidad_tipo = 'documento'
       and not exists (select 1 from public.documentos d
                        where d.id = r.entidad_id and d.vigente and d.anulado_at is null and d.vencimiento = r.fecha_objetivo);
    update public.recordatorios r set estado = 'atendido', atendido_at = now()
     where r.estado in ('pendiente','emitido') and r.anulado_at is null and r.entidad_tipo = 'chofer'
       and not exists (select 1 from public.choferes c
                        where c.id = r.entidad_id and c.anulado_at is null and c.licencia_vencimiento = r.fecha_objetivo);
    update public.recordatorios r set estado = 'atendido', atendido_at = now()
     where r.estado in ('pendiente','emitido') and r.anulado_at is null and r.entidad_tipo = 'plan_mantenimiento'
       and (not exists (select 1 from public.planes_mantenimiento p where p.id = r.entidad_id and p.activo and p.anulado_at is null)
            or public.ciclo_plan(r.entidad_id, r.vehiculo_id) > r.ciclo);
  end if;

  -- Documentos vigentes con vencimiento (de vehículos y de choferes).
  insert into public.recordatorios (regla_id, entidad_tipo, entidad_id, vehiculo_id, fecha_objetivo, hito, ciclo, dedupe_key)
  select rg.id, 'documento', d.id, d.vehiculo_id, d.vencimiento, h.hito, 1,
         rg.id || ':documento:' || d.id || ':' || h.hito || ':1'
    from public.recordatorio_reglas rg
    join public.documentos d on d.vigente and d.anulado_at is null and d.vencimiento is not null
    left join public.vehiculos v on v.id = d.vehiculo_id
    left join public.choferes c on c.id = d.chofer_id
    cross join lateral (select public.hito_fecha(rg.anticipaciones_dias, v_hoy, d.vencimiento) as hito) h
   where rg.activa and rg.anulado_at is null and rg.tipo_objeto = 'documento' and rg.base in ('fecha','ambos')
     and h.hito is not null
     and (d.vehiculo_id is null or (v.anulado_at is null and v.estado <> 'baja'))
     and (d.chofer_id is null or (c.anulado_at is null and c.estado <> 'baja'))
     and (p_vehiculo is null or d.vehiculo_id = p_vehiculo)
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- Licencias de conducir (el vencimiento va en la clave: una renovación abre un ciclo nuevo).
  if p_vehiculo is null then
    insert into public.recordatorios (regla_id, entidad_tipo, entidad_id, fecha_objetivo, hito, ciclo, dedupe_key)
    select rg.id, 'chofer', c.id, c.licencia_vencimiento, h.hito, 1,
           rg.id || ':licencia:' || c.id || ':' || h.hito || ':' || c.licencia_vencimiento
      from public.recordatorio_reglas rg
      join public.choferes c on c.anulado_at is null and c.estado <> 'baja' and c.licencia_vencimiento is not null
      cross join lateral (select public.hito_fecha(rg.anticipaciones_dias, v_hoy, c.licencia_vencimiento) as hito) h
     where rg.activa and rg.anulado_at is null and rg.tipo_objeto = 'licencia' and h.hito is not null
    on conflict (dedupe_key) do nothing;
    get diagnostics v_n = row_count; v_total := v_total + v_n;
  end if;

  -- Planes de mantenimiento por fecha y/o kilometraje, por vehículo.
  with pv as (
    select p.id as plan_id, v.id as vehiculo_id, p.intervalo_km, p.intervalo_dias, v.km_actual, v.fecha_alta,
           public.ciclo_plan(p.id, v.id) as ciclo, ult.fecha as ult_fecha, ult.km as ult_km
      from public.planes_mantenimiento p
      join public.vehiculos v on v.anulado_at is null and v.estado <> 'baja'
                              and (p.vehiculo_id = v.id or (p.vehiculo_id is null and p.tipo_vehiculo = v.tipo))
      left join lateral (
        select o.fecha_egreso as fecha,
               coalesce(o.km, (select max(l.km) from public.lecturas_odometro l
                                where l.vehiculo_id = v.id and l.anulado_at is null
                                  and l.fecha_hora <= public.fin_de_dia(o.fecha_egreso)), 0) as km
          from public.ordenes_mantenimiento o
         where o.plan_id = p.id and o.vehiculo_id = v.id and o.estado = 'cerrada' and o.anulado_at is null
         order by o.fecha_egreso desc, o.creado_at desc limit 1) ult on true
     where p.activo and p.anulado_at is null and (p_vehiculo is null or v.id = p_vehiculo)
  ), due as (
    select pv.*,
           case when intervalo_dias is not null then coalesce(ult_fecha, fecha_alta) + intervalo_dias end as f_due,
           case when intervalo_km is not null then
             coalesce(ult_km, (select min(l.km) from public.lecturas_odometro l
                                where l.vehiculo_id = pv.vehiculo_id and l.anulado_at is null), 0) + intervalo_km end as k_due
      from pv
  ), cand as (
    select rg.id as regla_id, d.plan_id, d.vehiculo_id, d.ciclo, d.f_due as fecha_objetivo, null::integer as km_objetivo,
           public.hito_fecha(rg.anticipaciones_dias, v_hoy, d.f_due) as hito
      from due d join public.recordatorio_reglas rg
        on rg.activa and rg.anulado_at is null and rg.tipo_objeto = 'plan_mantenimiento' and rg.base in ('fecha','ambos')
     where d.f_due is not null
    union all
    select rg.id, d.plan_id, d.vehiculo_id, d.ciclo, null, d.k_due,
           case when d.km_actual >= d.k_due then 'KM-VENCIDO'
                when d.k_due - d.km_actual <= rg.anticipacion_km then 'KM-' || rg.anticipacion_km end
      from due d join public.recordatorio_reglas rg
        on rg.activa and rg.anulado_at is null and rg.tipo_objeto = 'plan_mantenimiento' and rg.base in ('km','ambos')
     where d.k_due is not null
  )
  insert into public.recordatorios (regla_id, entidad_tipo, entidad_id, vehiculo_id, fecha_objetivo, km_objetivo, hito, ciclo, dedupe_key)
  select c.regla_id, 'plan_mantenimiento', c.plan_id, c.vehiculo_id, c.fecha_objetivo, c.km_objetivo, c.hito, c.ciclo,
         c.regla_id || ':plan:' || c.plan_id || ':' || c.vehiculo_id || ':' || c.hito || ':' || c.ciclo
    from cand c where c.hito is not null
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  return v_total;
end $$;

-- ---------------------------------------------------------------------------
-- 2) EMITIR
-- ---------------------------------------------------------------------------
create or replace function public.emitir_notificaciones(p_vehiculo uuid default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record; v_titulo text; v_cuerpo text; v_link text; v_sujeto text; v_objeto text;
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
      v_link := case when v_chofer is not null then '/choferes/' || v_chofer else '/vehiculos/' || r.vehiculo_id end;
    elsif r.entidad_tipo = 'chofer' then
      select 'Licencia de conducir', c.id, c.apellido || ', ' || c.nombre into v_objeto, v_chofer, v_sujeto
        from public.choferes c where c.id = r.entidad_id;
      v_link := '/choferes/' || v_chofer;
    else
      select 'Mantenimiento «' || p.tarea || '»', v.patente into v_objeto, v_sujeto
        from public.planes_mantenimiento p join public.vehiculos v on v.id = r.vehiculo_id where p.id = r.entidad_id;
      v_link := '/vehiculos/' || r.vehiculo_id;
    end if;
    select perfil_id into v_perfil_chofer from public.choferes where id = v_chofer;
    v_titulo := v_objeto || ' de ' || v_sujeto || ': ' || public.texto_hito(r.hito, r.fecha_objetivo, r.km_objetivo);
    v_cuerpo := 'Recordatorio automático (' || r.hito || '). Ingresá a SEPELIO FLEET para gestionarlo.';

    -- Destinatarios: activos, del rol configurado. Los documentos de personas son confidenciales
    -- (operador/consulta no los ven) y el rol "chofer" solo recibe lo suyo.
    insert into public.notificaciones (usuario_id, recordatorio_id, tipo, titulo, cuerpo, link, dedupe_key)
    select p.id, r.id, 'recordatorio', v_titulo, v_cuerpo, v_link, r.dedupe_key
      from public.perfiles p
     where p.activo and p.anulado_at is null
       and ((p.rol <> 'chofer' and p.rol = any (r.roles_destino)
             and not (v_doc_de_persona and p.rol in ('operador','consulta')))
         or (p.rol = 'chofer' and 'chofer' = any (r.roles_destino) and p.id = v_perfil_chofer))
    on conflict (usuario_id, dedupe_key) do nothing;
    get diagnostics v_nuevas = row_count; v_total := v_total + v_nuevas;

    -- Envíos por email (idempotentes) salvo que el usuario lo haya desactivado.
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

    update public.recordatorios set estado = 'emitido', emitido_at = now() where id = r.id;
  end loop;
  return v_total;
end $$;

-- ---------------------------------------------------------------------------
-- 3) COLA DE ENVÍOS (la app envía; la BD coordina)
-- ---------------------------------------------------------------------------
-- Reclama un lote: lo "alquila" por 10 minutos (otro worker no lo toma) y suma el intento.
create or replace function public.reclamar_envios(p_limite integer default 20)
returns table (id uuid, notificacion_id uuid, canal canal_notificacion, destino text,
               titulo text, cuerpo text, link text, intentos integer)
language sql security definer set search_path = public, pg_temp as $$
  with c as (
    select e.id from public.notificacion_envios e
     where e.estado = 'en_cola' and e.anulado_at is null and e.proximo_intento <= now()
     order by e.proximo_intento, e.id limit greatest(p_limite, 0)
       for update skip locked
  ), u as (
    update public.notificacion_envios e
       set intentos = e.intentos + 1, proximo_intento = now() + interval '10 minutes'
      from c where e.id = c.id
    returning e.id, e.notificacion_id, e.canal, e.destino, e.intentos
  )
  select u.id, u.notificacion_id, u.canal, u.destino, n.titulo, n.cuerpo, n.link, u.intentos
    from u join public.notificaciones n on n.id = u.notificacion_id
$$;

-- Resultado de un envío: ok → enviado; error → reintento con espera exponencial; 5 intentos → fallido.
create or replace function public.marcar_envio(p_id uuid, p_ok boolean, p_id_externo text, p_error text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_int integer;
begin
  select intentos into v_int from public.notificacion_envios where id = p_id and anulado_at is null;
  if not found then raise exception 'Envío inexistente' using errcode = 'P0001'; end if;
  if p_ok then
    update public.notificacion_envios set estado = 'enviado', id_externo = p_id_externo, error = null where id = p_id;
  elsif v_int >= 5 then
    update public.notificacion_envios set estado = 'fallido', error = left(p_error, 500) where id = p_id;
  else
    update public.notificacion_envios
       set proximo_intento = now() + (power(2, v_int)::integer || ' minutes')::interval, error = left(p_error, 500)
     where id = p_id;
  end if;
end $$;

-- ---- Disparo inmediato por kilometraje ---------------------------------------
-- Cada lectura nueva reevalúa los hitos de ese vehículo. Un fallo del motor NUNCA bloquea el odómetro.
create or replace function public.trg_lectura_recordatorios() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.anulado_at is null then
    begin
      perform public.generar_recordatorios(null, new.vehiculo_id);
      perform public.emitir_notificaciones(new.vehiculo_id);
    exception when others then
      raise warning 'Motor de recordatorios (vehículo %): %', new.vehiculo_id, sqlerrm;
    end;
  end if;
  return null;
end $$;

create trigger t50_recordatorios after insert on public.lecturas_odometro
  for each row execute function public.trg_lectura_recordatorios();

-- ---- Privilegios: solo el servidor (service_role) ------------------------------
revoke all on function public.hoy_ar(), public.hito_fecha(integer[], date, date), public.ciclo_plan(uuid, uuid),
  public.texto_hito(text, date, integer), public.generar_recordatorios(date, uuid), public.emitir_notificaciones(uuid),
  public.reclamar_envios(integer), public.marcar_envio(uuid, boolean, text, text), public.trg_lectura_recordatorios()
  from public, anon, authenticated;
grant execute on function public.generar_recordatorios(date, uuid), public.emitir_notificaciones(uuid),
  public.reclamar_envios(integer), public.marcar_envio(uuid, boolean, text, text) to service_role;

-- ---- Reglas por defecto (parámetros editables por el admin, no datos de negocio) --
insert into public.recordatorio_reglas (nombre, tipo_objeto, base, anticipaciones_dias, anticipacion_km, roles_destino, canales) values
  ('Vencimiento de documentos', 'documento', 'fecha', '{30,15,7,1,0}', null, '{admin,operador}', '{in_app,email}'),
  ('Vencimiento de licencias de conducir', 'licencia', 'fecha', '{30,15,7,1,0}', null, '{admin,operador,chofer}', '{in_app,email}'),
  ('Mantenimiento programado', 'plan_mantenimiento', 'ambos', '{15,7,0}', 1000, '{admin,operador}', '{in_app,email}');
