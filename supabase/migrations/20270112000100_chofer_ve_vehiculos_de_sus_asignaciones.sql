-- El chofer ve el vehículo de TODAS sus asignaciones (también cerradas o canceladas), para que su historial muestre la patente.
-- Se agrega solo a la lectura de «vehiculos»: el historial de lecturas, cargas y demás sigue limitado a asignaciones vigentes.
create or replace function public.chofer_tuvo_vehiculo(p_vehiculo uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.asignaciones a
    where a.vehiculo_id = p_vehiculo and a.chofer_id = public.mi_chofer_id() and a.anulado_at is null)
$$;
revoke execute on function public.chofer_tuvo_vehiculo(uuid) from public, anon;
grant execute on function public.chofer_tuvo_vehiculo(uuid) to authenticated;

drop policy vehiculos_select on public.vehiculos;
create policy vehiculos_select on public.vehiculos for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta'))
         or ((select public.es_rol('chofer')) and public.chofer_tuvo_vehiculo(id)));
