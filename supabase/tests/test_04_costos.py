"""Gastos generales/directos, aprobación, distribución, períodos y mantenimiento."""


def cat(db, nombre):
    return db.uno("select id from categorias_gasto where nombre=%s", (nombre,))


def gasto(db, tipo, categoria, vehiculo=None, importe=1000, fecha="2026-11-10"):
    return db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,vehiculo_id) "
                  "values (%s,%s,%s,%s,'Gasto de prueba',%s) returning id",
                  (tipo, str(categoria), fecha, importe, str(vehiculo) if vehiculo else None))


def test_gasto_general_no_admite_imputacion_directa(db, fab):
    v = fab.vehiculo(); db.sistema()
    e = db.savepoint_error("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,vehiculo_id) "
                           "values ('general',%s,'2026-11-10',100,'x',%s)", (str(cat(db, 'Administración')), str(v)))
    assert e is not None and e.pgcode == "23514"


def test_gasto_directo_exige_vehiculo_o_servicio(db, fab):
    db.sistema()
    e = db.savepoint_error("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) "
                           "values ('directo',%s,'2026-11-10',100,'x')", (str(cat(db, 'Peaje')),))
    assert e is not None and e.pgcode == "23514"


def test_gasto_directo_a_vehiculo_y_directo_a_servicio(db, fab):
    v = fab.vehiculo(); db.sistema()
    gasto(db, "directo", cat(db, "Peaje"), v)
    s = db.uno("insert into servicios_funebres (numero,tipo,inicio) values ('SRV-1','traslado',now()) returning id")
    db.q("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,servicio_id) values ('directo',%s,'2026-11-10',100,'x',%s)",
         (str(cat(db, 'Peaje')), str(s)))
    e = db.savepoint_error("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,servicio_id) "
                           "values ('directo',%s,'2026-11-10',100,'x',gen_random_uuid())", (str(cat(db, 'Peaje')),))
    assert e is not None and e.pgcode == "23503"                      # un servicio inexistente se rechaza


def test_importe_debe_ser_positivo(db, fab):
    db.sistema()
    e = db.savepoint_error("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) "
                           "values ('general',%s,'2026-11-10',0,'x')", (str(cat(db, 'Otros')),))
    assert e is not None and e.pgcode == "23514"


def test_gasto_no_permite_editar_importe_ni_tipo(db, fab):
    db.sistema()
    g = gasto(db, "general", cat(db, "Otros"))
    for col, val in [("importe", 5), ("fecha", "'2026-11-11'"), ("tipo_gasto", "'directo'")]:
        e = db.savepoint_error(f"update gastos set {col}={val} where id=%s", (str(g),))
        assert e is not None and e.pgcode == "23001", col


# ------------------------------- aprobación ---------------------------------
def test_aprobacion_solo_admin_o_gerente_y_no_a_si_mismo(db, fab):
    op = fab.usuario("operador"); ger = fab.usuario("gerente"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    g = gasto(db, "general", cat(db, "Otros"))
    db.como(op, rol=None)
    e = db.savepoint_error("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    assert e is not None and e.pgcode == "42501"
    db.como(ger, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    assert str(db.uno("select aprobado_por from gastos where id=%s", (str(g),))) == str(ger)
    # un gerente no aprueba lo que cargó él mismo, un admin sí
    db.como(ger, rol=None)
    g2 = gasto(db, "general", cat(db, "Otros"))
    e = db.savepoint_error("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g2),))
    assert e is not None and "cargado por usted" in str(e)
    db.como(adm, rol=None)
    g3 = gasto(db, "general", cat(db, "Otros"))
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g3),))


def test_no_se_crea_gasto_ya_aprobado_ni_se_falsifica_aprobador(db, fab):
    adm = fab.usuario("admin"); db.como(adm, rol=None)
    g = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,estado_aprobacion,aprobado_por,aprobado_at) "
               "values ('general',%s,'2026-11-10',100,'x','aprobado',%s,now()) returning id", (str(cat(db, 'Otros')), str(adm)))
    assert db.uno("select estado_aprobacion::text from gastos where id=%s", (str(g),)) == "pendiente"
    e = db.savepoint_error("update gastos set aprobado_por=%s where id=%s", (str(adm), str(g)))
    assert e is not None and e.pgcode == "23001"


# ------------------------------- distribución -------------------------------
def gasto_general_aprobado(db, fab, importe=1000):
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    g = gasto(db, "general", cat(db, "Otros"), importe=importe)
    db.como(adm, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    return g


def distribucion(db, g, v1, v2, i1=500, i2=500, p1=50, p2=50):
    d = db.uno("insert into distribuciones_costo (gasto_id,criterio,periodo_desde,periodo_hasta) "
               "values (%s,'manual','2026-11-01','2026-11-30') returning id", (str(g),))
    db.q("insert into distribucion_costo_items (distribucion_id,vehiculo_id,porcentaje,importe) values (%s,%s,%s,%s),(%s,%s,%s,%s)",
         (str(d), str(v1), p1, i1, str(d), str(v2), p2, i2))
    return d


def test_distribucion_valida_se_confirma_y_queda_bloqueada(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo()
    g = gasto_general_aprobado(db, fab)
    db.sistema()
    d = distribucion(db, g, v1, v2)
    db.q("update distribuciones_costo set confirmada_at=now() where id=%s", (str(d),))
    assert db.uno("select confirmada_at is not null from distribuciones_costo where id=%s", (str(d),)) is True
    e = db.savepoint_error("insert into distribucion_costo_items (distribucion_id,vehiculo_id,porcentaje,importe) values (%s,%s,0,0)",
                           (str(d), str(fab.vehiculo())))
    assert e is not None and e.pgcode == "23001"
    e = db.savepoint_error("update gastos set motivo_anulacion='Anulación de prueba' where id=%s", (str(g),))
    assert e is not None and "distribución confirmada" in str(e)


def test_distribucion_que_no_suma_el_importe_se_rechaza(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo()
    g = gasto_general_aprobado(db, fab)
    db.sistema()
    d = distribucion(db, g, v1, v2, i1=500, i2=400)
    e = db.savepoint_error("update distribuciones_costo set confirmada_at=now() where id=%s", (str(d),))
    assert e is not None and e.pgcode == "23514" and "suma" in str(e)


def test_distribucion_con_porcentajes_que_no_suman_100_se_rechaza(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo()
    g = gasto_general_aprobado(db, fab)
    db.sistema()
    d = distribucion(db, g, v1, v2, p1=50, p2=30)
    e = db.savepoint_error("update distribuciones_costo set confirmada_at=now() where id=%s", (str(d),))
    assert e is not None and "porcentajes" in str(e)


def test_solo_se_distribuyen_gastos_generales(db, fab):
    v = fab.vehiculo(); db.sistema()
    g = gasto(db, "directo", cat(db, "Peaje"), v)
    e = db.savepoint_error("insert into distribuciones_costo (gasto_id,criterio,periodo_desde,periodo_hasta) "
                           "values (%s,'manual','2026-11-01','2026-11-30')", (str(g),))
    assert e is not None and e.pgcode == "23514"


def test_no_se_confirma_distribucion_de_gasto_sin_aprobar(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema()
    g = gasto(db, "general", cat(db, "Otros"))
    d = distribucion(db, g, v1, v2)
    e = db.savepoint_error("update distribuciones_costo set confirmada_at=now() where id=%s", (str(d),))
    assert e is not None and "aprobado" in str(e)


def test_una_sola_distribucion_vigente_por_gasto(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema()
    g = gasto(db, "general", cat(db, "Otros"))
    distribucion(db, g, v1, v2)
    e = db.savepoint_error("insert into distribuciones_costo (gasto_id,criterio,periodo_desde,periodo_hasta) "
                           "values (%s,'manual','2026-11-01','2026-11-30')", (str(g),))
    assert e is not None and e.pgcode == "23505"


# --------------------------- períodos contables -----------------------------
def test_periodo_cerrado_bloquea_gastos_y_reabrir_exige_motivo(db, fab):
    db.sistema()
    db.q("insert into periodos_contables (periodo) values ('2026-10-01')")
    db.q("update periodos_contables set estado='cerrado' where periodo='2026-10-01'")
    e = db.savepoint_error("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) "
                           "values ('general',%s,'2026-10-15',100,'x')", (str(cat(db, 'Otros')),))
    assert e is not None and "cerrado" in str(e)
    gasto(db, "general", cat(db, "Otros"), fecha="2026-11-15")           # otro mes: OK
    e = db.savepoint_error("update periodos_contables set estado='abierto' where periodo='2026-10-01'")
    assert e is not None and e.pgcode == "23514"
    db.q("update periodos_contables set estado='abierto', motivo='Corrección autorizada' where periodo='2026-10-01'")
    gasto(db, "general", cat(db, "Otros"), fecha="2026-10-15")


def test_periodo_debe_ser_primer_dia_de_mes(db, fab):
    db.sistema()
    e = db.savepoint_error("insert into periodos_contables (periodo) values ('2026-10-15')")
    assert e is not None and e.pgcode == "23514"


def test_carga_de_combustible_en_periodo_cerrado_se_rechaza(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("insert into periodos_contables (periodo) values ('2026-09-01')")
    db.q("update periodos_contables set estado='cerrado' where periodo='2026-09-01'")
    e = db.savepoint_error("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km) "
                           "values (%s,'2026-09-10 10:00+00',10,100,1000,10)", (str(v),))
    assert e is not None and "cerrado" in str(e)


# ------------------------------- mantenimiento ------------------------------
def orden(db, v, km=None, estado="abierta", egreso=None):
    return db.uno("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,km,descripcion,costo_mano_obra,costo_repuestos) "
                  "values (%s,'preventivo',%s,current_date,%s,%s,'Service',1000.50,2000.25) returning id",
                  (str(v), estado, egreso, km))


def test_orden_calcula_total_y_pone_vehiculo_en_taller(db, fab):
    v = fab.vehiculo(); db.sistema()
    o = orden(db, v, km=1200)
    assert db.uno("select total from ordenes_mantenimiento where id=%s", (str(o),)) == 3000.75
    assert db.uno("select estado::text from vehiculos where id=%s", (str(v),)) == "en_taller"
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1200


def test_cerrar_la_orden_devuelve_el_vehiculo_a_servicio(db, fab):
    v = fab.vehiculo(); db.sistema()
    o = orden(db, v)
    db.q("update ordenes_mantenimiento set estado='cerrada', fecha_egreso=current_date where id=%s", (str(o),))
    assert db.uno("select estado::text from vehiculos where id=%s", (str(v),)) == "activo"


def test_vehiculo_sigue_en_taller_si_queda_otra_orden_abierta(db, fab):
    v = fab.vehiculo(); db.sistema()
    o1 = orden(db, v); orden(db, v)
    db.q("update ordenes_mantenimiento set estado='cerrada', fecha_egreso=current_date where id=%s", (str(o1),))
    assert db.uno("select estado::text from vehiculos where id=%s", (str(v),)) == "en_taller"


def test_orden_cerrada_exige_fecha_de_egreso_y_no_retrocede(db, fab):
    v = fab.vehiculo(); db.sistema()
    e = db.savepoint_error("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,descripcion) "
                           "values (%s,'correctivo','cerrada',current_date,'x')", (str(v),))
    assert e is not None and e.pgcode == "23514"
    e = db.savepoint_error("insert into ordenes_mantenimiento (vehiculo_id,tipo,fecha_ingreso,fecha_egreso,descripcion) "
                           "values (%s,'correctivo','2026-11-10','2026-11-01','x')", (str(v),))
    assert e is not None and e.pgcode == "23514"


def test_orden_con_km_inconsistente_se_rechaza(db, fab):
    v = fab.vehiculo(); fab.lectura(v, 9000, "now() - interval '3 days'"); db.sistema()
    e = db.savepoint_error("insert into ordenes_mantenimiento (vehiculo_id,tipo,fecha_ingreso,km,descripcion) "
                           "values (%s,'correctivo',current_date,100,'x')", (str(v),))
    assert e is not None and e.pgcode == "23514" and "inconsistente" in str(e)


def test_item_calcula_subtotal(db, fab):
    v = fab.vehiculo(); db.sistema()
    o = orden(db, v)
    i = db.uno("insert into orden_items (orden_id,concepto,cantidad,precio_unitario) values (%s,'Filtro',3,150.333) returning subtotal", (str(o),))
    assert float(i) == 450.99      # cantidad 3 × precio 150.33 (numeric(14,2))
