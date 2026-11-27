-- =============================================================================
-- SEPELIO FLEET V1.0 · 0020 · Servicios fúnebres (etapa de producto 2)
-- =============================================================================
-- Decisiones de diseño:
--   * SOLO DATOS OPERATIVOS: número, tipo, fechas, origen/destino, vehículos, choferes y costos.
--     Esta tabla NO tiene campos para fallecidos ni familiares (datos personales sensibles). El campo libre
--     «observaciones» lleva una advertencia en la interfaz: no escribir nombres.
--   * El número lo carga el usuario (ya existe en su planilla/sistema administrativo) y es único.
--   * Costos por servicio = gastos directos aprobados + combustible cargado durante la asignación del vehículo
--     a ese servicio + parte de gastos generales distribuidos a servicios.
--   * Un gasto general se distribuye a VEHÍCULOS o a SERVICIOS (uno u otro): así ningún importe se cuenta dos veces.

create type tipo_servicio   as enum ('inhumacion', 'cremacion', 'traslado', 'velatorio', 'otro');
create type estado_servicio as enum ('programado', 'en_curso', 'finalizado', 'cancelado');

create table public.servicios_funebres (
  id            uuid primary key default gen_random_uuid(),
  numero        text not null check (numero ~ '^[A-Z0-9][A-Z0-9._/-]{1,29}$'),     -- la app lo normaliza a mayúsculas
  tipo          tipo_servicio not null,
  estado        estado_servicio not null default 'programado',
  inicio        timestamptz not null,
  fin           timestamptz,
  origen        text check (char_length(origen) <= 200),
  destino       text check (char_length(destino) <= 200),
  observaciones text check (char_length(observaciones) <= 500),
  creado_at timestamptz not null default now(), creado_por uuid references public.perfiles(id),
  actualizado_at timestamptz not null default now(), actualizado_por uuid references public.perfiles(id),
  version integer not null default 1,
  anulado_at timestamptz, anulado_por uuid references public.perfiles(id), motivo_anulacion text,
  constraint servicios_anulacion_ck check ((anulado_at is null) = (motivo_anulacion is null)),
  constraint servicios_fechas_ck check (fin is null or fin > inicio),
  constraint servicios_finalizado_ck check (estado <> 'finalizado' or fin is not null)
);
create unique index servicios_numero_uq on public.servicios_funebres (numero) where anulado_at is null;
create index servicios_inicio_ix on public.servicios_funebres (inicio desc);
create index servicios_activos_ix on public.servicios_funebres (estado) where estado in ('programado', 'en_curso') and anulado_at is null;

-- ---- Vínculos: las columnas servicio_id reservadas en la etapa 1 pasan a tener FK ------------------------
alter table public.asignaciones add constraint asignaciones_servicio_fk foreign key (servicio_id) references public.servicios_funebres(id);
alter table public.gastos       add constraint gastos_servicio_fk       foreign key (servicio_id) references public.servicios_funebres(id);

-- ---- Distribución de gastos generales también hacia servicios ------------------------------------------
alter table public.distribuciones_costo add column destino text not null default 'vehiculos' check (destino in ('vehiculos', 'servicios'));
alter table public.distribucion_costo_items alter column vehiculo_id drop not null;
alter table public.distribucion_costo_items add column servicio_id uuid references public.servicios_funebres(id);
alter table public.distribucion_costo_items add constraint dist_items_destino_ck check ((vehiculo_id is null) <> (servicio_id is null));
create unique index dist_items_servicio_uq on public.distribucion_costo_items (distribucion_id, servicio_id) where anulado_at is null and servicio_id is not null;
create index dist_items_servicio_ix on public.distribucion_costo_items (servicio_id) where servicio_id is not null;

-- El ítem debe coincidir con el destino de su distribución, y sigue sin poder tocarse una vez confirmada.
create or replace function public.trg_dist_item_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_conf timestamptz; v_anulada timestamptz; v_destino text;
begin
  select confirmada_at, anulado_at, destino into v_conf, v_anulada, v_destino
    from public.distribuciones_costo where id = new.distribucion_id;
  if v_conf is not null or v_anulada is not null then
    raise exception 'La distribución está confirmada o anulada: sus ítems no se modifican' using errcode = 'restrict_violation';
  end if;
  if (v_destino = 'vehiculos' and new.vehiculo_id is null) or (v_destino = 'servicios' and new.servicio_id is null) then
    raise exception 'El ítem no corresponde al destino de la distribución (%)', v_destino using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- Los costos por vehículo NO incluyen lo distribuido a servicios (un gasto general va a uno u otro destino).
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
 where i.vehiculo_id is not null and i.anulado_at is null and d.anulado_at is null and d.confirmada_at is not null and g.anulado_at is null;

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
 where i.vehiculo_id is not null and i.anulado_at is null and d.anulado_at is null and d.confirmada_at is not null and g.anulado_at is null;

-- ---------------------------------------------------------------------------
-- Reglas del servicio
-- ---------------------------------------------------------------------------
-- Estados: programado → en_curso → finalizado ; programado/en_curso → cancelado. Finalizado y cancelado son terminales
-- (solo se pueden anular). No se finaliza ni cancela con una asignación en curso; cancelar cancela las programadas.
create or replace function public.trg_servicio_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.estado := 'programado';                                  -- siempre nace programado
    return new;
  end if;
  if old.estado in ('finalizado', 'cancelado') and new.motivo_anulacion is null then
    raise exception 'Un servicio % no se modifica: solo puede anularse con motivo', old.estado using errcode = 'restrict_violation';
  end if;
  if new.estado is distinct from old.estado then
    if not ((old.estado = 'programado' and new.estado in ('en_curso', 'cancelado'))
         or (old.estado = 'en_curso' and new.estado in ('finalizado', 'cancelado'))) then
      raise exception 'Transición de estado no permitida: % → %', old.estado, new.estado using errcode = 'check_violation';
    end if;
    if new.estado in ('finalizado', 'cancelado') and exists (
        select 1 from public.asignaciones a where a.servicio_id = new.id and a.estado = 'en_curso' and a.anulado_at is null) then
      raise exception 'El servicio tiene asignaciones en curso: cerralas antes' using errcode = 'check_violation';
    end if;
    if new.estado = 'cancelado' then                             -- lo programado deja de ocupar vehículos y choferes
      update public.asignaciones set estado = 'cancelada'
       where servicio_id = new.id and estado = 'programada' and anulado_at is null;
    end if;
  end if;
  return new;
end $$;

-- No se crean ni reactivan asignaciones para un servicio cerrado, cancelado o anulado.
create or replace function public.trg_asignacion_servicio() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_est estado_servicio; v_anul timestamptz;
begin
  if new.servicio_id is not null and new.estado in ('programada', 'en_curso')
     and (tg_op = 'INSERT' or new.servicio_id is distinct from old.servicio_id or new.estado is distinct from old.estado) then
    select estado, anulado_at into v_est, v_anul from public.servicios_funebres where id = new.servicio_id;
    if not found or v_anul is not null or v_est not in ('programado', 'en_curso') then
      raise exception 'El servicio no admite asignaciones (estado: %)', coalesce(v_est::text, 'inexistente') using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create trigger t10_sello before insert or update on public.servicios_funebres for each row execute function public.trg_sello();
create trigger t20_no_delete before delete on public.servicios_funebres for each row execute function public.trg_bloquear_delete();
create trigger t21_no_truncate before truncate on public.servicios_funebres for each statement execute function public.trg_bloquear_truncate();
create trigger t30_guard before insert or update on public.servicios_funebres for each row execute function public.trg_servicio_guard();
create trigger t31_inmutable before update on public.servicios_funebres for each row execute function public.trg_inmutable('numero');
create trigger t90_auditoria after insert or update on public.servicios_funebres for each row execute function public.trg_auditoria();
create trigger t31_servicio before insert or update on public.asignaciones for each row execute function public.trg_asignacion_servicio();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
create or replace function public.chofer_ve_servicio(p_servicio uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.asignaciones a
                  where a.servicio_id = p_servicio and a.chofer_id = public.mi_chofer_id()
                    and a.estado <> 'cancelada' and a.anulado_at is null)
$$;

alter table public.servicios_funebres enable row level security;
alter table public.servicios_funebres force row level security;
grant select, insert, update on public.servicios_funebres to authenticated;
grant select, insert, update on public.servicios_funebres to service_role;

create policy servicios_select on public.servicios_funebres for select to authenticated
  using ((select public.es_rol('admin', 'gerente', 'operador', 'consulta'))
         or ((select public.es_rol('chofer')) and public.chofer_ve_servicio(id)));
create policy servicios_insert on public.servicios_funebres for insert to authenticated
  with check ((select public.es_rol('admin', 'operador')));
create policy servicios_update on public.servicios_funebres for update to authenticated
  using ((select public.es_rol('admin', 'operador'))) with check ((select public.es_rol('admin', 'operador')));

revoke all on function public.chofer_ve_servicio(uuid), public.trg_servicio_guard(), public.trg_asignacion_servicio() from public, anon, authenticated;
grant execute on function public.chofer_ve_servicio(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Costos por servicio
-- ---------------------------------------------------------------------------
--   combustible    : cargas del vehículo realizadas DURANTE su asignación (en curso o cerrada) a ese servicio. Como un vehículo no
--                    puede tener asignaciones superpuestas (restricción de exclusión), cada carga se atribuye a un solo servicio.
--   gasto_directo  : gastos directos APROBADOS imputados al servicio.
--   gasto_general  : partes de gastos generales con distribución a SERVICIOS confirmada.
create or replace view public.v_costos_servicio_detalle with (security_invoker = true) as
select (c.fecha_hora at time zone 'America/Argentina/Buenos_Aires')::date as fecha, a.servicio_id, c.vehiculo_id,
       'combustible'::text as tipo, 'Combustible'::text as categoria,
       c.litros || ' L' || coalesce(' · comp. ' || c.nro_comprobante, '') as descripcion,
       c.importe_total as importe, c.id as origen_id, c.id as enlace_id
  from public.cargas_combustible c
  join public.asignaciones a on a.vehiculo_id = c.vehiculo_id and a.servicio_id is not null and a.anulado_at is null
                            and a.estado in ('en_curso', 'cerrada') and c.fecha_hora >= a.inicio and (a.fin is null or c.fecha_hora < a.fin)
 where c.anulado_at is null
union all
select g.fecha, g.servicio_id, g.vehiculo_id, 'gasto_directo', cg.nombre, g.descripcion, g.importe, g.id, g.id
  from public.gastos g join public.categorias_gasto cg on cg.id = g.categoria_id
 where g.anulado_at is null and g.tipo_gasto = 'directo' and g.servicio_id is not null and g.estado_aprobacion = 'aprobado'
union all
select g.fecha, i.servicio_id, null::uuid, 'gasto_general', cg.nombre, g.descripcion || ' (parte distribuida)', i.importe, i.id, g.id
  from public.distribucion_costo_items i
  join public.distribuciones_costo d on d.id = i.distribucion_id
  join public.gastos g on g.id = d.gasto_id
  join public.categorias_gasto cg on cg.id = g.categoria_id
 where i.servicio_id is not null and i.anulado_at is null and d.anulado_at is null and d.confirmada_at is not null and g.anulado_at is null;

revoke all on public.v_costos_servicio_detalle from anon, authenticated;
grant select on public.v_costos_servicio_detalle to authenticated, service_role;

-- Distribuye un gasto GENERAL entre servicios finalizados cuyo inicio cae en [p_desde, p_hasta] (fechas, hora argentina).
--   partes_iguales : todos por igual         por_km : proporcional a los km de sus asignaciones cerradas
-- Reparto al centavo por «mayor resto» (la suma es exactamente el gasto). SECURITY INVOKER: la RLS aplica (admin/gerente).
create or replace function public.distribuir_gasto_servicios(
  p_request_id text, p_gasto uuid, p_criterio criterio_distribucion, p_desde date, p_hasta date, p_confirmar boolean default true)
returns uuid language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  v_importe numeric; v_dist uuid; v_n integer;
  v_ini timestamptz := (p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires');
  v_fin timestamptz := ((p_hasta + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires');
begin
  perform set_config('app.request_id', coalesce(p_request_id, ''), true);
  if p_criterio not in ('partes_iguales', 'por_km') then
    raise exception 'Criterio no válido para servicios (use partes iguales o por km)' using errcode = 'check_violation';
  end if;
  select importe into v_importe from public.gastos where id = p_gasto and anulado_at is null and tipo_gasto = 'general';
  if not found then
    raise exception 'Gasto general inexistente, anulado o sin permiso' using errcode = 'P0001';
  end if;

  insert into public.distribuciones_costo (gasto_id, criterio, periodo_desde, periodo_hasta, destino)
  values (p_gasto, p_criterio, p_desde, p_hasta, 'servicios') returning id into v_dist;

  with pesos as (
    select s.id as servicio_id,
           case p_criterio when 'partes_iguales' then 1::numeric
             else coalesce((select sum(a.km_fin - a.km_inicio) from public.asignaciones a
                             where a.servicio_id = s.id and a.estado = 'cerrada' and a.anulado_at is null), 0)::numeric end as w
      from public.servicios_funebres s
     where s.anulado_at is null and s.estado = 'finalizado' and s.inicio >= v_ini and s.inicio < v_fin
  ),
  pos as (select * from pesos where w > 0),
  tot as (select sum(w) as sw from pos),
  base as (
    select p.servicio_id, floor(v_importe * p.w / t.sw * 100) / 100 as b,
           (v_importe * p.w / t.sw * 100) - floor(v_importe * p.w / t.sw * 100) as frac
      from pos p cross join tot t
  ),
  falta as (select round((v_importe - sum(b)) * 100)::integer as c from base),
  orden as (select b.*, row_number() over (order by frac desc, servicio_id) as rn from base b)
  insert into public.distribucion_costo_items (distribucion_id, servicio_id, porcentaje, importe)
  select v_dist, o.servicio_id,
         round((o.b + case when o.rn <= f.c then 0.01 else 0 end) / v_importe * 100, 4),
         o.b + case when o.rn <= f.c then 0.01 else 0 end
    from orden o cross join falta f;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception 'No hay servicios finalizados con peso en ese período (criterio %)', p_criterio using errcode = 'check_violation';
  end if;

  if p_confirmar then
    update public.distribuciones_costo set confirmada_at = now() where id = v_dist;
  end if;
  return v_dist;
end $$;

-- ---------------------------------------------------------------------------
-- Informe de costo por servicio (solo admin/gerente)
-- ---------------------------------------------------------------------------
-- Período: servicios NO anulados cuyo inicio cae en los meses indicados (hora argentina, máx. 36). Los costos son TODOS
-- los del servicio (aunque se hayan cargado en otro mes). Costo por km = costo total ÷ km de sus asignaciones cerradas.
create or replace function public.informe_servicios(p_desde date, p_hasta date)
returns table (servicio_id uuid, numero text, tipo text, estado text, inicio timestamptz, fin timestamptz, horas numeric,
               vehiculos_usados integer, km_recorridos integer, costo_combustible numeric, costo_gasto_directo numeric,
               costo_gasto_general numeric, costo_total numeric, costo_por_km numeric)
language plpgsql stable security invoker set search_path = public, pg_temp as $$
#variable_conflict use_column
declare v_ini timestamptz; v_fin timestamptz;
begin
  if not public.es_rol('admin', 'gerente') then
    raise exception 'Solo admin o gerente pueden ver el informe de servicios' using errcode = 'insufficient_privilege';
  end if;
  if p_desde is null or p_hasta is null or p_desde <> date_trunc('month', p_desde)::date
     or p_hasta <> date_trunc('month', p_hasta)::date or p_desde > p_hasta
     or p_hasta >= (p_desde + interval '36 months')::date then
    raise exception 'Período inválido: usá meses completos, de desde a hasta, hasta 36 meses' using errcode = 'check_violation';
  end if;
  v_ini := p_desde::timestamp at time zone 'America/Argentina/Buenos_Aires';
  v_fin := (p_hasta + interval '1 month')::date::timestamp at time zone 'America/Argentina/Buenos_Aires';
  return query
  with sv as (
    select s.id, s.numero, s.tipo, s.estado, s.inicio, s.fin from public.servicios_funebres s
     where s.anulado_at is null and s.inicio >= v_ini and s.inicio < v_fin
  ), uso as (
    select a.servicio_id, count(distinct a.vehiculo_id)::integer as veh,
           coalesce(sum(a.km_fin - a.km_inicio) filter (where a.estado = 'cerrada'), 0)::integer as km
      from public.asignaciones a
     where a.servicio_id is not null and a.anulado_at is null and a.estado in ('en_curso', 'cerrada') group by a.servicio_id
  ), cost as (
    select d.servicio_id,
           coalesce(sum(d.importe) filter (where d.tipo = 'combustible'), 0) as comb,
           coalesce(sum(d.importe) filter (where d.tipo = 'gasto_directo'), 0) as dir,
           coalesce(sum(d.importe) filter (where d.tipo = 'gasto_general'), 0) as gen
      from public.v_costos_servicio_detalle d group by d.servicio_id
  )
  select s.id, s.numero, s.tipo::text, s.estado::text, s.inicio, s.fin,
         case when s.fin is not null then round(extract(epoch from (s.fin - s.inicio)) / 3600.0, 1) end,
         coalesce(u.veh, 0), coalesce(u.km, 0),
         coalesce(c.comb, 0), coalesce(c.dir, 0), coalesce(c.gen, 0),
         coalesce(c.comb, 0) + coalesce(c.dir, 0) + coalesce(c.gen, 0),
         case when coalesce(u.km, 0) > 0 then round((coalesce(c.comb, 0) + coalesce(c.dir, 0) + coalesce(c.gen, 0)) / u.km, 2) end
    from sv s left join uso u on u.servicio_id = s.id left join cost c on c.servicio_id = s.id
   order by s.inicio, s.numero;
end $$;

-- ---------------------------------------------------------------------------
-- Tablero: servicios de hoy y de los próximos 7 días
-- ---------------------------------------------------------------------------
drop function public.resumen_operativo();
create or replace function public.resumen_operativo()
returns table (vehiculos_activos integer, vehiculos_en_taller integer, vehiculos_fuera_servicio integer, ordenes_abiertas integer,
               docs_vencidos integer, docs_por_vencer integer, licencias_vencidas integer, licencias_por_vencer integer,
               novedades_abiertas integer, novedades_criticas integer, gastos_pendientes integer,
               lecturas_a_revisar integer, cargas_a_revisar integer, servicios_hoy integer, servicios_proximos integer)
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
  ), sv as (
    select (s.inicio at time zone 'America/Argentina/Buenos_Aires')::date as dia from public.servicios_funebres s
     where s.anulado_at is null and s.estado in ('programado', 'en_curso')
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
         (select count(*) from public.cargas_combustible where anulado_at is null and requiere_revision)::integer,
         (select count(*) from sv, h where dia = h.hoy)::integer,
         (select count(*) from sv, h where dia > h.hoy and dia <= h.hoy + 7)::integer
$$;

revoke all on function public.distribuir_gasto_servicios(text, uuid, criterio_distribucion, date, date, boolean),
  public.informe_servicios(date, date), public.resumen_operativo() from public, anon;
grant execute on function public.distribuir_gasto_servicios(text, uuid, criterio_distribucion, date, date, boolean),
  public.informe_servicios(date, date), public.resumen_operativo() to authenticated;
