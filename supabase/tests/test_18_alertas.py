"""Alertas operativas: avisos al instante (triggers) y comprobaciones diarias (generar_alertas)."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

AR = ZoneInfo("America/Argentina/Buenos_Aires")
AHORA = datetime.now(AR)
HOY = AHORA.date()
GEN = "select generar_alertas(%s)"


def avisos(db, usuario, tipo=None):
    cond = "and tipo=%s" if tipo else ""
    params = (str(usuario), tipo) if tipo else (str(usuario),)
    return db.q(f"select titulo, urgente, leida_at is not null, link from notificaciones where usuario_id=%s {cond} order by creado_at, titulo", params)


def cat(db):
    return db.uno("select id from categorias_gasto where nombre='Otros'")


def gasto(db, importe=12345.5):
    return db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) values ('general',%s,%s,%s,'Prueba') returning id",
                  (str(cat(db)), HOY, importe))


# ------------------------------- formatos -------------------------------------
def test_formatos_argentinos(db):
    assert db.uno("select pesos(1234567.5)") == "$ 1.234.567,50"
    assert db.uno("select pesos(0)") == "$ 0,00"
    assert db.uno("select miles(154000)") == "154.000"


# ------------------------------- novedades ------------------------------------
def test_novedad_critica_avisa_a_jefes_y_operador_pero_no_a_quien_la_carga(db, fab):
    adm = fab.usuario("admin"); ger = fab.usuario("gerente"); op = fab.usuario("operador"); con = fab.usuario("consulta")
    v = fab.vehiculo("AB123CD")
    db.como(op, rol=None)
    n = db.uno("insert into novedades (vehiculo_id,tipo,severidad,descripcion) values (%s,'siniestro','critica','Choque leve') returning id", (str(v),))
    db.sistema()
    titulo, urgente, leida, link = avisos(db, adm, "novedad")[0]
    assert titulo == "Novedad crítica en AB123CD: siniestro" and urgente and not leida and link == f"/novedades/{n}"
    assert len(avisos(db, ger)) == 1
    assert avisos(db, op) == [] and avisos(db, con) == []
    # Al resolverla, el aviso deja de contar como no leído.
    db.q("update novedades set estado='resuelta', resolucion='Reparado' where id=%s", (str(n),))
    assert avisos(db, adm)[0][2] is True


def test_novedad_leve_solo_avisa_si_la_reporta_un_chofer(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador"); chu = fab.usuario("chofer")
    v = fab.vehiculo("AC456EF"); ch = fab.chofer(perfil_id=chu)
    db.como(op, rol=None)
    db.q("insert into novedades (vehiculo_id,tipo,severidad,descripcion) values (%s,'falla','media','Ruido')", (str(v),))
    db.sistema()
    assert avisos(db, adm) == []
    db.como(chu, rol=None)
    db.q("insert into novedades (vehiculo_id,chofer_id,tipo,severidad,descripcion) values (%s,%s,'falla','baja','Luz quemada')", (str(v), str(ch)))
    db.sistema()
    assert [a[0] for a in avisos(db, adm)] == ["Un chofer reportó una novedad en AC456EF: falla"]
    assert len(avisos(db, op)) == 1


def test_subir_la_severidad_avisa_una_sola_vez(db, fab):
    adm = fab.usuario("admin"); v = fab.vehiculo("AD789GH"); db.sistema()
    n = db.uno("insert into novedades (vehiculo_id,tipo,severidad,descripcion) values (%s,'falla','media','x') returning id", (str(v),))
    assert avisos(db, adm) == []
    db.q("update novedades set severidad='alta' where id=%s", (str(n),))
    db.q("update novedades set descripcion='y' where id=%s", (str(n),))
    assert [a[0] for a in avisos(db, adm)] == ["Novedad de severidad alta en AD789GH: falla"]


# ------------------------------- gastos ---------------------------------------
def test_gasto_pendiente_avisa_a_aprobadores_y_el_resultado_a_quien_lo_cargo(db, fab):
    adm = fab.usuario("admin"); ger = fab.usuario("gerente"); op = fab.usuario("operador")
    db.como(op, rol=None)
    g = gasto(db)
    db.sistema()
    assert avisos(db, ger)[0][0] == "Hay un gasto para aprobar: Otros por $ 12.345,50"
    assert len(avisos(db, adm)) == 1 and avisos(db, op) == []
    db.como(ger, rol=None)
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g),))
    db.sistema()
    assert [a[0] for a in avisos(db, op)] == ["Aprobaron tu gasto de Otros por $ 12.345,50"]
    # El «para aprobar» queda leído para todos: ya no hay nada que hacer.
    assert avisos(db, adm)[0][2] is True and avisos(db, ger)[0][2] is True


def test_gasto_rechazado_avisa_y_el_propio_aprobador_no_recibe_nada(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador")
    db.como(op, rol=None); g = gasto(db, 500)
    db.como(adm, rol=None); db.q("update gastos set estado_aprobacion='rechazado' where id=%s", (str(g),))
    db.sistema()
    assert avisos(db, op)[0][0] == "Rechazaron tu gasto de Otros por $ 500,00"
    db.como(adm, rol=None); g2 = gasto(db, 700)              # el admin carga y aprueba lo suyo
    db.q("update gastos set estado_aprobacion='aprobado' where id=%s", (str(g2),))
    db.sistema()
    assert all("700" not in a[0] for a in avisos(db, adm))


# ------------------------------- combustible y km -----------------------------
def test_carga_para_revisar_avisa_una_vez_y_no_duplica_con_la_lectura(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador"); ger = fab.usuario("gerente")
    v = fab.vehiculo("AE111AA"); fab.lectura(v, 1000, "now() - interval '1 day'")
    db.sistema()
    c = db.uno("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km) "
               "values (%s, now() - interval '30 minutes', 40, 1000, 40000, 9000) returning id", (str(v),))
    assert db.uno("select requiere_revision from cargas_combustible where id=%s", (str(c),)) is True
    assert [a[0].startswith("Revisá la carga de combustible de AE111AA") for a in avisos(db, adm)] == [True]
    assert len(avisos(db, op)) == 1 and avisos(db, ger) == []
    db.q("update cargas_combustible set requiere_revision=false where id=%s", (str(c),))
    assert avisos(db, adm)[0][2] is True


def test_lectura_manual_rara_avisa(db, fab):
    adm = fab.usuario("admin"); v = fab.vehiculo("AF222BB")
    fab.lectura(v, 1000, "now() - interval '1 day'"); fab.lectura(v, 50000)
    assert [a[0] for a in avisos(db, adm, "kilometraje")] == ["Revisá el kilometraje cargado en AF222BB (50.000 km)"]


# ------------------------------- asignaciones ---------------------------------
def test_asignacion_nueva_y_cancelada_avisan_al_chofer(db, fab):
    op = fab.usuario("operador"); chu = fab.usuario("chofer"); otro = fab.usuario("chofer")
    v = fab.vehiculo("AG333CC"); ch = fab.chofer(perfil_id=chu)
    db.como(op, rol=None)
    a = db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado) values (%s,%s,'traslado',now() + interval '1 day','programada') returning id",
               (str(v), str(ch)))
    db.sistema()
    titulo, urgente, _, link = avisos(db, chu)[0]
    assert titulo.startswith("Te asignaron AG333CC para el ") and not urgente and link == f"/asignaciones/{a}"
    assert avisos(db, otro) == [] and avisos(db, op) == []
    db.como(op, rol=None); db.q("update asignaciones set estado='cancelada' where id=%s", (str(a),)); db.sistema()
    cancel = [x for x in avisos(db, chu) if x[0].startswith("Se canceló tu asignación de AG333CC")]
    assert len(cancel) == 1 and cancel[0][1] is True


def test_asignacion_de_dias_viejos_o_sin_usuario_no_avisa(db, fab):
    chu = fab.usuario("chofer"); v = fab.vehiculo(); ch = fab.chofer(perfil_id=chu); ch2 = fab.chofer()
    db.sistema()
    db.q("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,fin,estado,km_inicio,km_fin) "
         "values (%s,%s,'traslado',now() - interval '10 days',now() - interval '9 days','cerrada',0,10)", (str(v), str(ch)))
    db.q("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado) values (%s,%s,'traslado',now() + interval '1 day','programada')", (str(v), str(ch2)))
    assert avisos(db, chu) == []


# ------------------------------- diarias --------------------------------------
def test_servicio_sin_vehiculo_hoy_es_urgente_y_se_cierra_al_asignar(db, fab):
    op = fab.usuario("operador"); ger = fab.usuario("gerente")
    v = fab.vehiculo(); ch = fab.chofer(); db.sistema()
    hoy = datetime.combine(HOY, datetime.min.time(), AR) + timedelta(hours=23)
    s = db.uno("insert into servicios_funebres (numero,tipo,inicio) values ('SRV-77','traslado',%s) returning id", (hoy,))
    lejos = db.uno("insert into servicios_funebres (numero,tipo,inicio) values ('SRV-78','traslado',%s) returning id", (hoy + timedelta(days=5),))
    assert db.uno(GEN, (AHORA,)) >= 1
    titulo, urgente, leida, link = avisos(db, op, "servicio")[0]
    assert titulo == "El servicio SRV-77 de hoy a las 23:00 no tiene vehículo asignado" and urgente and link == f"/servicios/{s}"
    assert len(avisos(db, op, "servicio")) == 1 and avisos(db, ger, "servicio") == []
    db.uno(GEN, (AHORA,))                                          # correrlo de nuevo no duplica
    assert len(avisos(db, op, "servicio")) == 1
    db.q("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,servicio_id) values (%s,%s,'servicio',%s,'programada',%s)",
         (str(v), str(ch), hoy, str(s)))
    assert avisos(db, op, "servicio")[0][2] is True
    assert lejos


def test_asignacion_vencida_abierta_taller_demorado_y_sin_km(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador"); ger = fab.usuario("gerente")
    v = fab.vehiculo("AH444DD"); ch = fab.chofer()
    v3 = fab.vehiculo("AL888HH"); fab.lectura(v3, 100, "now() - interval '20 days'")
    db.sistema()
    a = db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,fin,estado,km_inicio) "
               "values (%s,%s,'traslado',now() - interval '2 days',now() - interval '1 day','en_curso',100) returning id", (str(v), str(ch)))
    v2 = fab.vehiculo("AI555EE"); db.sistema()
    o = db.uno("insert into ordenes_mantenimiento (vehiculo_id,tipo,fecha_ingreso,descripcion) values (%s,'correctivo',%s,'Caja') returning id",
               (str(v2), HOY - timedelta(days=9)))
    db.uno(GEN, (AHORA,))
    titulos_op = [t for t, *_ in avisos(db, op)]
    assert any(t.startswith("La asignación de AH444DD terminó el ") and t.endswith("y sigue abierta") for t in titulos_op)
    assert "AL888HH no registra kilometraje desde el " + (AHORA - timedelta(days=20)).strftime("%d/%m/%Y") in titulos_op
    assert [t for t, *_ in avisos(db, ger, "taller")] == ["AI555EE lleva 9 días con una orden de taller abierta"]
    assert avisos(db, op, "taller") == []
    # Se cierra la asignación y se carga km: al día siguiente ya no cuentan como pendientes.
    db.q("update asignaciones set estado='cerrada', km_fin=150 where id=%s", (str(a),))
    fab.lectura(v3, 200)
    assert all(leida for _, _, leida, _ in avisos(db, op, "asignacion"))
    assert all(leida for _, _, leida, _ in avisos(db, op, "kilometraje"))
    # A los 30 días, segundo aviso del taller; el de 7 queda leído.
    db.uno(GEN, (AHORA + timedelta(days=21),))
    assert sorted((t, leida) for t, _, leida, _ in avisos(db, ger, "taller")) == [
        ("AI555EE lleva 30 días con una orden de taller abierta", False), ("AI555EE lleva 9 días con una orden de taller abierta", True)]
    assert o


def test_vehiculo_nuevo_sin_km_espera_15_dias(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo("AJ666FF"); db.sistema()
    db.uno(GEN, (AHORA,))
    assert avisos(db, op, "kilometraje") == []
    db.uno(GEN, (AHORA + timedelta(days=16),))
    assert [t for t, *_ in avisos(db, op, "kilometraje")] == ["AJ666FF todavía no tiene kilometraje cargado"]
    assert v


def test_multa_por_vencer_hoy_y_vencida(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador"); v = fab.vehiculo("AK777GG"); db.sistema()
    n = db.uno("insert into novedades (vehiculo_id,tipo,severidad,descripcion,monto,vencimiento_pago) "
               "values (%s,'multa','baja','Exceso de velocidad',85000,%s) returning id", (str(v), HOY + timedelta(days=3)))
    db.uno(GEN, (AHORA - timedelta(days=3),))
    assert avisos(db, adm, "multa") == []                           # faltaban 6 días
    db.uno(GEN, (AHORA,))
    db.uno(GEN, (AHORA + timedelta(days=3),))
    db.uno(GEN, (AHORA + timedelta(days=4),))
    t = [(titulo, urg, leida) for titulo, urg, leida, _ in avisos(db, adm, "multa")]
    venc = (HOY + timedelta(days=3)).strftime("%d/%m/%Y")
    assert t == [(f"El pago de la multa de AK777GG vence en 3 días ({venc})", False, True),
                 ("El pago de la multa de AK777GG vence hoy", True, True),
                 (f"Venció el pago de la multa de AK777GG ({venc})", True, False)]
    assert avisos(db, op, "multa") == []
    db.q("update novedades set estado='resuelta', resolucion='Pagada' where id=%s", (str(n),))
    db.uno(GEN, (AHORA + timedelta(days=5),))
    assert all(leida for _, _, leida, _ in avisos(db, adm, "multa"))


def test_correo_respeta_preferencias_por_tipo(db, fab):
    a1 = fab.usuario("admin"); a2 = fab.usuario("admin"); db.sistema()
    db.q("insert into preferencias_notificacion (usuario_id,canal,tipo,habilitado) values (%s,'email','gasto',false)", (str(a2),))
    gasto(db)
    envios = db.q("select p.id from notificacion_envios e join notificaciones n on n.id=e.notificacion_id join perfiles p on p.id=n.usuario_id "
                  "where n.tipo='gasto'")
    assert [str(r[0]) for r in envios] == [str(a1)]


def test_usuarios_no_pueden_invocar_las_funciones(db, fab):
    u = fab.usuario("admin")
    db.como(u)
    for sql in ("select generar_alertas()", "select avisar(array[]::uuid[],'x','t','c','/','k')", "select resolver_avisos('x')"):
        e = db.savepoint_error(sql)
        assert e is not None and e.pgcode == "42501", sql


def test_operador_da_por_revisada_una_carga_y_se_limpia_su_lectura(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador"); con = fab.usuario("consulta")
    v = fab.vehiculo("AM999JJ"); fab.lectura(v, 1000, "now() - interval '1 day'"); db.sistema()
    c = db.uno("insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,km) "
               "values (%s, now() - interval '30 minutes', 40, 1000, 40000, 9000) returning id", (str(v),))
    db.como(con)
    e = db.savepoint_error("select marcar_carga_revisada(%s)", (str(c),))
    assert e is not None and e.pgcode == "42501"
    db.como(op)
    db.q("select marcar_carga_revisada(%s)", (str(c),))
    db.sistema()
    assert db.q("select c.requiere_revision, l.requiere_revision, c.motivo_revision is not null from cargas_combustible c "
                "join lecturas_odometro l on l.id = c.lectura_odometro_id where c.id=%s", (str(c),)) == [(False, False, True)]
    assert avisos(db, adm, "combustible")[0][2] is True               # el aviso queda leído
    db.como(op)
    e = db.savepoint_error("select marcar_carga_revisada(%s)", (str(c),))
    assert e is not None and "ya estaba revisada" in str(e)
