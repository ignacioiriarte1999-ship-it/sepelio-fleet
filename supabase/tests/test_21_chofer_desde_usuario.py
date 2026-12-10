"""Alta de chofer precargada desde un usuario existente: queda vinculado y se copia el teléfono."""

ALTA = "insert into choferes (perfil_id, nombre, apellido) values (%s, 'Juan', 'Pérez') returning id"


def test_admin_crea_la_ficha_vinculada_y_con_telefono(db, fab):
    admin = fab.usuario("admin"); chofer = fab.usuario("chofer"); db.sistema()
    db.como(admin)
    c = db.uno(ALTA, (str(chofer),))
    db.uno("insert into choferes_datos_personales (chofer_id, telefono) values (%s, '+5491122334455') returning id", (str(c),))
    db.sistema()
    assert db.q("select perfil_id::text from choferes where id=%s", (str(c),)) == [(str(chofer),)]
    assert db.q("select telefono from choferes_datos_personales where chofer_id=%s", (str(c),)) == [("+5491122334455",)]


def test_operador_no_puede_crearla_vinculada(db, fab):
    op = fab.usuario("operador"); chofer = fab.usuario("chofer"); db.sistema()
    db.como(op)
    assert db.savepoint_error(ALTA, (str(chofer),)) is not None


def test_un_usuario_no_puede_tener_dos_fichas(db, fab):
    admin = fab.usuario("admin"); chofer = fab.usuario("chofer"); fab.chofer(perfil_id=chofer); db.sistema()
    db.como(admin)
    assert db.savepoint_error(ALTA, (str(chofer),)) is not None
