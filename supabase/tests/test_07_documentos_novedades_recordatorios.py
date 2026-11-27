"""Documentos versionados, novedades, archivos y estructura de recordatorios (deduplicación)."""


def doc(db, **kw):
    cols = ", ".join(kw); ph = ", ".join(["%s"] * len(kw))
    return db.uno(f"insert into documentos ({cols}) values ({ph}) returning id", tuple(str(x) for x in kw.values()))


def test_un_solo_documento_vigente_por_vehiculo_y_tipo(db, fab):
    v = fab.vehiculo(); db.sistema()
    doc(db, vehiculo_id=v, tipo="seguro", vencimiento="2027-01-01")
    e = db.savepoint_error("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,'seguro','2028-01-01')", (str(v),))
    assert e is not None and e.pgcode == "23505"
    doc(db, vehiculo_id=v, tipo="otro")
    doc(db, vehiculo_id=v, tipo="otro")           # "otro" admite varios


def test_renovar_documento_deja_el_anterior_en_el_historial(db, fab):
    v = fab.vehiculo(); db.sistema()
    d1 = doc(db, vehiculo_id=v, tipo="seguro", vencimiento="2027-01-01")
    d2 = doc(db, vehiculo_id=v, tipo="seguro", vencimiento="2028-01-01", reemplaza_a=d1)
    assert db.uno("select vigente from documentos where id=%s", (str(d1),)) is False
    assert db.uno("select vigente from documentos where id=%s", (str(d2),)) is True


def test_reemplazo_debe_ser_del_mismo_titular_y_tipo(db, fab):
    v = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema()
    d1 = doc(db, vehiculo_id=v, tipo="seguro", vencimiento="2027-01-01")
    e = db.savepoint_error("insert into documentos (vehiculo_id,tipo,reemplaza_a) values (%s,'rto',%s)", (str(v), str(d1)))
    assert e is not None and e.pgcode == "23514"
    e = db.savepoint_error("insert into documentos (vehiculo_id,tipo,reemplaza_a) values (%s,'seguro',%s)", (str(v2), str(d1)))
    assert e is not None and e.pgcode == "23514"


def test_documento_de_persona_es_dato_sensible(db, fab):
    c = fab.chofer(); db.sistema()
    d = doc(db, chofer_id=c, tipo="licencia_conducir", vencimiento="2030-01-01", clasificacion="normal")
    assert db.uno("select clasificacion::text from documentos where id=%s", (str(d),)) == "sensible"


def test_documento_tiene_un_unico_titular_y_fechas_coherentes(db, fab):
    v = fab.vehiculo(); c = fab.chofer(); db.sistema()
    e = db.savepoint_error("insert into documentos (tipo) values ('seguro')")
    assert e.pgcode == "23514"
    e = db.savepoint_error("insert into documentos (vehiculo_id,chofer_id,tipo) values (%s,%s,'seguro')", (str(v), str(c)))
    assert e.pgcode == "23514"
    e = db.savepoint_error("insert into documentos (vehiculo_id,tipo,emision,vencimiento) values (%s,'rto','2027-01-01','2026-01-01')", (str(v),))
    assert e.pgcode == "23514"


def test_novedad_genera_historial_y_exige_resolucion_para_cerrarse(db, fab):
    v = fab.vehiculo(); db.sistema()
    n = db.uno("insert into novedades (vehiculo_id,tipo,descripcion) values (%s,'falla','Pérdida de aceite') returning id", (str(v),))
    db.q("update novedades set estado='en_proceso' where id=%s", (str(n),))
    assert db.q("select estado_anterior::text, estado_nuevo::text from novedad_historial where novedad_id=%s order by creado_at, id", (str(n),)) \
        in ([(None, "abierta"), ("abierta", "en_proceso")], [("abierta", "en_proceso"), (None, "abierta")])
    e = db.savepoint_error("update novedades set estado='resuelta' where id=%s", (str(n),))
    assert e.pgcode == "23514"
    db.q("update novedades set estado='resuelta', resolucion='Reparado en taller' where id=%s", (str(n),))


def test_novedad_con_km_valida_odometro(db, fab):
    v = fab.vehiculo(); fab.lectura(v, 3000, "now() - interval '2 days'"); db.sistema()
    e = db.savepoint_error("insert into novedades (vehiculo_id,tipo,descripcion,km) values (%s,'incidente','x',100)", (str(v),))
    assert e.pgcode == "23514" and "inconsistente" in str(e)
    db.q("insert into novedades (vehiculo_id,tipo,descripcion,km) values (%s,'incidente','x',3100)", (str(v),))
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 3100


def test_archivos_validan_tipo_tamano_y_hash(db):
    db.sistema()
    ok = "a" * 64
    db.q("insert into archivos (bucket,path,mime,bytes,sha256) values ('documentos','vehiculos/x/a.pdf','application/pdf',1000,%s)", (ok,))
    casos = [("documentos", "p2", "text/html", 10, ok), ("documentos", "p3", "application/pdf", 20_000_000, ok),
             ("documentos", "p4", "application/pdf", 10, "zz"), ("publico", "p5", "application/pdf", 10, ok),
             ("documentos", "vehiculos/x/a.pdf", "application/pdf", 10, ok)]
    for b, p, m, n, h in casos:
        e = db.savepoint_error("insert into archivos (bucket,path,mime,bytes,sha256) values (%s,%s,%s,%s,%s)", (b, p, m, n, h))
        assert e is not None and e.pgcode in ("23514", "23505"), (b, p, m)


# ------------------------- recordatorios / notificaciones --------------------
def regla(db):
    return db.uno("insert into recordatorio_reglas (nombre,tipo_objeto,base,roles_destino) "
                  "values ('Vencimiento seguro','documento','fecha','{admin,operador}') returning id")


def test_recordatorio_se_deduplica_por_clave(db):
    db.sistema()
    r = regla(db)
    ins = ("insert into recordatorios (regla_id,entidad_tipo,entidad_id,fecha_objetivo,hito,dedupe_key) "
           "values (%s,'documento',gen_random_uuid(),'2027-01-01','D-7','regla1:documento:abc:D-7:1') on conflict (dedupe_key) do nothing")
    db.q(ins, (str(r),)); db.q(ins, (str(r),)); db.q(ins, (str(r),))          # el job corre 3 veces
    assert db.uno("select count(*) from recordatorios") == 1
    e = db.savepoint_error(ins.replace(" on conflict (dedupe_key) do nothing", ""), (str(r),))
    assert e.pgcode == "23505"


def test_recordatorio_exige_algun_objetivo(db):
    db.sistema()
    r = regla(db)
    e = db.savepoint_error("insert into recordatorios (regla_id,entidad_tipo,entidad_id,hito,dedupe_key) "
                           "values (%s,'documento',gen_random_uuid(),'D-7','k1')", (str(r),))
    assert e.pgcode == "23514"


def test_regla_exige_destinatarios_y_km_si_es_por_km(db):
    db.sistema()
    e = db.savepoint_error("insert into recordatorio_reglas (nombre,tipo_objeto,base,roles_destino) values ('x','documento','fecha','{}')")
    assert e.pgcode == "23514"
    e = db.savepoint_error("insert into recordatorio_reglas (nombre,tipo_objeto,base,roles_destino) values ('x','plan_mantenimiento','km','{admin}')")
    assert e.pgcode == "23514"


def test_notificacion_y_envio_no_se_duplican(db, fab):
    u = fab.usuario("operador"); db.sistema()
    ins = ("insert into notificaciones (usuario_id,tipo,titulo,dedupe_key) values (%s,'vencimiento','Seguro','k-1') "
           "on conflict (usuario_id, dedupe_key) do nothing returning id")
    n = db.uno(ins, (str(u),)); db.q(ins, (str(u),))
    assert db.uno("select count(*) from notificaciones") == 1
    env = "insert into notificacion_envios (notificacion_id,canal,destino) values (%s,'email','a@b.c') on conflict do nothing"
    db.q(env, (str(n),)); db.q(env, (str(n),))
    assert db.uno("select count(*) from notificacion_envios") == 1
    e = db.savepoint_error("insert into notificacion_envios (notificacion_id,canal,destino) values (%s,'email','a@b.c')", (str(n),))
    assert e.pgcode == "23505"
    db.q("insert into notificacion_envios (notificacion_id,canal,destino,plantilla,variables) values (%s,'whatsapp','+5491100000000','recordatorio_vencimiento','[]')", (str(n),))
    e = db.savepoint_error("insert into notificacion_envios (notificacion_id,canal,destino) values (%s,'whatsapp','+5491100000001')", (str(n),))
    assert e is not None and e.pgcode == "23514"              # WhatsApp exige plantilla y variables


def test_whatsapp_requiere_consentimiento_y_formato_e164(db, fab):
    u = fab.usuario("operador"); db.sistema()
    e = db.savepoint_error("insert into preferencias_notificacion (usuario_id,canal,habilitado) values (%s,'whatsapp',true)", (str(u),))
    assert e.pgcode == "23514"
    db.q("insert into preferencias_notificacion (usuario_id,canal,habilitado,consentimiento_at) values (%s,'whatsapp',true,now())", (str(u),))
    e = db.savepoint_error("update perfiles set telefono_whatsapp='11-5555-0000' where id=%s", (str(u),))
    assert e.pgcode == "23514"
    db.q("update perfiles set telefono_whatsapp='+5491155550000' where id=%s", (str(u),))
