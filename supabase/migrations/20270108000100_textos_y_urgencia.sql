-- =============================================================================
-- SEPELIO FLEET V1.0 · 0017 · Textos de los avisos (tono cercano) y marca de urgencia
-- =============================================================================
-- Ejemplo de título:  «El seguro de AB123CD vence en 7 días (27/11/2026)»
-- Urgentes: vence hoy, vencido y kilometraje superado. Se marcan en la bandeja y en el asunto del correo.

alter table public.notificaciones add column urgente boolean not null default false;

-- Kilómetros con separador de miles argentino (11.000).
create or replace function public.texto_hito(p_hito text, p_fecha date, p_km integer) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_hito = 'VENCIDO' then 'venció el ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito = 'D-0' then 'vence hoy'
    when p_hito = 'D-1' then 'vence mañana (' || to_char(p_fecha, 'DD/MM/YYYY') || ')'
    when p_hito like 'D-%' then 'vence en ' || substr(p_hito, 3) || ' días (' || to_char(p_fecha, 'DD/MM/YYYY') || ')'
    when p_hito = 'KM-VENCIDO' then 'superó el kilometraje programado (' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km)'
    when p_hito like 'KM-%' then 'se acerca al kilometraje programado (' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km)'
    else p_hito end
$$;

-- Versión para el cuerpo del mensaje (más explícita).
create or replace function public.texto_hito_largo(p_hito text, p_fecha date, p_km integer) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_hito = 'VENCIDO' then 'venció el ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito = 'D-0' then 'vence hoy'
    when p_hito = 'D-1' then 'vence mañana, ' || to_char(p_fecha, 'DD/MM/YYYY')
    when p_hito like 'D-%' then 'vence el ' || to_char(p_fecha, 'DD/MM/YYYY') || ' (faltan ' || substr(p_hito, 3) || ' días)'
    when p_hito = 'KM-VENCIDO' then 'superó el kilometraje programado de ' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km'
    when p_hito like 'KM-%' then 'está por llegar al kilometraje programado de ' || replace(to_char(p_km, 'FM999,999,999'), ',', '.') || ' km'
    else p_hito end
$$;

create or replace function public.emitir_notificaciones(p_vehiculo uuid default null)
returns integer language plpgsql security definer set search_path = public, pg_temp as $$
declare
  r record; v_titulo text; v_cuerpo text; v_link text; v_sujeto text; v_objeto text; v_sujeto_wa text;
  v_frase text; v_accion text; v_urgente boolean; v_chofer uuid; v_veh uuid; v_perfil_chofer uuid; v_doc_de_persona boolean; v_nuevas integer; v_total integer := 0;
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
    -- Redacción cercana: «El seguro de AB123CD vence en 7 días (27/11/2026)».
    if r.entidad_tipo = 'documento' then
      select case d.tipo when 'seguro' then 'El seguro' when 'rto' then 'La RTO' when 'cedula_verde' then 'La cédula verde'
                         when 'habilitacion' then 'La habilitación' when 'patente' then 'La patente'
                         when 'licencia_conducir' then 'La licencia de conducir' when 'libreta_sanitaria' then 'La libreta sanitaria'
                         else 'El documento' end || ' de ' || v_sujeto
        into v_frase from public.documentos d where d.id = r.entidad_id;
      v_accion := 'Cuando lo renueves, cargá el nuevo documento en la app y el aviso se cierra solo.';
    elsif r.entidad_tipo = 'chofer' then
      v_frase := 'La licencia de conducir de ' || v_sujeto;
      v_accion := 'Cuando la renueves, actualizá la fecha en la ficha del chofer y el aviso se cierra solo.';
    else
      v_frase := 'El mantenimiento' || substr(v_objeto, length('Mantenimiento') + 1) || ' de ' || v_sujeto;
      v_accion := 'Coordiná el servicio y, cuando cierres la orden de mantenimiento, el aviso se cierra solo.';
    end if;
    v_urgente := r.hito in ('D-0', 'VENCIDO', 'KM-VENCIDO');
    v_titulo := v_frase || ' ' || public.texto_hito(r.hito, r.fecha_objetivo, r.km_objetivo);
    v_cuerpo := 'Hola. ' || v_frase || ' ' || public.texto_hito_largo(r.hito, r.fecha_objetivo, r.km_objetivo) || '. '
                || case when r.hito in ('VENCIDO', 'KM-VENCIDO') then 'Ya pasó el límite: regularizalo cuanto antes. ' else '' end
                || v_accion;

    insert into public.notificaciones (usuario_id, recordatorio_id, tipo, titulo, cuerpo, link, dedupe_key, urgente)
    select p.id, r.id, 'recordatorio', v_titulo, v_cuerpo, v_link, r.dedupe_key, v_urgente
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
    if 'whatsapp' = any (r.canales) and public.whatsapp_habilitado() then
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

-- reclamar_envios ahora informa si el aviso es urgente (para marcar el asunto del correo).
drop function public.reclamar_envios(integer, canal_notificacion[]);
create or replace function public.reclamar_envios(p_limite integer default 20, p_canales canal_notificacion[] default null)
returns table (id uuid, notificacion_id uuid, canal canal_notificacion, destino text,
               titulo text, cuerpo text, link text, intentos integer, plantilla text, variables jsonb, urgente boolean)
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
  select u.id, u.notificacion_id, u.canal, u.destino, n.titulo, n.cuerpo, n.link, u.intentos, u.plantilla, u.variables, n.urgente
    from u join public.notificaciones n on n.id = u.notificacion_id
$$;

revoke all on function public.texto_hito_largo(text, date, integer), public.reclamar_envios(integer, canal_notificacion[]),
  public.emitir_notificaciones(uuid) from public, anon, authenticated;
grant execute on function public.reclamar_envios(integer, canal_notificacion[]), public.emitir_notificaciones(uuid) to service_role;
