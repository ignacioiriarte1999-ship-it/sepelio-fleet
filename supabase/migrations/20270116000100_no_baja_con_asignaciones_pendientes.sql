-- Un vehículo o un chofer no puede darse de baja ni anularse mientras tenga asignaciones programadas o en curso.
-- Antes se aceptaba y la asignación quedaba «programada» a nombre de una ficha inexistente, reservando para siempre
-- el otro recurso (el vehículo o el chofer). Hay que cancelarlas o cerrarlas primero.
create or replace function public.trg_sin_asignaciones_pendientes() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_col text := case tg_table_name when 'vehiculos' then 'vehiculo_id' else 'chofer_id' end;
  v_quien text := case tg_table_name when 'vehiculos' then 'El vehículo' else 'El chofer' end;
  v_baja boolean; v_anula boolean; v_n integer;
begin
  v_anula := (new.anulado_at is not null and old.anulado_at is null)
          or (new.motivo_anulacion is not null and old.motivo_anulacion is null);
  v_baja := new.estado::text = 'baja' and old.estado::text is distinct from 'baja';
  if not (v_baja or v_anula) then return new; end if;
  execute format('select count(*) from public.asignaciones where %I = $1 and estado in (''programada'', ''en_curso'') and anulado_at is null', v_col)
    into v_n using new.id;
  if v_n > 0 then
    raise exception '% tiene % asignación(es) programada(s) o en curso: cancelalas o cerralas antes de continuar', v_quien, v_n
      using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke execute on function public.trg_sin_asignaciones_pendientes() from public, anon, authenticated;

create trigger t45_sin_asignaciones_pendientes before update on public.vehiculos
  for each row execute function public.trg_sin_asignaciones_pendientes();
create trigger t45_sin_asignaciones_pendientes before update on public.choferes
  for each row execute function public.trg_sin_asignaciones_pendientes();
