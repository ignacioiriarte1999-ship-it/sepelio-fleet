"""Auditoría append-only con cadena de hash, y prohibición de borrado físico."""
import pytest

from test_01_esquema import TABLAS_ESPERADAS


def ult(db, tabla=None):
    cond = "where tabla=%s" if tabla else ""
    return db.q(f"select accion, tabla, usuario_id, rol::text, campos_modificados, registro_id "
                f"from auditoria {cond} order by id desc limit 1", (tabla,) if tabla else None)[0]


def test_insert_audita_usuario_rol_y_registro(db, fab):
    adm = fab.usuario("admin")
    db.como(adm, rol=None)
    v = db.uno("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) "
               "values ('DDD444','funebre','M','M','nafta',50) returning id")
    accion, tabla, uid, rol, _, reg = ult(db, "vehiculos")
    assert (accion, tabla, str(uid), rol, reg) == ("INSERT", "vehiculos", str(adm), "admin", str(v))


def test_update_registra_solo_campos_de_negocio_modificados(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("update vehiculos set marca='Otra' where id=%s", (str(v),))
    accion, _, _, _, campos, _ = ult(db, "vehiculos")
    assert accion == "UPDATE" and campos == ["marca"]
    assert db.uno("select datos_antes->>'marca' from auditoria where tabla='vehiculos' order by id desc limit 1") == "TestMarca"


def test_anulacion_queda_como_anular(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("update vehiculos set motivo_anulacion='Alta duplicada' where id=%s", (str(v),))
    assert ult(db, "vehiculos")[0] == "ANULAR"


def test_request_id_se_propaga(db, fab):
    db.sistema()
    db.q("select set_config('app.request_id','req-abc-123', true)")
    fab.vehiculo()
    assert db.uno("select request_id from auditoria where tabla='vehiculos' order by id desc limit 1") == "req-abc-123"


def test_cadena_de_hash_es_integra_y_detecta_manipulacion(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("update vehiculos set marca='A' where id=%s", (str(v),))
    db.q("update vehiculos set marca='B' where id=%s", (str(v),))
    assert db.q("select integra, primera_inconsistencia from verificar_cadena_auditoria()") == [(True, None)]
    # Un superusuario deshabilita el bloqueo y altera un registro: la verificación debe detectarlo.
    db.q("alter table auditoria disable trigger t10_auditoria_inmutable")
    id_alterado = db.uno("select min(id) from auditoria where tabla='vehiculos'")
    db.q("update auditoria set datos_despues = '{}'::jsonb where id=%s", (id_alterado,))
    assert db.q("select integra, primera_inconsistencia from verificar_cadena_auditoria()") == [(False, id_alterado)]


def test_auditoria_no_admite_update_delete_ni_truncate(db, fab):
    fab.vehiculo(); db.sistema()
    for sql in ("update auditoria set tabla='x'", "delete from auditoria", "truncate auditoria"):
        e = db.savepoint_error(sql)
        assert e is not None and e.pgcode == "42501", sql


def test_toda_tabla_de_negocio_tiene_triggers_de_sello_y_bloqueo(db):
    tablas = TABLAS_ESPERADAS - {"auditoria", "periodos_contables"}
    for t in tablas:
        trg = {r[0] for r in db.q("select tgname from pg_trigger where tgrelid=%s::regclass and not tgisinternal", (f"public.{t}",))}
        assert {"t10_sello", "t20_no_delete", "t21_no_truncate"} <= trg, f"{t}: {trg}"
        if t not in ("notificaciones", "notificacion_envios"):
            assert "t90_auditoria" in trg, f"{t} sin auditoría"


def test_delete_fisico_esta_prohibido_incluso_para_el_superusuario(db, fab):
    v = fab.vehiculo(); db.sistema()
    l = fab.lectura(v, 10)
    for tabla, idv in [("lecturas_odometro", l), ("vehiculos", v)]:
        e = db.savepoint_error(f"delete from {tabla} where id=%s", (str(idv),))
        assert e is not None and e.pgcode == "42501" and "anulación" in str(e), tabla


@pytest.mark.parametrize("tabla", sorted(TABLAS_ESPERADAS - {"auditoria"}))
def test_truncate_prohibido_en_todas_las_tablas(db, tabla):
    db.sistema()
    e = db.savepoint_error(f"truncate {tabla} cascade")
    assert e is not None and e.pgcode == "42501", tabla


def test_registro_anulado_no_se_puede_reabrir(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("update vehiculos set motivo_anulacion='Alta duplicada' where id=%s", (str(v),))
    e = db.savepoint_error("update vehiculos set motivo_anulacion=null where id=%s", (str(v),))
    assert e is not None and e.pgcode == "23001"


def test_no_se_puede_falsificar_autoria_ni_version(db, fab):
    adm = fab.usuario("admin"); otro = fab.usuario("operador")
    db.como(adm, rol=None)
    v = db.uno("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l,creado_por,version) "
               "values ('EEE555','funebre','M','M','nafta',50,%s,99) returning id", (str(otro),))
    assert db.q("select creado_por, version from vehiculos where id=%s", (str(v),)) == [(adm, 1)] or \
           (str(db.uno("select creado_por from vehiculos where id=%s", (str(v),))) == str(adm))
    db.q("update vehiculos set marca='N', version=500, creado_por=%s where id=%s", (str(otro), str(v)))
    assert db.uno("select version from vehiculos where id=%s", (str(v),)) == 2
    assert str(db.uno("select creado_por from vehiculos where id=%s", (str(v),))) == str(adm)
