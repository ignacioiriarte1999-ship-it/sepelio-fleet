-- =============================================================================
-- SEPELIO FLEET V1.0 · 0018 · Indicadores operativos y financieros (verificables)
-- =============================================================================
-- Todo se calcula en SQL con funciones/vistas SECURITY INVOKER: cada usuario ve solo lo que su RLS permite,
-- y las cifras concilian con las tablas de origen (ver pruebas). Los períodos son MESES COMPLETOS en hora
-- argentina. Definiciones:
--   km recorridos        = último km antes del fin − último km antes del inicio (o el primero del período)
--   costo total          = combustible + mantenimiento + gastos directos aprobados + gastos generales distribuidos (v_costos)
--   costo por km         = costo total ÷ km recorridos            (vacío si no hubo km)
--   rendimiento km/l     = Σ km ÷ Σ litros, tanque lleno a tanque lleno, de los tramos que terminan en el período
--   disponibilidad       = 1 − días en taller ÷ días vigentes (hasta hoy; un día en taller si hay una orden no cancelada
--                          que lo cubre; días «fuera de servicio» no se registran históricamente: no se cuentan)
--   inmovilización media = promedio de (egreso − ingreso) de las órdenes CERRADAS con egreso en el período
--   cumplimiento prev.   = ciclos de plan resueltos sin llegar a «vencido» ÷ (resueltos a tiempo + vencidos)

-- ---- Detalle de costos: cada importe de v_costos con su fecha, descripción y registro de origen ----------
create or replace view public.v_costos_detalle with (security_invoker = true) as
select (c.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date as fecha,
       date_trunc('month', c.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date as periodo,
       c.vehiculo_id, 'combustible'::text as tipo, 'Combustible'::text as categoria,
       c.litros || ' L' || coalesce(' · comp. ' || c.nro_comprobante, '') as descripcion,
       c.importe_total as importe, c.id as origen_id, c.id as enlace_id
  from public.cargas_combustible c where c.anulado_at is null
union all
select coalesce(o.fecha_egreso, o.fecha_ingreso), date_trunc('month', coalesce(o.fecha_egreso, o.fecha_ingreso))::date,
       o.vehiculo_id, 'mantenimiento', 'Mantenimiento ' || o.tipo::text, o.descripcion, o.total, o.id, o.id
  from public.ordenes_mantenimiento o where o.anulado_at is null and o.estado <> 'cancelada'
union all
select g.fecha, date_trunc('month', g.fecha)::date, g.vehiculo_id, 'gasto_directo', cg.nombre, g.descripcion, g.importe, g.id, g.id
  from public.gastos g join public.categorias_gasto cg on cg.id = g.categoria_id
 where g.anulado_at is null and g.tipo_gasto = 'directo' and g.vehiculo_id is not null and g.estado_aprobacion = 'aprobado'
union all
select g.fecha, date_trunc('month', g.fecha)::date, i.vehiculo_id, 'gasto_general', cg.nombre, g.descripcion || ' (parte distribuida)', i.importe, i.id, g.id
  from public.distribucion_costo_items i
  join public.distribuciones_costo d on d.id = i.distribucion_id
  join public.gastos g on g.id = d.gasto_id
  join public.categorias_gasto cg on cg.id = g.categoria_id
 where i.anulado_at is null and d.anulado_at is null and d.confirmada_at is not null and g.anulado_at is null;

revoke all on public.v_costos_detalle from anon, authenticated;
grant select on public.v_costos_detalle to authenticated, service_role;

-- ---- Km recorridos de un vehículo en [p_ini, p_fin) --------------------------------------------------
create or replace function public.km_recorridos(p_vehiculo uuid, p_ini timestamptz, p_fin timestamptz) returns integer
language sql stable security invoker set search_path = public, pg_temp as $$
  select coalesce(
           max(l.km) filter (where l.fecha_hora < p_fin)
           - coalesce(max(l.km) filter (where l.fecha_hora < p_ini),
                      min(l.km) filter (where l.fecha_hora >= p_ini and l.fecha_hora < p_fin)), 0)::integer
    from public.lecturas_odometro l where l.vehiculo_id = p_vehiculo and l.anulado_at is null
$$;

-- ---- Informe de flota por vehículo (solo admin/gerente) -------------------------------------------------
create or replace function public.informe_flota(p_desde date, p_hasta date)
returns table (vehiculo_id uuid, patente text, km_recorridos integer, km_medidos numeric, litros_medidos numeric, km_por_litro numeric,
               costo_combustible numeric, costo_mantenimiento numeric, costo_gasto_directo numeric, costo_gasto_general numeric,
               costo_total numeric, costo_por_km numeric, dias_vigente integer, dias_en_taller integer, disponibilidad_pct numeric,
               ordenes_cerradas integer, dias_inmovilizacion_prom numeric)
language plpgsql stable security invoker set search_path = public, pg_temp as $$
#variable_conflict use_column
declare
  v_fin_d date; v_ini timestamptz; v_fin timestamptz; v_hoy date := public.hoy_ar();
begin
  if not public.es_rol('admin', 'gerente') then
    raise exception 'Solo admin o gerente pueden ver el informe de flota' using errcode = 'insufficient_privilege';
  end if;
  if p_desde is null or p_hasta is null or p_desde <> date_trunc('month', p_desde)::date
     or p_hasta <> date_trunc('month', p_hasta)::date or p_desde > p_hasta
     or p_hasta >= (p_desde + interval '36 months')::date then
    raise exception 'Período inválido: usá meses completos, de desde a hasta, hasta 36 meses' using errcode = 'check_violation';
  end if;
  v_fin_d := (p_hasta + interval '1 month')::date;                    -- fin exclusivo
  v_ini := p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires';
  v_fin := v_fin_d::timestamp at time zone 'America/Argentina/Buenos_Aires';

  return query
  with veh as (
    select v.id, v.patente, v.fecha_alta, v.fecha_baja from public.vehiculos v
     where v.anulado_at is null and v.fecha_alta < v_fin_d and (v.fecha_baja is null or v.fecha_baja >= p_desde)
  ), cost as (
    select c.vehiculo_id,
           coalesce(sum(c.importe) filter (where c.tipo = 'combustible'), 0) as comb,
           coalesce(sum(c.importe) filter (where c.tipo = 'mantenimiento'), 0) as mant,
           coalesce(sum(c.importe) filter (where c.tipo = 'gasto_directo'), 0) as dir,
           coalesce(sum(c.importe) filter (where c.tipo = 'gasto_general'), 0) as gen
      from public.v_costos c where c.periodo >= p_desde and c.periodo <= p_hasta group by c.vehiculo_id
  ), rend as (
    select r.vehiculo_id, sum(r.km_recorridos)::numeric as km, sum(r.litros) as lit
      from public.v_rendimiento_combustible r
     where r.fecha_hora >= v_ini and r.fecha_hora < v_fin and r.litros > 0 and r.km_recorridos > 0 group by r.vehiculo_id
  ), dias as (
    select v.id as vehiculo_id, count(d.d)::integer as vigente,
           count(d.d) filter (where exists (
             select 1 from public.ordenes_mantenimiento o
              where o.vehiculo_id = v.id and o.anulado_at is null and o.estado <> 'cancelada'
                and d.d::date >= o.fecha_ingreso and d.d::date <= coalesce(o.fecha_egreso, v_hoy)))::integer as taller
      from veh v
      left join lateral generate_series(greatest(p_desde, v.fecha_alta)::timestamp,
                                        least(v_fin_d - 1, v_hoy, coalesce(v.fecha_baja, v_fin_d - 1))::timestamp,
                                        interval '1 day') as d(d) on true
     group by v.id
  ), inm as (
    select o.vehiculo_id, count(*)::integer as n, avg((o.fecha_egreso - o.fecha_ingreso)::numeric) as prom
      from public.ordenes_mantenimiento o
     where o.estado = 'cerrada' and o.anulado_at is null and o.fecha_egreso >= p_desde and o.fecha_egreso < v_fin_d group by o.vehiculo_id
  )
  select v.id, v.patente,
         public.km_recorridos(v.id, v_ini, v_fin) as km_recorridos,
         r.km as km_medidos,
         r.lit as litros_medidos,
         case when r.lit > 0 then round(r.km / r.lit, 2) end as km_por_litro,
         coalesce(c.comb, 0), coalesce(c.mant, 0), coalesce(c.dir, 0), coalesce(c.gen, 0),
         coalesce(c.comb, 0) + coalesce(c.mant, 0) + coalesce(c.dir, 0) + coalesce(c.gen, 0) as costo_total,
         case when public.km_recorridos(v.id, v_ini, v_fin) > 0
              then round((coalesce(c.comb, 0) + coalesce(c.mant, 0) + coalesce(c.dir, 0) + coalesce(c.gen, 0))
                         / public.km_recorridos(v.id, v_ini, v_fin), 2) end as costo_por_km,
         d.vigente, d.taller,
         case when d.vigente > 0 then round(100.0 * (d.vigente - d.taller) / d.vigente, 1) end as disponibilidad_pct,
         coalesce(i.n, 0), round(i.prom, 1)
    from veh v
    left join cost c on c.vehiculo_id = v.id
    left join rend r on r.vehiculo_id = v.id
    left join dias d on d.vehiculo_id = v.id
    left join inm i on i.vehiculo_id = v.id
   order by v.patente;
end $$;

-- ---- Resumen operativo (contadores del tablero; respeta la RLS de cada usuario) ----------------------------
create or replace function public.resumen_operativo()
returns table (vehiculos_activos integer, vehiculos_en_taller integer, vehiculos_fuera_servicio integer, ordenes_abiertas integer,
               docs_vencidos integer, docs_por_vencer integer, licencias_vencidas integer, licencias_por_vencer integer,
               novedades_abiertas integer, novedades_criticas integer, gastos_pendientes integer,
               lecturas_a_revisar integer, cargas_a_revisar integer)
language sql stable security invoker set search_path = public, pg_temp as $$
  with h as (select public.hoy_ar() as hoy),
  docs as (
    select d.vencimiento from public.documentos d
      left join public.vehiculos v on v.id = d.vehiculo_id left join public.choferes c on c.id = d.chofer_id
     where d.vigente and d.anulado_at is null and d.vencimiento is not null
       and (d.vehiculo_id is null or (v.anulado_at is null and v.estado <> 'baja'))
       and (d.chofer_id is null or (c.anulado_at is null and c.estado <> 'baja'))
  ), lic as (
    select c.licencia_vencimiento as venc from public.choferes c
     where c.anulado_at is null and c.estado <> 'baja' and c.licencia_vencimiento is not null
  )
  select (select count(*) from public.vehiculos where anulado_at is null and estado = 'activo')::integer,
         (select count(*) from public.vehiculos where anulado_at is null and estado = 'en_taller')::integer,
         (select count(*) from public.vehiculos where anulado_at is null and estado = 'fuera_de_servicio')::integer,
         (select count(*) from public.ordenes_mantenimiento where anulado_at is null and estado in ('abierta', 'en_taller'))::integer,
         (select count(*) from docs, h where vencimiento < h.hoy)::integer,
         (select count(*) from docs, h where vencimiento >= h.hoy and vencimiento <= h.hoy + 30)::integer,
         (select count(*) from lic, h where venc < h.hoy)::integer,
         (select count(*) from lic, h where venc >= h.hoy and venc <= h.hoy + 30)::integer,
         (select count(*) from public.novedades where anulado_at is null and estado in ('abierta', 'en_proceso'))::integer,
         (select count(*) from public.novedades where anulado_at is null and estado in ('abierta', 'en_proceso') and severidad in ('alta', 'critica'))::integer,
         (select count(*) from public.gastos where anulado_at is null and estado_aprobacion = 'pendiente')::integer,
         (select count(*) from public.lecturas_odometro where anulado_at is null and requiere_revision)::integer,
         (select count(*) from public.cargas_combustible where anulado_at is null and requiere_revision)::integer
$$;

-- ---- Cumplimiento del mantenimiento preventivo (admin/gerente/operador) ------------------------------------
create or replace function public.cumplimiento_preventivo(p_desde date, p_hasta date)
returns table (a_tiempo integer, vencidos integer, cumplimiento_pct numeric)
language plpgsql stable security invoker set search_path = public, pg_temp as $$
#variable_conflict use_column
declare v_ini timestamptz; v_fin timestamptz;
begin
  if not public.es_rol('admin', 'gerente', 'operador') then
    raise exception 'Sin permiso para ver el cumplimiento preventivo' using errcode = 'insufficient_privilege';
  end if;
  if p_desde is null or p_hasta is null or p_desde <> date_trunc('month', p_desde)::date
     or p_hasta <> date_trunc('month', p_hasta)::date or p_desde > p_hasta then
    raise exception 'Período inválido: usá meses completos' using errcode = 'check_violation';
  end if;
  v_ini := p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires';
  v_fin := (p_hasta + interval '1 month')::date::timestamp at time zone 'America/Argentina/Buenos_Aires';
  return query
  with ciclos as (
    select r.entidad_id, r.vehiculo_id, r.ciclo,
           bool_or(r.hito in ('VENCIDO', 'KM-VENCIDO')) as vencio,
           bool_and(r.estado = 'atendido') as resuelto
      from public.recordatorios r
     where r.entidad_tipo = 'plan_mantenimiento' and r.anulado_at is null and r.creado_at >= v_ini and r.creado_at < v_fin
     group by r.entidad_id, r.vehiculo_id, r.ciclo
  ), t as (
    select count(*) filter (where resuelto and not vencio)::integer as ok, count(*) filter (where vencio)::integer as mal from ciclos
  )
  select t.ok, t.mal, case when t.ok + t.mal > 0 then round(100.0 * t.ok / (t.ok + t.mal), 1) end from t;
end $$;

-- ---- Multas, siniestros e incidentes por chofer (admin/gerente: datos de personas) ------------------------
create or replace function public.novedades_por_chofer(p_desde date, p_hasta date)
returns table (chofer_id uuid, chofer text, multas integer, siniestros integer, incidentes integer, monto_total numeric)
language plpgsql stable security invoker set search_path = public, pg_temp as $$
#variable_conflict use_column
declare v_ini timestamptz; v_fin timestamptz;
begin
  if not public.es_rol('admin', 'gerente') then
    raise exception 'Solo admin o gerente pueden ver novedades por chofer' using errcode = 'insufficient_privilege';
  end if;
  if p_desde is null or p_hasta is null or p_desde <> date_trunc('month', p_desde)::date
     or p_hasta <> date_trunc('month', p_hasta)::date or p_desde > p_hasta then
    raise exception 'Período inválido: usá meses completos' using errcode = 'check_violation';
  end if;
  v_ini := p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires';
  v_fin := (p_hasta + interval '1 month')::date::timestamp at time zone 'America/Argentina/Buenos_Aires';
  return query
  select c.id, c.apellido || ', ' || c.nombre,
         count(*) filter (where n.tipo = 'multa')::integer,
         count(*) filter (where n.tipo = 'siniestro')::integer,
         count(*) filter (where n.tipo = 'incidente')::integer,
         coalesce(sum(n.monto), 0)
    from public.novedades n join public.choferes c on c.id = n.chofer_id
   where n.anulado_at is null and n.tipo in ('multa', 'siniestro', 'incidente') and n.fecha_hora >= v_ini and n.fecha_hora < v_fin
   group by c.id, c.apellido, c.nombre
   order by coalesce(sum(n.monto), 0) desc, c.apellido;
end $$;

-- Las funciones SECURITY INVOKER llaman a hoy_ar() con los privilegios del usuario: solo devuelve la fecha de hoy (inofensiva).
grant execute on function public.hoy_ar() to authenticated;

revoke all on function public.km_recorridos(uuid, timestamptz, timestamptz), public.informe_flota(date, date),
  public.resumen_operativo(), public.cumplimiento_preventivo(date, date), public.novedades_por_chofer(date, date)
  from public, anon;
grant execute on function public.km_recorridos(uuid, timestamptz, timestamptz), public.informe_flota(date, date),
  public.resumen_operativo(), public.cumplimiento_preventivo(date, date), public.novedades_por_chofer(date, date)
  to authenticated, service_role;
