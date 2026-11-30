"""La verificación posterior a las migraciones (SQL que ejecutará el usuario en Supabase) debe dar «todo bien» sobre un esquema correcto."""
import pathlib

SQL = (pathlib.Path(__file__).resolve().parents[1] / "verificacion" / "post_migracion.sql").read_text(encoding="utf-8")
ADMIN = (pathlib.Path(__file__).resolve().parents[1] / "verificacion" / "primer_admin.sql").read_text(encoding="utf-8")


def correr(db):
    db.sistema()
    filas = db.q(SQL)
    return {(c, ctl): (ok, det) for c, ctl, ok, det in filas}


def test_todos_los_controles_de_seguridad_y_configuracion_pasan_en_un_esquema_correcto(db):
    r = correr(db)
    fallos = {k: v for k, v in r.items() if k[0] in ("seguridad", "configuracion") and not v[0]}
    assert fallos == {}, fallos
    assert len([k for k in r if k[0] == "seguridad"]) == 12 and len([k for k in r if k[0] == "configuracion"]) == 4


def test_antes_del_primer_admin_los_controles_de_arranque_estan_pendientes(db):
    r = correr(db)
    arranque = {k[1]: v[0] for k, v in r.items() if k[0] == "arranque"}
    assert list(arranque.values()) == [False, False]


def test_el_orden_pone_seguridad_primero(db):
    db.sistema()
    categorias = [c for c, *_ in db.q(SQL)]
    assert categorias == sorted(categorias, key=["seguridad", "configuracion", "arranque"].index)


def test_detecta_una_tabla_sin_rls_forzada(db):
    db.sistema()
    db.q("alter table public.vehiculos no force row level security")
    r = correr(db)
    ok, detalle = r[("seguridad", "RLS habilitada y FORZADA en todas las tablas")]
    assert ok is False and "vehiculos" in detalle


def test_detecta_un_bucket_publico(db):
    db.sistema()
    db.q("update storage.buckets set public = true where id = 'documentos'")
    ok, detalle = correr(db)[("seguridad", "Buckets «documentos» y «comprobantes» existen y son privados")]
    assert ok is False and "PÚBLICO" in detalle


def test_detecta_un_privilegio_de_borrado_concedido_por_error(db):
    db.sistema()
    db.q("grant delete on public.vehiculos to authenticated")
    assert correr(db)[("seguridad", "Ningún rol de la API tiene DELETE ni TRUNCATE")][0] is False


def test_detecta_una_funcion_interna_expuesta_a_usuarios_y_a_anonimos(db):
    db.sistema()
    db.q("grant execute on function public.login_ok(text) to authenticated")
    ok, detalle = correr(db)[("seguridad", "Usuarios con sesión: solo las funciones previstas (el resto es interno)")]
    assert ok is False and "login_ok" in detalle
    db.q("grant execute on function public.hoy_ar() to anon")
    assert correr(db)[("seguridad", "Ninguna función de public es ejecutable por usuarios sin sesión")][0] is False


def test_detecta_mfa_apagado_y_whatsapp_encendido(db):
    db.sistema()
    db.q("update configuracion set valor='false' where clave='mfa_obligatorio'")
    db.q("update configuracion set valor='true' where clave='whatsapp_habilitado'")
    r = correr(db)
    assert r[("configuracion", "MFA obligatorio para admin y gerente (mfa_obligatorio = true)")][0] is False
    assert r[("configuracion", "WhatsApp apagado (whatsapp_habilitado = false) mientras no esté contratado")][0] is False


def test_detecta_una_auditoria_alterada(db):
    db.sistema()
    db.q("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) values ('VER001','funebre','M','M','nafta',50)")
    assert correr(db)[("seguridad", "La cadena de auditoría es íntegra")][0] is True
    db.q("alter table auditoria disable trigger t10_auditoria_inmutable")
    db.q("update auditoria set datos_despues = '{}'::jsonb where id = (select min(id) from auditoria)")
    assert correr(db)[("seguridad", "La cadena de auditoría es íntegra")][0] is False


def test_los_controles_de_arranque_pasan_con_dos_admins(db, fab):
    fab.usuario("admin"); fab.usuario("admin")
    arranque = {k[1]: v[0] for k, v in correr(db).items() if k[0] == "arranque"}
    assert all(arranque.values())


def test_el_sql_del_primer_admin_promueve_solo_al_correo_indicado(db):
    db.sistema()
    db.q("insert into auth.users (id,email) values (gen_random_uuid(),'jefe@empresa.com.ar'), (gen_random_uuid(),'otro@empresa.com.ar')")
    sql = ADMIN.replace("REEMPLAZAR@correo-del-admin.com.ar", "JEFE@Empresa.com.ar")      # no distingue mayúsculas
    filas = db.q(sql)
    assert [(f[1], f[2], f[3]) for f in filas] == [("jefe@empresa.com.ar", "admin", True)]
    assert db.uno("select rol::text from perfiles where email='otro@empresa.com.ar'") == "consulta"
    assert db.q(ADMIN) == []                                                               # con el correo de plantilla no promueve a nadie
