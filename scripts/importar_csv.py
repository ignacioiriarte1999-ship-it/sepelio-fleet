#!/usr/bin/env python3
"""
Importador de datos históricos de SEPELIO FLEET (vehículos, choferes y documentos de vehículos) desde CSV.

Reglas de seguridad:
  * SIMULACRO por defecto: valida todo y muestra el informe SIN escribir. Para escribir hace falta --aplicar.
  * TODO O NADA: si una sola fila tiene un error, no se escribe nada. Se aplica en UNA transacción.
  * La conexión se toma de la variable de entorno DATABASE_URL (nunca por argumento, para que no quede en el historial
    de la terminal ni en la lista de procesos). Es la cadena de conexión DIRECTA de tu proyecto de Supabase.
  * No inventa datos: las filas de ejemplo de las plantillas (marcadas «EJEMPLO») se rechazan.
  * No pisa nada: si una patente, legajo o DNI ya existe, es un error (hay que resolverlo a mano).
  * Todo queda auditado (la tabla de auditoría registra cada alta) con el request_id «importacion-<fecha>».

Uso:
    export DATABASE_URL='postgresql://...'            # no lo pegues en chats ni lo subas al repo
    python3 scripts/importar_csv.py --carpeta datos/            # simulacro
    python3 scripts/importar_csv.py --carpeta datos/ --aplicar  # escribe
Archivos (todos opcionales, en la carpeta): vehiculos.csv, choferes.csv, documentos_vehiculos.csv
"""
from __future__ import annotations

import argparse
import csv
import io
import os
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

PATENTE = re.compile(r"^([A-Z]{3}[0-9]{3}|[A-Z]{2}[0-9]{3}[A-Z]{2})$")
MARCA_EJEMPLO = "EJEMPLO"

TIPOS_VEHICULO = {"funebre": "funebre", "coche funebre": "funebre", "traslado": "traslado", "unidad de traslado": "traslado",
                  "camioneta": "camioneta", "administrativo": "administrativo", "auto administrativo": "administrativo"}
COMBUSTIBLES = {"nafta": "nafta", "gasoil": "gasoil", "diesel": "gasoil", "gnc": "gnc"}
ORDEN_COMBUSTIBLES = ["nafta", "gasoil", "gnc"]


def combustibles_de(txt):
    """«nafta + GNC», «nafta y gnc», «nafta/gnc» → ['nafta', 'gnc']. None si alguno no se reconoce."""
    partes = [x for x in re.split(r"\s*(?:\+|/|,|;|\by\b)\s*", norm(txt)) if x]
    if not partes:
        return None
    vals = [COMBUSTIBLES.get(x) for x in partes]
    if None in vals:
        return None
    return sorted(set(vals), key=ORDEN_COMBUSTIBLES.index)
TIPOS_DOC_VEHICULO = {"seguro": "seguro", "rto": "rto", "vtv": "rto", "cedula verde": "cedula_verde", "cedula_verde": "cedula_verde",
                      "habilitacion": "habilitacion", "patente": "patente", "otro": "otro"}


def norm(s: str | None) -> str:
    """Minúsculas, sin tildes ni espacios sobrantes (para comparar valores escritos a mano)."""
    t = unicodedata.normalize("NFD", (s or "").strip().lower())
    return re.sub(r"\s+", " ", "".join(c for c in t if unicodedata.category(c) != "Mn"))


def cuit_valido(valor: str) -> bool:
    d = re.sub(r"\D", "", valor)
    if len(d) != 11:
        return False
    suma = sum(int(d[i]) * p for i, p in enumerate([5, 4, 3, 2, 7, 6, 5, 4, 3, 2]))
    dv = 11 - suma % 11
    dv = 0 if dv == 11 else 9 if dv == 10 else dv
    return dv == int(d[10])


def fecha(valor: str | None, campo: str, errores: list[str]) -> str | None:
    """Acepta AAAA-MM-DD o DD/MM/AAAA. Devuelve ISO o None (agregando el error si no se entiende)."""
    v = (valor or "").strip()
    if not v:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y"):
        try:
            return datetime.strptime(v, fmt).date().isoformat()
        except ValueError:
            pass
    errores.append(f"{campo}: fecha inválida «{v}» (usá AAAA-MM-DD o DD/MM/AAAA)")
    return None


def entero(valor: str | None, campo: str, errores: list[str], minimo: int = 0, maximo: int | None = None) -> int | None:
    v = (valor or "").strip().replace(".", "")
    if not v:
        return None
    if not re.fullmatch(r"\d+", v) or int(v) < minimo or (maximo is not None and int(v) > maximo):
        errores.append(f"{campo}: número inválido «{valor}»")
        return None
    return int(v)


@dataclass
class Informe:
    errores: list[str] = field(default_factory=list)       # «archivo línea N: mensaje»
    vehiculos: list[dict] = field(default_factory=list)
    choferes: list[dict] = field(default_factory=list)
    documentos: list[dict] = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return not self.errores


def leer_csv(texto: str) -> list[dict[str, str]]:
    """Lee un CSV con BOM, separador «;» o «,» y encabezados sin importar mayúsculas."""
    texto = texto.lstrip("﻿")
    muestra = texto.split("\n", 1)[0]
    sep = ";" if muestra.count(";") >= muestra.count(",") else ","
    lector = csv.DictReader(io.StringIO(texto), delimiter=sep)
    filas = []
    for f in lector:
        filas.append({norm(k).replace(" ", "_"): (v or "").strip() for k, v in f.items() if k})
    return filas


def _req(f: dict, campo: str, errs: list[str]) -> str:
    v = f.get(campo, "").strip()
    if not v:
        errs.append(f"{campo}: es obligatorio")
    return v


def validar_vehiculos(filas: list[dict], existentes: set[str]) -> tuple[list[dict], list[str]]:
    out, errores, vistas = [], [], set()
    for n, f in enumerate(filas, start=2):
        e: list[str] = []
        patente = re.sub(r"[\s-]", "", f.get("patente", "")).upper()
        if not PATENTE.match(patente):
            e.append(f"patente: inválida «{f.get('patente', '')}» (AAA123 o AA123BB)")
        elif patente in vistas:
            e.append(f"patente {patente}: repetida en el archivo")
        elif patente in existentes:
            e.append(f"patente {patente}: ya existe en el sistema")
        tipo = TIPOS_VEHICULO.get(norm(f.get("tipo")))
        if not tipo:
            e.append(f"tipo: inválido «{f.get('tipo', '')}» (fúnebre, traslado, camioneta, administrativo)")
        marca, modelo = _req(f, "marca", e), _req(f, "modelo", e)
        if marca.upper() == MARCA_EJEMPLO:
            e.append("es una fila de ejemplo de la plantilla: borrala")
        combs = combustibles_de(f.get("combustible"))
        comb = combs[0] if combs else None
        if not combs:
            e.append(f"combustible: inválido «{f.get('combustible', '')}» (nafta, gasoil, GNC; si usa dos: nafta + GNC)")
        def capacidad(campo, obligatoria):
            txt = (f.get(campo) or "").replace(",", ".")
            if not txt and not obligatoria:
                return None
            try:
                val = float(txt)
                if not 0 < val <= 999:
                    raise ValueError
                return val
            except ValueError:
                e.append(f"{campo}: inválida «{f.get(campo) or ''}»" + (" (obligatoria si usa nafta o gasoil)" if not txt else ""))
                return None
        usa_liquido = not combs or bool({"nafta", "gasoil"} & set(combs))
        cap = capacidad("capacidad_tanque_l", usa_liquido) if usa_liquido else None
        cap_gnc = capacidad("capacidad_gnc_m3", False) if combs and "gnc" in combs else None
        anio = entero(f.get("anio"), "anio", e, 1950, 2100)
        km = entero(f.get("km_actual"), "km_actual", e, 0)
        if e:
            errores += [f"vehiculos.csv línea {n}: {m}" for m in e]
            continue
        vistas.add(patente)
        out.append(dict(patente=patente, tipo=tipo, marca=marca, modelo=modelo, anio=anio, vin=f.get("vin") or None,
                        nro_motor=f.get("nro_motor") or None, combustible=comb, combustibles=combs, capacidad=cap, capacidad_gnc=cap_gnc, km=km))
    return out, errores


def validar_choferes(filas: list[dict], legajos: set[str], dnis: set[str]) -> tuple[list[dict], list[str]]:
    out, errores, leg_v, dni_v = [], [], set(), set()
    for n, f in enumerate(filas, start=2):
        e: list[str] = []
        nombre, apellido = _req(f, "nombre", e), _req(f, "apellido", e)
        if nombre.upper() == MARCA_EJEMPLO or apellido.upper() == MARCA_EJEMPLO:
            e.append("es una fila de ejemplo de la plantilla: borrala")
        legajo = f.get("legajo") or None
        if legajo and (legajo in leg_v or legajo in legajos):
            e.append(f"legajo {legajo}: repetido o ya existe")
        dni = re.sub(r"\D", "", f.get("dni", "")) or None
        if dni and not re.fullmatch(r"\d{7,8}", dni):
            e.append(f"dni: inválido «{f.get('dni')}»")
        elif dni and (dni in dni_v or dni in dnis):
            e.append(f"dni {dni}: repetido o ya existe")
        cuil = re.sub(r"\D", "", f.get("cuil", "")) or None
        if cuil and not cuit_valido(cuil):
            e.append(f"cuil: inválido «{f.get('cuil')}» (revisá el dígito verificador)")
        lic_venc = fecha(f.get("licencia_vencimiento"), "licencia_vencimiento", e)
        nacimiento = fecha(f.get("fecha_nacimiento"), "fecha_nacimiento", e)
        if nacimiento and nacimiento >= date.today().isoformat():
            e.append("fecha_nacimiento: debe ser pasada")
        ingreso = fecha(f.get("fecha_ingreso"), "fecha_ingreso", e)
        if e:
            errores += [f"choferes.csv línea {n}: {m}" for m in e]
            continue
        if legajo:
            leg_v.add(legajo)
        if dni:
            dni_v.add(dni)
        out.append(dict(nombre=nombre, apellido=apellido, legajo=legajo, ingreso=ingreso, lic_cat=f.get("licencia_categoria") or None,
                        lic_num=f.get("licencia_numero") or None, lic_venc=lic_venc, dni=dni, cuil=cuil,
                        domicilio=f.get("domicilio") or None, telefono=f.get("telefono") or None, nacimiento=nacimiento))
    return out, errores


def validar_documentos(filas: list[dict], patentes_validas: set[str]) -> tuple[list[dict], list[str]]:
    out, errores, vistos = [], [], set()
    for n, f in enumerate(filas, start=2):
        e: list[str] = []
        patente = re.sub(r"[\s-]", "", f.get("patente", "")).upper()
        if patente not in patentes_validas:
            e.append(f"patente {patente or '(vacía)'}: no está en vehiculos.csv ni en el sistema")
        tipo = TIPOS_DOC_VEHICULO.get(norm(f.get("tipo")))
        if not tipo:
            e.append(f"tipo: inválido «{f.get('tipo', '')}» (seguro, RTO, cédula verde, habilitación, patente, otro)")
        emision = fecha(f.get("emision"), "emision", e)
        venc = fecha(f.get("vencimiento"), "vencimiento", e)
        if emision and venc and emision > venc:
            e.append("el vencimiento es anterior a la emisión")
        if tipo and tipo != "otro" and (patente, tipo) in vistos:
            e.append(f"ya hay otro {tipo} vigente para {patente} en el archivo (el sistema admite uno vigente por tipo)")
        if e:
            errores += [f"documentos_vehiculos.csv línea {n}: {m}" for m in e]
            continue
        vistos.add((patente, tipo))
        out.append(dict(patente=patente, tipo=tipo, numero=f.get("numero") or None, emision=emision, vencimiento=venc))
    return out, errores


def preparar(carpeta: Path, existentes_patentes: set[str], legajos: set[str], dnis: set[str], docs_existentes: set[tuple[str, str]] = frozenset()) -> Informe:
    inf = Informe()
    def leer(nombre: str):
        p = carpeta / nombre
        return leer_csv(p.read_text(encoding="utf-8-sig")) if p.exists() else None
    v, c, d = leer("vehiculos.csv"), leer("choferes.csv"), leer("documentos_vehiculos.csv")
    if v is not None:
        inf.vehiculos, errs = validar_vehiculos(v, existentes_patentes); inf.errores += errs
    if c is not None:
        inf.choferes, errs = validar_choferes(c, legajos, dnis); inf.errores += errs
    if d is not None:
        validas = existentes_patentes | {x["patente"] for x in inf.vehiculos}
        inf.documentos, errs = validar_documentos(d, validas); inf.errores += errs
        for x in inf.documentos:
            if (x["patente"], x["tipo"]) in docs_existentes:
                inf.errores.append(f"documentos_vehiculos.csv: {x['patente']} ya tiene un {x['tipo']} vigente en el sistema (renovalo desde la aplicación)")
    if v is None and c is None and d is None:
        inf.errores.append("No se encontró ningún archivo (vehiculos.csv, choferes.csv, documentos_vehiculos.csv) en la carpeta")
    return inf


def aplicar(conn, inf: Informe, request_id: str) -> dict[str, int]:
    """Escribe todo con la conexión recibida SIN confirmar (quien llama hace commit o rollback)."""
    if inf.errores:
        raise ValueError("No se puede aplicar un informe con errores")
    cur = conn.cursor()
    cur.execute("select set_config('app.request_id', %s, true)", (request_id,))
    ids: dict[str, str] = {}
    for v in inf.vehiculos:
        cur.execute("insert into vehiculos (patente,tipo,marca,modelo,anio,vin,nro_motor,combustible,combustibles,capacidad_tanque_l,capacidad_gnc_m3) "
                    "values (%s,%s,%s,%s,%s,%s,%s,%s,%s::tipo_combustible[],%s,%s) returning id",
                    (v["patente"], v["tipo"], v["marca"], v["modelo"], v["anio"], v["vin"], v["nro_motor"], v["combustible"],
                     v.get("combustibles") or [v["combustible"]], v["capacidad"], v.get("capacidad_gnc")))
        ids[v["patente"]] = cur.fetchone()[0]
        if v["km"] is not None:   # el kilometraje inicial entra al libro de odómetro (única fuente de verdad)
            cur.execute("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) values (%s,%s,now() - interval '1 minute','manual')", (ids[v["patente"]], v["km"]))
    for c in inf.choferes:
        cur.execute("insert into choferes (nombre,apellido,legajo,fecha_ingreso,licencia_categoria,licencia_numero,licencia_vencimiento) values (%s,%s,%s,%s,%s,%s,%s) returning id",
                    (c["nombre"], c["apellido"], c["legajo"], c["ingreso"], c["lic_cat"], c["lic_num"], c["lic_venc"]))
        cid = cur.fetchone()[0]
        if any(c[k] for k in ("dni", "cuil", "domicilio", "telefono", "nacimiento")):
            cur.execute("insert into choferes_datos_personales (chofer_id,dni,cuil,domicilio,telefono,fecha_nacimiento) values (%s,%s,%s,%s,%s,%s)",
                        (cid, c["dni"], c["cuil"], c["domicilio"], c["telefono"], c["nacimiento"]))
    for d in inf.documentos:
        vid = ids.get(d["patente"])
        if vid is None:
            cur.execute("select id from vehiculos where patente=%s and anulado_at is null", (d["patente"],))
            vid = cur.fetchone()[0]
        cur.execute("insert into documentos (vehiculo_id,tipo,numero,emision,vencimiento) values (%s,%s,%s,%s,%s)",
                    (vid, d["tipo"], d["numero"], d["emision"], d["vencimiento"]))
    return {"vehiculos": len(inf.vehiculos), "choferes": len(inf.choferes), "documentos": len(inf.documentos)}


def consultar_existentes(conn) -> tuple[set[str], set[str], set[str], set[tuple[str, str]]]:
    cur = conn.cursor()
    cur.execute("select patente from vehiculos where anulado_at is null"); pat = {r[0] for r in cur.fetchall()}
    cur.execute("select legajo from choferes where anulado_at is null and legajo is not null"); leg = {r[0] for r in cur.fetchall()}
    cur.execute("select dni from choferes_datos_personales where anulado_at is null and dni is not null"); dni = {r[0] for r in cur.fetchall()}
    cur.execute("select v.patente, d.tipo::text from documentos d join vehiculos v on v.id=d.vehiculo_id where d.vigente and d.anulado_at is null and d.tipo <> 'otro'")
    docs = {(r[0], r[1]) for r in cur.fetchall()}
    return pat, leg, dni, docs


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Importa vehículos, choferes y documentos desde CSV (simulacro por defecto).")
    ap.add_argument("--carpeta", required=True, type=Path)
    ap.add_argument("--aplicar", action="store_true", help="Escribe en la base (sin esto solo valida)")
    args = ap.parse_args(argv)
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("Falta la variable de entorno DATABASE_URL (cadena de conexión directa de Supabase).", file=sys.stderr)
        return 2
    import psycopg2  # noqa: PLC0415  (solo hace falta al ejecutar contra una base)
    conn = psycopg2.connect(url)
    try:
        inf = preparar(args.carpeta, *consultar_existentes(conn))
        print(f"Vehículos: {len(inf.vehiculos)} · Choferes: {len(inf.choferes)} · Documentos: {len(inf.documentos)}")
        if inf.errores:
            print(f"\n{len(inf.errores)} ERROR(ES): no se escribió nada.\n", file=sys.stderr)
            for m in inf.errores:
                print("  - " + m, file=sys.stderr)
            return 1
        if not args.aplicar:
            print("\nSimulacro correcto: todo es válido. Para escribir, repetí con --aplicar.")
            return 0
        resumen = aplicar(conn, inf, f"importacion-{datetime.now():%Y%m%d-%H%M%S}")
        conn.commit()
        print(f"\nListo. Se importó: {resumen}")
        return 0
    except Exception as exc:  # cualquier fallo de la base deshace TODO
        conn.rollback()
        print(f"\nError al escribir; se deshizo todo: {str(exc).splitlines()[0]}", file=sys.stderr)
        return 1
    finally:
        conn.close()


if __name__ == "__main__":
    sys.exit(main())
