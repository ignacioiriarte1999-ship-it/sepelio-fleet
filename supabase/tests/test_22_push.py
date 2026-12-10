"""Notificaciones push: dispositivos de cada usuario y encolado de cada aviso nuevo."""

EP = "https://fcm.googleapis.com/fcm/send/abc"
P256 = "B" * 87
AUTH = "a" * 22


def registrar(db, uid, endpoint=EP):
    db.como(uid)
    sid = db.uno("select registrar_suscripcion_push(%s, %s, %s, 'Android · Chrome')", (endpoint, P256, AUTH))
    db.sistema()
    return sid


def avisar(db, uid, tipo="servicio"):
    return db.uno("insert into notificaciones (usuario_id, tipo, titulo) values (%s, %s, 'Aviso') returning id", (str(uid), tipo))


def envios_push(db, notif):
    return db.q("select destino, estado::text from notificacion_envios where notificacion_id=%s and canal='push'", (str(notif),))


def test_cada_aviso_nuevo_se_encola_por_cada_dispositivo_activo(db, fab):
    u = fab.usuario("operador"); db.sistema()
    s1 = registrar(db, u); s2 = registrar(db, u, EP + "2")
    assert registrar(db, u) == s1                      # volver a activarlo no duplica
    n = avisar(db, u)
    assert sorted(envios_push(db, n)) == sorted([(str(s1), "en_cola"), (str(s2), "en_cola")])


def test_sin_dispositivos_o_con_push_apagado_no_se_encola(db, fab):
    u = fab.usuario("operador"); otro = fab.usuario("chofer"); db.sistema()
    assert envios_push(db, avisar(db, otro)) == []
    registrar(db, u)
    db.q("insert into preferencias_notificacion (usuario_id, canal, tipo, habilitado) values (%s, 'push', '*', false)", (str(u),))
    assert envios_push(db, avisar(db, u)) == []


def test_desactivar_en_el_dispositivo_lo_da_de_baja_y_cancela_lo_pendiente(db, fab):
    u = fab.usuario("operador"); db.sistema()
    registrar(db, u); n = avisar(db, u)
    db.como(u); db.q("select quitar_suscripcion_push(%s)", (EP,)); db.sistema()
    assert envios_push(db, n)[0][1] == "fallido"
    assert envios_push(db, avisar(db, u)) == []


def test_el_mismo_navegador_con_otro_usuario_deja_de_avisarle_al_anterior(db, fab):
    a = fab.usuario("operador"); b = fab.usuario("chofer"); db.sistema()
    registrar(db, a); registrar(db, b)
    assert envios_push(db, avisar(db, a)) == []
    assert len(envios_push(db, avisar(db, b))) == 1


def test_dispositivo_vencido_se_da_de_baja(db, fab):
    u = fab.usuario("operador"); db.sistema()
    s = registrar(db, u); n = avisar(db, u)
    db.q("select resultado_suscripcion_push(%s, false)", (str(s),))
    assert envios_push(db, n)[0][1] == "fallido"
    assert db.uno("select anulado_at is not null from suscripciones_push where id=%s", (str(s),))


def test_prueba_para_uno_mismo(db, fab):
    u = fab.usuario("consulta"); db.sistema()
    registrar(db, u)
    db.como(u); n = db.uno("select probar_push()"); db.sistema()
    assert len(envios_push(db, n)) == 1


def test_cada_uno_ve_solo_sus_dispositivos_y_no_puede_escribir_directo(db, fab):
    a = fab.usuario("operador"); b = fab.usuario("admin"); db.sistema()
    registrar(db, a)
    db.como(b)
    assert db.q("select id from suscripciones_push") == []
    assert db.savepoint_error("insert into suscripciones_push (usuario_id, endpoint, p256dh, auth) values (%s, %s, %s, %s)",
                              (str(b), EP + "x", P256, AUTH)) is not None
    assert db.savepoint_error("select resultado_suscripcion_push(gen_random_uuid(), true)") is not None


def test_sin_sesion_activa_no_se_registra(db, fab):
    u = fab.usuario("operador", activo=False); db.sistema()
    db.como(u)
    assert db.savepoint_error("select registrar_suscripcion_push(%s, %s, %s)", (EP, P256, AUTH)) is not None


def test_el_servidor_puede_leer_los_dispositivos_para_despachar(db, fab):
    u = fab.usuario("operador"); db.sistema()
    s = registrar(db, u)
    db.como(None, rol="service_role")
    assert db.q("select endpoint from suscripciones_push where id=%s", (str(s),)) == [(EP,)]
    assert db.savepoint_error("delete from suscripciones_push") is not None


def test_toda_tabla_es_legible_por_el_servidor(db):
    sin = db.q("select c.relname from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r' "
               "and not has_table_privilege('service_role', c.oid, 'select')")
    assert sin == [], f"Tablas que el servidor no puede leer: {sin}"
