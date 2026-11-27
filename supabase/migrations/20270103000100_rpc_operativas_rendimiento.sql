-- =============================================================================
-- SEPELIO FLEET V1.0 · 0012 · Funciones transaccionales operativas y rendimiento
-- =============================================================================
-- Las funciones son SECURITY INVOKER: corren con los privilegios y la RLS del usuario que
-- llama. Su único fin es agrupar la operación en UNA transacción y fijar app.request_id
-- para que la auditoría quede correlacionada con el pedido de la app.

create or replace function public.registrar_carga(
  p_request_id text, p_vehiculo uuid, p_chofer uuid, p_fecha timestamptz,
  p_litros numeric, p_precio numeric, p_importe numeric, p_km integer,
  p_lleno boolean, p_proveedor uuid, p_medio text, p_comprobante text)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  insert into public.cargas_combustible
    (vehiculo_id, chofer_id, fecha_hora, litros, precio_litro, importe_total, km,
     tanque_lleno, proveedor_id, medio_pago, nro_comprobante)
  values (p_vehiculo, p_chofer, p_fecha, p_litros, p_precio, p_importe, p_km,
          p_lleno, p_proveedor, p_medio, nullif(btrim(p_comprobante), ''))
  returning id into v_id;
  return v_id;
end $$;

-- Inicia una asignación programada: registra el km de salida (vía lecturas de odómetro).
create or replace function public.iniciar_asignacion(p_request_id text, p_id uuid, p_km integer)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  update public.asignaciones
     set estado = 'en_curso', km_inicio = p_km, inicio = least(inicio, clock_timestamp())
   where id = p_id and estado = 'programada' and anulado_at is null;
  if not found then
    raise exception 'La asignación no existe, ya fue iniciada o no tenés permiso' using errcode = 'P0001';
  end if;
end $$;

-- Cierra una asignación en curso: registra el km de llegada.
create or replace function public.cerrar_asignacion(p_request_id text, p_id uuid, p_km_fin integer)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  update public.asignaciones
     set estado = 'cerrada', fin = clock_timestamp(), km_fin = p_km_fin
   where id = p_id and estado = 'en_curso' and anulado_at is null;
  if not found then
    raise exception 'La asignación no existe, no está en curso o no tenés permiso' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.cancelar_asignacion(p_request_id text, p_id uuid)
returns void language plpgsql security invoker set search_path = public, pg_temp as $$
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  update public.asignaciones set estado = 'cancelada'
   where id = p_id and estado = 'programada' and anulado_at is null;
  if not found then
    raise exception 'Solo se cancela una asignación programada (o no tenés permiso)' using errcode = 'P0001';
  end if;
end $$;

revoke all on function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text) from public, anon;
revoke all on function public.iniciar_asignacion(text, uuid, integer) from public, anon;
revoke all on function public.cerrar_asignacion(text, uuid, integer) from public, anon;
revoke all on function public.cancelar_asignacion(text, uuid) from public, anon;
grant execute on function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text) to authenticated;
grant execute on function public.iniciar_asignacion(text, uuid, integer) to authenticated;
grant execute on function public.cerrar_asignacion(text, uuid, integer) to authenticated;
grant execute on function public.cancelar_asignacion(text, uuid) to authenticated;

-- ---- Rendimiento: tanque lleno a tanque lleno --------------------------------
-- Para cada carga con tanque lleno se toma la carga llena anterior del mismo vehículo:
--   km recorridos = km actual − km anterior
--   litros        = suma de las cargas posteriores a la anterior llena, hasta la actual (inclusive)
-- Las cargas anuladas no cuentan. security_invoker: cada usuario ve solo lo que su RLS permite.
create or replace view public.v_rendimiento_combustible with (security_invoker = true) as
with llenas as (
  select id, vehiculo_id, fecha_hora, km
    from public.cargas_combustible where tanque_lleno and anulado_at is null
)
select f.id as carga_id, f.vehiculo_id, f.fecha_hora,
       p.km as km_desde, f.km as km_hasta, (f.km - p.km) as km_recorridos,
       t.litros, t.importe,
       case when t.litros > 0 and f.km > p.km then round((f.km - p.km)::numeric / t.litros, 2) end as km_por_litro,
       case when f.km > p.km then round(t.importe / (f.km - p.km), 2) end as combustible_por_km
  from llenas f
  join lateral (select l.km, l.fecha_hora from llenas l
                 where l.vehiculo_id = f.vehiculo_id and (l.fecha_hora, l.km) < (f.fecha_hora, f.km)
                 order by l.fecha_hora desc, l.km desc limit 1) p on true
  join lateral (select sum(c.litros) as litros, sum(c.importe_total) as importe
                  from public.cargas_combustible c
                 where c.vehiculo_id = f.vehiculo_id and c.anulado_at is null
                   and (c.fecha_hora, c.km) > (p.fecha_hora, p.km) and (c.fecha_hora, c.km) <= (f.fecha_hora, f.km)) t on true;

revoke all on public.v_rendimiento_combustible from anon, authenticated;
grant select on public.v_rendimiento_combustible to authenticated, service_role;
