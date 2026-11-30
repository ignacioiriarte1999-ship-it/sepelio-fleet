"""Motor de recordatorios: hitos, escalada, deduplicación, ciclos, emisión y cola de envíos."""
from datetime import date, timedelta, datetime
from zoneinfo import ZoneInfo

GEN = "select generar_recordatorios(%s)"
EMI = "select emitir_notificaciones()"
HOY = datetime.now(ZoneInfo("America/Argentina/Buenos_Aires")).date()  # mismo «hoy» que usa la base para contar los días


def hitos(db, entidad=None):
    cond = "where entidad_id=%s" if entidad else ""
    r = db.q(f"select hito, estado::text from recordatorios {cond} order by hito", (str(entidad),) if entidad else None)
    return r


def doc_vehiculo(db, v, vence, tipo="seguro"):
    return db.uno("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,%s,%s) returning id", (str(v), tipo, vence))


def test_escalada_un_solo_hito_por_etapa_sin_duplicados(db, fab):
    v = fab.vehiculo(); db.sistema()
    d = doc_vehiculo(db, v, HOY + timedelta(days=20))
    assert db.uno(GEN, (HOY,)) == 1                               # D-30 (faltan 20 días)
    assert hitos(db, d) == [("D-30", "pendiente")]
    for _ in range(3):                                            # el job corre varias veces el mismo día
        assert db.uno(GEN, (HOY,)) == 0
    assert db.uno(GEN, (HOY + timedelta(days=13),)) == 1          # faltan 7 → D-7
    assert db.uno(GEN, (HOY + timedelta(days=20),)) == 1          # hoy vence → D-0
    assert db.uno(GEN, (HOY + timedelta(days=21),)) == 1          # VENCIDO
    assert db.uno(GEN, (HOY + timedelta(days=60),)) == 0          # no se repite
    assert [h for h, _ in hitos(db, d)] == ["D-0", "D-30", "D-7", "VENCIDO"]


def test_si_el_job_no_corrio_solo_se_crea_el_hito_mas_urgente(db, fab):
    v = fab.vehiculo(); db.sistema()
    d = doc_vehiculo(db, v, HOY + timedelta(days=2))
    assert db.uno(GEN, (HOY,)) == 1
    assert hitos(db, d) == [("D-7", "pendiente")]                 # no D-30 ni D-15 atrasados


def test_documento_sin_vencimiento_o_de_vehiculo_de_baja_no_genera(db, fab):
    v = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema()
    db.q("insert into documentos (vehiculo_id,tipo) values (%s,'seguro')", (str(v),))
    doc_vehiculo(db, v2, HOY + timedelta(days=3))
    db.q("update vehiculos set estado='baja', fecha_baja=current_date where id=%s", (str(v2),))
    assert db.uno(GEN, (HOY,)) == 0


def test_renovar_documento_atiende_los_recordatorios_viejos(db, fab):
    v = fab.vehiculo(); db.sistema()
    d1 = doc_vehiculo(db, v, HOY + timedelta(days=5))
    db.uno(GEN, (HOY,))
    d2 = db.uno("insert into documentos (vehiculo_id,tipo,vencimiento,reemplaza_a) values (%s,'seguro',%s,%s) returning id",
                (str(v), HOY + timedelta(days=365), str(d1)))
    db.uno(GEN, (HOY,))
    assert hitos(db, d1) == [("D-7", "atendido")]
    assert hitos(db, d2) == []                                    # el nuevo vence lejos


def test_cambiar_el_vencimiento_o_anular_el_documento_atiende_el_recordatorio(db, fab):
    v = fab.vehiculo(); db.sistema()
    d = doc_vehiculo(db, v, HOY + timedelta(days=5))
    db.uno(GEN, (HOY,))
    db.q("update documentos set motivo_anulacion='Cargado por error' where id=%s", (str(d),))
    db.uno(GEN, (HOY,))
    assert hitos(db, d) == [("D-7", "atendido")]


def test_licencia_de_conducir_y_renovacion_abre_ciclo_nuevo(db, fab):
    ch = fab.chofer(licencia=(HOY + timedelta(days=10)).isoformat()); db.sistema()
    assert db.uno(GEN, (HOY,)) == 1 and hitos(db, ch) == [("D-15", "pendiente")]
    db.q("update choferes set licencia_vencimiento=%s where id=%s", (HOY + timedelta(days=400), str(ch)))
    db.uno(GEN, (HOY,))
    assert hitos(db, ch) == [("D-15", "atendido")]
    db.q("update choferes set licencia_vencimiento=%s where id=%s", (HOY + timedelta(days=12), str(ch)))   # nuevo vencimiento cercano
    assert db.uno(GEN, (HOY,)) == 1                                # mismo hito (D-15), otro vencimiento: es un ciclo nuevo
    assert sorted(hitos(db, ch)) == [("D-15", "atendido"), ("D-15", "pendiente")]


def test_chofer_de_baja_no_genera_recordatorio(db, fab):
    ch = fab.chofer(licencia=(HOY + timedelta(days=3)).isoformat(), estado="baja"); db.sistema()
    assert db.uno(GEN, (HOY,)) == 0


# ------------------------------ planes ----------------------------------------
def plan(db, **kw):
    cols = ", ".join(kw); ph = ", ".join(["%s"] * len(kw))
    return db.uno(f"insert into planes_mantenimiento ({cols}) values ({ph}) returning id", tuple(str(x) if x is not None else None for x in kw.values()))


def lectura(db, v, km, dias_atras):
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,%s,now() - %s * interval '1 day','manual')", (str(v), km, dias_atras))


def desactivar_notificaciones_por_lectura(db):
    """El trigger de lecturas dispara el motor en caliente; para pruebas deterministas lo apagamos."""
    db.q("alter table lecturas_odometro disable trigger t50_recordatorios")


def test_plan_por_km_con_aviso_y_vencimiento(db, fab):
    v = fab.vehiculo(); db.sistema(); desactivar_notificaciones_por_lectura(db)
    p = plan(db, vehiculo_id=v, tarea="Cambio de aceite", intervalo_km=10000)
    lectura(db, v, 1000, 30)                                       # km base = 1000 → vence a 11000
    lectura(db, v, 9000, 1)
    assert db.uno(GEN, (HOY,)) == 0                                # faltan 2000 (> 1000)
    lectura(db, v, 10200, 0)
    assert db.uno(GEN, (HOY,)) == 1 and hitos(db, p) == [("KM-1000", "pendiente")]
    lectura(db, v, 11050, 0)
    assert db.uno(GEN, (HOY,)) == 1
    assert sorted(h for h, _ in hitos(db, p)) == ["KM-1000", "KM-VENCIDO"]
    assert db.uno(GEN, (HOY,)) == 0


def test_servicio_cerrado_reinicia_el_ciclo_y_el_baseline(db, fab):
    v = fab.vehiculo(); db.sistema(); desactivar_notificaciones_por_lectura(db)
    p = plan(db, vehiculo_id=v, tarea="Aceite", intervalo_km=10000)
    lectura(db, v, 1000, 30); lectura(db, v, 11050, 0)
    db.uno(GEN, (HOY,))
    db.q("insert into ordenes_mantenimiento (vehiculo_id,plan_id,tipo,estado,fecha_ingreso,fecha_egreso,km,descripcion) values (%s,%s,'preventivo','cerrada',current_date,current_date,11050,'Aceite')", (str(v), str(p)))
    db.uno(GEN, (HOY,))
    assert {e for _, e in hitos(db, p)} == {"atendido"}             # todo lo anterior queda atendido
    assert db.uno(GEN, (HOY,)) == 0                                 # nuevo vencimiento: 21050, lejos
    lectura(db, v, 20500, 0)
    assert db.uno(GEN, (HOY,)) == 1                                 # km 20500: faltan 550 → aviso del ciclo 2
    assert db.uno("select ciclo from recordatorios where hito='KM-1000' and estado='pendiente'") == 2


def test_plan_por_tipo_genera_por_vehiculo_sin_colisiones(db, fab):
    v1 = fab.vehiculo(); v2 = fab.vehiculo(); db.sistema(); desactivar_notificaciones_por_lectura(db)
    p = plan(db, tipo_vehiculo="funebre", tarea="Frenos", intervalo_km=5000)
    lectura(db, v1, 100, 20); lectura(db, v1, 4500, 0)
    lectura(db, v2, 100, 20); lectura(db, v2, 5200, 0)
    assert db.uno(GEN, (HOY,)) == 2                                 # solo el hito más urgente de cada uno
    por_veh = {str(v): h for v, h in db.q("select vehiculo_id, hito from recordatorios")}
    assert por_veh == {str(v1): "KM-1000", str(v2): "KM-VENCIDO"}   # v1 faltan 600; v2 superó 5100


def test_plan_por_dias_usa_fecha_de_alta_si_nunca_se_hizo(db, fab):
    v = fab.vehiculo(); db.sistema()
    p = plan(db, vehiculo_id=v, tarea="Revisión general", intervalo_dias=30)
    db.q("update vehiculos set fecha_alta=%s where id=%s", (HOY - timedelta(days=25), str(v)))
    assert db.uno(GEN, (HOY,)) == 1 and hitos(db, p) == [("D-7", "pendiente")]     # vence en 5 días


def test_plan_anulado_o_inactivo_atiende_recordatorios(db, fab):
    v = fab.vehiculo(); db.sistema()
    p = plan(db, vehiculo_id=v, tarea="Revisión", intervalo_dias=30)
    db.q("update vehiculos set fecha_alta=%s where id=%s", (HOY - timedelta(days=25), str(v)))
    db.uno(GEN, (HOY,))
    db.q("update planes_mantenimiento set activo=false where id=%s", (str(p),))
    db.uno(GEN, (HOY,))
    assert hitos(db, p) == [("D-7", "atendido")]


# ------------------------------ emisión ---------------------------------------
def usuarios(fab):
    return {r: fab.usuario(r) for r in ("admin", "gerente", "operador", "consulta")}


def test_emision_a_los_roles_de_la_regla_y_una_sola_vez(db, fab):
    u = usuarios(fab); fab.usuario("operador", activo=False)       # un operador inactivo no recibe
    v = fab.vehiculo(); db.sistema()
    doc_vehiculo(db, v, HOY + timedelta(days=5))
    db.uno(GEN, (HOY,))
    assert db.uno(EMI) == 2                                         # admin + operador (regla: {admin,operador})
    dest = {str(x) for (x,) in db.q("select usuario_id from notificaciones")}
    assert dest == {str(u["admin"]), str(u["operador"])}
    assert db.uno(EMI) == 0 and db.uno(GEN, (HOY,)) == 0
    assert db.uno("select estado::text from recordatorios") == "emitido"
    t = db.q("select titulo, link from notificaciones limit 1")[0]
    assert "seguro" in t[0].lower() and "vence en 5 días" in t[0] and t[1] == f"/vehiculos/{v}"


def test_emision_encola_un_email_por_usuario_y_respeta_preferencias(db, fab):
    u = usuarios(fab); v = fab.vehiculo(); db.sistema()
    db.q("insert into preferencias_notificacion (usuario_id,canal,habilitado) values (%s,'email',false)", (str(u["operador"]),))
    doc_vehiculo(db, v, HOY + timedelta(days=5))
    db.uno(GEN, (HOY,)); db.uno(EMI)
    dest = [d for (d,) in db.q("select destino from notificacion_envios where canal='email'")]
    assert len(dest) == 1 and dest[0].endswith("@test.local")       # solo el admin; el operador lo desactivó
    assert db.uno("select count(*) from notificaciones") == 2         # igual ve la notificación en la app


def test_documentos_de_personas_no_se_notifican_a_operador_ni_consulta(db, fab):
    u = usuarios(fab); ch = fab.chofer(); db.sistema()
    db.q("insert into documentos (chofer_id,tipo,vencimiento) values (%s,'libreta_sanitaria',%s)", (str(ch), HOY + timedelta(days=5)))
    db.uno(GEN, (HOY,)); db.uno(EMI)
    assert {str(x) for (x,) in db.q("select usuario_id from notificaciones")} == {str(u["admin"])}


def test_licencia_notifica_al_propio_chofer_y_a_nadie_mas_del_rol_chofer(db, fab):
    u = usuarios(fab); uch = fab.usuario("chofer"); otro = fab.usuario("chofer")
    ch = fab.chofer(uch, licencia=(HOY + timedelta(days=3)).isoformat()); db.sistema()
    db.uno(GEN, (HOY,)); db.uno(EMI)
    dest = {str(x) for (x,) in db.q("select usuario_id from notificaciones")}
    assert dest == {str(u["admin"]), str(u["operador"]), str(uch)} and str(otro) not in dest


def test_notificacion_visible_solo_para_su_destinatario(db, fab):
    u = usuarios(fab); v = fab.vehiculo(); db.sistema()
    doc_vehiculo(db, v, HOY + timedelta(days=5)); db.uno(GEN, (HOY,)); db.uno(EMI)
    for rol, esperado in [("operador", 1), ("admin", 1), ("gerente", 0), ("consulta", 0)]:
        db.como(u[rol])
        assert db.uno("select count(*) from notificaciones") == esperado, rol


def test_el_trigger_de_odometro_dispara_el_aviso_de_km_de_inmediato(db, fab):
    u = usuarios(fab); v = fab.vehiculo(); db.sistema()
    plan(db, vehiculo_id=v, tarea="Aceite", intervalo_km=10000)
    lectura(db, v, 1000, 30)
    assert db.uno("select count(*) from notificaciones") == 0
    lectura(db, v, 10500, 0)                                        # cruza el umbral (faltan 500)
    assert db.uno("select count(*) from notificaciones") == 2 and db.uno("select count(*) from recordatorios") == 1
    lectura(db, v, 10600, 0)                                        # otra lectura: sin duplicar
    assert db.uno("select count(*) from notificaciones") == 2


def test_un_fallo_del_motor_no_bloquea_el_odometro(db, fab):
    v = fab.vehiculo(); db.sistema()
    db.q("create or replace function public.emitir_notificaciones(p_vehiculo uuid default null) returns integer language plpgsql as $$ begin raise exception 'falla simulada'; end $$")
    lectura(db, v, 500, 0)                                          # no debe lanzar excepción
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 500


# ------------------------------ cola de envíos --------------------------------
def encolar(db, fab, n=1):
    u = fab.usuario("operador"); db.sistema()
    nid = db.uno("insert into notificaciones (usuario_id,tipo,titulo,dedupe_key) values (%s,'recordatorio','T','k') returning id", (str(u),))
    ids = [db.uno("insert into notificacion_envios (notificacion_id,canal,destino,plantilla,variables) values (%s,%s,%s,%s,%s) returning id",
                  (str(nid), "email" if i == 0 else "whatsapp", f"d{i}@x.com", None if i == 0 else "p", None if i == 0 else "[]")) for i in range(n)]
    return ids


def test_reclamar_envios_alquila_el_lote_y_evita_doble_toma(db, fab):
    encolar(db, fab, 2)
    r1 = db.q("select id, intentos from reclamar_envios(10)")
    assert len(r1) == 2 and all(i == 1 for _, i in r1)
    assert db.q("select id from reclamar_envios(10)") == []         # alquilados por 10 minutos


def test_marcar_envio_ok_reintento_y_fallo_definitivo(db, fab):
    (e,) = encolar(db, fab, 1)
    db.q("select * from reclamar_envios(5)")
    db.q("select marcar_envio(%s,false,null,'timeout')", (str(e),))
    est, prox, err = db.q("select estado::text, proximo_intento > now(), error from notificacion_envios where id=%s", (str(e),))[0]
    assert (est, prox, err) == ("en_cola", True, "timeout")
    for _ in range(4):                                              # intentos 2..5
        db.q("update notificacion_envios set proximo_intento = now() - interval '1 second' where id=%s", (str(e),))
        db.q("select * from reclamar_envios(5)")
        db.q("select marcar_envio(%s,false,null,'timeout')", (str(e),))
    assert db.q("select estado::text, intentos from notificacion_envios where id=%s", (str(e),)) == [("fallido", 5)]
    assert db.q("select * from reclamar_envios(5)") == []


def test_marcar_envio_exitoso_guarda_id_externo(db, fab):
    (e,) = encolar(db, fab, 1)
    db.q("select * from reclamar_envios(5)")
    db.q("select marcar_envio(%s,true,'msg-123',null)", (str(e),))
    assert db.q("select estado::text, id_externo from notificacion_envios where id=%s", (str(e),)) == [("enviado", "msg-123")]


# ------------------------------ permisos ---------------------------------------
def test_el_motor_solo_lo_ejecuta_service_role(db, fab):
    op = fab.usuario("operador"); db.sistema()
    for sql in ("select generar_recordatorios()", "select emitir_notificaciones()", "select * from reclamar_envios(1)",
                "select marcar_envio(gen_random_uuid(), true, null, null)"):
        db.como(op)
        e = db.savepoint_error(sql)
        assert e is not None and e.pgcode == "42501", sql
        db.como(None, rol="anon")
        e = db.savepoint_error(sql)
        assert e is not None and e.pgcode == "42501", sql
        db.como(None, rol="service_role")
        e = db.savepoint_error(sql)
        assert e is None or e.pgcode != "42501", sql                   # permitido (marcar_envio falla por id inexistente: P0001)


def test_service_role_puede_ejecutar_el_ciclo_completo(db, fab):
    fab.usuario("admin"); v = fab.vehiculo(); db.sistema()
    doc_vehiculo(db, v, HOY + timedelta(days=5))
    db.como(None, rol="service_role")
    assert db.uno("select generar_recordatorios(%s)", (HOY,)) == 1
    assert db.uno("select emitir_notificaciones()") == 1                # solo hay un admin activo
    assert [r[0] for r in db.q("select estado::text from recordatorios")] == ["emitido"]


def test_recordatorios_visibles_para_staff_y_no_para_consulta_ni_chofer(db, fab):
    u = usuarios(fab); uch = fab.usuario("chofer"); v = fab.vehiculo(); db.sistema()
    doc_vehiculo(db, v, HOY + timedelta(days=5)); db.uno(GEN, (HOY,))
    for uid, esperado in [(u["admin"], 1), (u["gerente"], 1), (u["operador"], 1), (u["consulta"], 0), (uch, 0)]:
        db.como(uid)
        assert db.uno("select count(*) from recordatorios") == esperado


def test_reglas_por_defecto_existen_y_son_editables_solo_por_admin(db, fab):
    assert db.uno("select count(*) from recordatorio_reglas where activa") == 3
    op = fab.usuario("operador"); adm = fab.usuario("admin")
    db.como(op)
    db.q("update recordatorio_reglas set activa=false")
    assert db.cur.rowcount == 0
    db.como(adm)
    db.q("update recordatorio_reglas set anticipaciones_dias='{60,30}' where tipo_objeto='documento'")
    assert db.cur.rowcount == 1
