"""Vehículos con más de un combustible (nafta + GNC) y cargas que dicen qué se cargó."""

CARGA = ("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,tanque_lleno,combustible) "
         "values (%s, now() - %s::interval, %s, 100, %s, %s, true, %s) returning id")


def dual(db, fab, patente="AN100AA"):
    v = fab.vehiculo(patente, tanque=50); db.sistema()
    db.q("update vehiculos set combustibles=array['gnc','nafta']::tipo_combustible[] where id=%s", (str(v),))
    return v


def test_vehiculo_guarda_varios_combustibles_ordenados_y_el_principal(db, fab):
    v = dual(db, fab)
    assert db.q("select combustibles::text[], combustible::text from vehiculos where id=%s", (str(v),)) == [(["nafta", "gnc"], "nafta")]
    db.q("update vehiculos set combustibles=array['gnc','gnc']::tipo_combustible[] where id=%s", (str(v),))
    assert db.q("select combustibles::text[], combustible::text from vehiculos where id=%s", (str(v),)) == [(["gnc"], "gnc")]


def test_compatibilidad_con_la_columna_combustible(db, fab):
    v = fab.vehiculo("AN200BB"); db.sistema()                  # la fábrica de pruebas solo manda «combustible»
    assert db.uno("select combustibles::text[] from vehiculos where id=%s", (str(v),)) == ["gasoil"]
    db.q("update vehiculos set combustible='nafta' where id=%s", (str(v),))
    assert db.uno("select combustibles::text[] from vehiculos where id=%s", (str(v),)) == ["nafta"]
    e = db.savepoint_error("update vehiculos set combustibles='{}'::tipo_combustible[] where id=%s", (str(v),))
    assert e is None or "combustible" in str(e)                 # vacío: vuelve al principal o se rechaza, nunca queda sin combustible
    assert db.uno("select cardinality(combustibles) from vehiculos where id=%s", (str(v),)) >= 1


def test_carga_de_vehiculo_con_un_solo_combustible_lo_completa_sola(db, fab):
    v = fab.vehiculo("AN300CC"); db.sistema()
    c = db.uno("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km) "
               "values (%s, now() - interval '1 hour', 30, 100, 3000, 100) returning id", (str(v),))
    assert db.uno("select combustible::text from cargas_combustible where id=%s", (str(c),)) == "gasoil"


def test_vehiculo_dual_exige_indicar_el_combustible_y_que_sea_suyo(db, fab):
    v = dual(db, fab)
    e = db.savepoint_error("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km) "
                           "values (%s, now() - interval '1 hour', 30, 100, 3000, 100)", (str(v),))
    assert e is not None and "Indicá qué combustible se cargó: este vehículo usa nafta y GNC" in str(e)
    e = db.savepoint_error(CARGA, (str(v), "1 hour", 30, 3000, 100, "gasoil"))
    assert e is not None and "Este vehículo no usa gasoil" in str(e)
    assert db.uno(CARGA, (str(v), "1 hour", 30, 3000, 100, "nafta"))


def test_gnc_no_se_compara_con_el_tanque_de_litros(db, fab):
    v = dual(db, fab)                                          # tanque de 50 litros
    g = db.uno(CARGA, (str(v), "2 hours", 60, 6000, 100, "gnc"))
    n = db.uno(CARGA, (str(v), "1 hour", 60, 6000, 110, "nafta"))
    assert db.uno("select requiere_revision from cargas_combustible where id=%s", (str(g),)) is False
    assert db.uno("select requiere_revision from cargas_combustible where id=%s", (str(n),)) is True


def test_el_combustible_de_una_carga_no_se_edita(db, fab):
    v = dual(db, fab); c = db.uno(CARGA, (str(v), "1 hour", 30, 3000, 100, "nafta"))
    e = db.savepoint_error("update cargas_combustible set combustible='gnc' where id=%s", (str(c),))
    assert e is not None


def test_rendimiento_por_combustible(db, fab):
    v = dual(db, fab)
    for intervalo, cant, km, comb in (("10 days", 40, 1000, "nafta"), ("9 days", 15, 1100, "gnc"), ("8 days", 12, 1300, "gnc"),
                                      ("7 days", 20, 1500, "nafta")):
        db.uno(CARGA, (str(v), intervalo, cant, cant * 100, km, comb))
    filas = db.q("select combustible::text, km_recorridos, litros::float, km_por_litro::float from v_rendimiento_combustible where vehiculo_id=%s order by fecha_hora", (str(v),))
    # GNC: de 1100 a 1300 (200 km con 12 m³). Nafta: de 1000 a 1500 (500 km con 20 l), sin mezclar las cargas de GNC.
    assert filas == [("gnc", 200, 12, 16.67), ("nafta", 500, 20, 25.00)]


def test_registrar_carga_recibe_el_combustible(db, fab):
    op = fab.usuario("operador"); v = dual(db, fab)
    db.como(op)
    c = db.uno("select registrar_carga('r1', %s, null, now() - interval '1 hour', 20, 100, 2000, 100, false, null, null, null, null, 'gnc')", (str(v),))
    db.sistema()
    assert db.uno("select combustible::text from cargas_combustible where id=%s", (str(c),)) == "gnc"


def test_capacidad_de_gnc_en_m3_y_carga_que_la_supera(db, fab):
    v = dual(db, fab)
    db.q("update vehiculos set capacidad_gnc_m3=15 where id=%s", (str(v),))
    ok = db.uno(CARGA, (str(v), "2 hours", 14, 1400, 100, "gnc"))
    mal = db.uno(CARGA, (str(v), "1 hour", 20, 2000, 110, "gnc"))
    assert db.uno("select requiere_revision from cargas_combustible where id=%s", (str(ok),)) is False
    assert db.q("select requiere_revision, motivo_revision from cargas_combustible where id=%s", (str(mal),)) == \
        [(True, "GNC (20.00 m³) supera la capacidad de GNC del vehículo (15.00 m³)")]


def test_vehiculo_solo_a_gnc_no_necesita_tanque_de_litros_y_el_de_nafta_si(db, fab):
    v = fab.vehiculo("AN400DD", tanque=50); db.sistema()
    db.q("update vehiculos set combustibles='{gnc}'::tipo_combustible[], capacidad_tanque_l=null, capacidad_gnc_m3=15 where id=%s", (str(v),))
    assert db.q("select capacidad_tanque_l, capacidad_gnc_m3::float from vehiculos where id=%s", (str(v),)) == [(None, 15.0)]
    e = db.savepoint_error("update vehiculos set combustibles='{nafta,gnc}'::tipo_combustible[] where id=%s", (str(v),))
    assert e is not None and "vehiculos_capacidad_liquido_ck" in str(e)


def test_al_dejar_de_usar_un_combustible_se_borra_su_capacidad(db, fab):
    v = dual(db, fab)
    db.q("update vehiculos set capacidad_gnc_m3=15 where id=%s", (str(v),))
    db.q("update vehiculos set combustibles='{nafta}'::tipo_combustible[] where id=%s", (str(v),))
    assert db.q("select capacidad_tanque_l::float, capacidad_gnc_m3 from vehiculos where id=%s", (str(v),)) == [(50.0, None)]
