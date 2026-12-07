-- =============================================================================
-- SEPELIO FLEET · Alertas operativas (además de los vencimientos que ya existían)
-- =============================================================================
-- Al instante (triggers):
--   · Novedad crítica o alta, o cualquier novedad que reporte un chofer → admin, gerente y operador.
--   · Gasto para aprobar → admin y gerente.  Gasto aprobado o rechazado → quien lo cargó.
--   · Carga de combustible o lectura de km que quedó para revisar → admin y operador.
--   · Asignación nueva o cancelada → el chofer asignado.
-- Una vez por día (cron, generar_alertas):
--   · Servicio de hoy o mañana sin vehículo asignado → admin y operador (urgente si es hoy).
--   · Asignación cuyo fin ya pasó y sigue abierta → admin y operador.
--   · Orden de taller abierta hace 7 o más días (y otra vez a los 30) → admin y gerente.
--   · Vehículo activo sin kilometraje cargado hace 15 días → admin y operador.
--   · Multa con pago por vencer (5 días antes, el mismo día y vencida) → admin y gerente.
-- Cuando el problema se resuelve, el aviso se marca como leído solo (no queda contando en la campana).
-- Nunca se avisa a quien hizo la acción. Cada aviso tiene una clave única: no se repite.

-- ---- Formatos -------------------------------------------------------------------------------
create or replace function public.fecha_hora_ar(p timestamptz) returns text
language sql stable set search_path = public, pg_temp as $$
  select to_char(p at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY "a las" HH24:MI')
$$;

create or replace function public.pesos(p numeric) returns text
language sql immutable set search_path = public, pg_temp as $$
  select '$ ' || translate(to_char(p, 'FM999,999,999,990.00'), ',.', '.,')
$$;

create or replace function public.miles(p integer) returns text
language sql immutable set search_path = public, pg_temp as $$
  select replace(to_char(p, 'FM999,999,999'), ',', '.')
$$;

-- ---- Destinatarios y envío ---------------------------------------------------------------------
-- Perfiles activos con alguno de esos roles, sin contar a quien hizo la acción.
create or replace function public.destinatarios(p_roles rol_usuario[], p_excepto uuid default null) returns uuid[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(p.id order by p.id), '{}') from public.perfiles p
   where p.activo and p.anulado_at is null and p.rol = any (p_roles) and p.id is distinct from p_excepto
$$;

-- Crea el aviso en la bandeja de cada destinatario (una sola vez por clave) y encola el correo,
-- salvo que la persona haya apagado el correo para todo ('*') o para ese tipo.
create or replace function public.avisar(p_destinos uuid[], p_tipo text, p_titulo text, p_cuerpo text,
                                         p_link text, p_clave text, p_urgente boolean default false) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v integer;
begin
  if p_destinos is null or cardinality(p_destinos) = 0 then return 0; end if;
  with nuevas as (
    insert into public.notificaciones (usuario_id, tipo, titulo, cuerpo, link, dedupe_key, urgente)
    select p.id, p_tipo, left(p_titulo, 300), p_cuerpo, p_link, p_clave, coalesce(p_urgente, false)
      from public.perfiles p
     where p.id = any (p_destinos) and p.activo and p.anulado_at is null
    on conflict (usuario_id, dedupe_key) do nothing
    returning id, usuario_id
  ), correo as (
    insert into public.notificacion_envios (notificacion_id, canal, destino)
    select n.id, 'email', p.email from nuevas n join public.perfiles p on p.id = n.usuario_id
     where p.email like '%_@_%'
       and not exists (select 1 from public.preferencias_notificacion pr
                        where pr.usuario_id = p.id and pr.canal = 'email' and not pr.habilitado
                          and pr.anulado_at is null and pr.tipo in ('*', p_tipo))
    on conflict do nothing
    returning 1
  )
  select count(*) into v from nuevas;
  return v;
end $$;

-- Marca como leídos los avisos cuyo motivo ya se resolvió (clave exacta o con ese prefijo).
create or replace function public.resolver_avisos(p_prefijo text) returns void
language sql security definer set search_path = public, pg_temp as $$
  update public.notificaciones set leida_at = now()
   where leida_at is null and anulado_at is null and starts_with(dedupe_key, p_prefijo)
$$;

-- ---- Novedades ---------------------------------------------------------------------------------
create or replace function public.trg_aviso_novedad() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pat text; v_tipo text; v_de_chofer boolean; v_titulo text;
begin
  if new.anulado_at is not null or new.estado in ('resuelta', 'cerrada') then
    if tg_op = 'UPDATE' then perform public.resolver_avisos('novedad:' || new.id || ':'); end if;
    return null;
  end if;
  select p.rol = 'chofer' into v_de_chofer from public.perfiles p where p.id = new.creado_por;
  -- Las de un chofer se avisan siempre al cargarse; el resto, solo si son graves.
  if not (new.severidad in ('alta', 'critica') or (tg_op = 'INSERT' and coalesce(v_de_chofer, false))) then return null; end if;
  if tg_op = 'UPDATE' and new.severidad = old.severidad then return null; end if;

  select patente into v_pat from public.vehiculos where id = new.vehiculo_id;
  v_tipo := replace(new.tipo::text, 'observacion', 'observación');
  v_titulo := case new.severidad when 'critica' then 'Novedad crítica en ' || v_pat || ': ' || v_tipo
                                 when 'alta' then 'Novedad de severidad alta en ' || v_pat || ': ' || v_tipo
                                 else 'Un chofer reportó una novedad en ' || v_pat || ': ' || v_tipo end;
  perform public.avisar(
    public.destinatarios(array['admin', 'gerente', 'operador']::rol_usuario[], auth.uid()), 'novedad', v_titulo,
    'Hola. Se registró una novedad (' || v_tipo || ', severidad ' || replace(new.severidad::text, 'critica', 'crítica')
      || ') en ' || v_pat || ' el ' || public.fecha_hora_ar(new.fecha_hora) || '. Detalle: ' || left(new.descripcion, 300)
      || '. Entrá a la app para seguirla.',
    '/novedades/' || new.id, 'novedad:' || new.id || ':' || new.severidad, new.severidad = 'critica');
  return null;
end $$;

create trigger t60_aviso after insert or update on public.novedades
  for each row execute function public.trg_aviso_novedad();

-- ---- Gastos ------------------------------------------------------------------------------------
create or replace function public.trg_aviso_gasto() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_que text;
begin
  if tg_op = 'UPDATE' and (new.anulado_at is not null or new.estado_aprobacion <> 'pendiente') then
    perform public.resolver_avisos('gasto:' || new.id || ':pendiente');
  end if;
  if new.anulado_at is not null then return null; end if;
  select coalesce(c.nombre, 'gasto') into v_que from public.categorias_gasto c where c.id = new.categoria_id;
  v_que := coalesce(v_que, 'gasto') || ' por ' || public.pesos(new.importe)
           || coalesce(' (' || (select patente from public.vehiculos where id = new.vehiculo_id) || ')', '');

  if new.estado_aprobacion = 'pendiente' and (tg_op = 'INSERT' or old.estado_aprobacion <> 'pendiente') then
    perform public.avisar(
      public.destinatarios(array['admin', 'gerente']::rol_usuario[], coalesce(auth.uid(), new.creado_por)), 'gasto',
      'Hay un gasto para aprobar: ' || v_que,
      'Hola. Se cargó un gasto de ' || v_que || ' con fecha ' || to_char(new.fecha, 'DD/MM/YYYY')
        || '. Hasta que alguien lo apruebe no suma en los costos.',
      '/gastos/' || new.id, 'gasto:' || new.id || ':pendiente:' || new.version);
  elsif tg_op = 'UPDATE' and new.estado_aprobacion <> old.estado_aprobacion and new.creado_por is not null
        and new.creado_por is distinct from auth.uid() then
    perform public.avisar(
      array[new.creado_por], 'gasto',
      case new.estado_aprobacion when 'aprobado' then 'Aprobaron tu gasto de ' else 'Rechazaron tu gasto de ' end || v_que,
      'Hola. Tu gasto de ' || v_que || case new.estado_aprobacion when 'aprobado' then ' fue aprobado y ya suma en los costos.'
                                         else ' fue rechazado. Revisá el detalle y, si hace falta, cargalo de nuevo.' end,
      '/gastos/' || new.id, 'gasto:' || new.id || ':' || new.estado_aprobacion || ':' || new.version);
  end if;
  return null;
end $$;

create trigger t60_aviso after insert or update of estado_aprobacion, anulado_at on public.gastos
  for each row execute function public.trg_aviso_gasto();

-- ---- Combustible y kilometraje para revisar ---------------------------------------------------
create or replace function public.trg_aviso_carga() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pat text;
begin
  if tg_op = 'UPDATE' then
    if not new.requiere_revision or new.anulado_at is not null then perform public.resolver_avisos('carga:' || new.id || ':'); end if;
    return null;
  end if;
  if not new.requiere_revision or new.anulado_at is not null then return null; end if;
  select patente into v_pat from public.vehiculos where id = new.vehiculo_id;
  perform public.avisar(
    public.destinatarios(array['admin', 'operador']::rol_usuario[], coalesce(auth.uid(), new.creado_por)), 'combustible',
    'Revisá la carga de combustible de ' || v_pat || ' del ' || to_char(new.fecha_hora at time zone 'America/Argentina/Buenos_Aires', 'DD/MM'),
    'Hola. La carga de ' || v_pat || ' del ' || public.fecha_hora_ar(new.fecha_hora) || ' quedó marcada para revisar'
      || coalesce(': ' || new.motivo_revision, '') || '. Si está bien, quitale la marca; si no, anulala y cargala de nuevo.',
    '/combustible?revision=1', 'carga:' || new.id || ':revision');
  return null;
end $$;

create trigger t60_aviso after insert or update of requiere_revision, anulado_at on public.cargas_combustible
  for each row execute function public.trg_aviso_carga();

-- Las lecturas que vienen de una carga ya se avisan con la carga.
create or replace function public.trg_aviso_lectura() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_pat text;
begin
  if tg_op = 'UPDATE' then
    if not new.requiere_revision or new.anulado_at is not null then perform public.resolver_avisos('lectura:' || new.id || ':'); end if;
    return null;
  end if;
  if new.anulado_at is null then perform public.resolver_avisos('vehiculo:' || new.vehiculo_id || ':sin-km:'); end if;
  if not new.requiere_revision or new.anulado_at is not null or new.origen = 'combustible' then return null; end if;
  select patente into v_pat from public.vehiculos where id = new.vehiculo_id;
  perform public.avisar(
    public.destinatarios(array['admin', 'operador']::rol_usuario[], coalesce(auth.uid(), new.creado_por)), 'kilometraje',
    'Revisá el kilometraje cargado en ' || v_pat || ' (' || public.miles(new.km) || ' km)',
    'Hola. La lectura de ' || public.miles(new.km) || ' km de ' || v_pat || ' del ' || public.fecha_hora_ar(new.fecha_hora)
      || ' quedó para revisar' || coalesce(': ' || new.motivo_revision, '') || '.',
    '/vehiculos/' || new.vehiculo_id, 'lectura:' || new.id || ':revision');
  return null;
end $$;

create trigger t60_aviso after insert or update of requiere_revision, anulado_at on public.lecturas_odometro
  for each row execute function public.trg_aviso_lectura();

-- ---- Asignaciones: aviso al chofer --------------------------------------------------------------
create or replace function public.trg_aviso_asignacion() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_perfil uuid; v_pat text; v_srv text; v_cuando text;
begin
  if tg_op = 'UPDATE' and (new.estado in ('cerrada', 'cancelada') or new.anulado_at is not null) then
    perform public.resolver_avisos('asignacion:' || new.id || ':sin-cerrar');
  end if;
  if tg_op = 'INSERT' and new.servicio_id is not null and new.anulado_at is null and new.estado <> 'cancelada' then
    perform public.resolver_avisos('servicio:' || new.servicio_id || ':sin-vehiculo:');
  end if;
  select perfil_id into v_perfil from public.choferes where id = new.chofer_id;
  if v_perfil is null or v_perfil is not distinct from auth.uid() then return null; end if;
  select patente into v_pat from public.vehiculos where id = new.vehiculo_id;
  select numero into v_srv from public.servicios_funebres where id = new.servicio_id;
  v_cuando := public.fecha_hora_ar(new.inicio);

  if tg_op = 'INSERT' and new.anulado_at is null and new.estado in ('programada', 'en_curso')
     and coalesce(new.fin, new.inicio) >= now() - interval '1 day' then          -- no avisar cargas de días viejos
    perform public.avisar(array[v_perfil], 'asignacion',
      'Te asignaron ' || v_pat || ' para el ' || v_cuando || coalesce(' (servicio ' || v_srv || ')', ''),
      'Hola. Tenés asignado el vehículo ' || v_pat || ' desde el ' || v_cuando
        || coalesce(' hasta el ' || public.fecha_hora_ar(new.fin), '') || coalesce(', para el servicio ' || v_srv, '')
        || '. Antes de salir revisá documentos y combustible.',
      '/asignaciones/' || new.id, 'asignacion:' || new.id || ':nueva');
  elsif tg_op = 'UPDATE' and old.estado <> 'cancelada' and new.estado = 'cancelada' then
    perform public.avisar(array[v_perfil], 'asignacion',
      'Se canceló tu asignación de ' || v_pat || ' del ' || v_cuando,
      'Hola. Se canceló la asignación del vehículo ' || v_pat || ' que tenías para el ' || v_cuando || '.',
      '/asignaciones/' || new.id, 'asignacion:' || new.id || ':cancelada', true);
  end if;
  return null;
end $$;

create trigger t60_aviso after insert or update of estado, anulado_at on public.asignaciones
  for each row execute function public.trg_aviso_asignacion();

-- ---- Comprobaciones diarias --------------------------------------------------------------------
create or replace function public.generar_alertas(p_ahora timestamptz default now()) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_hoy date := (p_ahora at time zone 'America/Argentina/Buenos_Aires')::date;
  v_ops uuid[] := public.destinatarios(array['admin', 'operador']::rol_usuario[]);
  v_jefes uuid[] := public.destinatarios(array['admin', 'gerente']::rol_usuario[]);
  v_activas text[] := '{}'; v_total integer := 0; v_clave text; v_etapa text; v_fecha text; r record;
begin
  -- 1. Servicios de hoy o mañana sin vehículo asignado.
  for r in
    select s.id, s.numero, s.inicio, (s.inicio at time zone 'America/Argentina/Buenos_Aires')::date as dia
      from public.servicios_funebres s
     where s.estado = 'programado' and s.anulado_at is null
       and (s.inicio at time zone 'America/Argentina/Buenos_Aires')::date between v_hoy and v_hoy + 1
       and not exists (select 1 from public.asignaciones a
                        where a.servicio_id = s.id and a.anulado_at is null and a.estado <> 'cancelada')
  loop
    v_clave := 'servicio:' || r.id || ':sin-vehiculo:' || r.dia;
    v_activas := v_activas || v_clave;
    v_total := v_total + public.avisar(v_ops, 'servicio',
      'El servicio ' || r.numero || ' de ' || case when r.dia = v_hoy then 'hoy' else 'mañana' end || ' a las '
        || to_char(r.inicio at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI') || ' no tiene vehículo asignado',
      'Hola. El servicio ' || r.numero || ' empieza el ' || public.fecha_hora_ar(r.inicio)
        || ' y todavía no tiene vehículo ni chofer asignados. Creá la asignación desde el servicio.',
      '/servicios/' || r.id, v_clave, r.dia = v_hoy);
  end loop;

  -- 2. Asignaciones cuyo fin ya pasó (hace más de 2 horas) y siguen abiertas.
  for r in
    select a.id, a.fin, v.patente from public.asignaciones a join public.vehiculos v on v.id = a.vehiculo_id
     where a.estado in ('programada', 'en_curso') and a.anulado_at is null and a.fin < p_ahora - interval '2 hours'
  loop
    v_clave := 'asignacion:' || r.id || ':sin-cerrar';
    v_activas := v_activas || v_clave;
    v_total := v_total + public.avisar(v_ops, 'asignacion',
      'La asignación de ' || r.patente || ' terminó el ' || to_char(r.fin at time zone 'America/Argentina/Buenos_Aires', 'DD/MM') || ' y sigue abierta',
      'Hola. La asignación de ' || r.patente || ' debía terminar el ' || public.fecha_hora_ar(r.fin)
        || ' y sigue abierta. Cerrala con los km finales para que el kilometraje y los costos queden al día.',
      '/asignaciones/' || r.id, v_clave);
  end loop;

  -- 3. Órdenes de taller abiertas hace 7 días o más (y un segundo aviso a los 30).
  for r in
    select o.id, o.fecha_ingreso, v.patente, v_hoy - o.fecha_ingreso as dias
      from public.ordenes_mantenimiento o join public.vehiculos v on v.id = o.vehiculo_id
     where o.estado in ('abierta', 'en_taller') and o.anulado_at is null and o.fecha_ingreso <= v_hoy - 7
  loop
    v_clave := 'orden:' || r.id || ':demorada-' || case when r.dias >= 30 then '30' else '7' end;
    v_activas := v_activas || v_clave;
    v_total := v_total + public.avisar(v_jefes, 'taller',
      r.patente || ' lleva ' || r.dias || ' días con una orden de taller abierta',
      'Hola. La orden de mantenimiento de ' || r.patente || ' está abierta desde el ' || to_char(r.fecha_ingreso, 'DD/MM/YYYY')
        || ' (' || r.dias || ' días). Consultá al taller cuándo sale o, si ya volvió, cerrá la orden.',
      '/mantenimiento/' || r.id, v_clave);
  end loop;

  -- 4. Vehículos activos sin kilometraje cargado hace 15 días.
  for r in
    select v.id, v.patente, l.ultima from public.vehiculos v
      left join lateral (select max(fecha_hora) as ultima from public.lecturas_odometro
                          where vehiculo_id = v.id and anulado_at is null) l on true
     where v.estado = 'activo' and v.anulado_at is null and coalesce(l.ultima, v.creado_at) < p_ahora - interval '15 days'
  loop
    v_clave := 'vehiculo:' || r.id || ':sin-km:'
               || coalesce(to_char(r.ultima at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD'), 'nunca');
    v_activas := v_activas || v_clave;
    v_total := v_total + public.avisar(v_ops, 'kilometraje',
      case when r.ultima is null then r.patente || ' todavía no tiene kilometraje cargado'
           else r.patente || ' no registra kilometraje desde el ' || to_char(r.ultima at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY') end,
      'Hola. Sin el kilometraje al día no se pueden calcular los mantenimientos por km de ' || r.patente
        || '. Cargalo con una carga de combustible, una asignación o una lectura manual.',
      '/vehiculos/' || r.id, v_clave);
  end loop;

  -- 5. Multas con pago por vencer (5 días antes), que vencen hoy o ya vencidas.
  for r in
    select n.id, n.vencimiento_pago, n.monto, v.patente, n.vencimiento_pago - v_hoy as dias
      from public.novedades n join public.vehiculos v on v.id = n.vehiculo_id
     where n.tipo = 'multa' and n.vencimiento_pago is not null and n.estado in ('abierta', 'en_proceso')
       and n.anulado_at is null and n.vencimiento_pago <= v_hoy + 5
  loop
    v_etapa := case when r.dias < 0 then 'vencida' when r.dias = 0 then 'hoy' else 'proxima' end;
    v_clave := 'multa:' || r.id || ':' || v_etapa || ':' || r.vencimiento_pago;
    v_activas := v_activas || v_clave;
    v_fecha := to_char(r.vencimiento_pago, 'DD/MM/YYYY');
    v_total := v_total + public.avisar(v_jefes, 'multa',
      case v_etapa when 'vencida' then 'Venció el pago de la multa de ' || r.patente || ' (' || v_fecha || ')'
                   when 'hoy' then 'El pago de la multa de ' || r.patente || ' vence hoy'
                   else 'El pago de la multa de ' || r.patente || ' vence '
                        || case when r.dias = 1 then 'mañana' else 'en ' || r.dias || ' días' end || ' (' || v_fecha || ')' end,
      'Hola. La multa de ' || r.patente || coalesce(' por ' || public.pesos(r.monto), '')
        || case v_etapa when 'vencida' then ' venció el ' || v_fecha || '. Pagala cuanto antes para evitar recargos'
                        when 'hoy' then ' vence hoy'
                        else ' vence el ' || v_fecha end
        || '. Cuando esté paga, marcá la novedad como resuelta.',
      '/novedades/' || r.id, v_clave, v_etapa <> 'proxima');
  end loop;

  -- Lo que ya se resolvió deja de contar como no leído.
  update public.notificaciones set leida_at = now()
   where leida_at is null and anulado_at is null and tipo in ('servicio', 'asignacion', 'taller', 'kilometraje', 'multa')
     and dedupe_key ~ '^(servicio:[^:]+:sin-vehiculo|asignacion:[^:]+:sin-cerrar|orden:[^:]+:demorada|vehiculo:[^:]+:sin-km|multa:)'
     and not (dedupe_key = any (v_activas));
  return v_total;
end $$;

-- Nada de esto se invoca desde el navegador: corre en triggers o en el cron (service_role).
revoke all on function public.fecha_hora_ar(timestamptz), public.pesos(numeric), public.miles(integer),
  public.destinatarios(rol_usuario[], uuid), public.avisar(uuid[], text, text, text, text, text, boolean),
  public.resolver_avisos(text), public.generar_alertas(timestamptz),
  public.trg_aviso_novedad(), public.trg_aviso_gasto(), public.trg_aviso_carga(), public.trg_aviso_lectura(),
  public.trg_aviso_asignacion() from public, anon, authenticated;
grant execute on function public.generar_alertas(timestamptz) to service_role;
