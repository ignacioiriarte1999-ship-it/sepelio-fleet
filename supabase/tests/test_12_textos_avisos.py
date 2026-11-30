"""Redacción de los avisos (tono cercano) y marca de urgencia."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

# El texto del aviso cuenta los días desde hoy (hora argentina), igual que la base: se usa el mismo «hoy».
HOY = datetime.now(ZoneInfo("America/Argentina/Buenos_Aires")).date()


def fecha(d):
    return d.strftime("%d/%m/%Y")


def aviso(db, fab, doc_tipo="seguro", dias=7, destinatario="admin"):
    """Crea un documento de vehículo que vence en `dias` y devuelve (titulo, cuerpo, urgente, patente)."""
    fab.usuario(destinatario); v = fab.vehiculo(); db.sistema()
    db.q("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,%s,%s)", (str(v), doc_tipo, HOY + timedelta(days=dias)))
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    t, c, u = db.q("select titulo, cuerpo, urgente from notificaciones where link=%s", (f"/vehiculos/{v}",))[0]
    return t, c, u, db.uno("select patente from vehiculos where id=%s", (str(v),))


def test_titulo_cercano_con_articulo_patente_y_fecha(db, fab):
    t, c, u, pat = aviso(db, fab, "seguro", 7)
    assert t == f"El seguro de {pat} vence en 7 días ({fecha(HOY + timedelta(days=7))})"
    assert c.startswith("Hola. ")
    assert f"El seguro de {pat} vence el {fecha(HOY + timedelta(days=7))} (faltan 7 días)." in c
    assert c.endswith("Cuando lo renueves, cargá el nuevo documento en la app y el aviso se cierra solo.")
    assert u is False


def test_articulos_de_cada_tipo_de_documento(db, fab):
    esperado = {"rto": "La RTO", "cedula_verde": "La cédula verde", "habilitacion": "La habilitación", "patente": "La patente", "otro": "El documento"}
    for tipo, prefijo in esperado.items():
        t, *_ = aviso(db, fab, tipo, 7)
        assert t.startswith(prefijo + " de "), (tipo, t)


def test_hitos_dia_siguiente_y_hoy(db, fab):
    t, c, u, pat = aviso(db, fab, "seguro", 1)
    assert t == f"El seguro de {pat} vence mañana ({fecha(HOY + timedelta(days=1))})" and u is False
    assert "vence mañana, " in c
    t, c, u, pat = aviso(db, fab, "seguro", 0)
    assert t == f"El seguro de {pat} vence hoy" and u is True


def test_vencido_es_urgente_y_el_cuerpo_pide_regularizar(db, fab):
    t, c, u, pat = aviso(db, fab, "seguro", -3)
    assert t == f"El seguro de {pat} venció el {fecha(HOY - timedelta(days=3))}"
    assert u is True and "Ya pasó el límite: regularizalo cuanto antes." in c


def test_licencia_de_conducir_nombra_al_chofer_y_la_accion_es_la_correcta(db, fab):
    fab.usuario("admin"); fab.chofer(licencia=(HOY + timedelta(days=3)).isoformat()); db.sistema()
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    t, c, u = db.q("select titulo, cuerpo, urgente from notificaciones")[0]
    assert t.startswith("La licencia de conducir de Chofer, Test vence en 3 días")  # días reales, no el hito D-7
    assert "Cuando la renueves, actualizá la fecha en la ficha del chofer" in c and u is False


def test_mantenimiento_por_km_usa_separador_de_miles_y_marca_urgencia(db, fab):
    fab.usuario("admin"); v = fab.vehiculo(); db.sistema()
    db.q("alter table lecturas_odometro disable trigger t50_recordatorios")
    db.q("insert into planes_mantenimiento (vehiculo_id,tarea,intervalo_km) values (%s,'Cambio de aceite',10000)", (str(v),))
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,1000,now() - interval '30 days','manual')", (str(v),))
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,10500,now() - interval '1 hour','manual')", (str(v),))
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    t, c, u = db.q("select titulo, cuerpo, urgente from notificaciones")[0]
    assert t.startswith("El mantenimiento «Cambio de aceite» de ") and t.endswith("se acerca al kilometraje programado (11.000 km)")
    assert "está por llegar al kilometraje programado de 11.000 km" in c and "Coordiná el servicio" in c and u is False
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,11200,now(),'manual')", (str(v),))
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    t2, c2, u2 = db.q("select titulo, cuerpo, urgente from notificaciones where titulo like '%%superó%%'")[0]
    assert t2.endswith("superó el kilometraje programado (11.000 km)") and u2 is True
    assert "Ya pasó el límite" in c2


def test_el_envio_de_correo_informa_la_urgencia(db, fab):
    fab.usuario("admin"); v = fab.vehiculo(); db.sistema()
    db.q("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,'seguro',%s)", (str(v), HOY))        # vence hoy
    db.uno("select generar_recordatorios(%s)", (HOY,)); db.uno("select emitir_notificaciones()")
    db.como(None, rol="service_role")
    fila = db.q("select titulo, urgente from reclamar_envios(10, '{email}')")
    assert len(fila) == 1 and fila[0][1] is True and fila[0][0].endswith("vence hoy")


def test_los_whatsapp_pausados_conservan_su_redaccion_minima(db, fab):
    """La plantilla de WhatsApp no cambia con el nuevo tono (usa su propia redacción sin datos personales)."""
    fecha = db.uno("select hoy_ar() + 7")
    assert db.uno("select texto_hito('D-7', hoy_ar() + 7, null)") == f"vence en 7 días ({fecha:%d/%m/%Y})"


def test_el_aviso_cuenta_los_dias_que_faltan_y_no_el_hito_de_la_regla(db):
    """Regla a 30 días, pero el vencimiento ya estaba a 20: el aviso dice 20 (el hito solo indica la etapa)."""
    f20 = db.uno("select hoy_ar() + 20")
    assert db.uno("select texto_hito('D-30', hoy_ar() + 20, null)") == f"vence en 20 días ({f20:%d/%m/%Y})"
    assert db.uno("select texto_hito_largo('D-30', hoy_ar() + 20, null)") == f"vence el {f20:%d/%m/%Y} (faltan 20 días)"
    # Casos de borde: mañana, hoy y ya vencido.
    assert db.uno("select texto_hito('D-7', hoy_ar() + 1, null)").startswith("vence mañana")
    assert db.uno("select texto_hito('D-7', hoy_ar(), null)") == "vence hoy"
    assert db.uno("select texto_hito('D-7', hoy_ar() - 2, null)").startswith("venció el")
