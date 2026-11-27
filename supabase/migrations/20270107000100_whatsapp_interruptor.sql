-- =============================================================================
-- SEPELIO FLEET V1.0 · 0016 · Interruptor del canal WhatsApp (APAGADO por defecto)
-- =============================================================================
-- Decisión de producto: por ahora los avisos son dentro de la app y por correo. WhatsApp queda
-- instalado pero inactivo. Mientras `configuracion.whatsapp_habilitado` sea false:
--   * nadie puede dar su consentimiento (guardar_whatsapp lo rechaza; la baja siempre se permite),
--   * emitir_notificaciones NO encola mensajes de WhatsApp, aunque una regla o un usuario lo tengan.
-- Para activarlo en el futuro (después de configurar Meta, ver docs/WHATSAPP.md):
--   update public.configuracion set valor = 'true' where clave = 'whatsapp_habilitado';

insert into public.configuracion (clave, valor, descripcion) values
  ('whatsapp_habilitado', 'false', 'Interruptor del canal WhatsApp. Apagado hasta que se contrate y configure.')
on conflict (clave) do nothing;

create or replace function public.whatsapp_habilitado() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (c.valor #>> '{}')::boolean from public.configuracion c
                    where c.clave = 'whatsapp_habilitado' and c.anulado_at is null), false)
$$;
revoke all on function public.whatsapp_habilitado() from public, anon;
grant execute on function public.whatsapp_habilitado() to authenticated, service_role;

-- guardar_whatsapp: el alta de consentimiento exige el canal habilitado; la baja siempre se permite.
create or replace function public.guardar_whatsapp(p_telefono text, p_acepta boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid(); v_tel text := nullif(btrim(p_telefono), '');
begin
  if v_uid is null or public.mi_rol() is null then
    raise exception 'Sesión inválida o cuenta inactiva' using errcode = 'insufficient_privilege';
  end if;
  if p_acepta and not public.whatsapp_habilitado() then
    raise exception 'El canal de WhatsApp todavía no está habilitado' using errcode = 'check_violation';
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

-- emitir_notificaciones: igual que antes, pero el bloque de WhatsApp exige el interruptor encendido.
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

revoke all on function public.guardar_whatsapp(text, boolean), public.emitir_notificaciones(uuid) from public, anon, authenticated;
grant execute on function public.guardar_whatsapp(text, boolean) to authenticated;
grant execute on function public.emitir_notificaciones(uuid) to service_role;
