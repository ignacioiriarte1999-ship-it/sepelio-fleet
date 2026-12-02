"""Asignaciones: sin solapamientos, sin recursos no disponibles, km consistentes."""

from datetime import datetime, timedelta, timezone

INS = ("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,fin,estado,km_inicio,km_fin) "
       "values (%s,%s,%s,%s,%s,%s,%s,%s) returning id")


def asignar(db, v, c, ini, fin=None, tipo="servicio", estado="programada", ki=None, kf=None):
    db.sistema()
    return db.uno(INS, (str(v), str(c), tipo, ini, fin, estado, ki, kf))


def err(db, v, c, ini, fin=None, **kw):
    db.sistema()
    kw.setdefault("tipo", "servicio"); kw.setdefault("estado", "programada")
    return db.savepoint_error(INS, (str(v), str(c), kw["tipo"], ini, fin, kw["estado"], kw.get("ki"), kw.get("kf")))


def test_mismo_vehiculo_dos_choferes_superpuestos_se_rechaza(db, fab):
    v = fab.vehiculo(); c1 = fab.chofer(); c2 = fab.chofer()
    asignar(db, v, c1, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    e = err(db, v, c2, "2030-01-01 11:00+00", "2030-01-01 15:00+00")
    assert e is not None and e.pgcode == "23P01"


def test_mismo_chofer_dos_vehiculos_superpuestos_se_rechaza(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); c = fab.chofer()
    asignar(db, v1, c, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    e = err(db, v2, c, "2030-01-01 10:00+00", "2030-01-01 11:00+00")
    assert e is not None and e.pgcode == "23P01"


def test_asignacion_sin_fin_bloquea_todo_lo_posterior(db, fab):
    v = fab.vehiculo(); c1 = fab.chofer(); c2 = fab.chofer()
    asignar(db, v, c1, "2030-01-01 08:00+00", None)
    e = err(db, v, c2, "2031-06-01 08:00+00", "2031-06-01 10:00+00")
    assert e is not None and e.pgcode == "23P01"


def test_asignaciones_consecutivas_son_validas(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    asignar(db, v, c, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    asignar(db, v, c, "2030-01-01 12:00+00", "2030-01-01 14:00+00")   # fin == inicio: no hay solape


def test_asignacion_cancelada_no_bloquea(db, fab):
    v = fab.vehiculo(); c1 = fab.chofer(); c2 = fab.chofer()
    asignar(db, v, c1, "2030-01-01 08:00+00", "2030-01-01 12:00+00", estado="cancelada")
    asignar(db, v, c2, "2030-01-01 09:00+00", "2030-01-01 10:00+00")


def test_asignacion_anulada_no_bloquea(db, fab):
    v = fab.vehiculo(); c1 = fab.chofer(); c2 = fab.chofer()
    a = asignar(db, v, c1, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    db.q("update asignaciones set motivo_anulacion='Cargada por error' where id=%s", (str(a),))
    asignar(db, v, c2, "2030-01-01 09:00+00", "2030-01-01 10:00+00")


def test_custodia_permanente_no_impide_conducir_otro_vehiculo_pero_si_comparte_vehiculo(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); c1 = fab.chofer(); c2 = fab.chofer()
    asignar(db, v1, c1, "2030-01-01 00:00+00", None, tipo="permanente")
    asignar(db, v2, c1, "2030-02-01 08:00+00", "2030-02-01 12:00+00")          # chofer libre: OK
    e = err(db, v1, c2, "2030-03-01 08:00+00", "2030-03-01 12:00+00")          # el vehículo sigue ocupado
    assert e is not None and e.pgcode == "23P01"


def test_vehiculo_en_taller_o_baja_no_se_asigna(db, fab):
    c = fab.chofer()
    for estado in ("en_taller", "fuera_de_servicio"):
        v = fab.vehiculo(estado=estado)
        e = err(db, v, c, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
        assert e is not None and e.pgcode == "23514" and "disponible" in str(e)


def test_chofer_con_licencia_vencida_o_inactivo_no_se_asigna(db, fab):
    v = fab.vehiculo()
    vencida = fab.chofer(licencia="2020-01-01")
    e = err(db, v, vencida, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    assert e is not None and "licencia" in str(e)
    suspendido = fab.chofer(estado="suspendido")
    e = err(db, v, suspendido, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    assert e is not None and "activo" in str(e)
    db.sistema()
    sin_lic = db.uno("insert into choferes (nombre,apellido) values ('S','L') returning id")
    e = err(db, v, sin_lic, "2030-01-01 08:00+00", "2030-01-01 12:00+00")
    assert e is not None and "licencia" in str(e)


def test_licencia_debe_cubrir_la_fecha_de_fin(db, fab):
    v = fab.vehiculo(); c = fab.chofer(licencia="2030-01-01")
    e = err(db, v, c, "2030-01-01 08:00+00", "2030-01-05 08:00+00")
    assert e is not None and "licencia" in str(e)


def test_fin_debe_ser_posterior_al_inicio(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    e = err(db, v, c, "2030-01-01 12:00+00", "2030-01-01 08:00+00")
    assert e is not None and e.pgcode == "23514"


def test_km_fin_no_puede_ser_menor_a_km_inicio(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    e = err(db, v, c, "2030-01-01 08:00+00", "2030-01-01 12:00+00", ki=500, kf=400)
    assert e is not None and e.pgcode == "23514"


def test_cerrada_exige_fin_y_kilometros(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    e = err(db, v, c, "2030-01-01 08:00+00", None, estado="cerrada")
    assert e is not None and e.pgcode == "23514"
    e = err(db, v, c, "2030-01-01 08:00+00", "2030-01-01 12:00+00", estado="cerrada", ki=100)
    assert e is not None and e.pgcode == "23514"


def test_en_curso_exige_km_inicio(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    e = err(db, v, c, "2026-01-01 08:00+00", None, estado="en_curso")
    assert e is not None and e.pgcode == "23514"


def test_en_curso_y_cierre_registran_lecturas_de_odometro(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    a = asignar(db, v, c, "2026-11-01 08:00+00", None, estado="en_curso", ki=1000)
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1000
    db.q("update asignaciones set estado='cerrada', fin='2026-11-01 12:00+00', km_fin=1080 where id=%s", (str(a),))
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1080
    assert db.uno("select count(*) from lecturas_odometro where origen_id=%s and anulado_at is null", (str(a),)) == 2


def test_inicio_con_km_menor_al_actual_se_rechaza(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    fab.lectura(v, 5000, "now() - interval '2 days'")
    ayer = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    e = err(db, v, c, ayer, None, estado="en_curso", ki=4000)
    assert e is not None and e.pgcode == "23514" and "inconsistente" in str(e)


def test_anular_asignacion_anula_sus_lecturas(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    a = asignar(db, v, c, "2026-11-01 08:00+00", None, estado="en_curso", ki=1000)
    db.q("update asignaciones set motivo_anulacion='Asignación errónea' where id=%s", (str(a),))
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 0


def test_pasar_a_en_curso_revalida_disponibilidad_del_vehiculo(db, fab):
    v = fab.vehiculo(); c = fab.chofer()
    a = asignar(db, v, c, "2026-11-01 08:00+00", "2026-11-01 12:00+00")
    db.q("update vehiculos set estado='fuera_de_servicio' where id=%s", (str(v),))
    e = db.savepoint_error("update asignaciones set estado='en_curso', km_inicio=10 where id=%s", (str(a),))
    assert e is not None and "disponible" in str(e)


def test_no_se_da_de_baja_ni_se_anula_con_asignaciones_pendientes(db, fab):
    """Una asignación programada o en curso a nombre de una ficha dada de baja/anulada reservaría el otro recurso para siempre."""
    v = fab.vehiculo(); c = fab.chofer()
    a = asignar(db, v, c, "2030-01-01 08:00+00", None)
    db.sistema()
    for sql, par in [("update vehiculos set estado='baja', fecha_baja=current_date where id=%s", v),
                     ("update vehiculos set motivo_anulacion='error de alta' where id=%s", v),
                     ("update choferes set estado='baja' where id=%s", c),
                     ("update choferes set motivo_anulacion='error de alta' where id=%s", c)]:
        e = db.savepoint_error(sql, (str(par),))
        assert e is not None and e.pgcode == "23514" and "asignación" in str(e), sql
    # Cancelada la asignación, ya se puede.
    db.q("update asignaciones set estado='cancelada' where id=%s", (str(a),))
    assert db.savepoint_error("update choferes set estado='baja' where id=%s", (str(c),)) is None
    assert db.savepoint_error("update vehiculos set estado='baja', fecha_baja=current_date where id=%s", (str(v),)) is None


def test_baja_y_anulacion_sin_asignaciones_siguen_funcionando(db, fab):
    v = fab.vehiculo(); c = fab.chofer(); db.sistema()
    assert db.savepoint_error("update vehiculos set motivo_anulacion='alta duplicada' where id=%s", (str(v),)) is None
    assert db.savepoint_error("update choferes set motivo_anulacion='alta duplicada' where id=%s", (str(c),)) is None
