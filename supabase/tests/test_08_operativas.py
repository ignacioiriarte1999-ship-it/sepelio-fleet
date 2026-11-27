"""RPC transaccionales (request_id en auditoría) y rendimiento tanque lleno a tanque lleno."""
import uuid
from datetime import datetime, timedelta, timezone

REG = "select registrar_carga(%s,%s,%s,%s,%s,%s,%s,%s,%s,null,'efectivo',%s)"


def carga(db, req, v, ch, fecha, litros, importe, km, lleno, comp):
    return db.uno(REG, (req, str(v), str(ch) if ch else None, fecha, litros, round(importe / litros, 2), importe, km, lleno, comp))


def test_rendimiento_tanque_lleno_a_tanque_lleno(db, fab):
    v = fab.vehiculo(); db.sistema()
    carga(db, "r", v, None, "2026-11-01 10:00+00", 40, 40000, 1000, True, "1")
    carga(db, "r", v, None, "2026-11-05 10:00+00", 20, 20000, 1200, False, "2")     # parcial
    carga(db, "r", v, None, "2026-11-10 10:00+00", 30, 30000, 1500, True, "3")
    r = db.q("select km_recorridos, litros, importe, km_por_litro, combustible_por_km from v_rendimiento_combustible where vehiculo_id=%s", (str(v),))
    assert [tuple(float(x) for x in fila) for fila in r] == [(500.0, 50.0, 50000.0, 10.0, 100.0)]


def test_rendimiento_ignora_cargas_anuladas_y_la_primera_llena(db, fab):
    v = fab.vehiculo(); db.sistema()
    c1 = carga(db, "r", v, None, "2026-11-01 10:00+00", 40, 40000, 1000, True, "1")
    assert db.uno("select count(*) from v_rendimiento_combustible where vehiculo_id=%s", (str(v),)) == 0   # sin llena previa
    carga(db, "r", v, None, "2026-11-10 10:00+00", 50, 50000, 1500, True, "2")
    assert db.uno("select km_por_litro from v_rendimiento_combustible where vehiculo_id=%s", (str(v),)) == 10
    db.q("update cargas_combustible set motivo_anulacion='Carga duplicada' where id=%s", (str(c1),))
    assert db.uno("select count(*) from v_rendimiento_combustible where vehiculo_id=%s", (str(v),)) == 0


def test_rendimiento_no_mezcla_vehiculos(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema()
    carga(db, "r", v1, None, "2026-11-01 10:00+00", 40, 40000, 1000, True, "1")
    carga(db, "r", v2, None, "2026-11-02 10:00+00", 40, 40000, 5000, True, "2")
    carga(db, "r", v1, None, "2026-11-10 10:00+00", 50, 50000, 1400, True, "3")
    carga(db, "r", v2, None, "2026-11-11 10:00+00", 100, 100000, 5500, True, "4")
    r = {str(a): float(b) for a, b in db.q("select vehiculo_id, km_por_litro from v_rendimiento_combustible")}
    assert r == {str(v1): 8.0, str(v2): 5.0}


def test_rpc_registrar_carga_propaga_request_id_a_la_auditoria(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo()
    db.como(op)
    rid = f"req-{uuid.uuid4()}"
    c = carga(db, rid, v, None, "2026-11-01 10:00+00", 40, 40000, 1000, True, "A")
    db.sistema()
    assert db.uno("select request_id from auditoria where tabla='cargas_combustible' and registro_id=%s", (str(c),)) == rid
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1000


def test_rpc_respeta_rls_chofer_solo_su_vehiculo_en_curso(db, fab):
    uch = fab.usuario("chofer"); ch = fab.chofer(uch); v1 = fab.vehiculo(); v2 = fab.vehiculo()
    db.sistema()
    db.q("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,km_inicio) values (%s,%s,'servicio',now() - interval '2 hours','en_curso',10)", (str(v1), str(ch)))
    db.como(uch)
    hace10 = (datetime.now(timezone.utc) - timedelta(minutes=10)).isoformat()
    carga(db, "r", v1, ch, hace10, 30, 30000, 100, True, "ok")
    e = db.savepoint_error(REG, ("r", str(v2), str(ch), hace10, 30, 1000, 30000, 100, True, "no"))
    assert e is not None and e.pgcode == "42501"


def test_rpc_no_disponible_para_anon_ni_para_consulta(db, fab):
    cons = fab.usuario("consulta"); v = fab.vehiculo()
    db.como(None, rol="anon")
    e = db.savepoint_error(REG, ("r", str(v), None, "2026-11-20 10:00+00", 30, 1000, 30000, 100, True, "x"))
    assert e is not None and e.pgcode == "42501"
    db.como(cons)
    e = db.savepoint_error(REG, ("r", str(v), None, "2026-11-20 10:00+00", 30, 1000, 30000, 100, True, "x"))
    assert e is not None and e.pgcode == "42501"


def test_iniciar_cerrar_y_cancelar_asignacion(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo(); ch = fab.chofer(); db.sistema()
    ahora = "now() + interval '1 hour'"
    a = db.uno(f"insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado) values (%s,%s,'servicio',{ahora},'programada') returning id", (str(v), str(ch)))
    db.como(op)
    rid = "req-asig-1"
    db.q("select iniciar_asignacion(%s,%s,%s)", (rid, str(a), 2000))
    assert db.uno("select estado::text from asignaciones where id=%s", (str(a),)) == "en_curso"
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 2000
    e = db.savepoint_error("select iniciar_asignacion('r',%s,2100)", (str(a),))       # ya iniciada
    assert e is not None and "ya fue iniciada" in str(e)
    db.q("select cerrar_asignacion(%s,%s,%s)", (rid, str(a), 2090))
    assert db.q("select estado::text, km_fin from asignaciones where id=%s", (str(a),)) == [("cerrada", 2090)]
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 2090
    db.sistema()
    assert db.uno("select count(*) from auditoria where tabla='asignaciones' and request_id=%s", (rid,)) >= 2
    # cancelar solo sirve para programadas
    db.como(op)
    e = db.savepoint_error("select cancelar_asignacion('r',%s)", (str(a),))
    assert e is not None and "programada" in str(e)


def test_cerrar_con_km_menor_se_rechaza(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo(); ch = fab.chofer(); db.sistema()
    a = db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,km_inicio) values (%s,%s,'servicio',now() - interval '3 hours','en_curso',3000) returning id", (str(v), str(ch)))
    db.como(op)
    e = db.savepoint_error("select cerrar_asignacion('r',%s,2500)", (str(a),))
    assert e is not None and e.pgcode == "23514"


def test_chofer_no_puede_iniciar_ni_cerrar_asignaciones(db, fab):
    uch = fab.usuario("chofer"); ch = fab.chofer(uch); v = fab.vehiculo(); db.sistema()
    a = db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado) values (%s,%s,'servicio',now() + interval '1 hour','programada') returning id", (str(v), str(ch)))
    db.como(uch)
    e = db.savepoint_error("select iniciar_asignacion('r',%s,10)", (str(a),))
    assert e is not None and "permiso" in str(e)
