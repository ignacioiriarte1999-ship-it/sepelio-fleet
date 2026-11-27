-- =============================================================================
-- SEPELIO FLEET V1.0 · 0008 · Reglas de integridad (km, asignaciones, costos…)
-- =============================================================================
-- Las reglas críticas viven en la base de datos: la UI no es la única barrera.

-- ============================ ODÓMETRO ======================================

-- Valida una lectura nueva contra sus vecinas en el tiempo y la marca si es sospechosa.
create or replace function public.trg_lectura_validar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_estado estado_vehiculo;
  v_prev_km integer; v_prev_ts timestamptz; v_next_km integer;
  v_dias numeric; v_max numeric;
begin
  -- Bloquea la fila del vehículo: serializa lecturas concurrentes del mismo vehículo.
  select estado into v_estado from public.vehiculos
   where id = new.vehiculo_id and anulado_at is null for update;
  if not found then
    raise exception 'Vehículo inexistente o anulado' using errcode = 'foreign_key_violation';
  end if;
  if v_estado = 'baja' then
    raise exception 'El vehículo está dado de baja' using errcode = 'check_violation';
  end if;
  if new.fecha_hora > now() + interval '5 minutes' then
    raise exception 'La fecha de la lectura no puede ser futura' using errcode = 'check_violation';
  end if;

  select km, fecha_hora into v_prev_km, v_prev_ts from public.lecturas_odometro
   where vehiculo_id = new.vehiculo_id and anulado_at is null and fecha_hora <= new.fecha_hora
   order by fecha_hora desc, km desc limit 1;
  select km into v_next_km from public.lecturas_odometro
   where vehiculo_id = new.vehiculo_id and anulado_at is null and fecha_hora > new.fecha_hora
   order by fecha_hora asc, km asc limit 1;

  if v_prev_km is not null and new.km < v_prev_km then
    raise exception 'Kilometraje inconsistente: % km es menor a la lectura anterior (% km)', new.km, v_prev_km
      using errcode = 'check_violation';
  end if;
  if v_next_km is not null and new.km > v_next_km then
    raise exception 'Kilometraje inconsistente: % km supera una lectura posterior ya registrada (% km)', new.km, v_next_km
      using errcode = 'check_violation';
  end if;

  -- Plausibilidad: demasiados km por día ⇒ se acepta pero queda para revisión.
  if v_prev_km is not null then
    v_dias := greatest(extract(epoch from (new.fecha_hora - v_prev_ts)) / 86400.0, 1);
    select coalesce((valor #>> '{}')::numeric, 1500) into v_max from public.configuracion
     where clave = 'max_km_por_dia' and anulado_at is null;
    v_max := coalesce(v_max, 1500);
    if (new.km - v_prev_km) / v_dias > v_max then
      new.requiere_revision := true;
      new.motivo_revision := format('Salto de %s km en %s día(s) supera el máximo de %s km/día',
                                    new.km - v_prev_km, round(v_dias, 1), v_max);
    end if;
  end if;
  return new;
end $$;

-- Mantiene vehiculos.km_actual = máximo km de las lecturas no anuladas.
create or replace function public.trg_lectura_sync() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform set_config('app.km_sync', '1', true);
  update public.vehiculos v
     set km_actual = coalesce((select max(l.km) from public.lecturas_odometro l
                               where l.vehiculo_id = new.vehiculo_id and l.anulado_at is null), 0)
   where v.id = new.vehiculo_id
     and v.km_actual is distinct from coalesce((select max(l.km) from public.lecturas_odometro l
                               where l.vehiculo_id = new.vehiculo_id and l.anulado_at is null), 0);
  perform set_config('app.km_sync', '', true);
  return null;
end $$;

-- km_actual no se edita a mano; las bajas son irreversibles.
create or replace function public.trg_vehiculo_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.km_actual := 0;
    return new;
  end if;
  if new.km_actual is distinct from old.km_actual
     and coalesce(current_setting('app.km_sync', true), '') <> '1' then
    raise exception 'km_actual solo se modifica registrando lecturas de odómetro' using errcode = 'restrict_violation';
  end if;
  if old.estado = 'baja' and new.estado <> 'baja' then
    raise exception 'Un vehículo dado de baja no puede reactivarse' using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- Registro de una lectura desde los módulos (combustible, asignación, etc.).
create or replace function public.registrar_lectura(
  p_vehiculo uuid, p_km integer, p_fecha timestamptz, p_origen origen_lectura, p_origen_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  insert into public.lecturas_odometro (vehiculo_id, km, fecha_hora, origen, origen_id)
  values (p_vehiculo, p_km, p_fecha, p_origen, p_origen_id) returning id into v_id;
  return v_id;
end $$;

-- Si se anula un evento con km (carga, orden, novedad, asignación), se anulan sus lecturas.
create or replace function public.trg_anular_lecturas_origen() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.anulado_at is not null and old.anulado_at is null then
    update public.lecturas_odometro
       set motivo_anulacion = format('Anulación de %s %s: %s', tg_table_name, new.id, new.motivo_anulacion)
     where origen_id = new.id and anulado_at is null;
  end if;
  return null;
end $$;

-- ============================ COMBUSTIBLE ===================================

create or replace function public.trg_carga_antes_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_cap numeric; v_rev boolean; v_mot text;
begin
  select capacidad_tanque_l into v_cap from public.vehiculos where id = new.vehiculo_id and anulado_at is null;
  if not found then
    raise exception 'Vehículo inexistente o anulado' using errcode = 'foreign_key_violation';
  end if;
  if new.litros > v_cap then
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

-- ============================ ASIGNACIONES ==================================

create or replace function public.trg_asignacion_validar() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_veh estado_vehiculo; v_ch estado_chofer; v_lic date;
begin
  if new.estado in ('programada','en_curso') and (
       tg_op = 'INSERT'
       or new.estado is distinct from old.estado
       or new.vehiculo_id <> old.vehiculo_id or new.chofer_id <> old.chofer_id
       or new.inicio <> old.inicio) then
    select estado into v_veh from public.vehiculos where id = new.vehiculo_id and anulado_at is null;
    if v_veh is distinct from 'activo' then
      raise exception 'El vehículo no está disponible (estado: %)', coalesce(v_veh::text, 'inexistente')
        using errcode = 'check_violation';
    end if;
    select estado, licencia_vencimiento into v_ch, v_lic from public.choferes
     where id = new.chofer_id and anulado_at is null;
    if v_ch is distinct from 'activo' then
      raise exception 'El chofer no está activo (estado: %)', coalesce(v_ch::text, 'inexistente')
        using errcode = 'check_violation';
    end if;
    if v_lic is null or v_lic < (coalesce(new.fin, new.inicio) at time zone 'America/Argentina/Buenos_Aires')::date then
      raise exception 'El chofer no tiene licencia vigente para el período de la asignación'
        using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;

create or replace function public.trg_asignacion_lecturas() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.estado = 'en_curso' and new.km_inicio is not null
     and (tg_op = 'INSERT' or old.estado is distinct from 'en_curso') then
    perform public.registrar_lectura(new.vehiculo_id, new.km_inicio, new.inicio, 'asignacion', new.id);
  end if;
  if new.estado = 'cerrada' and new.km_fin is not null
     and (tg_op = 'INSERT' or old.estado is distinct from 'cerrada') then
    perform public.registrar_lectura(new.vehiculo_id, new.km_fin, new.fin, 'asignacion', new.id);
  end if;
  return null;
end $$;

-- ============================ MANTENIMIENTO =================================

create or replace function public.trg_orden_lectura() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.km is not null then
    perform public.registrar_lectura(new.vehiculo_id, new.km, public.fin_de_dia(new.fecha_ingreso), 'mantenimiento', new.id);
  end if;
  return null;
end $$;

-- El vehículo pasa a "en_taller" mientras tenga una orden abierta.
create or replace function public.trg_orden_estado_vehiculo() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.anulado_at is null and new.estado in ('abierta','en_taller') then
    update public.vehiculos set estado = 'en_taller' where id = new.vehiculo_id and estado = 'activo';
  elsif not exists (select 1 from public.ordenes_mantenimiento o
                     where o.vehiculo_id = new.vehiculo_id and o.anulado_at is null
                       and o.estado in ('abierta','en_taller') and o.id <> new.id) then
    update public.vehiculos set estado = 'activo' where id = new.vehiculo_id and estado = 'en_taller';
  end if;
  return null;
end $$;

-- ============================ NOVEDADES =====================================

create or replace function public.trg_novedad_lectura() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.km is not null then
    perform public.registrar_lectura(new.vehiculo_id, new.km, new.fecha_hora, 'novedad', new.id);
  end if;
  return null;
end $$;

create or replace function public.trg_novedad_historial() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    insert into public.novedad_historial (novedad_id, estado_anterior, estado_nuevo)
    values (new.id, null, new.estado);
  elsif new.estado is distinct from old.estado then
    insert into public.novedad_historial (novedad_id, estado_anterior, estado_nuevo)
    values (new.id, old.estado, new.estado);
  end if;
  return null;
end $$;

-- ============================ DOCUMENTOS ====================================

create or replace function public.trg_documento_antes_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_old public.documentos%rowtype;
begin
  if new.chofer_id is not null then
    new.clasificacion := 'sensible';            -- documentos de personas = datos personales
  end if;
  if new.reemplaza_a is not null then
    select * into v_old from public.documentos where id = new.reemplaza_a and anulado_at is null;
    if not found
       or v_old.tipo <> new.tipo
       or v_old.vehiculo_id is distinct from new.vehiculo_id
       or v_old.chofer_id is distinct from new.chofer_id then
      raise exception 'reemplaza_a debe apuntar a un documento vigente del mismo titular y tipo'
        using errcode = 'check_violation';
    end if;
    -- El anterior deja de estar vigente (queda en el historial).
    update public.documentos set vigente = false where id = v_old.id;
  end if;
  return new;
end $$;

-- ============================ GASTOS Y COSTOS ===============================

-- Períodos cerrados: no se cargan ni modifican registros en ellos.
create or replace function public.trg_periodo_abierto() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_fecha date; v_raw text := to_jsonb(new) ->> tg_argv[0];
begin
  if tg_argv[0] = 'fecha_hora' then
    v_fecha := (v_raw::timestamptz at time zone 'America/Argentina/Buenos_Aires')::date;
  else
    v_fecha := v_raw::date;
  end if;
  if exists (select 1 from public.periodos_contables
              where periodo = date_trunc('month', v_fecha)::date and estado = 'cerrado') then
    raise exception 'El período % está cerrado', to_char(v_fecha, 'YYYY-MM') using errcode = 'restrict_violation';
  end if;
  return new;
end $$;

create or replace function public.trg_periodo_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op = 'UPDATE' then
    if new.estado = 'cerrado' and old.estado = 'abierto' then
      new.cerrado_at := now(); new.cerrado_por := auth.uid();
    elsif new.estado = 'abierto' and old.estado = 'cerrado' then
      if length(btrim(coalesce(new.motivo, ''))) < 5 then
        raise exception 'Reabrir un período requiere motivo' using errcode = 'check_violation';
      end if;
      new.cerrado_at := null; new.cerrado_por := null;
    end if;
    new.actualizado_at := now();
  end if;
  return new;
end $$;

-- Aprobación de gastos: solo admin/gerente, con segregación de funciones.
create or replace function public.trg_gasto_aprobacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_uid uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.estado_aprobacion := 'pendiente'; new.aprobado_por := null; new.aprobado_at := null;
    return new;
  end if;
  if new.estado_aprobacion is distinct from old.estado_aprobacion then
    if v_uid is null or not public.es_rol('admin', 'gerente') then
      raise exception 'Solo admin o gerente pueden aprobar o rechazar gastos' using errcode = 'insufficient_privilege';
    end if;
    if new.estado_aprobacion = 'aprobado' then
      if old.creado_por = v_uid and not public.es_rol('admin') then
        raise exception 'No puede aprobar un gasto cargado por usted' using errcode = 'insufficient_privilege';
      end if;
      new.aprobado_por := v_uid; new.aprobado_at := now();
    else
      new.aprobado_por := null; new.aprobado_at := null;
    end if;
  elsif new.aprobado_por is distinct from old.aprobado_por or new.aprobado_at is distinct from old.aprobado_at then
    raise exception 'La aprobación solo cambia mediante estado_aprobacion' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;

create or replace function public.trg_distribucion_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_gasto public.gastos%rowtype; v_suma_imp numeric; v_suma_pct numeric;
begin
  if tg_op = 'INSERT' then
    select * into v_gasto from public.gastos where id = new.gasto_id and anulado_at is null;
    if not found or v_gasto.tipo_gasto <> 'general' then
      raise exception 'Solo se distribuyen gastos generales vigentes' using errcode = 'check_violation';
    end if;
    new.confirmada_at := null; new.confirmada_por := null;
    return new;
  end if;
  if old.confirmada_at is not null and new.confirmada_at is distinct from old.confirmada_at then
    raise exception 'Una distribución confirmada no puede modificarse' using errcode = 'restrict_violation';
  end if;
  if old.confirmada_at is null and new.confirmada_at is not null then
    select * into v_gasto from public.gastos where id = new.gasto_id;
    if v_gasto.estado_aprobacion <> 'aprobado' or v_gasto.anulado_at is not null then
      raise exception 'Solo se confirma la distribución de un gasto aprobado y vigente' using errcode = 'check_violation';
    end if;
    select coalesce(sum(importe), 0), coalesce(sum(porcentaje), 0) into v_suma_imp, v_suma_pct
      from public.distribucion_costo_items where distribucion_id = new.id and anulado_at is null;
    if v_suma_imp <> v_gasto.importe then
      raise exception 'La distribución suma $% y el gasto es de $%', v_suma_imp, v_gasto.importe
        using errcode = 'check_violation';
    end if;
    if abs(v_suma_pct - 100) > 0.01 then
      raise exception 'Los porcentajes suman % y deben sumar 100', v_suma_pct using errcode = 'check_violation';
    end if;
    new.confirmada_at := now(); new.confirmada_por := auth.uid();
  end if;
  return new;
end $$;

create or replace function public.trg_dist_item_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_conf timestamptz; v_anulada timestamptz;
begin
  select confirmada_at, anulado_at into v_conf, v_anulada
    from public.distribuciones_costo where id = new.distribucion_id;
  if v_conf is not null or v_anulada is not null then
    raise exception 'La distribución está confirmada o anulada: sus ítems no se modifican' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;

-- Un gasto con distribución confirmada no puede anularse sin anular antes la distribución.
create or replace function public.trg_gasto_anulacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.anulado_at is not null and old.anulado_at is null and exists (
      select 1 from public.distribuciones_costo d
       where d.gasto_id = new.id and d.anulado_at is null and d.confirmada_at is not null) then
    raise exception 'Anule primero la distribución confirmada de este gasto' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;

-- ============================ PERFILES ======================================

create or replace function public.trg_perfil_guard() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.rol := 'consulta'; new.activo := false;   -- alta siempre sin privilegios
    return new;
  end if;
  -- Con sesión de usuario, solo un admin puede tocar rol/activo. (Sin sesión = SQL Editor/servicio.)
  if auth.uid() is not null and not public.es_rol('admin')
     and (new.rol is distinct from old.rol or new.activo is distinct from old.activo
          or new.mfa_habilitado is distinct from old.mfa_habilitado) then
    raise exception 'Solo un admin puede cambiar rol o estado de un usuario' using errcode = 'insufficient_privilege';
  end if;
  -- Siempre debe quedar al menos un admin activo.
  if old.rol = 'admin' and old.activo and old.anulado_at is null
     and (new.rol <> 'admin' or not new.activo or new.motivo_anulacion is not null)
     and not exists (select 1 from public.perfiles p
                      where p.id <> old.id and p.rol = 'admin' and p.activo and p.anulado_at is null) then
    raise exception 'Debe existir al menos un administrador activo' using errcode = 'check_violation';
  end if;
  return new;
end $$;

-- Las notificaciones solo permiten marcar "leída".
create or replace function public.trg_notificacion_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if auth.uid() is not null and (
       new.usuario_id <> old.usuario_id or new.titulo is distinct from old.titulo
       or new.cuerpo is distinct from old.cuerpo or new.link is distinct from old.link
       or new.tipo is distinct from old.tipo or new.dedupe_key is distinct from old.dedupe_key
       or new.recordatorio_id is distinct from old.recordatorio_id) then
    raise exception 'Solo se puede marcar la notificación como leída' using errcode = 'restrict_violation';
  end if;
  return new;
end $$;

-- =========================== ENGANCHES (TRIGGERS) ===========================
do $$
declare
  t text;
  comunes text[] := array[
    'perfiles','configuracion','proveedores','categorias_gasto','archivos',
    'vehiculos','lecturas_odometro','choferes','choferes_datos_personales','asignaciones',
    'cargas_combustible','planes_mantenimiento','ordenes_mantenimiento','orden_items',
    'gastos','distribuciones_costo','distribucion_costo_items',
    'documentos','novedades','novedad_historial','novedad_archivos',
    'recordatorio_reglas','recordatorios','notificaciones','notificacion_envios',
    'preferencias_notificacion'];
  sin_auditoria text[] := array['notificaciones','notificacion_envios'];
begin
  foreach t in array comunes loop
    execute format('create trigger t10_sello before insert or update on public.%I
                    for each row execute function public.trg_sello()', t);
    execute format('create trigger t20_no_delete before delete on public.%I
                    for each row execute function public.trg_bloquear_delete()', t);
    execute format('create trigger t21_no_truncate before truncate on public.%I
                    for each statement execute function public.trg_bloquear_truncate()', t);
    if not (t = any (sin_auditoria)) then
      execute format('create trigger t90_auditoria after insert or update on public.%I
                      for each row execute function public.trg_auditoria()', t);
    end if;
  end loop;
end $$;

-- periodos_contables y auditoria: sin sello, pero sin borrado.
create trigger t20_no_delete before delete on public.periodos_contables
  for each row execute function public.trg_bloquear_delete();
create trigger t21_no_truncate before truncate on public.periodos_contables
  for each statement execute function public.trg_bloquear_truncate();
create trigger t30_guard before insert or update on public.periodos_contables
  for each row execute function public.trg_periodo_guard();
create trigger t90_auditoria after insert or update on public.periodos_contables
  for each row execute function public.trg_auditoria();
create trigger t20_no_delete before delete on public.auditoria
  for each row execute function public.trg_bloquear_delete();

-- perfiles
create trigger t30_guard before insert or update on public.perfiles
  for each row execute function public.trg_perfil_guard();

-- vehículos / odómetro
create trigger t30_guard before insert or update on public.vehiculos
  for each row execute function public.trg_vehiculo_guard();
create trigger t30_validar before insert on public.lecturas_odometro
  for each row execute function public.trg_lectura_validar();
create trigger t31_inmutable before update on public.lecturas_odometro
  for each row execute function public.trg_inmutable('vehiculo_id','km','fecha_hora','origen','origen_id');
create trigger t40_sync after insert or update on public.lecturas_odometro
  for each row execute function public.trg_lectura_sync();

-- combustible
create trigger t30_antes_insert before insert on public.cargas_combustible
  for each row execute function public.trg_carga_antes_insert();
create trigger t31_inmutable before update on public.cargas_combustible
  for each row execute function public.trg_inmutable('vehiculo_id','chofer_id','fecha_hora','litros','precio_litro','importe_total','km','lectura_odometro_id');
create trigger t32_periodo before insert or update on public.cargas_combustible
  for each row execute function public.trg_periodo_abierto('fecha_hora');
create trigger t40_anular_lecturas after update on public.cargas_combustible
  for each row execute function public.trg_anular_lecturas_origen();

-- asignaciones
create trigger t30_validar before insert or update on public.asignaciones
  for each row execute function public.trg_asignacion_validar();
create trigger t40_lecturas after insert or update on public.asignaciones
  for each row execute function public.trg_asignacion_lecturas();
create trigger t41_anular_lecturas after update on public.asignaciones
  for each row execute function public.trg_anular_lecturas_origen();

-- mantenimiento
create trigger t30_periodo before insert on public.ordenes_mantenimiento
  for each row execute function public.trg_periodo_abierto('fecha_ingreso');
create trigger t31_inmutable before update on public.ordenes_mantenimiento
  for each row execute function public.trg_inmutable('vehiculo_id','km','fecha_ingreso');
create trigger t40_lectura after insert on public.ordenes_mantenimiento
  for each row execute function public.trg_orden_lectura();
create trigger t41_estado_vehiculo after insert or update on public.ordenes_mantenimiento
  for each row execute function public.trg_orden_estado_vehiculo();
create trigger t42_anular_lecturas after update on public.ordenes_mantenimiento
  for each row execute function public.trg_anular_lecturas_origen();

-- novedades
create trigger t31_inmutable before update on public.novedades
  for each row execute function public.trg_inmutable('vehiculo_id','km','fecha_hora');
create trigger t40_lectura after insert on public.novedades
  for each row execute function public.trg_novedad_lectura();
create trigger t41_historial after insert or update on public.novedades
  for each row execute function public.trg_novedad_historial();
create trigger t42_anular_lecturas after update on public.novedades
  for each row execute function public.trg_anular_lecturas_origen();

-- documentos
create trigger t30_antes_insert before insert on public.documentos
  for each row execute function public.trg_documento_antes_insert();
create trigger t31_inmutable before update on public.documentos
  for each row execute function public.trg_inmutable('vehiculo_id','chofer_id','tipo','reemplaza_a');

-- gastos y distribución
create trigger t30_aprobacion before insert or update on public.gastos
  for each row execute function public.trg_gasto_aprobacion();
create trigger t31_inmutable before update on public.gastos
  for each row execute function public.trg_inmutable('tipo_gasto','categoria_id','fecha','importe','vehiculo_id','servicio_id');
create trigger t32_periodo before insert or update on public.gastos
  for each row execute function public.trg_periodo_abierto('fecha');
create trigger t33_anulacion before update on public.gastos
  for each row execute function public.trg_gasto_anulacion();
create trigger t30_guard before insert or update on public.distribuciones_costo
  for each row execute function public.trg_distribucion_guard();
create trigger t31_inmutable before update on public.distribuciones_costo
  for each row execute function public.trg_inmutable('gasto_id','criterio','periodo_desde','periodo_hasta');
create trigger t30_guard before insert or update on public.distribucion_costo_items
  for each row execute function public.trg_dist_item_guard();

-- notificaciones
create trigger t30_guard before update on public.notificaciones
  for each row execute function public.trg_notificacion_guard();
