"""Políticas RLS por rol (mínimo privilegio) y Storage."""
import uuid

import psycopg2


def ecode(e):
    return e.pgcode if e else None


class Escena:
    """Dos choferes con usuario, dos vehículos en curso y un usuario por cada rol."""

    def __init__(self, db, fab):
        self.db = db
        self.admin = fab.usuario("admin")
        self.gerente = fab.usuario("gerente")
        self.operador = fab.usuario("operador")
        self.consulta = fab.usuario("consulta")
        self.u1 = fab.usuario("chofer"); self.u2 = fab.usuario("chofer")
        self.v1 = fab.vehiculo(); self.v2 = fab.vehiculo()
        self.c1 = fab.chofer(self.u1); self.c2 = fab.chofer(self.u2)
        db.sistema()
        self.a1 = db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,km_inicio) values (%s,%s,'servicio',now() - interval '2 hours','en_curso',100) returning id", (str(self.v1), str(self.c1)))
        self.a2 = db.uno("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,estado,km_inicio) values (%s,%s,'servicio',now() - interval '2 hours','en_curso',100) returning id", (str(self.v2), str(self.c2)))


import pytest


@pytest.fixture()
def esc(db, fab):
    return Escena(db, fab)


def test_chofer_solo_ve_su_asignacion_y_su_vehiculo(db, esc):
    db.como(esc.u1)
    assert db.uno("select count(*) from asignaciones") == 1
    assert [r[0] for r in db.q("select id from vehiculos")] == [esc.v1]
    assert {r[0] for r in db.q("select vehiculo_id from lecturas_odometro")} == {esc.v1}


def test_chofer_registra_carga_propia_en_su_vehiculo(db, esc):
    db.como(esc.u1)
    db.q("insert into cargas_combustible (vehiculo_id,chofer_id,fecha_hora,litros,precio_litro,importe_total,km) "
         "values (%s,%s,now() - interval '10 minutes',30,1000,30000,150)", (str(esc.v1), str(esc.c1)))
    assert db.uno("select count(*) from cargas_combustible") == 1
    db.sistema()
    assert db.uno("select km_actual from vehiculos where id=%s", (str(esc.v1),)) == 150


def test_chofer_no_puede_cargar_en_vehiculo_ajeno_ni_a_nombre_de_otro(db, esc):
    db.como(esc.u1)
    e = db.savepoint_error("insert into cargas_combustible (vehiculo_id,chofer_id,fecha_hora,litros,precio_litro,importe_total,km) "
                           "values (%s,%s,now() - interval '10 minutes',30,1000,30000,150)", (str(esc.v2), str(esc.c1)))
    assert ecode(e) == "42501"
    e = db.savepoint_error("insert into cargas_combustible (vehiculo_id,chofer_id,fecha_hora,litros,precio_litro,importe_total,km) "
                           "values (%s,%s,now() - interval '10 minutes',30,1000,30000,150)", (str(esc.v1), str(esc.c2)))
    assert ecode(e) == "42501"


def test_chofer_sin_asignacion_en_curso_no_puede_cargar(db, fab, esc):
    db.sistema()
    db.q("update asignaciones set estado='cerrada', fin=now() - interval '1 hour', km_fin=120 where id=%s", (str(esc.a1),))
    db.como(esc.u1)
    e = db.savepoint_error("insert into cargas_combustible (vehiculo_id,chofer_id,fecha_hora,litros,precio_litro,importe_total,km) "
                           "values (%s,%s,now() - interval '10 minutes',30,1000,30000,150)", (str(esc.v1), str(esc.c1)))
    assert ecode(e) == "42501"


def test_chofer_no_ve_ni_crea_gastos_ni_vehiculos(db, esc):
    db.sistema()
    db.q("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) select 'general',id,'2026-11-10',10,'x' from categorias_gasto limit 1")
    db.como(esc.u1)
    assert db.uno("select count(*) from gastos") == 0
    assert db.uno("select count(*) from ordenes_mantenimiento") == 0
    e = db.savepoint_error("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) values ('CCC333','funebre','M','M','nafta',50)")
    assert ecode(e) == "42501"


def test_consulta_ve_flota_pero_no_costos_ni_datos_personales(db, esc):
    db.sistema()
    db.q("insert into choferes_datos_personales (chofer_id,dni) values (%s,'12345678')", (str(esc.c1),))
    db.q("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) select 'general',id,'2026-11-10',10,'x' from categorias_gasto limit 1")
    total_vehiculos = db.uno("select count(*) from vehiculos")      # incluye lo que otros tests hayan confirmado
    db.como(esc.consulta)
    assert db.uno("select count(*) from vehiculos") == total_vehiculos
    assert db.uno("select count(*) from asignaciones") == 2
    for t in ("gastos", "cargas_combustible", "ordenes_mantenimiento", "choferes_datos_personales", "distribuciones_costo", "auditoria"):
        assert db.uno(f"select count(*) from {t}") == 0, t
    e = db.savepoint_error("insert into proveedores (razon_social) values ('X')")
    assert ecode(e) == "42501"


def test_operador_no_modifica_configuracion_ni_roles(db, esc):
    db.como(esc.operador)
    db.q("update configuracion set valor='1'")
    assert db.cur.rowcount == 0
    e = db.savepoint_error("insert into configuracion (clave,valor) values ('x','1')")
    assert ecode(e) == "42501"
    db.q("update perfiles set rol='admin' where id=%s", (str(esc.operador),))
    assert db.cur.rowcount == 0
    db.sistema()
    assert db.uno("select rol::text from perfiles where id=%s", (str(esc.operador),)) == "operador"


def test_trigger_impide_autoescalada_aun_sin_rls(db, esc):
    db.como(esc.operador, rol=None)          # solo claims: RLS no aplica, el trigger sí
    e = db.savepoint_error("update perfiles set rol='admin' where id=%s", (str(esc.operador),))
    assert ecode(e) == "42501"


def test_siempre_queda_un_admin_activo(db, esc):
    db.sistema()
    e = db.savepoint_error("update perfiles set rol='consulta' where id=%s", (str(esc.admin),))
    assert ecode(e) == "23514" and "administrador" in str(e)
    otro = uuid.uuid4()
    db.q("insert into auth.users (id,email) values (%s,'otro@test.local')", (str(otro),))
    db.q("update perfiles set rol='admin', activo=true where id=%s", (str(otro),))
    db.q("update perfiles set rol='consulta' where id=%s", (str(esc.admin),))     # ahora sí hay otro admin


def test_nadie_puede_borrar_filas_via_api(db, esc):
    for rol_uid in (esc.admin, esc.operador):
        db.como(rol_uid)
        e = db.savepoint_error("delete from vehiculos")
        assert ecode(e) == "42501"
        e = db.savepoint_error("truncate vehiculos")
        assert ecode(e) == "42501"


def test_usuario_inactivo_no_accede_a_nada(db, fab):
    inactivo = fab.usuario("admin", activo=False)
    fab.vehiculo()
    db.como(inactivo)
    assert db.uno("select count(*) from vehiculos") == 0
    assert db.uno("select count(*) from auditoria") == 0
    assert db.uno("select count(*) from perfiles") == 1          # solo el propio
    assert db.uno("select public.mi_rol()") is None


def test_alta_en_auth_crea_perfil_inactivo_y_sin_privilegios(db):
    db.sistema()
    u = uuid.uuid4()
    db.q("insert into auth.users (id,email) values (%s,'nuevo@test.local')", (str(u),))
    assert db.q("select rol::text, activo from perfiles where id=%s", (str(u),)) == [("consulta", False)]


def test_anon_no_accede_a_nada(db, fab):
    fab.vehiculo()
    db.como(None, rol="anon")
    e = db.savepoint_error("select * from vehiculos")
    assert ecode(e) == "42501"
    e = db.savepoint_error("select * from auditoria")
    assert ecode(e) == "42501"


def test_datos_personales_solo_admin_gerente_y_titular(db, esc):
    db.sistema()
    db.q("insert into choferes_datos_personales (chofer_id,dni) values (%s,'11111111'),(%s,'22222222')", (str(esc.c1), str(esc.c2)))
    conteos = {}
    for nombre, uid in [("admin", esc.admin), ("gerente", esc.gerente), ("operador", esc.operador), ("chofer1", esc.u1)]:
        db.como(uid)
        conteos[nombre] = db.uno("select count(*) from choferes_datos_personales")
    assert conteos == {"admin": 2, "gerente": 2, "operador": 0, "chofer1": 1}
    db.como(esc.gerente)
    db.q("update choferes_datos_personales set domicilio='x'")
    assert db.cur.rowcount == 0                      # el gerente lee pero no modifica


def test_notificaciones_solo_las_propias_y_solo_marcar_leida(db, esc):
    db.sistema()
    db.q("insert into notificaciones (usuario_id,tipo,titulo) values (%s,'t','A'),(%s,'t','B')", (str(esc.operador), str(esc.gerente)))
    db.como(esc.operador)
    assert db.uno("select count(*) from notificaciones") == 1
    db.q("update notificaciones set leida_at=now()")
    assert db.cur.rowcount == 1
    e = db.savepoint_error("update notificaciones set titulo='hack'")
    assert ecode(e) == "23001"
    e = db.savepoint_error("insert into notificaciones (usuario_id,tipo,titulo) values (%s,'t','falsa')", (str(esc.operador),))
    assert ecode(e) == "42501"


def test_auditoria_solo_lectura_para_admin(db, esc):
    db.como(esc.admin)
    assert db.uno("select count(*) from auditoria") > 0
    e = db.savepoint_error("insert into auditoria (accion,tabla,registro_id,hash) values ('INSERT','x','1','h')")
    assert ecode(e) == "42501"
    db.como(esc.operador)
    assert db.uno("select count(*) from auditoria") == 0
    e = db.savepoint_error("select * from public.verificar_cadena_auditoria_admin()")
    assert ecode(e) == "42501"
    db.como(esc.admin)
    assert db.q("select integra from public.verificar_cadena_auditoria_admin()") == [(True,)]


def test_gasto_lo_carga_operador_pero_no_lo_aprueba_ni_modifica(db, esc):
    db.como(esc.operador)
    g = db.uno("insert into gastos (tipo_gasto,categoria_id,fecha,importe,descripcion) "
               "select 'general',id,'2026-11-10',10,'x' from categorias_gasto limit 1 returning id")
    db.q("update gastos set motivo_anulacion='No corresponde' where id=%s", (str(g),))
    assert db.cur.rowcount == 0                                  # sin política de UPDATE para operador
    db.como(esc.gerente)
    assert db.uno("select count(*) from gastos") == 1


def test_documentos_de_choferes_solo_para_admin_y_titular(db, esc):
    db.como(esc.operador)
    e = db.savepoint_error("insert into documentos (chofer_id,tipo,vencimiento) values (%s,'licencia_conducir','2030-01-01')", (str(esc.c1),))
    assert ecode(e) == "42501"
    db.q("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,'seguro','2030-01-01')", (str(esc.v1),))
    db.como(esc.admin)
    db.q("insert into documentos (chofer_id,tipo,vencimiento) values (%s,'licencia_conducir','2030-01-01')", (str(esc.c1),))
    db.q("insert into documentos (chofer_id,tipo,vencimiento) values (%s,'licencia_conducir','2030-01-01')", (str(esc.c2),))
    db.como(esc.u1)
    assert db.q("select chofer_id from documentos") == [(esc.c1,)]       # no ve el seguro del vehículo ni el de otro chofer
    db.como(esc.consulta)
    assert db.q("select tipo::text from documentos") == [("seguro",)]


def test_chofer_reporta_novedad_de_su_vehiculo_siempre_abierta(db, esc):
    db.como(esc.u1)
    n = db.uno("insert into novedades (vehiculo_id,chofer_id,tipo,descripcion) values (%s,%s,'falla','Ruido en frenos') returning id", (str(esc.v1), str(esc.c1)))
    assert db.uno("select count(*) from novedad_historial where novedad_id=%s", (str(n),)) == 1
    e = db.savepoint_error("insert into novedades (vehiculo_id,chofer_id,tipo,descripcion) values (%s,%s,'falla','x')", (str(esc.v2), str(esc.c1)))
    assert ecode(e) == "42501"
    e = db.savepoint_error("insert into novedades (vehiculo_id,chofer_id,tipo,estado,descripcion,resolucion) values (%s,%s,'falla','resuelta','x','ok')", (str(esc.v1), str(esc.c1)))
    assert ecode(e) == "42501"
    db.q("update novedades set estado='cerrada'")
    assert db.cur.rowcount == 0


def test_lectura_manual_solo_admin_u_operador_y_no_las_de_otros_origenes(db, esc):
    db.como(esc.u1)
    e = db.savepoint_error("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,200,now(),'manual')", (str(esc.v1),))
    assert ecode(e) == "42501"
    db.como(esc.operador)
    e = db.savepoint_error("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen,origen_id) values (%s,200,now(),'combustible',gen_random_uuid())", (str(esc.v1),))
    assert ecode(e) == "42501"
    db.q("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,200,now(),'manual')", (str(esc.v1),))


def test_funciones_internas_no_se_pueden_invocar_por_rpc(db, esc):
    db.como(esc.operador)
    e = db.savepoint_error("select public.registrar_lectura(%s,1,now(),'manual',null)", (str(esc.v1),))
    assert ecode(e) == "42501"


# ---------------------------------- Storage ---------------------------------
def objeto(db, bucket, nombre, owner):
    return db.uno("insert into storage.objects (bucket_id,name,owner_id) values (%s,%s,%s) returning id", (bucket, nombre, str(owner)))


def test_storage_rutas_y_buckets_permitidos(db, esc):
    db.como(esc.u1)
    objeto(db, "comprobantes", f"combustible/{esc.v1}/ticket.pdf", esc.u1)
    for bucket, ruta in [("comprobantes", "otracarpeta/x.pdf"), ("publico", "combustible/x.pdf")]:
        e = db.savepoint_error("insert into storage.objects (bucket_id,name,owner_id) values (%s,%s,%s)", (bucket, ruta, str(esc.u1)))
        assert ecode(e) in ("42501", "23503"), (bucket, ruta)
    db.como(esc.consulta)
    e = db.savepoint_error("insert into storage.objects (bucket_id,name,owner_id) values ('documentos','vehiculos/x/a.pdf',%s)", (str(esc.consulta),))
    assert ecode(e) == "42501"


def test_storage_lectura_por_rol(db, esc):
    db.sistema()
    objeto(db, "documentos", f"vehiculos/{esc.v1}/seguro.pdf", esc.admin)
    objeto(db, "documentos", f"choferes/{esc.c1}/licencia.pdf", esc.admin)
    objeto(db, "comprobantes", f"combustible/{esc.v2}/ticket.pdf", esc.u2)
    veo = {}
    for nombre, uid in [("admin", esc.admin), ("gerente", esc.gerente), ("operador", esc.operador),
                        ("chofer2", esc.u2), ("chofer1", esc.u1), ("consulta", esc.consulta)]:
        db.como(uid)
        veo[nombre] = db.uno("select count(*) from storage.objects")
    # consulta solo abre documentos de vehículos: no los de personas ni los comprobantes.
    assert veo == {"admin": 3, "gerente": 3, "operador": 2, "chofer2": 1, "chofer1": 0, "consulta": 1}


def test_storage_no_permite_borrar_ni_reemplazar(db, esc):
    db.sistema()
    objeto(db, "documentos", f"vehiculos/{esc.v1}/seguro.pdf", esc.admin)
    db.como(esc.admin)
    for sql in ("delete from storage.objects", "update storage.objects set name='x'"):
        e = db.savepoint_error(sql)
        assert ecode(e) == "42501" or db.cur.rowcount == 0


def test_solo_admin_vincula_chofer_con_usuario(db, esc, fab):
    otro_usuario = fab.usuario("chofer")
    db.como(esc.operador, rol=None)
    e = db.savepoint_error("update choferes set perfil_id=%s where id=%s", (str(otro_usuario), str(esc.c1)))
    assert ecode(e) == "42501"
    e = db.savepoint_error("insert into choferes (nombre,apellido,perfil_id) values ('A','B',%s)", (str(otro_usuario),))
    assert ecode(e) == "42501"
    db.q("insert into choferes (nombre,apellido) values ('Sin','Usuario')")        # sin vínculo: permitido
    db.como(esc.admin, rol=None)
    db.q("insert into choferes (nombre,apellido,perfil_id) values ('Con','Usuario',%s)", (str(otro_usuario),))


def test_chofer_ve_el_vehiculo_de_sus_asignaciones_cerradas_pero_no_sus_lecturas(db, fab, esc):
    """El historial del chofer muestra la patente aunque la asignación ya no esté vigente; no se abre nada más."""
    db.sistema()
    v3 = fab.vehiculo()
    db.q("insert into asignaciones (vehiculo_id,chofer_id,tipo,inicio,fin,estado,km_inicio,km_fin) "
         "values (%s,%s,'servicio',now() - interval '5 hours',now() - interval '4 hours','cerrada',10,20)", (str(v3), str(esc.c1)))
    db.como(esc.u1)
    assert {r[0] for r in db.q("select id from vehiculos")} == {esc.v1, v3}
    assert v3 not in {r[0] for r in db.q("select vehiculo_id from lecturas_odometro")}
    db.como(esc.u2)
    assert v3 not in {r[0] for r in db.q("select id from vehiculos")}


def test_archivos_sensibles_no_los_ve_el_operador_ni_consulta_ni_otros_choferes(db, esc):
    """Metadatos de archivos de personas: admin y gerente; el operador solo los normales; el chofer, lo que él subió."""
    db.sistema()
    h = "a" * 64
    ins = ("insert into archivos (bucket,path,nombre_original,mime,bytes,sha256,clasificacion) "
           "values ('documentos',%s,%s,'application/pdf',1000,%s,%s) returning id")
    normal = db.uno(ins, ("vehiculos/x/seguro.pdf", "seguro.pdf", h, "normal"))
    sensible = db.uno(ins, ("choferes/x/licencia-perez.pdf", "licencia-perez.pdf", h, "sensible"))
    visibles = {}
    for nombre, uid in [("admin", esc.admin), ("gerente", esc.gerente), ("operador", esc.operador), ("consulta", esc.consulta), ("chofer", esc.u1)]:
        db.como(uid)
        visibles[nombre] = {r[0] for r in db.q("select id from archivos")}
    assert visibles["admin"] == {normal, sensible} and visibles["gerente"] == {normal, sensible}
    assert visibles["operador"] == {normal}
    assert visibles["consulta"] == set() and visibles["chofer"] == set()


def test_consulta_ve_solo_los_archivos_de_documentos_de_vehiculos(db, esc):
    """Archivo del seguro de un vehículo: sí. Licencia de un chofer, comprobante de un gasto y archivo suelto: no."""
    db.sistema()
    h = "c" * 64
    ins = ("insert into archivos (bucket,path,nombre_original,mime,bytes,sha256,clasificacion) "
           "values (%s,%s,%s,'application/pdf',1000,%s,%s) returning id")
    a_veh = db.uno(ins, ("documentos", f"vehiculos/{esc.v1}/seguro.pdf", "seguro.pdf", h, "normal"))
    a_cho = db.uno(ins, ("documentos", f"choferes/{esc.c1}/lic.pdf", "lic.pdf", h, "sensible"))
    a_gas = db.uno(ins, ("comprobantes", "gastos/x/ticket.pdf", "ticket.pdf", h, "normal"))
    db.q("insert into documentos (vehiculo_id,tipo,vencimiento,archivo_id) values (%s,'seguro',current_date + 200,%s)", (str(esc.v1), str(a_veh)))
    db.q("insert into documentos (chofer_id,tipo,vencimiento,archivo_id) values (%s,'licencia_conducir',current_date + 200,%s)", (str(esc.c1), str(a_cho)))
    db.como(esc.consulta)
    assert {r[0] for r in db.q("select id from archivos")} == {a_veh}
    db.como(esc.operador)
    assert {r[0] for r in db.q("select id from archivos")} == {a_veh, a_gas}      # sin lo sensible (migración 23)
    db.como(esc.consulta)
    e = db.savepoint_error("insert into archivos (bucket,path,mime,bytes,sha256) values ('documentos','vehiculos/x/n.pdf','application/pdf',10,%s)", (h,))
    assert ecode(e) == "42501"                                                       # solo lectura
