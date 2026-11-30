"""WhatsApp: opt-in, plantilla mínima, estados de entrega idempotentes, baja y permisos."""
from datetime import date, timedelta, datetime
from zoneinfo import ZoneInfo

HOY = datetime.now(ZoneInfo("America/Argentina/Buenos_Aires")).date()  # mismo «hoy» que usa la base para contar los días
TEL = "+5491155550000"


def encender(db):
    db.sistema()
    db.q("update configuracion set valor='true' where clave='whatsapp_habilitado'")


def regla_con_whatsapp(db):
    encender(db)
    db.q("update recordatorio_reglas set canales='{in_app,email,whatsapp}'")


def aceptar(db, uid, tel=TEL):
    encender(db)
    db.como(uid)
    db.q("select guardar_whatsapp(%s,true)", (tel,))
    db.sistema()


def emitir_doc(db, fab, vence_en=5):
    v = fab.vehiculo(); db.sistema()
    db.q("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,'seguro',%s)", (str(v), HOY + timedelta(days=vence_en)))
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    return v


def envios_wa(db):
    return db.q("select destino, plantilla, variables from notificacion_envios where canal='whatsapp'")


# ----------------------------- consentimiento ---------------------------------
def test_guardar_whatsapp_registra_numero_y_consentimiento_propio(db, fab):
    u = fab.usuario("operador")
    aceptar(db, u)
    assert db.uno("select telefono_whatsapp from perfiles where id=%s", (str(u),)) == TEL
    h, c = db.q("select habilitado, consentimiento_at is not null from preferencias_notificacion where usuario_id=%s and canal='whatsapp'", (str(u),))[0]
    assert (h, c) is not None and h is True and c is True


def test_guardar_whatsapp_valida_formato_internacional(db, fab):
    u = fab.usuario("operador"); db.como(u)
    for malo in ("1155550000", "+0123", "11-5555-0000", "+54 9 11 5555 0000", "", None):
        e = db.savepoint_error("select guardar_whatsapp(%s,true)", (malo,))
        assert e is not None and e.pgcode == "23514", malo


def test_revocar_deshabilita_pero_conserva_el_registro_de_consentimiento(db, fab):
    u = fab.usuario("operador"); aceptar(db, u)
    db.como(u)
    db.q("select guardar_whatsapp(%s,false)", (TEL,))
    db.sistema()
    assert db.q("select habilitado, consentimiento_at is not null from preferencias_notificacion where usuario_id=%s and canal='whatsapp'", (str(u),)) == [(False, True)]


def test_reaceptar_conserva_la_fecha_original_solo_si_seguia_vigente(db, fab):
    u = fab.usuario("operador"); aceptar(db, u)
    t1 = db.uno("select consentimiento_at from preferencias_notificacion where usuario_id=%s and canal='whatsapp'", (str(u),))
    aceptar(db, u)                                                       # sigue vigente: no cambia la fecha
    assert db.uno("select consentimiento_at from preferencias_notificacion where usuario_id=%s and canal='whatsapp'", (str(u),)) == t1


def test_cada_usuario_solo_modifica_lo_suyo_y_sin_sesion_no_hay_acceso(db, fab):
    a = fab.usuario("operador"); b = fab.usuario("gerente"); inactivo = fab.usuario("operador", activo=False)
    aceptar(db, a, "+5491100000001"); aceptar(db, b, "+5491100000002")
    assert db.uno("select telefono_whatsapp from perfiles where id=%s", (str(a),)) == "+5491100000001"
    db.como(inactivo)
    e = db.savepoint_error("select guardar_whatsapp(%s,true)", (TEL,))
    assert e is not None and e.pgcode == "42501"
    db.como(None, rol="anon")
    e = db.savepoint_error("select guardar_whatsapp(%s,true)", (TEL,))
    assert e is not None and e.pgcode == "42501"


def test_el_consentimiento_queda_en_la_auditoria(db, fab):
    u = fab.usuario("operador"); aceptar(db, u)
    assert db.uno("select count(*) from auditoria where tabla='preferencias_notificacion' and datos_despues->>'usuario_id'=%s", (str(u),)) >= 1


# ------------------------------ emisión ---------------------------------------
def test_sin_consentimiento_no_se_encola_whatsapp(db, fab):
    op = fab.usuario("operador"); db.sistema()
    db.q("update perfiles set telefono_whatsapp=%s where id=%s", (TEL, str(op)))     # tiene número pero NO aceptó
    regla_con_whatsapp(db); emitir_doc(db, fab)
    assert envios_wa(db) == []


def test_con_consentimiento_se_encola_con_plantilla_y_variables_minimas(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    regla_con_whatsapp(db); v = emitir_doc(db, fab)
    (dest, plantilla, vars_), = envios_wa(db)
    assert dest == TEL and plantilla == "recordatorio_vencimiento"
    assert vars_ == ["Documento seguro", db.uno("select patente from vehiculos where id=%s", (str(v),)), f"vence en 5 días ({(HOY + timedelta(days=5)):%d/%m/%Y})"]


def test_el_mensaje_de_whatsapp_nunca_incluye_datos_de_personas(db, fab):
    adm = fab.usuario("admin"); aceptar(db, adm)
    ch = fab.chofer(licencia=(HOY + timedelta(days=3)).isoformat()); db.sistema()
    db.q("insert into documentos (chofer_id,tipo,vencimiento) values (%s,'libreta_sanitaria',%s)", (str(ch), HOY + timedelta(days=3)))
    encender(db)
    db.q("update recordatorio_reglas set canales='{in_app,whatsapp}'")
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    filas = envios_wa(db)
    assert len(filas) == 2
    for _, _, v in filas:
        assert v[1] == "un integrante del equipo" and "Chofer" not in str(v) and "Test" not in str(v)


def test_regla_sin_canal_whatsapp_no_envia_aunque_haya_consentimiento(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    emitir_doc(db, fab)                                                   # reglas por defecto: in_app + email
    assert envios_wa(db) == []


def test_emitir_es_idempotente_tambien_para_whatsapp(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    regla_con_whatsapp(db); emitir_doc(db, fab)
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    assert len(envios_wa(db)) == 1


# ------------------------- estados de entrega (webhook) ------------------------
def envio_enviado(db, fab, id_ext="wamid.A"):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    regla_con_whatsapp(db); emitir_doc(db, fab)
    e = db.uno("select id from notificacion_envios where canal='whatsapp'")
    db.como(None, rol="service_role")
    db.q("select * from reclamar_envios(10, '{whatsapp}')")
    db.q("select marcar_envio(%s,true,%s,null)", (str(e), id_ext))
    return e


def estado(db, e):
    return db.q("select estado::text, error from notificacion_envios where id=%s", (str(e),))[0]


def test_entregado_y_leido_actualizan_y_son_idempotentes(db, fab):
    e = envio_enviado(db, fab)
    assert db.uno("select registrar_estado_envio('wamid.A','delivered','wamid.A:delivered')") is True
    assert estado(db, e)[0] == "entregado"
    assert db.uno("select registrar_estado_envio('wamid.A','delivered','wamid.A:delivered')") is False     # reintento de Meta
    assert db.uno("select registrar_estado_envio('wamid.A','read','wamid.A:read')") is True
    assert estado(db, e)[0] == "entregado"


def test_no_retrocede_un_estado_ni_se_pisa_un_entregado_con_failed(db, fab):
    e = envio_enviado(db, fab)
    db.q("select registrar_estado_envio('wamid.A','delivered','e1')")
    db.q("select registrar_estado_envio('wamid.A','sent','e2')")                  # llega tarde
    db.q("select registrar_estado_envio('wamid.A','failed','e3','x')")
    assert estado(db, e) == ("entregado", None)


def test_failed_marca_fallido_con_el_motivo(db, fab):
    e = envio_enviado(db, fab)
    db.q("select registrar_estado_envio('wamid.A','failed','e1','131026: Message undeliverable')")
    assert estado(db, e) == ("fallido", "131026: Message undeliverable")


def test_evento_que_llega_antes_del_id_queda_pendiente_y_se_aplica_al_registrarlo(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    regla_con_whatsapp(db); emitir_doc(db, fab)
    e = db.uno("select id from notificacion_envios where canal='whatsapp'")
    db.como(None, rol="service_role")
    assert db.uno("select registrar_estado_envio('wamid.Z','delivered','z1')") is True     # aún no sabemos de quién es
    assert db.uno("select aplicado from webhook_eventos where evento_id='z1'") is False
    db.q("select * from reclamar_envios(10,'{whatsapp}')")
    db.q("select marcar_envio(%s,true,'wamid.Z',null)", (str(e),))
    assert estado(db, e)[0] == "entregado" and db.uno("select aplicado from webhook_eventos where evento_id='z1'") is True


def test_evento_de_mensaje_desconocido_no_falla(db, fab):
    db.como(None, rol="service_role")
    assert db.uno("select registrar_estado_envio('wamid.NADA','read','n1')") is True


# ---------------------------------- baja --------------------------------------
def test_baja_por_respuesta_deshabilita_y_corta_los_envios_futuros(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    db.como(None, rol="service_role")
    assert db.uno("select baja_whatsapp('5491155550000')") == 1
    assert db.uno("select baja_whatsapp('5491155550000')") == 0                  # ya estaba de baja
    assert db.uno("select baja_whatsapp('5491100000000')") == 0                  # número desconocido
    assert db.uno("select baja_whatsapp('abc')") == 0
    db.sistema()
    regla_con_whatsapp(db); emitir_doc(db, fab)
    assert envios_wa(db) == []


# -------------------------- cola, filtro de canales y permisos -----------------
def test_reclamar_envios_filtra_por_canal(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    regla_con_whatsapp(db); emitir_doc(db, fab)
    db.como(None, rol="service_role")
    solo_email = db.q("select canal::text from reclamar_envios(10, '{email}')")
    assert solo_email == [("email",)]
    assert db.q("select canal::text from reclamar_envios(10, '{whatsapp}')") == [("whatsapp",)]


def test_funciones_de_webhook_solo_service_role_y_tabla_sin_acceso(db, fab):
    op = fab.usuario("operador"); db.sistema()
    for sql in ("select baja_whatsapp('5491155550000')", "select registrar_estado_envio('a','read','x')",
                "select aplicar_eventos_envio('a')"):
        for rol in ("authenticated", "anon"):
            db.como(op if rol == "authenticated" else None, rol=rol)
            e = db.savepoint_error(sql)
            assert e is not None and e.pgcode == "42501", (sql, rol)
    db.como(op)
    e = db.savepoint_error("select * from webhook_eventos")
    assert e is not None and e.pgcode == "42501"


def test_webhook_eventos_es_inmutable(db):
    db.sistema()
    db.q("insert into webhook_eventos (proveedor,evento_id,id_externo,estado) values ('whatsapp','x','a','read')")
    e = db.savepoint_error("delete from webhook_eventos")
    assert e is not None and e.pgcode == "42501"
    e = db.savepoint_error("truncate webhook_eventos")
    assert e is not None and e.pgcode == "42501"


# ----------------------- interruptor (canal apagado por defecto) ----------------------
def test_el_canal_viene_apagado_de_fabrica(db, fab):
    assert db.uno("select whatsapp_habilitado()") is False
    assert db.uno("select valor from configuracion where clave='whatsapp_habilitado'") is False
    op = fab.usuario("operador")
    for rol_uid in (op, None):
        db.como(rol_uid, rol="authenticated" if rol_uid else "anon")
        if rol_uid:
            assert db.uno("select whatsapp_habilitado()") is False


def test_apagado_nadie_puede_dar_consentimiento_pero_si_la_baja(db, fab):
    op = fab.usuario("operador"); db.como(op)
    e = db.savepoint_error("select guardar_whatsapp(%s,true)", (TEL,))
    assert e is not None and e.pgcode == "23514" and "no está habilitado" in str(e)
    assert db.savepoint_error("select guardar_whatsapp(null,false)") is None          # la baja siempre se permite
    db.sistema()
    assert db.uno("select count(*) from preferencias_notificacion where usuario_id=%s and habilitado and canal='whatsapp'", (str(op),)) == 0


def test_apagar_el_canal_despues_corta_los_envios_aunque_haya_consentimiento(db, fab):
    op = fab.usuario("operador"); aceptar(db, op); db.sistema()
    db.q("update recordatorio_reglas set canales='{in_app,email,whatsapp}'")
    db.q("update configuracion set valor='false' where clave='whatsapp_habilitado'")            # se apaga el interruptor
    emitir_doc(db, fab)
    assert envios_wa(db) == []
    assert db.uno("select count(*) from notificaciones") == 1                                    # la notificación en la app sale igual
    assert db.uno("select count(*) from notificacion_envios where canal='email'") == 1           # y el correo también


def test_encenderlo_es_cosa_del_admin(db, fab):
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op)
    db.q("update configuracion set valor='true' where clave='whatsapp_habilitado'")
    assert db.cur.rowcount == 0
    db.como(adm)
    db.q("update configuracion set valor='true' where clave='whatsapp_habilitado'")
    assert db.cur.rowcount == 1
    assert db.uno("select whatsapp_habilitado()") is True
