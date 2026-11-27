"""Endurecimiento: MFA aplicado en permisos, límite de login, carga idempotente y archivos huérfanos."""
import uuid

CLAVE = "a" * 64
OTRA = "b" * 64


# ------------------------------- MFA -------------------------------------------
def test_mfa_esta_obligatorio_de_fabrica(db):
    assert db.uno("select mfa_obligatorio()") is True


def test_admin_y_gerente_sin_segundo_factor_no_tienen_rol_ni_ven_nada(db, fab):
    adm = fab.usuario("admin"); ger = fab.usuario("gerente"); v = fab.vehiculo(); db.sistema()
    for uid in (adm, ger):
        db.como(uid, aal="aal1")
        assert db.uno("select mi_rol()") is None
        assert db.uno("select count(*) from vehiculos") == 0
        assert db.uno("select count(*) from auditoria") == 0
        assert db.uno("select count(*) from perfiles") == 1                  # solo su propio perfil: alcanza para ir a configurar el MFA
    # con segundo factor recuperan sus permisos
    db.como(adm, aal="aal2")
    assert db.uno("select mi_rol()::text") == "admin" and db.uno("select count(*) from vehiculos") >= 1


def test_con_aal1_no_se_pueden_ejecutar_acciones_de_admin(db, fab):
    adm = fab.usuario("admin"); db.como(adm, aal="aal1")
    e = db.savepoint_error("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) values ('MFA111','funebre','M','M','nafta',50)")
    assert e is not None and e.pgcode == "42501"
    db.q("update configuracion set valor='false' where clave='mfa_obligatorio'")
    assert db.cur.rowcount == 0                                              # no puede apagar el MFA sin tenerlo


def test_los_demas_roles_no_necesitan_mfa(db, fab):
    for rol in ("operador", "chofer", "consulta"):
        u = fab.usuario(rol); db.como(u, aal="aal1")
        assert db.uno("select mi_rol()::text") == rol


def test_sin_jwt_o_sin_claim_aal_se_trata_como_aal1(db, fab):
    adm = fab.usuario("admin"); db.sistema()
    db.q("select set_config('request.jwt.claims', %s, true)", ('{"sub": "%s"}' % adm,))
    db.q("set role authenticated")
    assert db.uno("select mi_rol()") is None


def test_el_interruptor_de_emergencia_libera_el_requisito_y_queda_auditado(db, fab):
    adm = fab.usuario("admin"); db.sistema()
    db.q("update configuracion set valor='false' where clave='mfa_obligatorio'")
    db.como(adm, aal="aal1")
    assert db.uno("select mi_rol()::text") == "admin"
    db.sistema()
    assert db.uno("select count(*) from auditoria where tabla='configuracion' and datos_despues->>'clave'='mfa_obligatorio'") >= 1


# ------------------------------- límite de login -------------------------------
def login(db):
    db.como(None, rol="service_role")


def test_bloquea_al_quinto_fallo_y_expone_hasta_cuando(db):
    login(db)
    for _ in range(4):
        assert db.uno("select login_fallo(%s)", (CLAVE,)) is None
        assert db.uno("select login_estado(%s)", (CLAVE,)) is None
    assert db.uno("select login_fallo(%s)", (CLAVE,)) is not None             # 5º: bloqueo
    hasta = db.uno("select login_estado(%s)", (CLAVE,))
    assert hasta is not None and db.uno("select %s > now() + interval '14 minutes'", (hasta,)) is True


def test_estando_bloqueada_otro_fallo_no_extiende_el_bloqueo(db):
    login(db)
    for _ in range(5):
        db.uno("select login_fallo(%s)", (CLAVE,))
    a = db.uno("select login_estado(%s)", (CLAVE,))
    db.uno("select login_fallo(%s)", (CLAVE,))
    assert db.uno("select login_estado(%s)", (CLAVE,)) == a


def test_un_login_correcto_reinicia_el_conteo(db):
    login(db)
    for _ in range(4):
        db.uno("select login_fallo(%s)", (CLAVE,))
    db.q("select login_ok(%s)", (CLAVE,))
    for _ in range(4):
        assert db.uno("select login_fallo(%s)", (CLAVE,)) is None             # vuelve a tener 4 intentos
    assert db.uno("select login_fallo(%s)", (CLAVE,)) is not None


def test_la_ventana_vence_y_el_bloqueo_expira(db):
    login(db)
    for _ in range(4):
        db.uno("select login_fallo(%s)", (CLAVE,))
    db.sistema()
    db.q("update intentos_login set primer_fallo = now() - interval '20 minutes' where clave=%s", (CLAVE,))   # ventana de 15 min vencida
    login(db)
    assert db.uno("select login_fallo(%s)", (CLAVE,)) is None                 # cuenta como el primero de una ventana nueva
    for _ in range(3):
        db.uno("select login_fallo(%s)", (CLAVE,))
    assert db.uno("select login_fallo(%s)", (CLAVE,)) is not None
    db.sistema()
    db.q("update intentos_login set bloqueado_hasta = now() - interval '1 minute' where clave=%s", (CLAVE,))
    login(db)
    assert db.uno("select login_estado(%s)", (CLAVE,)) is None                # el bloqueo expiró
    assert db.uno("select login_fallo(%s)", (CLAVE,)) is None                 # y arranca de cero


def test_las_claves_son_independientes_y_el_maximo_es_configurable(db):
    login(db)
    for _ in range(5):
        db.uno("select login_fallo(%s)", (CLAVE,))
    assert db.uno("select login_estado(%s)", (OTRA,)) is None
    for _ in range(19):
        assert db.uno("select login_fallo(%s,20)", (OTRA,)) is None            # umbral de IP más alto
    assert db.uno("select login_fallo(%s,20)", (OTRA,)) is not None


def test_el_limitador_solo_lo_usa_service_role_y_la_tabla_es_inaccesible(db, fab):
    op = fab.usuario("operador"); db.sistema()
    for sql in ("select login_fallo('%s')" % CLAVE, "select login_estado('%s')" % CLAVE, "select login_ok('%s')" % CLAVE):
        for rol, uid in (("authenticated", op), ("anon", None)):
            db.como(uid, rol=rol)
            e = db.savepoint_error(sql)
            assert e is not None and e.pgcode == "42501", (sql, rol)
    db.como(op)
    assert db.savepoint_error("select * from intentos_login").pgcode == "42501"
    db.sistema()
    db.q("insert into intentos_login (clave, fallos) values (%s, 1)", (CLAVE,))
    assert db.savepoint_error("delete from intentos_login").pgcode == "42501"           # el borrado físico también está bloqueado


def test_la_clave_debe_ser_un_hash_largo(db):
    login(db)
    e = db.savepoint_error("select login_fallo('ana@correo.com')")
    assert e is not None and e.pgcode == "23514"                              # no se aceptan correos en claro ni claves cortas


# ------------------------------- carga idempotente -----------------------------
def registrar(db, v, idc, comp="X"):
    return db.uno("select registrar_carga('r',%s,null,now() - interval '30 minutes',40,1000,40000,1500,true,null,'efectivo',%s,%s)", (str(v), comp, str(idc) if idc else None))


def test_reintento_con_la_misma_clave_devuelve_la_misma_carga_sin_duplicar(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo(); db.como(op)
    idc = uuid.uuid4()
    a = registrar(db, v, idc); b = registrar(db, v, idc); c = registrar(db, v, idc)
    assert a == b == c
    db.sistema()
    assert db.uno("select count(*) from cargas_combustible") == 1
    assert db.uno("select count(*) from lecturas_odometro where origen='combustible'") == 1
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 1500


def test_claves_distintas_o_sin_clave_siguen_siendo_cargas_distintas(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo(); db.como(op)
    registrar(db, v, uuid.uuid4(), "A")
    db.q("select registrar_carga('r',%s,null,now() - interval '20 minutes',40,1000,40000,1600,true,null,'efectivo','B',null)", (str(v),))
    db.sistema()
    assert db.uno("select count(*) from cargas_combustible") == 2


def test_una_carga_rechazada_no_deja_la_clave_ocupada(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo(); db.como(op)
    idc = uuid.uuid4()
    e = db.savepoint_error("select registrar_carga('r',%s,null,now(),40,1000,99999,1500,true,null,'efectivo','X',%s)", (str(v), str(idc)))     # importe incoherente
    assert e is not None and e.pgcode == "23514"
    assert registrar(db, v, idc) is not None                                  # el reintento corregido con la misma clave funciona


def test_el_reintento_respeta_los_permisos_de_rls(db, fab):
    cons = fab.usuario("consulta"); v = fab.vehiculo(); db.como(cons)
    e = db.savepoint_error("select registrar_carga('r',%s,null,now() - interval '1 hour',40,1000,40000,1500,true,null,'efectivo','X',%s)", (str(v), str(uuid.uuid4())))
    assert e is not None and e.pgcode == "42501"


# ------------------------------- huérfanos --------------------------------------
def test_huerfanos_lista_objetos_sin_registro_y_solo_para_admin(db, fab):
    adm = fab.usuario("admin"); op = fab.usuario("operador"); db.sistema()
    db.q("insert into storage.objects (bucket_id,name,owner_id) values ('documentos','vehiculos/x/huerfano.pdf',%s)", (str(adm),))
    db.q("insert into storage.objects (bucket_id,name,owner_id) values ('documentos','vehiculos/x/registrado.pdf',%s)", (str(adm),))
    db.q("insert into archivos (bucket,path,mime,bytes,sha256) values ('documentos','vehiculos/x/registrado.pdf','application/pdf',10,%s)", ("a" * 64,))
    db.como(adm)
    assert [(b, r) for b, r, _ in db.q("select * from huerfanos_storage()")] == [("documentos", "vehiculos/x/huerfano.pdf")]
    db.como(op)
    e = db.savepoint_error("select * from huerfanos_storage()")
    assert e is not None and e.pgcode == "42501"
    db.como(adm, aal="aal1")                                                  # un admin sin MFA tampoco
    assert db.savepoint_error("select * from huerfanos_storage()").pgcode == "42501"
