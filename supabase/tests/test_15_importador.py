"""Importador de datos históricos: validación estricta, todo o nada y trazabilidad."""
import importlib.util
import pathlib
import subprocess
import sys

import pytest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("importar_csv", RAIZ / "scripts" / "importar_csv.py")
imp = importlib.util.module_from_spec(spec)
sys.modules["importar_csv"] = imp          # necesario para los dataclasses
spec.loader.exec_module(imp)

VEH = "patente;tipo;marca;modelo;anio;combustible;capacidad_tanque_l;km_actual;vin;nro_motor;capacidad_gnc_m3\n"
CHO = "nombre;apellido;legajo;fecha_ingreso;licencia_categoria;licencia_numero;licencia_vencimiento;dni;cuil;domicilio;telefono;fecha_nacimiento\n"
DOC = "patente;tipo;numero;emision;vencimiento\n"


def carpeta(tmp_path, veh=None, cho=None, doc=None):
    for nombre, cab, filas in (("vehiculos.csv", VEH, veh), ("choferes.csv", CHO, cho), ("documentos_vehiculos.csv", DOC, doc)):
        if filas is not None:
            (tmp_path / nombre).write_text(cab + "\n".join(filas) + "\n", encoding="utf-8-sig")
    return tmp_path


def preparar(tmp_path, db=None, **kw):
    exist = imp.consultar_existentes(db.conn) if db else (set(), set(), set(), set())
    return imp.preparar(carpeta(tmp_path, **kw), *exist)


OK_V = "AB123CD;Fúnebre;Ford;Transit;2020;Diesel;80;45.000;;"
OK_C = "Ana;Gómez;L-01;01/03/2020;D1;1234;31/05/2027;12.345.678;20-12345678-6;Calle 1;11-5555-0000;20/07/1985"
OK_D = "AB-123-CD;VTV;P-1;2026-01-01;2027-01-01"


def test_archivos_validos_se_normalizan(tmp_path):
    inf = preparar(tmp_path, veh=[OK_V], cho=[OK_C], doc=[OK_D])
    assert inf.ok, inf.errores
    v = inf.vehiculos[0]
    assert (v["patente"], v["tipo"], v["combustible"], v["km"], v["capacidad"]) == ("AB123CD", "funebre", "gasoil", 45000, 80.0)
    c = inf.choferes[0]
    assert (c["dni"], c["cuil"], c["lic_venc"], c["nacimiento"], c["ingreso"]) == ("12345678", "20123456786", "2027-05-31", "1985-07-20", "2020-03-01")
    d = inf.documentos[0]
    assert (d["patente"], d["tipo"]) == ("AB123CD", "rto")                    # «AB-123-CD» y «VTV» se interpretan


def test_cada_error_indica_archivo_y_linea_y_se_acumulan(tmp_path):
    inf = preparar(tmp_path, veh=[OK_V, "XX-1;moto;;;;kerosene;0;abc;;", "AB123CD;camioneta;Fiat;Fiorino;2018;nafta;50;;;"])
    assert not inf.ok
    texto = "\n".join(inf.errores)
    assert "vehiculos.csv línea 3: patente: inválida" in texto and "tipo: inválido «moto»" in texto
    assert "marca: es obligatorio" in texto and "combustible: inválido" in texto and "capacidad_tanque_l: inválida" in texto and "km_actual: número inválido" in texto
    assert "vehiculos.csv línea 4: patente AB123CD: repetida en el archivo" in texto
    assert len(inf.vehiculos) == 1                                              # solo la fila buena


def test_las_filas_de_ejemplo_de_las_plantillas_se_rechazan(tmp_path):
    for nombre in ("vehiculos.csv", "choferes.csv"):
        d = tmp_path / nombre[:-4]; d.mkdir()
        (d / nombre).write_text((RAIZ / "docs" / "plantillas" / nombre).read_text(encoding="utf-8"), encoding="utf-8")
        inf = imp.preparar(d, set(), set(), set())
        assert not inf.ok and any("ejemplo" in e for e in inf.errores), nombre


def test_las_plantillas_tienen_los_encabezados_que_el_importador_espera():
    for nombre, cab in (("vehiculos.csv", VEH), ("choferes.csv", CHO), ("documentos_vehiculos.csv", DOC)):
        assert (RAIZ / "docs" / "plantillas" / nombre).read_text(encoding="utf-8").splitlines()[0] == cab.strip()


def test_choferes_validan_dni_cuil_fechas_y_duplicados(tmp_path):
    inf = preparar(tmp_path, cho=["Ana;Gómez;L1;;;;;123;20-12345678-0;;;31/12/2999", "Luis;Paz;L1;;;;;;;;;", ";Sin;;;;;;;;;;", "Eva;Ríos;;;;;2025-13-45;;;;;"])
    texto = "\n".join(inf.errores)
    assert "dni: inválido" in texto and "cuil: inválido" in texto and "fecha_nacimiento: debe ser pasada" in texto
    assert "nombre: es obligatorio" in texto and "licencia_vencimiento: fecha inválida" in texto


def test_legajo_y_dni_repetidos_en_el_archivo_se_detectan(tmp_path):
    inf = preparar(tmp_path, cho=["Ana;Gómez;L1;;;;;12345678;;;;", "Luis;Paz;L1;;;;;12345678;;;;"])
    texto = "\n".join(inf.errores)
    assert "legajo L1: repetido" in texto and "dni 12345678: repetido" in texto


def test_documentos_exigen_patente_conocida_fechas_coherentes_y_un_vigente_por_tipo(tmp_path):
    inf = preparar(tmp_path, veh=[OK_V], doc=["ZZ999ZZ;seguro;;;2027-01-01", "AB123CD;seguro;A;2027-01-01;2026-01-01", "AB123CD;seguro;B;;2027-01-01", "AB123CD;seguro;C;;2028-01-01", "AB123CD;rara;;;"])
    texto = "\n".join(inf.errores)
    assert "patente ZZ999ZZ: no está" in texto and "vencimiento es anterior" in texto and "tipo: inválido «rara»" in texto
    assert "ya hay otro seguro vigente para AB123CD" in texto


def test_sin_archivos_es_un_error(tmp_path):
    assert not imp.preparar(tmp_path, set(), set(), set()).ok


def test_aplicar_escribe_todo_con_trazabilidad_y_el_km_inicial_en_el_libro(db, tmp_path):
    inf = preparar(tmp_path, db, veh=[OK_V], cho=[OK_C], doc=[OK_D])
    assert inf.ok
    db.sistema()
    assert imp.aplicar(db.conn, inf, "importacion-prueba") == {"vehiculos": 1, "choferes": 1, "documentos": 1}
    v = db.uno("select id from vehiculos where patente='AB123CD'")
    assert db.uno("select km_actual from vehiculos where id=%s", (str(v),)) == 45000
    assert db.q("select origen::text, km from lecturas_odometro where vehiculo_id=%s", (str(v),)) == [("manual", 45000)]
    assert db.uno("select count(*) from choferes_datos_personales where dni='12345678' and cuil='20123456786'") == 1
    assert db.uno("select tipo::text from documentos where vehiculo_id=%s", (str(v),)) == "rto"
    assert db.uno("select count(*) from auditoria where request_id='importacion-prueba' and tabla in ('vehiculos','choferes','documentos')") >= 3


def test_no_pisa_lo_existente_y_lo_informa(db, tmp_path):
    db.sistema()
    db.q("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) values ('AB123CD','funebre','M','M','nafta',50)")
    db.q("insert into choferes (nombre,apellido,legajo) values ('X','Y','L-01')")
    inf = preparar(tmp_path, db, veh=[OK_V], cho=[OK_C])
    texto = "\n".join(inf.errores)
    assert "patente AB123CD: ya existe" in texto and "legajo L-01: repetido o ya existe" in texto


def test_documento_de_un_vehiculo_existente_y_vigente_se_rechaza(db, tmp_path):
    db.sistema()
    v = db.uno("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) values ('AB123CD','funebre','M','M','nafta',50) returning id")
    db.q("insert into documentos (vehiculo_id,tipo,vencimiento) values (%s,'seguro','2027-01-01')", (str(v),))
    inf = preparar(tmp_path, db, doc=["AB123CD;seguro;P;;2028-01-01"])
    assert any("ya tiene un seguro vigente" in e for e in inf.errores)
    ok = preparar(tmp_path, db, doc=["AB123CD;rto;P;;2028-01-01"])             # otro tipo: válido, apunta al vehículo existente
    assert ok.ok
    db.sistema()
    imp.aplicar(db.conn, ok, "importacion-prueba")
    assert db.uno("select count(*) from documentos where vehiculo_id=%s", (str(v),)) == 2


def test_un_informe_con_errores_no_se_puede_aplicar(db, tmp_path):
    inf = preparar(tmp_path, db, veh=["mala;;;;;;;;;"])
    with pytest.raises(ValueError):
        imp.aplicar(db.conn, inf, "x")
    assert db.uno("select count(*) from vehiculos") == 0


def test_si_la_base_rechaza_una_fila_se_deshace_todo(db, tmp_path):
    """La 2.ª fila pasa la validación del archivo pero choca con la base (alta concurrente): se revierte TODA la importación."""
    inf = preparar(tmp_path, db, veh=[OK_V, "CD456EF;camioneta;Fiat;Fiorino;2018;nafta;50;100;;"])
    assert inf.ok
    db.sistema()
    db.q("insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l) values ('CD456EF','funebre','M','M','nafta',50)")   # alta concurrente
    db.conn.commit()                                           # lo ajeno queda confirmado; solo importa lo que sigue
    try:
        with pytest.raises(Exception):
            imp.aplicar(db.conn, inf, "x")
        db.conn.rollback()                                     # lo que hace main(): deshacer todo ante cualquier fallo
        assert db.uno("select count(*) from vehiculos where patente='AB123CD'") == 0          # la 1.ª fila válida NO quedó escrita
    finally:
        limpio = db.conn
        limpio.rollback()
        db.q("set session_replication_role = replica")
        db.q("delete from vehiculos where patente='CD456EF'")                                  # limpieza del dato de prueba confirmado
        db.conn.commit()


def test_leer_csv_tolera_bom_separador_coma_y_encabezados_en_mayuscula():
    filas = imp.leer_csv("﻿Patente,Tipo,Marca\nAB123CD,funebre,Ford\n")
    assert filas == [{"patente": "AB123CD", "tipo": "funebre", "marca": "Ford"}]


def test_el_script_no_corre_sin_database_url_ni_la_toma_por_argumento(tmp_path):
    r = subprocess.run([sys.executable, "-I", str(RAIZ / "scripts" / "importar_csv.py"), "--carpeta", str(tmp_path)],
                       capture_output=True, text=True, env={"PATH": "/usr/bin:/bin"})
    assert r.returncode == 2 and "DATABASE_URL" in r.stderr
    r2 = subprocess.run([sys.executable, "-I", str(RAIZ / "scripts" / "importar_csv.py"), "--carpeta", str(tmp_path), "--database-url", "x"],
                        capture_output=True, text=True, env={"PATH": "/usr/bin:/bin"})
    assert r2.returncode == 2                                                       # argparse rechaza opciones desconocidas


def test_cuit_valido():
    assert imp.cuit_valido("20-12345678-6") and not imp.cuit_valido("20123456780") and not imp.cuit_valido("123")


def test_vehiculo_con_dos_combustibles(db, tmp_path):
    inf = preparar(tmp_path, db, veh=["AE555EE;Traslado;Fiat;Doblo;2018;Nafta + GNC;60;120000;;;15", "AE557EE;Traslado;Fiat;Doblo;2018;GNC;;120000;;;12"])
    assert inf.ok, inf.errores
    assert inf.vehiculos[0]["combustibles"] == ["nafta", "gnc"]
    db.sistema()
    imp.aplicar(db.conn, inf, "importacion-prueba")
    assert db.q("select patente, combustibles::text[], capacidad_tanque_l::float, capacidad_gnc_m3::float from vehiculos where patente like 'AE55%%' order by 1") == \
        [("AE555EE", ["nafta", "gnc"], 60.0, 15.0), ("AE557EE", ["gnc"], None, 12.0)]
    sin_tanque = preparar(tmp_path, veh=["AE558EE;Traslado;Fiat;Doblo;2018;Nafta + GNC;;120000;;;15"])
    assert any("capacidad_tanque_l: inválida" in x and "obligatoria" in x for x in sin_tanque.errores)
    mal = preparar(tmp_path, veh=["AE556EE;Traslado;Fiat;Doblo;2018;Nafta y kerosene;60;120000;;"])
    assert any("combustible: inválido" in x for x in mal.errores)
