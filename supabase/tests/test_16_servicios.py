"""Servicios fúnebres: reglas de estado, vínculos, permisos, costos por servicio y distribución exacta."""
from decimal import Decimal as D

from test_09_distribucion_costos import categoria, gasto_general

HOY_AR = "(now() at time zone 'America/Argentina/Buenos_Aires')::date"


def servicio(db, numero, inicio="2026-11-01 11:00+00", tipo="traslado", **extra):
    db.sistema()
    cols = ["numero", "tipo", "inicio"] + list(extra)
    vals = [numero, tipo, inicio] + list(extra.values())
    return db.uno(f"insert into servicios_funebres ({', '.join(cols)}) values ({', '.join(['%s'] * len(cols))}) returning id", tuple(vals))


def estado(db, s):
    return db.uno("select estado::text from servicios_funebres where id=%s", (str(s),))


def asignar(db, v, ch, s, inicio, estado="programada", ki=None, fin=None, kf=None):
    db.sistema()
    return db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,fin,estado,km_inicio,km_fin,servicio_id) values (%s,%s,'servicio',%s,%s,%s,%s,%s,%s) returning id",
                  (str(v), str(ch), inicio, fin, estado, ki, kf, str(s)))


def servicio_realizado(db, fab, numero, v, ch, inicio, fin, km_ini, km_fin, inicio_servicio=None):
    """Asignación iniciada y cerrada, y servicio finalizado: 1 vehículo, km_fin − km_ini recorridos."""
    s = servicio(db, numero, inicio_servicio or inicio)
    a = asignar(db, v, ch, s, inicio, "en_curso", km_ini)
    db.q("update asignaciones set estado='cerrada', fin=%s, km_fin=%s where id=%s", (fin, km_fin, str(a)))
    db.q("update servicios_funebres set estado='en_curso' where id=%s", (str(s),))
    db.q("update servicios_funebres set estado='finalizado', fin=%s where id=%s", (fin, str(s)))
    return s, a


def carga(db, v, fecha, importe, km, comp):
    db.sistema()
    return db.uno("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km,nro_comprobante) values (%s,%s,10,%s,%s,%s,%s) returning id",
                  (str(v), fecha, round(D(importe) / 10, 2), importe, km, comp))


def como_gerente(db):
    if not hasattr(db, "_ger"):
        db.sistema()
        db._ger = db.uno("insert into auth.users (id,email) values (gen_random_uuid(),'ger@test.local') returning id")
        db.q("update perfiles set rol='gerente', activo=true where id=%s", (str(db._ger),))
    db.como(db._ger)


# --------------------------------- restricciones ----------------------------------
def test_numero_en_mayusculas_unico_entre_vigentes_y_se_libera_al_anular(db):
    s = servicio(db, "SRV-2027-0001")
    for malo in ("srv-1", "-X", "A", "SRV 1", "X" * 31):
        e = db.savepoint_error("insert into servicios_funebres (numero,tipo,inicio) values (%s,'traslado',now())", (malo,))
        assert e is not None and e.pgcode == "23514", malo
    e = db.savepoint_error("insert into servicios_funebres (numero,tipo,inicio) values ('SRV-2027-0001','otro',now())")
    assert e is not None and e.pgcode == "23505"
    db.q("update servicios_funebres set motivo_anulacion='Cargado por error' where id=%s", (str(s),))
    servicio(db, "SRV-2027-0001")                                        # el número vuelve a estar disponible


def test_fechas_coherentes_y_el_numero_no_se_edita(db):
    s = servicio(db, "SRV-A1")
    e = db.savepoint_error("insert into servicios_funebres (numero,tipo,inicio,fin) values ('SRV-A2','otro','2026-11-01 10:00+00','2026-11-01 09:00+00')")
    assert e is not None and e.pgcode == "23514"
    e = db.savepoint_error("update servicios_funebres set numero='SRV-OTRO' where id=%s", (str(s),))
    assert e is not None and e.pgcode == "23001"


def test_siempre_nace_programado(db):
    s = servicio(db, "SRV-B1", estado="finalizado")
    assert estado(db, s) == "programado"


def test_la_tabla_no_tiene_campos_de_datos_personales(db):
    cols = {c for (c,) in db.q("select column_name from information_schema.columns where table_name='servicios_funebres'")}
    prohibidos = {"nombre", "apellido", "dni", "fallecido", "familiar", "familia", "contacto", "telefono", "domicilio"}
    assert not {c for c in cols if any(p in c for p in prohibidos)}, cols


# ------------------------------------ estados ------------------------------------
def test_transiciones_de_estado(db):
    s = servicio(db, "SRV-C1")
    e = db.savepoint_error("update servicios_funebres set estado='finalizado', fin='2026-11-01 15:00+00' where id=%s", (str(s),))
    assert e is not None and e.pgcode == "23514" and "no permitida" in str(e)
    db.q("update servicios_funebres set estado='en_curso' where id=%s", (str(s),))
    e = db.savepoint_error("update servicios_funebres set estado='programado' where id=%s", (str(s),))
    assert e is not None and e.pgcode == "23514"
    e = db.savepoint_error("update servicios_funebres set estado='finalizado' where id=%s", (str(s),))
    assert e is not None and e.pgcode == "23514"                          # sin hora de fin
    db.q("update servicios_funebres set estado='finalizado', fin='2026-11-01 15:00+00' where id=%s", (str(s),))
    assert estado(db, s) == "finalizado"


def test_un_servicio_cerrado_solo_puede_anularse(db):
    s = servicio(db, "SRV-D1")
    db.q("update servicios_funebres set estado='cancelado' where id=%s", (str(s),))
    for sql in ("update servicios_funebres set destino='X' where id=%s", "update servicios_funebres set estado='en_curso' where id=%s"):
        e = db.savepoint_error(sql, (str(s),))
        assert e is not None and e.pgcode == "23001", sql
    db.q("update servicios_funebres set motivo_anulacion='Duplicado' where id=%s", (str(s),))


def test_cancelar_cancela_lo_programado_y_no_se_puede_con_asignaciones_en_curso(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); ch1 = fab.chofer(); ch2 = fab.chofer()
    s = servicio(db, "SRV-E1")
    prog = asignar(db, v1, ch1, s, "2030-01-01 10:00+00")
    en_curso = asignar(db, v2, ch2, s, "2026-11-01 10:00+00", "en_curso", 100)
    db.q("update servicios_funebres set estado='en_curso' where id=%s", (str(s),))
    for nuevo in ("cancelado", "finalizado"):
        e = db.savepoint_error("update servicios_funebres set estado=%s, fin='2026-11-01 12:00+00' where id=%s", (nuevo, str(s)))
        assert e is not None and e.pgcode == "23514" and "asignaciones en curso" in str(e)
    db.q("update asignaciones set estado='cerrada', fin='2026-11-01 12:00+00', km_fin=150 where id=%s", (str(en_curso),))
    db.q("update servicios_funebres set estado='cancelado' where id=%s", (str(s),))
    assert db.uno("select estado::text from asignaciones where id=%s", (str(prog),)) == "cancelada"       # liberó vehículo y chofer
    assert db.uno("select estado::text from asignaciones where id=%s", (str(en_curso),)) == "cerrada"      # lo ya hecho se conserva


def test_no_se_asigna_a_servicios_cerrados_ni_inexistentes(db, fab):
    v = fab.vehiculo(); ch = fab.chofer()
    s = servicio(db, "SRV-F1")
    db.q("update servicios_funebres set estado='cancelado' where id=%s", (str(s),))
    e = db.savepoint_error("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,servicio_id) values (%s,%s,'servicio','2030-01-01 10:00+00','programada',%s)", (str(v), str(ch), str(s)))
    assert e is not None and e.pgcode == "23514" and "no admite asignaciones" in str(e)
    e = db.savepoint_error("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,servicio_id) values (%s,%s,'servicio','2030-01-01 10:00+00','programada',gen_random_uuid())", (str(v), str(ch)))
    assert e is not None and e.pgcode == "23514" and "inexistente" in str(e)      # lo ataja el trigger con un mensaje claro (la FK queda de respaldo)
    s2 = servicio(db, "SRV-F2")
    db.q("update servicios_funebres set motivo_anulacion='Error' where id=%s", (str(s2),))
    e = db.savepoint_error("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,servicio_id) values (%s,%s,'servicio','2030-01-01 10:00+00','programada',%s)", (str(v), str(ch), str(s2)))
    assert e is not None and e.pgcode == "23514"


def test_un_servicio_puede_usar_varios_vehiculos_a_la_vez(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); ch1 = fab.chofer(); ch2 = fab.chofer()
    s = servicio(db, "SRV-G1")
    asignar(db, v1, ch1, s, "2030-01-01 10:00+00", fin="2030-01-01 14:00+00")                # coche fúnebre
    asignar(db, v2, ch2, s, "2030-01-01 10:00+00", fin="2030-01-01 14:00+00")                # acompañamiento
    assert db.uno("select count(*) from asignaciones where servicio_id=%s", (str(s),)) == 2


# ------------------------------------- RLS -------------------------------------------
def test_permisos_por_rol(db, fab):
    us = {r: fab.usuario(r) for r in ("admin", "gerente", "operador", "consulta")}
    uch = fab.usuario("chofer"); otro = fab.usuario("chofer")
    v = fab.vehiculo(); ch = fab.chofer(uch); fab.chofer(otro)
    s1 = servicio(db, "SRV-H1"); servicio(db, "SRV-H2")
    asignar(db, v, ch, s1, "2030-01-01 10:00+00")
    ins = "insert into servicios_funebres (numero,tipo,inicio) values (%s,'otro',now())"
    for rol, ok in (("admin", True), ("operador", True), ("gerente", False), ("consulta", False)):
        db.como(us[rol]); n = f"SRV-X{rol[:2].upper()}"
        assert (db.savepoint_error(ins, (n,)) is None) == ok, rol
    for rol in ("admin", "gerente", "operador", "consulta"):
        db.como(us[rol]); assert db.uno("select count(*) from servicios_funebres") >= 2, rol
    db.como(uch); assert [r[0] for r in db.q("select numero from servicios_funebres")] == ["SRV-H1"]       # solo el suyo
    db.como(otro); assert db.uno("select count(*) from servicios_funebres") == 0
    db.como(None, rol="anon"); assert db.savepoint_error("select * from servicios_funebres").pgcode == "42501"
    db.como(us["admin"]); assert db.savepoint_error("delete from servicios_funebres").pgcode == "42501"


def test_la_auditoria_registra_el_servicio(db, fab):
    adm = fab.usuario("admin"); db.como(adm, rol=None)
    db.q("insert into servicios_funebres (numero,tipo,inicio) values ('SRV-AUD','otro',now())")
    db.sistema()
    assert db.uno("select count(*) from auditoria where tabla='servicios_funebres' and datos_despues->>'numero'='SRV-AUD'") == 1


# ------------------------------- costos por servicio -----------------------------------
def escenario(db, fab):
    v1 = fab.vehiculo("SRV001"); v2 = fab.vehiculo("SRV002"); ch1 = fab.chofer(); ch2 = fab.chofer()
    carga(db, v1, "2026-10-31 12:00+00", 3000, 900, "antes")                                   # antes de la asignación: no es del servicio
    s1 = servicio(db, "SRV-S1", "2026-11-01 11:00+00")
    a1 = asignar(db, v1, ch1, s1, "2026-11-01 11:00+00", "en_curso", 1000)
    carga(db, v1, "2026-11-01 12:00+00", 10000, 1050, "durante")                               # durante: es del servicio
    db.q("update asignaciones set estado='cerrada', fin='2026-11-01 21:00+00', km_fin=1100 where id=%s", (str(a1),))
    carga(db, v1, "2026-11-01 23:00+00", 5000, 1150, "despues")                                # después: no
    db.q("update servicios_funebres set estado='en_curso' where id=%s", (str(s1),))
    db.q("update servicios_funebres set estado='finalizado', fin='2026-11-01 21:00+00' where id=%s", (str(s1),))
    s2, _ = servicio_realizado(db, fab, "SRV-S2", v2, ch2, "2026-11-03 11:00+00", "2026-11-03 19:00+00", 5000, 5300)
    return v1, v2, s1, s2


def test_el_combustible_se_atribuye_solo_a_la_asignacion_que_lo_cubre(db, fab):
    v1, v2, s1, s2 = escenario(db, fab)
    filas = db.q("select servicio_id::text, importe from v_costos_servicio_detalle where tipo='combustible'")
    assert filas == [(str(s1), D("10000"))]


def test_asignaciones_programadas_o_canceladas_no_atribuyen_combustible(db, fab):
    v = fab.vehiculo(); ch = fab.chofer(); s = servicio(db, "SRV-P1", "2026-11-01 11:00+00")
    a = asignar(db, v, ch, s, "2026-11-01 11:00+00")                                            # programada con inicio pasado
    carga(db, v, "2026-11-01 12:00+00", 1000, 100, "x")
    assert db.uno("select count(*) from v_costos_servicio_detalle where tipo='combustible'") == 0
    db.q("update asignaciones set estado='cancelada' where id=%s", (str(a),))
    assert db.uno("select count(*) from v_costos_servicio_detalle where tipo='combustible'") == 0


def test_gasto_directo_al_servicio_solo_si_esta_aprobado(db, fab):
    v1, v2, s1, s2 = escenario(db, fab)
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    ok = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,servicio_id) values ('directo',%s,'2026-11-01',2500,'Viáticos',%s) returning id", (str(categoria(db, "Peaje")), str(s1)))
    db.q("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,servicio_id) values ('directo',%s,'2026-11-01',700,'Pendiente',%s)", (str(categoria(db, "Peaje")), str(s1)))
    db.como(adm, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(ok),))
    db.sistema()
    assert db.q("select servicio_id::text, importe from v_costos_servicio_detalle where tipo='gasto_directo'") == [(str(s1), D("2500"))]
    # un gasto directo solo de servicio no aparece en los costos por vehículo (no tiene vehículo)
    assert db.uno("select count(*) from v_costos where tipo='gasto_directo'") == 0


def test_distribucion_a_servicios_exacta_al_centavo_y_por_km(db, fab):
    for i in range(3):
        v = fab.vehiculo(); ch = fab.chofer(); servicio_realizado(db, fab, f"SRV-D{i}", v, ch, f"2026-11-0{i + 1} 11:00+00", f"2026-11-0{i + 1} 19:00+00", 100, 100 + 100 * (i + 1))
    g, adm = gasto_general(db, fab, D("1000.00"), fecha="2026-11-10")
    db.como(adm)
    d = db.uno("select distribuir_gasto_servicios('r',%s,'partes_iguales','2026-11-01','2026-11-30',true)", (str(g),))
    imp = sorted(i for (i,) in db.q("select importe from distribucion_costo_items where distribucion_id=%s", (str(d),)))
    assert imp == [D("333.33"), D("333.33"), D("333.34")] and sum(imp) == D("1000.00")
    assert db.uno("select destino from distribuciones_costo where id=%s", (str(d),)) == "servicios"
    db.q("update distribuciones_costo set motivo_anulacion='Rehacer por km' where id=%s", (str(d),))
    d2 = db.uno("select distribuir_gasto_servicios('r',%s,'por_km','2026-11-01','2026-11-30',true)", (str(g),))
    assert sorted(i for (i,) in db.q("select importe from distribucion_costo_items where distribucion_id=%s and anulado_at is null", (str(d2),))) == [D("166.67"), D("333.33"), D("500.00")]


def test_distribucion_a_servicios_validaciones_y_permisos(db, fab):
    g, adm = gasto_general(db, fab, D("100.00"), fecha="2026-11-10")
    db.como(adm)
    e = db.savepoint_error("select distribuir_gasto_servicios('r',%s,'partes_iguales','2026-11-01','2026-11-30',true)", (str(g),))
    assert e is not None and e.pgcode == "23514" and "No hay servicios" in str(e)             # ningún servicio finalizado en el período
    e = db.savepoint_error("select distribuir_gasto_servicios('r',%s,'manual','2026-11-01','2026-11-30',true)", (str(g),))
    assert e is not None and e.pgcode == "23514"
    op = fab.usuario("operador"); db.como(op)
    e = db.savepoint_error("select distribuir_gasto_servicios('r',%s,'partes_iguales','2026-11-01','2026-11-30',true)", (str(g),))
    assert e is not None and e.pgcode in ("42501", "P0001")


def test_un_gasto_general_va_a_vehiculos_o_a_servicios_pero_no_a_ambos(db, fab):
    v = fab.vehiculo(); ch = fab.chofer(); servicio_realizado(db, fab, "SRV-U1", v, ch, "2026-11-01 11:00+00", "2026-11-01 19:00+00", 100, 200)
    g, adm = gasto_general(db, fab, D("500.00"), fecha="2026-11-10")
    db.sistema(); db.q("update vehiculos set fecha_alta='2026-01-01'")
    db.como(adm)
    db.q("select distribuir_gasto_servicios('r',%s,'partes_iguales','2026-11-01','2026-11-30',true)", (str(g),))
    e = db.savepoint_error("select distribuir_gasto('r',%s,'partes_iguales','2026-11-01','2026-11-30',null,true)", (str(g),))
    assert e is not None and e.pgcode == "23505"                                             # ya tiene su distribución vigente
    db.sistema()
    assert db.uno("select count(*) from v_costos where tipo='gasto_general'") == 0           # lo de servicios no ensucia los costos por vehículo
    assert db.uno("select sum(importe) from v_costos_servicio_detalle where tipo='gasto_general'") == D("500.00")


def test_un_item_de_vehiculo_no_entra_en_una_distribucion_a_servicios(db, fab):
    v = fab.vehiculo(); ch = fab.chofer(); servicio_realizado(db, fab, "SRV-W1", v, ch, "2026-11-01 11:00+00", "2026-11-01 19:00+00", 100, 200)
    g, adm = gasto_general(db, fab, D("100.00"), fecha="2026-11-10")
    db.sistema()
    d = db.uno("insert into distribuciones_costo (gasto_id,criterio,periodo_desde,periodo_hasta,destino) values (%s,'manual','2026-11-01','2026-11-30','servicios') returning id", (str(g),))
    e = db.savepoint_error("insert into distribucion_costo_items (distribucion_id,vehiculo_id,porcentaje,importe) values (%s,%s,100,100)", (str(d), str(v)))
    assert e is not None and e.pgcode == "23514"
    e = db.savepoint_error("insert into distribucion_costo_items (distribucion_id,porcentaje,importe) values (%s,100,100)", (str(d),))
    assert e is not None and e.pgcode == "23514"                                             # debe indicar vehículo o servicio


def test_los_costos_por_vehiculo_no_cambiaron(db, fab):
    """v_costos sigue conciliando exacto después de agregar el destino «servicios»."""
    v1, v2, s1, s2 = escenario(db, fab)
    assert db.uno("select sum(importe) from v_costos") == db.uno("select sum(importe) from v_costos_detalle") == D("18000")      # 3.000 + 10.000 + 5.000 de v1 (+0 de v2)


# --------------------------------- informe de servicios ---------------------------------
def informe(db, desde="2026-11-01", hasta="2026-11-01"):
    como_gerente(db)
    filas = db.q("select * from informe_servicios(%s,%s)", (desde, hasta))
    n = [d.name for d in db.cur.description]
    return {r[1]: dict(zip(n, r)) for r in filas}


def test_informe_de_servicios_con_cifras_exactas_y_conciliacion(db, fab):
    v1, v2, s1, s2 = escenario(db, fab)
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op, rol=None)
    g = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion,servicio_id) values ('directo',%s,'2026-11-01',2500,'Viáticos',%s) returning id", (str(categoria(db, "Peaje")), str(s1)))
    db.como(adm, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    gg, _ = gasto_general(db, fab, D("1000.00"), fecha="2026-11-10")
    db.como(adm)
    db.q("select distribuir_gasto_servicios('r',%s,'por_km','2026-11-01','2026-11-30',true)", (str(gg),))      # S1 100 km, S2 300 km → 250 / 750
    r = informe(db)
    a, b = r["SRV-S1"], r["SRV-S2"]
    assert (a["vehiculos_usados"], a["km_recorridos"], a["horas"], a["estado"]) == (1, 100, D("10.0"), "finalizado")
    assert (a["costo_combustible"], a["costo_gasto_directo"], a["costo_gasto_general"]) == (D("10000"), D("2500"), D("250.00"))
    assert a["costo_total"] == D("12750.00") and a["costo_por_km"] == D("127.50")
    assert (b["km_recorridos"], b["costo_combustible"], b["costo_gasto_directo"], b["costo_gasto_general"], b["costo_total"]) == (300, D("0"), D("0"), D("750.00"), D("750.00"))
    assert b["costo_por_km"] == D("2.50") and b["horas"] == D("8.0")
    # conciliación: informe = detalle (rastreable) y el general distribuido suma exactamente el gasto
    assert sum(f["costo_total"] for f in r.values()) == db.uno("select sum(importe) from v_costos_servicio_detalle") == D("13500.00")
    assert D("250.00") + D("750.00") == D("1000.00")


def test_informe_de_servicios_periodo_anulados_y_sin_km(db, fab):
    v = fab.vehiculo(); ch = fab.chofer()
    servicio(db, "SRV-OCT", "2026-10-15 15:00+00"); anul = servicio(db, "SRV-ANU", "2026-11-05 15:00+00"); servicio(db, "SRV-NOV", "2026-11-06 15:00+00")
    db.q("update servicios_funebres set motivo_anulacion='Error' where id=%s", (str(anul),))
    assert set(informe(db, "2026-11-01", "2026-11-01")) == {"SRV-NOV"}                         # el anulado y el de octubre no entran
    assert set(informe(db, "2026-10-01", "2026-11-01")) == {"SRV-OCT", "SRV-NOV"}
    f = informe(db, "2026-11-01", "2026-11-01")["SRV-NOV"]
    assert (f["km_recorridos"], f["vehiculos_usados"], f["costo_total"], f["costo_por_km"], f["horas"]) == (0, 0, D("0"), None, None)


def test_informe_de_servicios_permisos_y_periodo(db, fab):
    us = {r: fab.usuario(r) for r in ("admin", "gerente", "operador", "consulta", "chofer")}
    for rol, ok in (("admin", True), ("gerente", True), ("operador", False), ("consulta", False), ("chofer", False)):
        db.como(us[rol])
        e = db.savepoint_error("select * from informe_servicios('2026-11-01','2026-11-01')")
        assert (e is None) == ok, rol
    db.como(us["admin"], aal="aal1")
    assert db.savepoint_error("select * from informe_servicios('2026-11-01','2026-11-01')").pgcode == "42501"    # sin MFA, no
    db.como(us["admin"])
    for d, h in (("2026-11-15", "2026-11-01"), ("2026-12-01", "2026-11-01"), ("2020-01-01", "2023-06-01"), (None, "2026-11-01")):
        assert db.savepoint_error("select * from informe_servicios(%s,%s)", (d, h)).pgcode == "23514"


# ------------------------------------- tablero --------------------------------------
def test_resumen_cuenta_servicios_de_hoy_y_de_los_proximos_siete_dias(db, fab):
    db.sistema()
    def en(dias, hora="12:00"):
        return db.uno(f"select (({HOY_AR} + %s)::timestamp + time '{hora}') at time zone 'America/Argentina/Buenos_Aires'", (dias,))
    servicio(db, "SRV-HOY", en(0)); servicio(db, "SRV-M1", en(1)); servicio(db, "SRV-M7", en(7)); servicio(db, "SRV-M8", en(8))
    cancel = servicio(db, "SRV-CAN", en(0)); db.q("update servicios_funebres set estado='cancelado' where id=%s", (str(cancel),))
    anul = servicio(db, "SRV-ANU", en(2)); db.q("update servicios_funebres set motivo_anulacion='Error' where id=%s", (str(anul),))
    adm = fab.usuario("admin"); db.como(adm)
    r = db.q("select servicios_hoy, servicios_proximos from resumen_operativo()")[0]
    assert r == (1, 2)                                                                          # hoy: 1 · mañana y en 7 días: 2
