"""Indicadores: cifras exactas, conciliación con las tablas de origen, límites de mes y permisos."""
from datetime import timedelta
from decimal import Decimal as D

from test_09_distribucion_costos import DIST, categoria, gasto_general

P = ("2025-03-01", "2025-04-01")          # marzo y abril de 2025 = 61 días


def informe(db, desde=P[0], hasta=P[1]):
    """Consulta el informe como un gerente (el informe exige admin o gerente)."""
    if not hasattr(db, "_gerente"):
        db.sistema()
        db._gerente = db.uno("insert into auth.users (id,email) values (gen_random_uuid(),'ger@test.local') returning id")
        db.q("update perfiles set rol='gerente', activo=true where id=%s", (str(db._gerente),))
    db.como(db._gerente)
    filas = db.q("select * from informe_flota(%s,%s)", (desde, hasta))
    nombres = [d.name for d in db.cur.description]
    return {r[1]: dict(zip(nombres, r)) for r in filas}


def antiguo(db, *vehiculos):
    db.sistema()
    for v in vehiculos:
        db.q("update vehiculos set fecha_alta='2025-01-01' where id=%s", (str(v),))


def carga(db, v, fecha, litros, importe, km, lleno, comp):
    return db.uno("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,tanque_lleno,nro_comprobante) "
                  "values (%s,%s,%s,%s,%s,%s,%s,%s) returning id", (str(v), fecha, litros, round(D(importe) / D(litros), 2), importe, km, lleno, comp))


def escenario(db, fab):
    """v1 con combustible, taller, gasto directo y parte de un gasto general; v2 solo con su parte del general."""
    v1 = fab.vehiculo("AAA111"); v2 = fab.vehiculo("BBB222"); antiguo(db, v1, v2)
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,1000,'2025-02-20 12:00+00','manual')", (str(v1),))
    carga(db, v1, "2025-03-05 13:00+00", 40, 40000, 1100, True, "A")
    carga(db, v1, "2025-03-20 13:00+00", 20, 21000, 1300, False, "B")
    carga(db, v1, "2025-04-10 13:00+00", 30, 33000, 1600, True, "C")
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,descripcion,costo_mano_obra,costo_repuestos) "
         "values (%s,'preventivo','cerrada','2025-03-12','2025-03-15','Service',1000,500)", (str(v1),))
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    g = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,vehiculo_id) values ('directo',%s,'2025-03-20',500,'Peaje',%s) returning id",
               (str(categoria(db, "Peaje")), str(v1)))
    db.como(adm, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    gg, _ = gasto_general(db, fab, D("1000.00"), fecha="2025-03-25")
    db.como(adm)
    db.q(DIST, ("r", str(gg), "partes_iguales", "2025-03-01", "2025-03-31", None, True))
    db.sistema()
    return v1, v2, adm


def test_informe_flota_cifras_exactas(db, fab):
    v1, v2, _ = escenario(db, fab)
    r = informe(db)
    a = r["AAA111"]
    assert a["km_recorridos"] == 600                                       # 1.600 − 1.000 (última lectura previa al período)
    assert (a["km_medidos"], a["litros_medidos"], a["km_por_litro"]) == (D("500"), D("50"), D("10.00"))   # 500 km ÷ (20 + 30) L, tanque lleno a lleno
    assert (a["costo_combustible"], a["costo_mantenimiento"], a["costo_gasto_directo"], a["costo_gasto_general"]) == (D("94000"), D("1500"), D("500"), D("500"))
    assert a["costo_total"] == D("96500") and a["costo_por_km"] == D("160.83")
    assert (a["dias_vigente"], a["dias_en_taller"], a["disponibilidad_pct"]) == (61, 4, D("93.4"))      # 12 al 15 de marzo, ambos inclusive
    assert (a["ordenes_cerradas"], a["dias_inmovilizacion_prom"]) == (1, D("3.0"))
    b = r["BBB222"]
    assert (b["km_recorridos"], b["costo_total"], b["costo_gasto_general"]) == (0, D("500.00"), D("500.00"))
    assert b["costo_por_km"] is None and b["km_por_litro"] is None                                         # sin km no hay costo por km
    assert (b["dias_en_taller"], b["disponibilidad_pct"], b["ordenes_cerradas"], b["dias_inmovilizacion_prom"]) == (0, D("100.0"), 0, None)


def test_el_informe_concilia_con_v_costos_y_con_el_detalle(db, fab):
    escenario(db, fab)
    total_informe = sum(f["costo_total"] for f in informe(db).values())
    total_vista = db.uno("select sum(importe) from v_costos where periodo between %s and %s", P)
    total_detalle = db.uno("select sum(importe) from v_costos_detalle where periodo between %s and %s", P)
    assert total_informe == total_vista == total_detalle == D("97000.00")
    # cada importe de la vista aparece en el detalle con el mismo origen (rastreabilidad)
    a = sorted(db.q("select origen_id::text, tipo, importe from v_costos")); b = sorted(db.q("select origen_id::text, tipo, importe from v_costos_detalle"))
    assert a == b and len(a) == 7                                   # 3 cargas + 1 orden + 1 gasto directo + 2 partes del gasto general


def test_limites_de_mes_en_hora_argentina(db, fab):
    v = fab.vehiculo("CCC333"); antiguo(db, v)
    carga(db, v, "2025-05-01 02:30+00", 10, 1000, 100, False, "abril")       # 30/04 23:30 en Argentina → abril
    carga(db, v, "2025-05-01 03:30+00", 20, 2000, 200, False, "mayo")        # 01/05 00:30 en Argentina → mayo
    assert informe(db, "2025-04-01", "2025-04-01")["CCC333"]["costo_combustible"] == D("1000")
    assert informe(db, "2025-05-01", "2025-05-01")["CCC333"]["costo_combustible"] == D("2000")
    assert informe(db, "2025-04-01", "2025-05-01")["CCC333"]["costo_combustible"] == D("3000")


def test_km_recorridos_sin_lectura_previa_usa_la_primera_del_periodo(db, fab):
    v = fab.vehiculo("DDD444"); antiguo(db, v)
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,5000,'2025-03-10 12:00+00','manual')", (str(v),))
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,5400,'2025-03-28 12:00+00','manual')", (str(v),))
    assert informe(db, "2025-03-01", "2025-03-01")["DDD444"]["km_recorridos"] == 400
    assert informe(db, "2025-01-01", "2025-02-01")["DDD444"]["km_recorridos"] == 0           # antes de la primera lectura


def test_disponibilidad_no_cuenta_dos_veces_los_dias_con_ordenes_superpuestas_ni_las_canceladas(db, fab):
    v = fab.vehiculo("EEE555"); antiguo(db, v)
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,descripcion) values (%s,'correctivo','abierta','2025-06-20','Abierta')", (str(v),))
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,descripcion) values (%s,'preventivo','cerrada','2025-06-25','2025-06-27','Dentro')", (str(v),))
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,fecha_egreso,descripcion) values (%s,'correctivo','cancelada','2025-06-01','2025-06-10','Cancelada')", (str(v),))
    f = informe(db, "2025-06-01", "2025-06-01")["EEE555"]
    assert (f["dias_vigente"], f["dias_en_taller"], f["disponibilidad_pct"]) == (30, 11, D("63.3"))   # 20 al 30 de junio; la cancelada no cuenta


def test_vehiculo_dado_de_baja_solo_cuenta_hasta_su_baja(db, fab):
    v = fab.vehiculo("FFF666"); antiguo(db, v)
    db.q("update vehiculos set estado='baja', fecha_baja='2025-03-10' where id=%s", (str(v),))
    assert informe(db, "2025-03-01", "2025-03-01")["FFF666"]["dias_vigente"] == 10
    assert "FFF666" not in informe(db, "2025-04-01", "2025-04-01")                              # ya no existía


def test_periodos_invalidos_se_rechazan(db, fab):
    fab.usuario("admin")
    adm = db.uno("select id from perfiles where rol='admin' limit 1"); db.como(adm)
    for d, h in [("2025-03-15", "2025-04-01"), ("2025-03-01", "2025-04-15"), ("2025-05-01", "2025-03-01"), ("2020-01-01", "2023-01-01"), (None, "2025-03-01")]:
        e = db.savepoint_error("select * from informe_flota(%s,%s)", (d, h))
        assert e is not None and e.pgcode == "23514", (d, h)
    assert db.savepoint_error("select * from informe_flota(%s,%s)", ("2023-01-01", "2025-12-01")) is None   # 36 meses exactos


def test_informe_flota_solo_admin_y_gerente(db, fab):
    us = {r: fab.usuario(r) for r in ("admin", "gerente", "operador", "consulta", "chofer")}
    for rol, ok in [("admin", True), ("gerente", True), ("operador", False), ("consulta", False), ("chofer", False)]:
        db.como(us[rol])
        e = db.savepoint_error("select * from informe_flota('2025-03-01','2025-03-01')")
        assert (e is None) == ok, rol
        if not ok:
            assert e.pgcode == "42501"
    db.como(None, rol="anon")
    assert db.savepoint_error("select * from informe_flota('2025-03-01','2025-03-01')").pgcode == "42501"


def test_novedades_por_chofer(db, fab):
    c1 = fab.chofer(); c2 = fab.chofer(); v = fab.vehiculo("GGG777"); db.sistema()
    db.q("update choferes set apellido='Álvarez', nombre='Ana' where id=%s", (str(c1),))
    ins = ("insert into novedades (vehiculo_id,chofer_id,tipo,descripcion,monto,fecha_hora) values (%s,%s,%s,'x',%s,%s)")
    db.q(ins, (str(v), str(c1), "multa", 85000, "2025-03-10 15:00+00"))
    db.q(ins, (str(v), str(c1), "siniestro", 120000, "2025-03-12 15:00+00"))
    db.q(ins, (str(v), str(c2), "incidente", None, "2025-04-02 15:00+00"))
    db.q(ins, (str(v), str(c2), "falla", 999, "2025-04-03 15:00+00"))                       # una falla no cuenta
    anulada = db.uno(ins + " returning id", (str(v), str(c2), "multa", 5000, "2025-04-04 15:00+00"))
    db.q("update novedades set motivo_anulacion='Cargada por error' where id=%s", (str(anulada),))
    db.q(ins, (str(v), str(c1), "multa", 7000, "2025-06-01 15:00+00"))                      # fuera del período
    adm = fab.usuario("admin"); db.como(adm)
    filas = db.q("select chofer, multas, siniestros, incidentes, monto_total from novedades_por_chofer('2025-03-01','2025-04-01')")
    assert filas == [("Álvarez, Ana", 1, 1, 0, D("205000")), ("Chofer, Test", 0, 0, 1, D("0"))]
    op = fab.usuario("operador"); db.como(op)
    e = db.savepoint_error("select * from novedades_por_chofer('2025-03-01','2025-04-01')")
    assert e is not None and e.pgcode == "42501"


def test_cumplimiento_preventivo(db, fab):
    v1 = fab.vehiculo("HHH801"); v2 = fab.vehiculo("HHH802"); v3 = fab.vehiculo("HHH803"); v4 = fab.vehiculo("HHH804"); db.sistema()
    plan = db.uno("insert into planes_mantenimiento (tipo_vehiculo,tarea,intervalo_dias) values ('funebre','Service',30) returning id")
    regla = db.uno("select id from recordatorio_reglas where tipo_objeto='plan_mantenimiento'")
    def rec(v, hito, estado, ciclo=1):
        db.q("insert into recordatorios (regla_id,entidad_tipo,entidad_id,vehiculo_id,fecha_objetivo,hito,ciclo,estado,dedupe_key) values (%s,'plan_mantenimiento',%s,%s,current_date,%s,%s,%s,%s)",
             (str(regla), str(plan), str(v), hito, ciclo, estado, f"{v}:{hito}:{ciclo}"))
    rec(v1, "D-7", "atendido")                          # resuelto a tiempo
    rec(v2, "VENCIDO", "emitido")                       # venció sin resolverse
    rec(v3, "D-7", "emitido")                           # en curso: no cuenta todavía
    rec(v4, "D-7", "atendido"); rec(v4, "VENCIDO", "atendido")     # se resolvió, pero tarde
    adm = fab.usuario("admin"); db.como(adm)
    mes = db.uno("select date_trunc('month', hoy_ar())::date")
    assert db.q("select a_tiempo, vencidos, cumplimiento_pct from cumplimiento_preventivo(%s,%s)", (mes, mes)) == [(1, 2, D("33.3"))]
    assert db.q("select a_tiempo, vencidos, cumplimiento_pct from cumplimiento_preventivo('2025-01-01','2025-01-01')") == [(0, 0, None)]
    cons = fab.usuario("consulta"); db.como(cons)
    e = db.savepoint_error("select * from cumplimiento_preventivo(%s,%s)", (mes, mes))
    assert e is not None and e.pgcode == "42501"


def test_resumen_operativo_contadores_y_rls(db, fab):
    hoy = db.uno("select hoy_ar()")
    va = fab.vehiculo("RES001"); vb = fab.vehiculo("RES002"); vc = fab.vehiculo("RES003", estado="fuera_de_servicio"); vd = fab.vehiculo("RES004", tanque=60)
    ch_venc = fab.chofer(licencia=(hoy - timedelta(days=5)).isoformat()); fab.chofer(licencia=(hoy + timedelta(days=20)).isoformat()); db.sistema()
    dv = "insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,%s,%s)"
    db.q(dv, (str(va), "seguro", hoy - timedelta(days=1))); db.q(dv, (str(va), "rto", hoy + timedelta(days=10))); db.q(dv, (str(vb), "patente", hoy + timedelta(days=90)))
    db.q("insert into documentos (chofer_id,tipo,vencimiento) values (%s,'libreta_sanitaria',%s)", (str(ch_venc), hoy - timedelta(days=2)))
    db.q("insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,fecha_ingreso,descripcion) values (%s,'correctivo','abierta',current_date,'Taller')", (str(vd),))   # → en taller
    ni = "insert into novedades (vehiculo_id,tipo,severidad,estado,descripcion,resolucion) values (%s,'falla',%s,%s,'x',%s)"
    db.q(ni, (str(va), "critica", "abierta", None)); db.q(ni, (str(va), "baja", "en_proceso", None)); db.q(ni, (str(va), "alta", "resuelta", "ok"))
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    db.q("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) values ('general',%s,'2026-11-10',10,'x')", (str(categoria(db, "Otros")),))
    db.sistema()
    db.q("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,now() - interval '1 hour',80,1000,80000,100,'g')", (str(vb),))   # 80 L > tanque
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,200,now() - interval '10 days','manual')", (str(va),))
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,9000,now() - interval '9 days','manual')", (str(va),))                                              # salto
    campos = ["vehiculos_activos", "vehiculos_en_taller", "vehiculos_fuera_servicio", "ordenes_abiertas", "docs_vencidos", "docs_por_vencer", "licencias_vencidas",
              "licencias_por_vencer", "novedades_abiertas", "novedades_criticas", "gastos_pendientes", "lecturas_a_revisar", "cargas_a_revisar", "servicios_hoy", "servicios_proximos"]
    def resumen(uid):
        db.como(uid)
        return dict(zip(campos, db.q("select * from resumen_operativo()")[0]))
    r = resumen(adm)
    assert r == dict(vehiculos_activos=2, vehiculos_en_taller=1, vehiculos_fuera_servicio=1, ordenes_abiertas=1, docs_vencidos=2, docs_por_vencer=1,
                     licencias_vencidas=1, licencias_por_vencer=1, novedades_abiertas=2, novedades_criticas=1, gastos_pendientes=1, lecturas_a_revisar=1, cargas_a_revisar=1, servicios_hoy=0, servicios_proximos=0)
    # RLS: «consulta» no ve costos/ordenes/cargas ni datos de personas; el chofer sin asignación no ve la flota
    c = resumen(fab.usuario("consulta"))
    assert (c["docs_vencidos"], c["gastos_pendientes"], c["ordenes_abiertas"], c["cargas_a_revisar"], c["vehiculos_activos"]) == (1, 0, 0, 0, 2)
    ch = resumen(fab.usuario("chofer"))
    assert all(v == 0 for v in ch.values())
