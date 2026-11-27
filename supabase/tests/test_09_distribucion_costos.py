"""Distribución de gastos generales (exacta al centavo) y conciliación de v_costos."""
from decimal import Decimal as D

DIST = "select distribuir_gasto(%s,%s,%s,%s,%s,%s,%s)"


def categoria(db, nombre):
    return db.uno("select id from categorias_gasto where nombre=%s", (nombre,))


def gasto_general(db, fab, importe, fecha="2026-11-10"):
    """Gasto general aprobado (carga un operador, aprueba un admin)."""
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    g = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) values ('general',%s,%s,%s,'Alquiler') returning id",
               (str(categoria(db, "Otros")), fecha, importe))
    db.como(adm, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    db.sistema()
    return g, adm


def items(db, d):
    return {str(v): (i, p) for v, i, p in db.q("select vehiculo_id, importe, porcentaje from distribucion_costo_items where distribucion_id=%s", (str(d),))}


def test_partes_iguales_reparte_exacto_al_centavo(db, fab):
    vs = [fab.vehiculo() for _ in range(3)]
    g, adm = gasto_general(db, fab, D("1000.00"))
    db.como(adm)
    d = db.uno(DIST, ("r", str(g), "partes_iguales", "2026-11-01", "2026-11-30", None, True))
    imp = sorted(i for i, _ in items(db, d).values())
    assert imp == [D("333.33"), D("333.33"), D("333.34")]
    assert sum(imp) == D("1000.00")
    assert abs(sum(p for _, p in items(db, d).values()) - 100) <= D("0.01")
    assert db.uno("select confirmada_at is not null from distribuciones_costo where id=%s", (str(d),)) is True
    assert len(items(db, d)) == 3 and set(items(db, d)) == {str(v) for v in vs}


def test_reparto_con_muchos_vehiculos_siempre_suma_el_gasto(db, fab):
    for _ in range(7):
        fab.vehiculo()
    g, adm = gasto_general(db, fab, D("12345.67"))
    db.como(adm)
    d = db.uno(DIST, ("r", str(g), "partes_iguales", "2026-11-01", "2026-11-30", None, True))
    assert sum(i for i, _ in items(db, d).values()) == D("12345.67")


def test_por_km_es_proporcional_a_los_km_del_periodo(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); v3 = fab.vehiculo()
    db.sistema()
    for v, a, b in [(v1, 1000, 1100), (v2, 5000, 5300)]:           # 100 km y 300 km dentro de noviembre
        db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,%s,'2026-11-02 12:00+00','manual')", (str(v), a))
        db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,%s,'2026-11-20 12:00+00','manual')", (str(v), b))
    g, adm = gasto_general(db, fab, D("1000.00"))
    db.como(adm)
    d = db.uno(DIST, ("r", str(g), "por_km", "2026-11-01", "2026-11-30", None, True))
    it = items(db, d)
    assert set(it) == {str(v1), str(v2)}                           # v3 no recorrió nada: no participa
    assert (it[str(v1)][0], it[str(v2)][0]) == (D("250.00"), D("750.00"))


def test_por_km_usa_la_ultima_lectura_previa_como_punto_de_partida(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,1000,'2026-10-25 12:00+00','manual')", (str(v),))
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,1400,'2026-11-20 12:00+00','manual')", (str(v),))
    v2 = fab.vehiculo()
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,50,'2026-10-25 12:00+00','manual')", (str(v2),))
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,250,'2026-11-20 12:00+00','manual')", (str(v2),))
    g, adm = gasto_general(db, fab, D("600.00"))
    db.como(adm)
    d = db.uno(DIST, ("r", str(g), "por_km", "2026-11-01", "2026-11-30", None, True))
    assert items(db, d)[str(v)][0] == D("400.00") and items(db, d)[str(v2)][0] == D("200.00")


def test_por_km_sin_kilometros_en_el_periodo_se_rechaza(db, fab):
    fab.vehiculo()
    g, adm = gasto_general(db, fab, D("100.00"))
    db.como(adm)
    e = db.savepoint_error(DIST, ("r", str(g), "por_km", "2026-11-01", "2026-11-30", None, True))
    assert e is not None and e.pgcode == "23514" and "No hay vehículos" in str(e)
    assert db.uno("select count(*) from distribuciones_costo") == 0


def test_manual_valida_que_sume_el_gasto(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo()
    g, adm = gasto_general(db, fab, D("1000.00"))
    db.como(adm)
    mal = '[{"vehiculo_id":"%s","importe":500},{"vehiculo_id":"%s","importe":400}]' % (v1, v2)
    e = db.savepoint_error(DIST, ("r", str(g), "manual", "2026-11-01", "2026-11-30", mal, True))
    assert e is not None and e.pgcode == "23514" and "suma" in str(e)
    bien = '[{"vehiculo_id":"%s","importe":700},{"vehiculo_id":"%s","importe":300}]' % (v1, v2)
    d = db.uno(DIST, ("r", str(g), "manual", "2026-11-01", "2026-11-30", bien, True))
    assert items(db, d)[str(v1)] == (D("700.00"), D("70.0000"))


def test_borrador_sin_confirmar_no_cuenta_en_costos(db, fab):
    fab.vehiculo(); fab.vehiculo()
    g, adm = gasto_general(db, fab, D("1000.00"))
    db.como(adm)
    d = db.uno(DIST, ("r", str(g), "partes_iguales", "2026-11-01", "2026-11-30", None, False))
    assert db.uno("select confirmada_at from distribuciones_costo where id=%s", (str(d),)) is None
    assert db.uno("select count(*) from v_costos where tipo='gasto_general'") == 0


def test_solo_admin_o_gerente_distribuyen_y_solo_gastos_generales(db, fab):
    v = fab.vehiculo()
    g, adm = gasto_general(db, fab, D("100.00"))
    op = fab.usuario("operador")
    db.como(op)
    e = db.savepoint_error(DIST, ("r", str(g), "partes_iguales", "2026-11-01", "2026-11-30", None, True))
    assert e is not None and e.pgcode in ("42501", "P0001")
    db.como(adm)
    gd = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,vehiculo_id) values ('directo',%s,'2026-11-10',50,'Peaje',%s) returning id",
                (str(categoria(db, "Peaje")), str(v)))
    e = db.savepoint_error(DIST, ("r", str(gd), "partes_iguales", "2026-11-01", "2026-11-30", None, True))
    assert e is not None and "Gasto general" in str(e)


def test_distribucion_registra_request_id_en_auditoria(db, fab):
    fab.vehiculo()
    g, adm = gasto_general(db, fab, D("100.00"))
    db.como(adm)
    d = db.uno(DIST, ("req-dist-1", str(g), "partes_iguales", "2026-11-01", "2026-11-30", None, True))
    db.sistema()
    assert db.uno("select count(*) from auditoria where request_id='req-dist-1' and tabla in ('distribuciones_costo','distribucion_costo_items')") >= 2


# ----------------------------- v_costos ---------------------------------------
def test_v_costos_concilia_con_las_tablas_de_origen(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema()
    # combustible 40.000 + 10.000
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,'2026-11-05 15:00+00',40,1000,40000,100,'a')", (str(v1),))
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,'2026-11-06 15:00+00',10,1000,10000,200,'b')", (str(v2),))
    # carga anulada: no cuenta
    c = db.uno("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,'2026-11-07 15:00+00',99,1000,99000,300,'c') returning id", (str(v1),))
    db.q("update cargas_combustible set motivo_anulacion='Duplicada' where id=%s", (str(c),))
    # mantenimiento 3.000,75 (cerrada) y una cancelada que no cuenta
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,descripcion,costo_mano_obra,costo_repuestos) values (%s,'preventivo','cerrada','2026-11-08','2026-11-09','Service',1000.50,2000.25)", (str(v1),))
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,descripcion,costo_mano_obra) values (%s,'correctivo','cancelada','2026-11-08','2026-11-09','Cancelada',777)", (str(v2),))
    # gastos directos: aprobado cuenta, pendiente no
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    ga = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,vehiculo_id) values ('directo',%s,'2026-11-10',500,'Peaje',%s) returning id", (str(categoria(db, 'Peaje')), str(v1)))
    db.q("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,vehiculo_id) values ('directo',%s,'2026-11-10',9999,'Pendiente',%s)", (str(categoria(db, 'Peaje')), str(v1)))
    db.como(adm, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(ga),))
    # gasto general 1.000 distribuido en partes iguales
    g, _ = gasto_general(db, fab, D("1000.00"))
    db.como(adm)
    db.q(DIST, ("r", str(g), "partes_iguales", "2026-11-01", "2026-11-30", None, True))
    db.sistema()

    por_tipo = {t: s for t, s in db.q("select tipo, sum(importe) from v_costos group by tipo")}
    assert por_tipo == {"combustible": D("50000"), "mantenimiento": D("3000.75"), "gasto_directo": D("500"), "gasto_general": D("1000.00")}
    # conciliación: el total de la vista = suma de las fuentes vigentes
    total_vista = db.uno("select sum(importe) from v_costos")
    fuentes = db.uno("""select
        (select coalesce(sum(importe_total),0) from cargas_combustible where anulado_at is null)
      + (select coalesce(sum(total),0) from ordenes_mantenimiento where anulado_at is null and estado<>'cancelada')
      + (select coalesce(sum(importe),0) from gastos where anulado_at is null and tipo_gasto='directo' and vehiculo_id is not null and estado_aprobacion='aprobado')
      + (select coalesce(sum(i.importe),0) from distribucion_costo_items i join distribuciones_costo d on d.id=i.distribucion_id
          where i.anulado_at is null and d.anulado_at is null and d.confirmada_at is not null)""")
    assert total_vista == fuentes == D("54500.75")
    # y cada gasto general distribuido aparece completo
    assert db.uno("select sum(importe) from v_costos where tipo='gasto_general'") == D("1000.00")


def test_v_costos_asigna_el_mes_con_hora_argentina(db, fab):
    v = fab.vehiculo(); db.sistema()
    # 2025-12-01 01:30 UTC = 2025-11-30 22:30 en Argentina → noviembre
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,'2025-12-01 01:30+00',10,100,1000,10,'x')", (str(v),))
    # 2025-12-01 03:30 UTC = 2025-12-01 00:30 en Argentina → diciembre
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,'2025-12-01 03:30+00',10,100,1000,20,'y')", (str(v),))
    r = sorted(str(p) for (p,) in db.q("select periodo from v_costos where vehiculo_id=%s", (str(v),)))
    assert r == ["2025-11-01", "2025-12-01"]


def test_v_costos_respeta_rls_consulta_no_ve_costos(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,'2026-11-05 15:00+00',10,100,1000,10,'x')", (str(v),))
    cons = fab.usuario("consulta"); ger = fab.usuario("gerente")
    db.como(cons)
    assert db.uno("select count(*) from v_costos") == 0
    db.como(ger)
    assert db.uno("select count(*) from v_costos") == 1
