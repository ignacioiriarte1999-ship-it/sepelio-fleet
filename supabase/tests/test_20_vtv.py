"""VTV cargada desde el formulario del vehículo: documento «rto» sin archivo, con su vencimiento y renovación."""

INSERT = "insert into documentos (vehiculo_id, tipo, vencimiento, reemplaza_a) values (%s, 'rto', %s, %s) returning id"


def test_operador_carga_y_renueva_la_vtv_sin_archivo(db, fab):
    op = fab.usuario("operador"); v = fab.vehiculo("VT100AA"); db.sistema()
    db.como(op)
    primera = db.uno(INSERT, (str(v), "2026-05-10", None))
    segunda = db.uno(INSERT, (str(v), "2027-05-10", str(primera)))
    db.sistema()
    assert db.q("select id::text, vigente, vencimiento::text from documentos where vehiculo_id=%s order by vencimiento", (str(v),)) == \
        [(str(primera), False, "2026-05-10"), (str(segunda), True, "2027-05-10")]


def test_no_puede_haber_dos_vtv_vigentes(db, fab):
    v = fab.vehiculo("VT200BB"); db.sistema()
    db.uno(INSERT, (str(v), "2027-01-01", None))
    assert db.savepoint_error(INSERT, (str(v), "2028-01-01", None)) is not None


def test_consulta_no_puede_cargar_la_vtv(db, fab):
    c = fab.usuario("consulta"); v = fab.vehiculo("VT300CC"); db.sistema()
    db.como(c)
    assert db.savepoint_error(INSERT, (str(v), "2027-01-01", None)) is not None
