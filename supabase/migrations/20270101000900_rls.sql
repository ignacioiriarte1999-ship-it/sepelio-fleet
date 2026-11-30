-- =============================================================================
-- SEPELIO FLEET V1.0 · 0009 · Privilegios y políticas RLS (mínimo privilegio)
-- =============================================================================
-- Reglas:
--   * anon: sin acceso a nada.
--   * authenticated: solo lo que una política permita; NUNCA DELETE ni TRUNCATE.
--   * service_role (solo servidor): SELECT/INSERT/UPDATE, tampoco DELETE.
--   * RLS habilitada y FORZADA en todas las tablas. Sin política = sin acceso.
--   * Un usuario inactivo (perfiles.activo = false) no tiene rol → no accede a nada.

-- ---- Privilegios sobre tablas ----------------------------------------------
revoke all on all tables    in schema public from anon, authenticated, service_role;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables    from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

grant select, insert, update on all tables in schema public to service_role;

-- Lectura/escritura que el rol "authenticated" puede intentar (las políticas filtran).
grant select, insert, update on
  public.configuracion, public.proveedores, public.categorias_gasto, public.periodos_contables,
  public.archivos, public.vehiculos, public.lecturas_odometro, public.choferes,
  public.choferes_datos_personales, public.asignaciones, public.cargas_combustible,
  public.planes_mantenimiento, public.ordenes_mantenimiento, public.orden_items,
  public.gastos, public.distribuciones_costo, public.distribucion_costo_items,
  public.documentos, public.novedades, public.novedad_archivos,
  public.recordatorio_reglas, public.preferencias_notificacion
  to authenticated;
grant select, update on public.perfiles, public.notificaciones to authenticated;
grant select on public.novedad_historial, public.recordatorios, public.notificacion_envios,
                public.auditoria to authenticated;

-- Funciones que las políticas necesitan evaluar con los privilegios del usuario.
grant execute on function public.mi_rol(), public.es_rol(text[]), public.mi_chofer_id(),
                          public.chofer_ve_vehiculo(uuid), public.chofer_opera_vehiculo(uuid)
  to authenticated;
-- Verificación de la cadena de auditoría: la política de auditoria ya limita a admin;
-- la función se expone solo a authenticated y valida el rol adentro.
grant execute on function public.verificar_cadena_auditoria() to authenticated;
grant execute on function public.registrar_lectura(uuid, integer, timestamptz, origen_lectura, uuid) to service_role;

-- Verificación restringida a admin (defensa en profundidad).
create or replace function public.verificar_cadena_auditoria_admin()
returns table (integra boolean, primera_inconsistencia bigint)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.es_rol('admin') then
    raise exception 'Solo admin' using errcode = 'insufficient_privilege';
  end if;
  return query select * from public.verificar_cadena_auditoria();
end $$;
revoke all on function public.verificar_cadena_auditoria() from public, anon, authenticated;
-- Postgres concede EXECUTE a PUBLIC por defecto a las funciones nuevas: se quita explícitamente (sin sesión no se ejecuta nada).
revoke all on function public.verificar_cadena_auditoria_admin() from public, anon;
grant execute on function public.verificar_cadena_auditoria_admin() to authenticated;

-- ---- Habilitar y forzar RLS en TODAS las tablas -----------------------------
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('alter table public.%I force row level security',  t.tablename);
  end loop;
end $$;

-- ---- Políticas -------------------------------------------------------------
-- Abreviatura: (select public.es_rol(...)) se evalúa una vez por consulta.

-- perfiles: cada uno ve el suyo; admin/gerente ven todos; solo admin modifica (alta: trigger de Auth).
create policy perfiles_select on public.perfiles for select to authenticated
  using (id = (select auth.uid()) or (select public.es_rol('admin','gerente')));
create policy perfiles_update on public.perfiles for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- configuración
create policy configuracion_select on public.configuracion for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));
create policy configuracion_insert on public.configuracion for insert to authenticated
  with check ((select public.es_rol('admin')));
create policy configuracion_update on public.configuracion for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- proveedores
create policy proveedores_select on public.proveedores for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta')));
create policy proveedores_insert on public.proveedores for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy proveedores_update on public.proveedores for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

-- categorías de gasto
create policy categorias_select on public.categorias_gasto for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));
create policy categorias_insert on public.categorias_gasto for insert to authenticated
  with check ((select public.es_rol('admin')));
create policy categorias_update on public.categorias_gasto for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- períodos contables
create policy periodos_select on public.periodos_contables for select to authenticated
  using ((select public.es_rol('admin','gerente')));
create policy periodos_insert on public.periodos_contables for insert to authenticated
  with check ((select public.es_rol('admin')));
create policy periodos_update on public.periodos_contables for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- archivos (metadatos): staff ve todo; cada usuario ve lo que subió.
create policy archivos_select on public.archivos for select to authenticated
  using ((select public.es_rol('admin','gerente','operador'))
         or (creado_por = (select auth.uid()) and (select public.mi_rol()) is not null));
create policy archivos_insert on public.archivos for insert to authenticated
  with check ((select public.es_rol('admin','gerente','operador','chofer')));
create policy archivos_update on public.archivos for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- vehículos
create policy vehiculos_select on public.vehiculos for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta'))
         or ((select public.es_rol('chofer')) and public.chofer_ve_vehiculo(id)));
create policy vehiculos_insert on public.vehiculos for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy vehiculos_update on public.vehiculos for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

-- lecturas de odómetro: alta manual solo admin/operador; el resto nace de triggers.
create policy lecturas_select on public.lecturas_odometro for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta'))
         or ((select public.es_rol('chofer')) and public.chofer_ve_vehiculo(vehiculo_id)));
create policy lecturas_insert on public.lecturas_odometro for insert to authenticated
  with check ((select public.es_rol('admin','operador')) and origen = 'manual');
create policy lecturas_update on public.lecturas_odometro for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- choferes
create policy choferes_select on public.choferes for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta'))
         or (perfil_id = (select auth.uid()) and (select public.mi_rol()) is not null));
create policy choferes_insert on public.choferes for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy choferes_update on public.choferes for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

-- datos personales de choferes: solo admin/gerente y el propio chofer (lectura).
create policy choferes_dp_select on public.choferes_datos_personales for select to authenticated
  using ((select public.es_rol('admin','gerente')) or chofer_id = (select public.mi_chofer_id()));
create policy choferes_dp_insert on public.choferes_datos_personales for insert to authenticated
  with check ((select public.es_rol('admin')));
create policy choferes_dp_update on public.choferes_datos_personales for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- asignaciones
create policy asignaciones_select on public.asignaciones for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta'))
         or chofer_id = (select public.mi_chofer_id()));
create policy asignaciones_insert on public.asignaciones for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy asignaciones_update on public.asignaciones for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

-- cargas de combustible: el chofer solo carga en SU vehículo en curso y a su nombre.
create policy cargas_select on public.cargas_combustible for select to authenticated
  using ((select public.es_rol('admin','gerente','operador'))
         or chofer_id = (select public.mi_chofer_id()));
create policy cargas_insert on public.cargas_combustible for insert to authenticated
  with check ((select public.es_rol('admin','operador'))
              or ((select public.es_rol('chofer'))
                  and chofer_id = (select public.mi_chofer_id())
                  and public.chofer_opera_vehiculo(vehiculo_id)));
create policy cargas_update on public.cargas_combustible for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

-- mantenimiento
create policy planes_select on public.planes_mantenimiento for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta')));
create policy planes_insert on public.planes_mantenimiento for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy planes_update on public.planes_mantenimiento for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

create policy ordenes_select on public.ordenes_mantenimiento for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));
create policy ordenes_insert on public.ordenes_mantenimiento for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy ordenes_update on public.ordenes_mantenimiento for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

create policy orden_items_select on public.orden_items for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));
create policy orden_items_insert on public.orden_items for insert to authenticated
  with check ((select public.es_rol('admin','operador')));
create policy orden_items_update on public.orden_items for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

-- gastos: operador carga; aprobar/anular es de admin/gerente.
create policy gastos_select on public.gastos for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));
create policy gastos_insert on public.gastos for insert to authenticated
  with check ((select public.es_rol('admin','gerente','operador')));
create policy gastos_update on public.gastos for update to authenticated
  using ((select public.es_rol('admin','gerente'))) with check ((select public.es_rol('admin','gerente')));

create policy distribuciones_select on public.distribuciones_costo for select to authenticated
  using ((select public.es_rol('admin','gerente')));
create policy distribuciones_insert on public.distribuciones_costo for insert to authenticated
  with check ((select public.es_rol('admin','gerente')));
create policy distribuciones_update on public.distribuciones_costo for update to authenticated
  using ((select public.es_rol('admin','gerente'))) with check ((select public.es_rol('admin','gerente')));

create policy dist_items_select on public.distribucion_costo_items for select to authenticated
  using ((select public.es_rol('admin','gerente')));
create policy dist_items_insert on public.distribucion_costo_items for insert to authenticated
  with check ((select public.es_rol('admin','gerente')));
create policy dist_items_update on public.distribucion_costo_items for update to authenticated
  using ((select public.es_rol('admin','gerente'))) with check ((select public.es_rol('admin','gerente')));

-- documentos: de vehículos, staff y consulta; de personas, solo admin/gerente y el titular.
create policy documentos_select on public.documentos for select to authenticated
  using ((vehiculo_id is not null and (select public.es_rol('admin','gerente','operador','consulta')))
         or (chofer_id is not null and ((select public.es_rol('admin','gerente'))
                                         or chofer_id = (select public.mi_chofer_id()))));
create policy documentos_insert on public.documentos for insert to authenticated
  with check ((select public.es_rol('admin'))
              or ((select public.es_rol('operador')) and vehiculo_id is not null));
create policy documentos_update on public.documentos for update to authenticated
  using ((select public.es_rol('admin')) or ((select public.es_rol('operador')) and vehiculo_id is not null))
  with check ((select public.es_rol('admin')) or ((select public.es_rol('operador')) and vehiculo_id is not null));

-- novedades: el chofer reporta sobre su vehículo, siempre en estado "abierta".
create policy novedades_select on public.novedades for select to authenticated
  using ((select public.es_rol('admin','gerente','operador','consulta'))
         or chofer_id = (select public.mi_chofer_id()));
create policy novedades_insert on public.novedades for insert to authenticated
  with check ((select public.es_rol('admin','operador'))
              or ((select public.es_rol('chofer'))
                  and chofer_id = (select public.mi_chofer_id())
                  and estado = 'abierta'
                  and public.chofer_ve_vehiculo(vehiculo_id)));
create policy novedades_update on public.novedades for update to authenticated
  using ((select public.es_rol('admin','operador'))) with check ((select public.es_rol('admin','operador')));

create policy novedad_historial_select on public.novedad_historial for select to authenticated
  using (exists (select 1 from public.novedades n where n.id = novedad_id));

create policy novedad_archivos_select on public.novedad_archivos for select to authenticated
  using (exists (select 1 from public.novedades n where n.id = novedad_id));
create policy novedad_archivos_insert on public.novedad_archivos for insert to authenticated
  with check ((select public.es_rol('admin','operador'))
              or exists (select 1 from public.novedades n
                          where n.id = novedad_id and n.chofer_id = (select public.mi_chofer_id())));
create policy novedad_archivos_update on public.novedad_archivos for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

-- recordatorios y notificaciones (las altas las hace el servidor con service_role)
create policy reglas_select on public.recordatorio_reglas for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));
create policy reglas_insert on public.recordatorio_reglas for insert to authenticated
  with check ((select public.es_rol('admin')));
create policy reglas_update on public.recordatorio_reglas for update to authenticated
  using ((select public.es_rol('admin'))) with check ((select public.es_rol('admin')));

create policy recordatorios_select on public.recordatorios for select to authenticated
  using ((select public.es_rol('admin','gerente','operador')));

create policy notificaciones_select on public.notificaciones for select to authenticated
  using (usuario_id = (select auth.uid()) and (select public.mi_rol()) is not null);
create policy notificaciones_update on public.notificaciones for update to authenticated
  using (usuario_id = (select auth.uid()) and (select public.mi_rol()) is not null)
  with check (usuario_id = (select auth.uid()));

create policy envios_select on public.notificacion_envios for select to authenticated
  using ((select public.es_rol('admin')));

create policy preferencias_select on public.preferencias_notificacion for select to authenticated
  using (usuario_id = (select auth.uid()) and (select public.mi_rol()) is not null);
create policy preferencias_insert on public.preferencias_notificacion for insert to authenticated
  with check (usuario_id = (select auth.uid()) and (select public.mi_rol()) is not null);
create policy preferencias_update on public.preferencias_notificacion for update to authenticated
  using (usuario_id = (select auth.uid()) and (select public.mi_rol()) is not null)
  with check (usuario_id = (select auth.uid()));

-- auditoría: solo lectura para admin. Las altas las hace el trigger (security definer).
create policy auditoria_select on public.auditoria for select to authenticated
  using ((select public.es_rol('admin')));
