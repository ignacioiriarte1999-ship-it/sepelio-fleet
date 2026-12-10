"""Estructura: RLS en todas las tablas, privilegios, FKs, índices, storage."""

TABLAS_ESPERADAS = {
    "perfiles", "configuracion", "proveedores", "categorias_gasto", "periodos_contables", "archivos",
    "vehiculos", "lecturas_odometro", "choferes", "choferes_datos_personales", "asignaciones",
    "cargas_combustible", "planes_mantenimiento", "ordenes_mantenimiento", "orden_items",
    "gastos", "distribuciones_costo", "distribucion_costo_items", "documentos", "novedades",
    "novedad_historial", "novedad_archivos", "recordatorio_reglas", "recordatorios",
    "notificaciones", "notificacion_envios", "preferencias_notificacion", "suscripciones_push", "auditoria", "servicios_funebres",
}


def test_existen_todas_las_tablas(db):
    tablas = {r[0] for r in db.q("select tablename from pg_tables where schemaname='public'")}
    assert TABLAS_ESPERADAS <= tablas, TABLAS_ESPERADAS - tablas


def test_rls_habilitada_y_forzada_en_todas_las_tablas(db):
    sin = db.q("select relname from pg_class c join pg_namespace n on n.oid=c.relnamespace "
               "where n.nspname='public' and c.relkind='r' and not (c.relrowsecurity and c.relforcerowsecurity)")
    assert sin == [], f"Tablas sin RLS forzada: {sin}"


def test_toda_tabla_tiene_clave_primaria(db):
    sin = db.q("select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace "
               "where n.nspname='public' and c.relkind='r' and not exists "
               "(select 1 from pg_constraint k where k.conrelid=c.oid and k.contype='p')")
    assert sin == []


def test_ninguna_fk_usa_cascade(db):
    r = db.q("select conrelid::regclass, conname from pg_constraint where contype='f' "
             "and connamespace='public'::regnamespace and (confdeltype in ('c','n','d') or confupdtype='c')")
    assert r == [], f"FKs con acciones destructivas: {r}"


def test_toda_fk_tiene_indice_de_soporte(db):
    r = db.q("""
      select k.conrelid::regclass::text, k.conname from pg_constraint k
      where k.contype='f' and k.connamespace='public'::regnamespace
        and not exists (
          select 1 from pg_index i
          where i.indrelid = k.conrelid
            and (i.indkey::int2[])[0:cardinality(k.conkey)-1] @> k.conkey
            and (i.indkey::int2[])[0] = k.conkey[1])
        -- columnas de autoría (quién creó/aprobó/cerró) no se consultan por FK: se exceptúan
        and k.conname !~ '_(creado|actualizado|anulado|aprobado|confirmada|cerrado)_por_fkey$'
    """)
    assert r == [], f"FKs sin índice: {r}"


def test_anon_no_tiene_ningun_privilegio(db):
    r = db.q("select table_name, privilege_type from information_schema.role_table_grants "
             "where grantee='anon' and table_schema='public'")
    assert r == []


def test_nadie_tiene_delete_ni_truncate(db):
    r = db.q("select grantee, table_name, privilege_type from information_schema.role_table_grants "
             "where table_schema='public' and privilege_type in ('DELETE','TRUNCATE') "
             "and grantee in ('anon','authenticated','service_role')")
    assert r == []


def test_ninguna_politica_permite_delete(db):
    r = db.q("select tablename, policyname from pg_policies where schemaname in ('public','storage') "
             "and cmd in ('DELETE','ALL')")
    assert r == []


def test_funciones_internas_no_son_ejecutables_por_authenticated(db):
    r = db.q("select p.proname from pg_proc p where p.pronamespace='public'::regnamespace "
             "and has_function_privilege('authenticated', p.oid, 'execute') order by 1")
    permitidas = {"mi_rol", "es_rol", "mi_chofer_id", "chofer_ve_vehiculo", "chofer_tuvo_vehiculo", "chofer_opera_vehiculo",
                  "verificar_cadena_auditoria_admin",
                  "registrar_carga", "guardar_whatsapp", "whatsapp_habilitado", "hoy_ar", "chofer_ve_servicio", "distribuir_gasto_servicios", "informe_servicios", "mfa_obligatorio", "huerfanos_storage", "km_recorridos", "informe_flota", "resumen_operativo", "cumplimiento_preventivo", "novedades_por_chofer", "iniciar_asignacion", "cerrar_asignacion", "cancelar_asignacion", "distribuir_gasto", "marcar_carga_revisada",
                  "registrar_suscripcion_push", "quitar_suscripcion_push", "probar_push"}
    extra = {x[0] for x in r} - permitidas
    assert extra == set(), f"Funciones expuestas de más: {extra}"


def test_buckets_privados_con_limites(db):
    r = db.q("select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id")
    assert [x[0] for x in r] == ["comprobantes", "documentos"]
    for _, publico, limite, mimes in r:
        assert publico is False
        assert limite == 10485760
        assert "application/pdf" in mimes and "text/html" not in mimes


def test_storage_no_tiene_politicas_de_update_ni_delete(db):
    r = db.q("select policyname, cmd from pg_policies where schemaname='storage' and tablename='objects'")
    assert {x[1] for x in r} == {"SELECT", "INSERT"}


def test_datos_semilla_son_solo_parametros_y_catalogos(db):
    assert db.uno("select count(*) from vehiculos") == 0
    assert db.uno("select count(*) from choferes") == 0
    assert db.uno("select count(*) from gastos") == 0
    assert db.uno("select count(*) from configuracion") >= 2


def test_ninguna_funcion_es_ejecutable_por_anon(db):
    r = db.q("select p.proname from pg_proc p where p.pronamespace='public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')")
    assert r == [], f"Funciones ejecutables sin sesión: {r}"
