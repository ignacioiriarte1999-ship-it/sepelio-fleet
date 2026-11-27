"""Consistencia de kilometrajes: libro de lecturas, combustible y bajas."""
import pytest


def code(e):
    return e.pgcode if e else None


def test_primera_lectura_actualiza_km_actual(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 1000)
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1000


def test_km_menor_a_la_lectura_anterior_se_rechaza(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 1000, "now() - interval '2 hours'")
    e = db.savepoint_error("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) "
                           "values (%s,900,now() - interval '1 hour','manual')", (str(v),))
    assert code(e) == "23514" and "inconsistente" in str(e)


def test_km_igual_es_valido(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 1000, "now() - interval '2 hours'")
    fab.lectura(v, 1000, "now() - interval '1 hour'")


def test_lectura_con_fecha_pasada_debe_quedar_entre_sus_vecinas(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 1000, "now() - interval '10 days'")
    fab.lectura(v, 1400, "now() - interval '2 days'")
    fab.lectura(v, 1200, "now() - interval '5 days'")                       # entre ambas: OK
    e = db.savepoint_error("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) "
                           "values (%s,1500,now() - interval '5 days' + interval '1 hour','manual')", (str(v),))
    assert code(e) == "23514" and "posterior" in str(e)


def test_fecha_futura_se_rechaza(db, fab):
    v = fab.vehiculo()
    e = db.savepoint_error("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) "
                           "values (%s,10,now() + interval '2 days','manual')", (str(v),))
    assert code(e) == "23514" and "futura" in str(e)


def test_salto_sospechoso_queda_marcado_para_revision(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 100, "now() - interval '10 days'")
    fab.lectura(v, 9000, "now() - interval '9 days'")      # 8900 km en 1 día
    assert db.uno("select requiere_revision from lecturas_odometro where vehiculo_id=%s and km=9000", (str(v),)) is True
    assert db.uno("select requiere_revision from lecturas_odometro where vehiculo_id=%s and km=100", (str(v),)) is False


def test_km_actual_no_se_edita_a_mano(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 500)
    e = db.savepoint_error("update vehiculos set km_actual=1 where id=%s", (str(v),))
    assert code(e) == "23001"


def test_km_actual_siempre_arranca_en_cero(db, fab):
    db.sistema()
    v = db.uno("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l,km_actual) "
               "values ('BBB111','funebre','M','M','nafta',50,99999) returning id")
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 0


def test_anular_lectura_recalcula_km_actual(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 100, "now() - interval '3 hours'")
    l2 = fab.lectura(v, 200, "now() - interval '2 hours'")
    db.q("update lecturas_odometro set motivo_anulacion='Error de carga' where id=%s", (str(l2),))
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 100


def test_registro_anulado_es_inmutable_y_motivo_minimo(db, fab):
    v = fab.vehiculo()
    l = fab.lectura(v, 100)
    e = db.savepoint_error("update lecturas_odometro set motivo_anulacion='  ab ' where id=%s", (str(l),))
    assert code(e) == "23514"
    db.q("update lecturas_odometro set motivo_anulacion='Error de carga' where id=%s", (str(l),))
    e = db.savepoint_error("update lecturas_odometro set requiere_revision=true where id=%s", (str(l),))
    assert code(e) == "23001" and "inmutable" in str(e)


def test_lectura_no_permite_cambiar_km(db, fab):
    v = fab.vehiculo()
    l = fab.lectura(v, 100)
    e = db.savepoint_error("update lecturas_odometro set km=50 where id=%s", (str(l),))
    assert code(e) == "23001" and "inmutable" in str(e)


def test_vehiculo_dado_de_baja_no_acepta_lecturas_y_no_reactiva(db, fab):
    v = fab.vehiculo()
    db.q("update vehiculos set estado='baja', fecha_baja=current_date where id=%s", (str(v),))
    e = db.savepoint_error("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) "
                           "values (%s,10,now(),'manual')", (str(v),))
    assert code(e) == "23514" and "baja" in str(e)
    e = db.savepoint_error("update vehiculos set estado='activo', fecha_baja=null where id=%s", (str(v),))
    assert code(e) == "23514"


def test_patente_invalida_y_duplicada(db, fab):
    fab.vehiculo("AB123CD")
    e = db.savepoint_error("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) "
                           "values ('ab-12','funebre','M','M','nafta',50)")
    assert code(e) == "23514"
    e = db.savepoint_error("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) "
                           "values ('AB123CD','funebre','M','M','nafta',50)")
    assert code(e) == "23505"


# ------------------------------- combustible ---------------------------------
CARGA = ("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) "
         "values (%s, now() - interval '30 minutes', %s, %s, %s, %s, %s) returning id")


def test_carga_crea_lectura_y_actualiza_km(db, fab):
    v = fab.vehiculo()
    c = db.uno(CARGA, (str(v), 40, 1000, 40000, 1500, "A-1"))
    lect = db.uno("select lectura_odometro_id from cargas_combustible where id=%s", (str(c),))
    assert lect is not None
    assert db.uno("select origen::text from lecturas_odometro where id=%s", (str(lect),)) == "combustible"
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1500


def test_carga_con_km_menor_se_rechaza_y_no_deja_basura(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 2000, "now() - interval '5 hours'")
    n_antes = db.uno("select count(*) from lecturas_odometro")
    e = db.savepoint_error(CARGA, (str(v), 40, 1000, 40000, 1500, "A-2"))
    assert code(e) == "23514"
    assert db.uno("select count(*) from lecturas_odometro") == n_antes
    assert db.uno("select count(*) from cargas_combustible") == 0


def test_carga_importe_incoherente_se_rechaza(db, fab):
    v = fab.vehiculo()
    e = db.savepoint_error(CARGA, (str(v), 40, 1000, 55000, 1500, "A-3"))
    assert code(e) == "23514"


def test_carga_duplicada_se_rechaza(db, fab):
    v = fab.vehiculo()
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) "
         "values (%s,'2026-11-01 10:00+00',40,1000,40000,1500,'X')", (str(v),))
    e = db.savepoint_error("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) "
                           "values (%s,'2026-11-01 10:00+00',40,1000,40000,1600,'X')", (str(v),))
    assert code(e) == "23505"


def test_carga_que_supera_el_tanque_queda_para_revision(db, fab):
    v = fab.vehiculo(tanque=50)
    c = db.uno(CARGA, (str(v), 80, 1000, 80000, 1500, "A-4"))
    assert db.uno("select requiere_revision from cargas_combustible where id=%s", (str(c),)) is True


def test_anular_carga_anula_su_lectura_y_recalcula(db, fab):
    v = fab.vehiculo()
    fab.lectura(v, 1000, "now() - interval '5 hours'")
    c = db.uno(CARGA, (str(v), 40, 1000, 40000, 1500, "A-5"))
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1500
    db.q("update cargas_combustible set motivo_anulacion='Carga duplicada' where id=%s", (str(c),))
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1000
    assert db.uno("select anulado_at is not null from lecturas_odometro "
                  "where origen_id=%s", (str(c),)) is True


def test_carga_no_permite_editar_litros_ni_importe(db, fab):
    v = fab.vehiculo()
    c = db.uno(CARGA, (str(v), 40, 1000, 40000, 1500, "A-6"))
    for col, val in [("litros", 41), ("importe_total", 41000), ("km", 1600)]:
        e = db.savepoint_error(f"update cargas_combustible set {col}={val} where id=%s", (str(c),))
        assert code(e) in ("23001",), col


def test_lecturas_concurrentes_se_serializan_por_vehiculo(db, fab, uri):
    """Una segunda conexión espera el bloqueo de fila del vehículo (FOR UPDATE)."""
    import psycopg2
    # Este test necesita COMMIT real (dos conexiones). Usa una patente propia para no chocar con otros.
    v = fab.vehiculo("ZZ999ZZ")
    db.conn.commit()
    try:
        c2 = psycopg2.connect(uri)
        c2.autocommit = False
        cur2 = c2.cursor()
        cur2.execute("set lock_timeout='300ms'")
        db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,10,now() - interval '1 hour','manual')", (str(v),))
        with pytest.raises(psycopg2.errors.LockNotAvailable):
            cur2.execute("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,20,now() - interval '30 minutes','manual')", (str(v),))
        c2.rollback()
        c2.close()
    finally:
        db.conn.rollback()
        # Limpieza de lo confirmado: como superusuario con triggers desactivados solo en esta sesión,
        # para no dejar el vehículo de prueba en la base compartida (la auditoría queda, y es válida).
        limpio = psycopg2.connect(uri)
        limpio.autocommit = True
        c = limpio.cursor()
        c.execute("set session_replication_role = replica")
        c.execute("delete from lecturas_odometro where vehiculo_id=%s", (str(v),))
        c.execute("delete from vehiculos where id=%s", (str(v),))
        limpio.close()
