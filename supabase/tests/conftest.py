"""Infraestructura de pruebas: Postgres embebido + stub de Supabase + migraciones reales."""
import json
import pathlib
import shutil
import subprocess
import uuid

import psycopg2
import pytest

RAIZ = pathlib.Path(__file__).resolve().parents[2]
MIGRACIONES = sorted((RAIZ / "supabase" / "migrations").glob("*.sql"))
STUB = pathlib.Path(__file__).parent / "_supabase_stub.sql"
PG = RAIZ / ".tools" / "pg" / "bin"          # Postgres local (ver docs/PRUEBAS.md)
PGDATA = RAIZ / ".tools" / "pgdata_test"
SOCKET = RAIZ / ".tools" / "run"
PUERTO = "54329"


def _sh(*args):
    subprocess.run([str(a) for a in args], check=True, capture_output=True, text=True)


@pytest.fixture(scope="session")
def servidor():
    if not (PG / "initdb").exists():
        pytest.exit("Falta Postgres local en .tools/pg. Ver docs/PRUEBAS.md", returncode=2)
    if PGDATA.exists():
        shutil.rmtree(PGDATA)
    SOCKET.mkdir(parents=True, exist_ok=True)
    _sh(PG / "initdb", "-D", PGDATA, "-U", "postgres", "--auth=trust", "-E", "UTF8")
    _sh(PG / "pg_ctl", "-D", PGDATA, "-w", "-l", RAIZ / ".tools" / "pg.log", "start",
        "-o", f"-p {PUERTO} -k {SOCKET} -c listen_addresses=''")
    yield
    _sh(PG / "pg_ctl", "-D", PGDATA, "-m", "immediate", "stop")
    shutil.rmtree(PGDATA, ignore_errors=True)


@pytest.fixture(scope="session")
def uri(servidor):
    base = f"postgresql://postgres@/postgres?host={SOCKET}&port={PUERTO}"
    admin = psycopg2.connect(base)
    admin.autocommit = True
    admin.cursor().execute("create database sf_test")
    admin.close()
    uri = base.replace("/postgres?", "/sf_test?")
    with psycopg2.connect(uri) as c:
        c.autocommit = True
        cur = c.cursor()
        cur.execute(STUB.read_text())
        for m in MIGRACIONES:
            try:
                cur.execute(m.read_text())
            except Exception as e:  # mostrar qué migración falló
                raise RuntimeError(f"Falla en {m.name}: {e}") from e
    return uri


class Db:
    """Conexión de prueba. Cada test corre en una transacción que se revierte."""

    def __init__(self, conn):
        self.conn = conn
        self.cur = conn.cursor()

    def q(self, sql, params=None):
        self.cur.execute(sql, params)
        return self.cur.fetchall() if self.cur.description else None

    def uno(self, sql, params=None):
        r = self.q(sql, params)
        return r[0][0] if r else None

    def como(self, usuario_id=None, rol="authenticated", aal="aal2"):
        """Ejecuta lo siguiente como un usuario de Supabase (rol de BD + JWT). Por defecto con segundo factor (aal2)."""
        self.cur.execute("reset role")
        claims = json.dumps({"sub": str(usuario_id), "aal": aal}) if usuario_id else ""
        self.cur.execute("select set_config('request.jwt.claims', %s, true)", (claims,))
        if rol:
            self.cur.execute(f"set role {rol}")

    def sistema(self):
        self.cur.execute("reset role")
        self.cur.execute("select set_config('request.jwt.claims', '', true)")

    def savepoint_error(self, sql, params=None):
        """Ejecuta y devuelve (excepción) o None, sin romper la transacción."""
        self.cur.execute("savepoint sp")
        try:
            self.cur.execute(sql, params)
            if self.cur.description:
                self.cur.fetchall()
            self.cur.execute("release savepoint sp")
            return None
        except psycopg2.Error as e:
            self.cur.execute("rollback to savepoint sp")
            return e


@pytest.fixture()
def db(uri):
    conn = psycopg2.connect(uri)
    conn.autocommit = False
    d = Db(conn)
    yield d
    conn.rollback()
    conn.close()


# ----- Fábricas de datos de PRUEBA (no son datos de producción) ---------------
class Fab:
    def __init__(self, db):
        self.db = db
        self.n = 0

    def usuario(self, rol="operador", activo=True):
        self.db.sistema()
        uid = uuid.uuid4()
        self.db.q("insert into auth.users (id, email) values (%s, %s)", (str(uid), f"{uid}@test.local"))
        self.db.q("update perfiles set rol=%s, activo=%s where id=%s", (rol, activo, str(uid)))
        return uid

    def vehiculo(self, patente=None, estado="activo", tanque=60):
        self.db.sistema()
        self.n += 1
        patente = patente or f"AAA{self.n:03d}"
        return self.db.uno(
            "insert into vehiculos (patente,tipo,marca,modelo,combustible,capacidad_tanque_l,estado,fecha_alta)"
            " values (%s,'funebre','TestMarca','TestModelo','gasoil',%s,%s,date '2026-01-01') returning id",
            (patente, tanque, estado))

    def chofer(self, perfil_id=None, licencia="2099-12-31", estado="activo"):
        self.db.sistema()
        self.n += 1
        return self.db.uno(
            "insert into choferes (perfil_id,nombre,apellido,estado,licencia_vencimiento)"
            " values (%s,'Test','Chofer',%s,%s) returning id",
            (str(perfil_id) if perfil_id else None, estado, licencia))

    def lectura(self, vehiculo, km, fecha="now() - interval '1 hour'"):
        self.db.sistema()
        return self.db.uno(
            f"insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,%s,{fecha},'manual') returning id",
            (str(vehiculo), km))


@pytest.fixture()
def fab(db):
    return Fab(db)
