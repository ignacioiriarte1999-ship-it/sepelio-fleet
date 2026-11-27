-- =============================================================================
-- SEPELIO FLEET V1.0 · 0013 · Distribución de gastos generales y vista de costos
-- =============================================================================

-- Distribuye un gasto GENERAL entre vehículos y (opcionalmente) confirma la distribución.
-- Criterios:
--   partes_iguales : todos los vehículos vigentes en el período
--   por_km         : proporcional a los km recorridos en el período (según el libro de odómetro)
--   manual         : p_manual = [{"vehiculo_id": "...", "importe": 123.45}, ...] (debe sumar el gasto)
-- El reparto en centavos usa "mayor resto": la suma de los ítems es EXACTAMENTE el importe del gasto.
-- SECURITY INVOKER: la RLS aplica (solo admin/gerente). Todo ocurre en una transacción.
create or replace function public.distribuir_gasto(
  p_request_id text, p_gasto uuid, p_criterio criterio_distribucion,
  p_desde date, p_hasta date, p_manual jsonb default null, p_confirmar boolean default true)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_importe numeric; v_dist uuid; v_n integer;
  v_ini timestamptz := (p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires');
  v_fin timestamptz := ((p_hasta + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires');
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  select importe into v_importe from public.gastos
   where id = p_gasto and anulado_at is null and tipo_gasto = 'general';
  if not found then
    raise exception 'Gasto general inexistente, anulado o sin permiso' using errcode = 'P0001';
  end if;

  insert into public.distribuciones_costo (gasto_id, criterio, periodo_desde, periodo_hasta)
  values (p_gasto, p_criterio, p_desde, p_hasta) returning id into v_dist;

  if p_criterio = 'manual' then
    if p_manual is null or jsonb_typeof(p_manual) <> 'array' or jsonb_array_length(p_manual) = 0 then
      raise exception 'La distribución manual requiere al menos un vehículo' using errcode = 'check_violation';
    end if;
    insert into public.distribucion_costo_items (distribucion_id, vehiculo_id, porcentaje, importe)
    select v_dist, (x ->> 'vehiculo_id')::uuid, round((x ->> 'importe')::numeric / v_importe * 100, 4), (x ->> 'importe')::numeric
      from jsonb_array_elements(p_manual) x;
  else
    with pesos as (
      select v.id as vehiculo_id,
             case p_criterio
               when 'partes_iguales' then 1::numeric
               else coalesce((
                 select max(l.km) filter (where l.fecha_hora < v_fin)
                      - coalesce(max(l.km) filter (where l.fecha_hora < v_ini),
                                 min(l.km) filter (where l.fecha_hora >= v_ini and l.fecha_hora < v_fin))
                   from public.lecturas_odometro l
                  where l.vehiculo_id = v.id and l.anulado_at is null), 0)
             end as w
        from public.vehiculos v
       where v.anulado_at is null and v.estado <> 'baja'
         and v.fecha_alta <= p_hasta and (v.fecha_baja is null or v.fecha_baja >= p_desde)
    ),
    pos as (select * from pesos where w > 0),
    tot as (select sum(w) as sw from pos),
    base as (
      select p.vehiculo_id,
             floor(v_importe * p.w / t.sw * 100) / 100 as b,
             (v_importe * p.w / t.sw * 100) - floor(v_importe * p.w / t.sw * 100) as frac
        from pos p cross join tot t
    ),
    falta as (select round((v_importe - sum(b)) * 100)::integer as c from base),
    orden as (select b.*, row_number() over (order by frac desc, vehiculo_id) as rn from base b)
    insert into public.distribucion_costo_items (distribucion_id, vehiculo_id, porcentaje, importe)
    select v_dist, o.vehiculo_id,
           round((o.b + case when o.rn <= f.c then 0.01 else 0 end) / v_importe * 100, 4),
           o.b + case when o.rn <= f.c then 0.01 else 0 end
      from orden o cross join falta f;
    get diagnostics v_n = row_count;
    if v_n = 0 then
      raise exception 'No hay vehículos con peso para distribuir en ese período (criterio %)', p_criterio
        using errcode = 'check_violation';
    end if;
  end if;

  if p_confirmar then
    update public.distribuciones_costo set confirmada_at = now() where id = v_dist;
  end if;
  return v_dist;
end $$;

revoke all on function public.distribuir_gasto(text, uuid, criterio_distribucion, date, date, jsonb, boolean) from public, anon;
grant execute on function public.distribuir_gasto(text, uuid, criterio_distribucion, date, date, jsonb, boolean) to authenticated;

-- ---- v_costos: todos los costos por vehículo y mes, sin doble conteo ----------
--   combustible      : cargas vigentes
--   mantenimiento    : órdenes vigentes no canceladas (mes de egreso, o de ingreso si sigue abierta)
--   gasto_directo    : gastos directos APROBADOS imputados a un vehículo
--   gasto_general    : ítems de distribuciones CONFIRMADAS de gastos generales vigentes
-- Los gastos pendientes/rechazados, las anulaciones y los gastos imputados solo a un servicio no cuentan.
create or replace view public.v_costos with (security_invoker = true) as
select date_trunc('month', c.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date as periodo,
       c.vehiculo_id, 'combustible'::text as tipo, 'Combustible'::text as categoria,
       c.importe_total as importe, c.id as origen_id
  from public.cargas_combustible c where c.anulado_at is null
union all
select date_trunc('month', coalesce(o.fecha_egreso, o.fecha_ingreso))::date,
       o.vehiculo_id, 'mantenimiento', 'Mantenimiento ' || o.tipo::text, o.total, o.id
  from public.ordenes_mantenimiento o where o.anulado_at is null and o.estado <> 'cancelada'
union all
select date_trunc('month', g.fecha)::date, g.vehiculo_id, 'gasto_directo', cg.nombre, g.importe, g.id
  from public.gastos g join public.categorias_gasto cg on cg.id = g.categoria_id
 where g.anulado_at is null and g.tipo_gasto = 'directo' and g.vehiculo_id is not null
   and g.estado_aprobacion = 'aprobado'
union all
select date_trunc('month', g.fecha)::date, i.vehiculo_id, 'gasto_general', cg.nombre, i.importe, i.id
  from public.distribucion_costo_items i
  join public.distribuciones_costo d on d.id = i.distribucion_id
  join public.gastos g on g.id = d.gasto_id
  join public.categorias_gasto cg on cg.id = g.categoria_id
 where i.anulado_at is null and d.anulado_at is null and d.confirmada_at is not null and g.anulado_at is null;

revoke all on public.v_costos from anon, authenticated;
grant select on public.v_costos to authenticated, service_role;
