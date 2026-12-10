-- =============================================================================
-- SEPELIO FLEET · Verificación posterior a las migraciones
-- =============================================================================
-- Pegala en Supabase → SQL Editor y ejecutala DESPUÉS de aplicar las 20 migraciones (y otra vez antes de la salida).
-- Solo LEE: no modifica nada. Devuelve una fila por control. Debe cumplirse:  ok = true  en TODAS las filas.
--   categoria «seguridad»      → si falla alguna, NO sigas: avisá antes de cargar datos.
--   categoria «configuracion»  → ajustes que decidís vos (se explican en detalle).
--   categoria «arranque»       → pendientes normales hasta crear el primer administrador.
with
tablas as (
  select c.relname, c.relrowsecurity, c.relforcerowsecurity
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r'
),
permitidas_a_usuarios as (
  select unnest(array['mi_rol','es_rol','mi_chofer_id','chofer_ve_vehiculo','chofer_tuvo_vehiculo','chofer_opera_vehiculo','chofer_ve_servicio',
    'verificar_cadena_auditoria_admin','registrar_carga','guardar_whatsapp','whatsapp_habilitado','hoy_ar','mfa_obligatorio',
    'huerfanos_storage','km_recorridos','informe_flota','informe_servicios','resumen_operativo','cumplimiento_preventivo',
    'novedades_por_chofer','iniciar_asignacion','cerrar_asignacion','cancelar_asignacion','distribuir_gasto',
    'distribuir_gasto_servicios','marcar_carga_revisada',
    'registrar_suscripcion_push','quitar_suscripcion_push','probar_push']) as nombre
)
select * from (
  select 'seguridad' as categoria, 'Existen las 29 tablas del sistema' as control,
         (select count(*) from tablas where relname in ('perfiles','configuracion','proveedores','categorias_gasto','periodos_contables','archivos','vehiculos',
            'lecturas_odometro','choferes','choferes_datos_personales','asignaciones','cargas_combustible','planes_mantenimiento','ordenes_mantenimiento',
            'orden_items','gastos','distribuciones_costo','distribucion_costo_items','documentos','novedades','novedad_historial','novedad_archivos',
            'recordatorio_reglas','recordatorios','notificaciones','notificacion_envios','preferencias_notificacion','auditoria','servicios_funebres')) = 29 as ok,
         (select count(*) from tablas)::text || ' tablas en public' as detalle
  union all
  select 'seguridad', 'RLS habilitada y FORZADA en todas las tablas',
         not exists (select 1 from tablas where not (relrowsecurity and relforcerowsecurity)),
         coalesce((select string_agg(relname, ', ') from tablas where not (relrowsecurity and relforcerowsecurity)), 'todas')
  union all
  select 'seguridad', 'Ningún rol de la API tiene DELETE ni TRUNCATE',
         not exists (select 1 from information_schema.role_table_grants
                      where table_schema = 'public' and privilege_type in ('DELETE', 'TRUNCATE') and grantee in ('anon', 'authenticated', 'service_role')),
         'el borrado físico está bloqueado también por triggers'
  union all
  select 'seguridad', 'El rol anónimo (sin sesión) no tiene ningún privilegio sobre las tablas',
         not exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'), 'anon sin acceso'
  union all
  select 'seguridad', 'Buckets «documentos» y «comprobantes» existen y son privados',
         (select count(*) from storage.buckets where id in ('documentos', 'comprobantes') and public = false) = 2,
         coalesce((select string_agg(id || '=' || case when public then 'PÚBLICO' else 'privado' end, ', ') from storage.buckets where id in ('documentos', 'comprobantes')), 'no existen')
  union all
  select 'seguridad', 'Storage: solo políticas de lectura y alta (nadie sobrescribe ni borra por la API)',
         (select count(*) from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'sf_objetos_%') = 2
         and not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname like 'sf_objetos_%' and cmd not in ('SELECT', 'INSERT')),
         'políticas sf_objetos_select y sf_objetos_insert'
  union all
  select 'seguridad', 'Ninguna función de public es ejecutable por usuarios sin sesión',
         not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')),
         coalesce((select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')), 'ninguna')
  union all
  select 'seguridad', 'Usuarios con sesión: solo las funciones previstas (el resto es interno)',
         not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
                       and p.proname <> all (select nombre from permitidas_a_usuarios)),
         coalesce((select string_agg(p.proname, ', ') from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
                     and p.proname <> all (select nombre from permitidas_a_usuarios)), 'solo las previstas')
  union all
  select 'seguridad', 'Las funciones del motor (cron, envíos, login) solo las ejecuta el servidor',
         (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('generar_recordatorios','emitir_notificaciones','reclamar_envios','marcar_envio','login_fallo','login_estado','login_ok','registrar_estado_envio','baja_whatsapp')
             and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')) = 9,
         '9 funciones solo para service_role'
  union all
  select 'seguridad', 'btree_gist está instalada en el esquema «extensions» (no en public)',
         exists (select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'btree_gist' and n.nspname = 'extensions'),
         coalesce((select n.nspname from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'btree_gist'), 'no instalada')
  union all
  select 'seguridad', 'Trigger de alta de perfiles sobre auth.users',
         exists (select 1 from pg_trigger t where t.tgrelid = 'auth.users'::regclass and t.tgname = 'on_auth_user_created' and not t.tgisinternal),
         'cada usuario nuevo nace inactivo y sin privilegios'
  union all
  select 'seguridad', 'La cadena de auditoría es íntegra',
         coalesce((select integra from public.verificar_cadena_auditoria() limit 1), true), 'hash encadenado sin alteraciones'
  union all
  select 'configuracion', 'MFA obligatorio para admin y gerente (mfa_obligatorio = true)',
         coalesce((select (valor #>> '{}')::boolean from public.configuracion where clave = 'mfa_obligatorio' and anulado_at is null), false),
         'si es false, admin y gerente entran sin segundo factor: dejalo en true en producción'
  union all
  select 'configuracion', 'WhatsApp apagado (whatsapp_habilitado = false) mientras no esté contratado',
         not coalesce((select (valor #>> '{}')::boolean from public.configuracion where clave = 'whatsapp_habilitado' and anulado_at is null), false),
         'se enciende solo cuando Meta esté configurado (docs/WHATSAPP.md)'
  union all
  select 'configuracion', 'Reglas de recordatorio por defecto cargadas (3)',
         (select count(*) from public.recordatorio_reglas where anulado_at is null) >= 3, 'documentos, licencias y mantenimiento'
  union all
  select 'configuracion', 'Categorías de gasto cargadas',
         (select count(*) from public.categorias_gasto where anulado_at is null) >= 8, 'catálogo inicial'
  union all
  select 'arranque', 'Hay al menos un administrador activo',
         exists (select 1 from public.perfiles where rol = 'admin' and activo and anulado_at is null),
         'pendiente hasta ejecutar supabase/verificacion/primer_admin.sql'
  union all
  select 'arranque', 'Hay al menos DOS administradores activos (respaldo si uno pierde el autenticador)',
         (select count(*) from public.perfiles where rol = 'admin' and activo and anulado_at is null) >= 2,
         (select count(*) from public.perfiles where rol = 'admin' and activo and anulado_at is null)::text || ' administrador(es) activo(s)'
) r
order by case categoria when 'seguridad' then 1 when 'configuracion' then 2 else 3 end, control;
