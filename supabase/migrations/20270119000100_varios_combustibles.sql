-- =============================================================================
-- SEPELIO FLEET · Vehículos con más de un combustible (p. ej. nafta + GNC)
-- =============================================================================
-- vehiculos.combustibles: uno o más combustibles. vehiculos.combustible queda como «principal» (el primero),
--   mantenido por trigger, para que lo que ya lo usa siga funcionando.
-- cargas_combustible.combustible: qué se cargó. Si el vehículo usa uno solo se completa solo; si usa varios,
--   es obligatorio y tiene que ser uno de los suyos. Con GNC la cantidad (columna litros) son m³ y no se
--   compara con la capacidad del tanque de líquido.
-- Rendimiento: los tramos de tanque lleno a tanque lleno se arman por combustible. El km/l del informe de flota
--   solo se calcula para vehículos de un único combustible líquido.

-- ---- Vehículos --------------------------------------------------------------------------------
alter table public.vehiculos add column combustibles tipo_combustible[];
update public.vehiculos set combustibles = array[combustible];
alter table public.vehiculos alter column combustibles set not null;
alter table public.vehiculos add constraint vehiculos_combustibles_ck check (cardinality(combustibles) between 1 and 3);

create or replace function public.trg_vehiculo_combustibles() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  -- Compatibilidad: quien cambia solo «combustible» (código viejo, importador) cambia la lista entera.
  if tg_op = 'UPDATE' and new.combustibles is not distinct from old.combustibles and new.combustible is distinct from old.combustible then
    new.combustibles := array[new.combustible];
  end if;
  if new.combustibles is null or cardinality(new.combustibles) = 0 then
    new.combustibles := array[new.combustible];
  end if;
  -- Sin repetidos y en orden fijo (nafta, gasoil, gnc); el principal es el primero.
  new.combustibles := array(select distinct x from unnest(new.combustibles) x where x is not null order by x);
  if cardinality(new.combustibles) = 0 then
    raise exception 'Indicá al menos un combustible' using errcode = 'check_violation';
  end if;
  new.combustible := new.combustibles[1];
  return new;
end $$;

create trigger t29_combustibles before insert or update on public.vehiculos
  for each row execute function public.trg_vehiculo_combustibles();

-- ---- Cargas -----------------------------------------------------------------------------------
alter table public.cargas_combustible add column combustible tipo_combustible;
alter table public.cargas_combustible disable trigger t32_periodo;      -- completar el dato no es una carga nueva
update public.cargas_combustible c set combustible = v.combustible from public.vehiculos v where v.id = c.vehiculo_id;
alter table public.cargas_combustible enable trigger t32_periodo;
alter table public.cargas_combustible alter column combustible set not null;

create or replace function public.trg_carga_combustible() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_lista tipo_combustible[]; v_txt text;
begin
  select combustibles into v_lista from public.vehiculos where id = new.vehiculo_id and anulado_at is null;
  if not found then return new; end if;                               -- el trigger siguiente informa el error
  v_txt := replace(array_to_string(v_lista, ' y '), 'gnc', 'GNC');
  if new.combustible is null then
    if cardinality(v_lista) = 1 then
      new.combustible := v_lista[1];
    else
      raise exception 'Indicá qué combustible se cargó: este vehículo usa %', v_txt using errcode = 'check_violation';
    end if;
  elsif not (new.combustible = any (v_lista)) then
    raise exception 'Este vehículo no usa %: usa %', replace(new.combustible::text, 'gnc', 'GNC'), v_txt using errcode = 'check_violation';
  end if;
  return new;
end $$;

create trigger t29_combustible before insert on public.cargas_combustible
  for each row execute function public.trg_carga_combustible();

-- La capacidad del tanque (litros) solo se compara con cargas de combustible líquido.
create or replace function public.trg_carga_antes_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cap numeric; v_rev boolean; v_mot text;
begin
  select capacidad_tanque_l into v_cap from public.vehiculos where id = new.vehiculo_id and anulado_at is null;
  if not found then
    raise exception 'Vehículo inexistente o anulado' using errcode = 'foreign_key_violation';
  end if;
  if new.combustible is distinct from 'gnc' and new.litros > v_cap then
    new.requiere_revision := true;
    new.motivo_revision := format('Litros (%s) superan la capacidad del tanque (%s)', new.litros, v_cap);
  end if;
  -- La lectura de odómetro valida la consistencia del km o aborta toda la operación.
  new.lectura_odometro_id := public.registrar_lectura(new.vehiculo_id, new.km, new.fecha_hora, 'combustible', new.id);
  select requiere_revision, motivo_revision into v_rev, v_mot
    from public.lecturas_odometro where id = new.lectura_odometro_id;
  if v_rev then
    new.requiere_revision := true;
    new.motivo_revision := concat_ws(' · ', new.motivo_revision, v_mot);
  end if;
  return new;
end $$;

drop trigger t31_inmutable on public.cargas_combustible;
create trigger t31_inmutable before update on public.cargas_combustible
  for each row execute function public.trg_inmutable('vehiculo_id','chofer_id','fecha_hora','litros','precio_litro','importe_total','km','lectura_odometro_id','combustible');

-- Registro de cargas (pantalla y cola sin conexión): nuevo parámetro opcional p_combustible.
drop function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text, uuid);
create or replace function public.registrar_carga(
  p_request_id text, p_vehiculo uuid, p_chofer uuid, p_fecha timestamptz,
  p_litros numeric, p_precio numeric, p_importe numeric, p_km integer,
  p_lleno boolean, p_proveedor uuid, p_medio text, p_comprobante text, p_id_cliente uuid default null,
  p_combustible text default null)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  -- Reintento de una carga ya registrada (p. ej. se cortó la señal tras enviarla): devuelve la misma, sin duplicar.
  if p_id_cliente is not null then
    select id into v_id from public.cargas_combustible where id_cliente = p_id_cliente;
    if found then return v_id; end if;
  end if;
  if p_combustible is not null and p_combustible not in ('nafta', 'gasoil', 'gnc') then
    raise exception 'Combustible inválido' using errcode = 'check_violation';
  end if;
  insert into public.cargas_combustible
    (vehiculo_id, chofer_id, fecha_hora, litros, precio_litro, importe_total, km,
     tanque_lleno, proveedor_id, medio_pago, nro_comprobante, id_cliente, combustible)
  values (p_vehiculo, p_chofer, p_fecha, p_litros, p_precio, p_importe, p_km,
          p_lleno, p_proveedor, p_medio, nullif(btrim(p_comprobante), ''), p_id_cliente, nullif(p_combustible, '')::tipo_combustible)
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text, uuid, text) from public, anon;
grant execute on function public.registrar_carga(text, uuid, uuid, timestamptz, numeric, numeric, numeric, integer, boolean, uuid, text, text, uuid, text) to authenticated;

-- ---- Rendimiento por combustible ---------------------------------------------------------------
create or replace view public.v_rendimiento_combustible with (security_invoker = true) as
with llenas as (
  select id, vehiculo_id, fecha_hora, km, combustible
    from public.cargas_combustible where tanque_lleno and anulado_at is null
)
select f.id as carga_id, f.vehiculo_id, f.fecha_hora,
       p.km as km_desde, f.km as km_hasta, (f.km - p.km) as km_recorridos,
       t.litros, t.importe,
       case when t.litros > 0 and f.km > p.km then round((f.km - p.km)::numeric / t.litros, 2) end as km_por_litro,
       case when f.km > p.km then round(t.importe / (f.km - p.km), 2) end as combustible_por_km,
       f.combustible
  from llenas f
  join lateral (select l.km, l.fecha_hora from llenas l
                 where l.vehiculo_id = f.vehiculo_id and l.combustible = f.combustible and (l.fecha_hora, l.km) < (f.fecha_hora, f.km)
                 order by l.fecha_hora desc, l.km desc limit 1) p on true
  join lateral (select sum(c.litros) as litros, sum(c.importe_total) as importe
                  from public.cargas_combustible c
                 where c.vehiculo_id = f.vehiculo_id and c.combustible = f.combustible and c.anulado_at is null
                   and (c.fecha_hora, c.km) > (p.fecha_hora, p.km) and (c.fecha_hora, c.km) <= (f.fecha_hora, f.km)) t on true;

revoke all on public.v_rendimiento_combustible from anon, authenticated;
grant select on public.v_rendimiento_combustible to authenticated, service_role;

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
    -- km/l solo para vehículos de un único combustible líquido: con GNC + nafta los km de un tramo no son de un solo combustible.
    select r.vehiculo_id, sum(r.km_recorridos)::numeric as km, sum(r.litros) as lit
      from public.v_rendimiento_combustible r join public.vehiculos vv on vv.id = r.vehiculo_id
     where r.fecha_hora >= v_ini and r.fecha_hora < v_fin and r.litros > 0 and r.km_recorridos > 0
       and r.combustible <> 'gnc' and cardinality(vv.combustibles) = 1 group by r.vehiculo_id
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

revoke all on function public.trg_vehiculo_combustibles(), public.trg_carga_combustible() from public, anon, authenticated;
