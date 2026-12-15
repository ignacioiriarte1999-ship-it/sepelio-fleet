#!/usr/bin/env python3
"""
Importa la planilla histórica de la flota (combustible, mantenimiento y kilometraje) a SEPELIO FLEET.

Complementa a `importar_csv.py`, que carga los maestros desde CSV: este lee el Excel de la
administración y carga, además de los vehículos que falten, el movimiento del ejercicio.

Reglas de seguridad (las mismas que importar_csv.py):
  * SIMULACRO por defecto: valida todo y muestra el informe SIN escribir. Para escribir hace falta --aplicar.
  * TODO O NADA: una sola fila con error y no se escribe nada. Se aplica en UNA transacción.
  * La conexión sale de la variable de entorno DATABASE_URL, nunca de un argumento, para que no quede
    en el historial de la terminal ni en la lista de procesos.
  * No pisa nada: un vehículo cuya patente ya existe se reutiliza, no se vuelve a crear ni se modifica.
  * Todo queda auditado con el request_id «planilla-<fecha>».

Uso:
    export DATABASE_URL='postgresql://...'
    python3 scripts/importar_planilla.py --archivo 'promo/sepelios fleet.xlsx'            # simulacro
    python3 scripts/importar_planilla.py --archivo 'promo/sepelios fleet.xlsx' --aplicar  # escribe

Lo que NO hace, y hay que decidir aparte:
  * Las salidas de la hoja «Datos Movimientos» no se convierten en asignaciones: la planilla anota la
    fecha y las horas de duración, pero no la hora de salida, y la base no permite que dos asignaciones
    del mismo vehículo se pisen en el tiempo. Inventar horarios sería inventar datos. De esa hoja se
    aprovecha lo que sí es un hecho: los kilómetros, que entran al libro de odómetro.
  * Nadie sabe, por la planilla, si una carga fue de tanque lleno. Entran como «no lleno», que es lo
    que no miente; el costo por kilómetro sale igual, pero el rendimiento en km/l no se puede calcular
    (se mide entre dos tanques llenos). Con --tanque-lleno se las marca a todas como llenas.
"""
from __future__ import annotations

import argparse
import bisect
import datetime
import os
import re
import sys
import zipfile
from collections import defaultdict
from pathlib import Path
from xml.etree import ElementTree as ET

PATENTE = re.compile(r"^([A-Z]{3}[0-9]{3}|[A-Z]{2}[0-9]{3}[A-Z]{2})$")

# La planilla no dice de qué tipo es cada unidad ni cuánto entra en el tanque. Esto es lo que se
# asume, y hay que revisarlo: el tipo cambia a qué plan de mantenimiento responde el vehículo, y la
# capacidad es lo que la aplicación usa para avisar que una carga no entra en el tanque.
# código: (tipo, litros de tanque)
SUPUESTOS = {
    1: ("administrativo", 60), 2: ("administrativo", 60), 5: ("administrativo", 60),
    6: ("administrativo", 60), 7: ("administrativo", 60), 10: ("funebre", 50),
    14: ("funebre", 50), 16: ("administrativo", 50), 17: ("traslado", 70),
    18: ("administrativo", 50), 19: ("administrativo", 50), 20: ("camioneta", 50),
    25: ("camioneta", 50), 28: ("administrativo", 50), 33: ("camioneta", 80),
    35: ("traslado", 80), 36: ("traslado", 80), 47: ("administrativo", 57),
    48: ("administrativo", 50), 53: ("administrativo", 48), 55: ("administrativo", 52),
    62: ("administrativo", 60), 65: ("camioneta", 55), 90: ("administrativo", 50),
}
TIPO_POR_DEFECTO, TANQUE_POR_DEFECTO, GNC_POR_DEFECTO = "administrativo", 50, 15

# Hora que se le asigna a cada clase de hecho dentro de su día. La planilla solo trae la fecha, pero
# el libro de odómetro necesita un orden: un vehículo sale, carga, vuelve y recién después entra al
# taller. El mantenimiento va al final del día porque es la hora que le pone la base (`fin_de_dia`).
HORAS = {"salida": 8, "combustible": 12, "regreso": 20, "mantenimiento": 23}

NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
NSR = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"


# ---------------------------------------------------------------------------------------------
# Lectura del Excel. Un .xlsx es un zip de XML: se lee con la biblioteca estándar, sin instalar nada.
# ---------------------------------------------------------------------------------------------
def leer_libro(ruta: Path) -> dict[str, list[list]]:
    z = zipfile.ZipFile(ruta)
    comp: list[str] = []
    if "xl/sharedStrings.xml" in z.namelist():
        for si in ET.fromstring(z.read("xl/sharedStrings.xml")):
            comp.append("".join(t.text or "" for t in si.iter(NS + "t")))
    estilos_fecha: set[int] = set()
    if "xl/styles.xml" in z.namelist():
        raiz = ET.fromstring(z.read("xl/styles.xml"))
        codigos = {int(n.get("numFmtId")): (n.get("formatCode") or "") for n in raiz.iter(NS + "numFmt")}
        xfs = raiz.find(NS + "cellXfs")
        for i, xf in enumerate(xfs if xfs is not None else []):
            fid = int(xf.get("numFmtId") or 0)
            code = codigos.get(fid, "")
            if 14 <= fid <= 22 or (re.search(r"[dmy]", code, re.I) and '"' not in code):
                estilos_fecha.add(i)
    rels = {r.get("Id"): "xl/" + r.get("Target").lstrip("/").replace("xl/", "")
            for r in ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))}
    hojas = {}
    for s in ET.fromstring(z.read("xl/workbook.xml")).iter(NS + "sheet"):
        hojas[s.get("name").strip()] = rels.get(s.get(NSR + "id"))
    return {n: _filas(z, comp, estilos_fecha, a) for n, a in hojas.items() if a}


def _col(ref: str) -> int:
    n = 0
    for c in re.match(r"[A-Z]+", ref).group(0):
        n = n * 26 + (ord(c) - 64)
    return n - 1


def _filas(z, comp, estilos_fecha, archivo) -> list[list]:
    out = []
    for fila in ET.fromstring(z.read(archivo)).iter(NS + "row"):
        celdas = {}
        for c in fila.iter(NS + "c"):
            t, v = c.get("t"), c.find(NS + "v")
            if t == "inlineStr":
                isn = c.find(NS + "is")
                val = "".join(x.text or "" for x in isn.iter(NS + "t")) if isn is not None else ""
            elif v is None or v.text is None:
                continue
            elif t == "s":
                val = comp[int(v.text)]
            elif t == "str":
                val = v.text
            else:
                try:
                    f = float(v.text)
                except ValueError:
                    val = v.text
                else:
                    s = c.get("s")
                    if s is not None and int(s) in estilos_fecha and 1 < f < 80000:
                        val = datetime.date(1899, 12, 30) + datetime.timedelta(days=int(f))
                    else:
                        val = int(f) if f == int(f) else f
            celdas[_col(c.get("r"))] = val
        if celdas:
            out.append([celdas.get(i, "") for i in range(max(celdas) + 1)])
    return out


def tabla(libro: dict[str, list[list]], nombre: str) -> tuple[list[str], list[list]]:
    """Las hojas de datos traen dos líneas de título y después el encabezado."""
    for clave, filas in libro.items():
        if clave.lower().endswith(nombre.lower()):
            for i, f in enumerate(filas[:8]):
                if f and str(f[0]).strip() == "Fecha":
                    return [str(x).strip() for x in f], filas[i + 1:]
    raise SystemExit(f"No encontré la hoja «{nombre}» en el archivo.")


def col(cab: list[str], nombre: str) -> int:
    try:
        return cab.index(nombre)
    except ValueError:
        raise SystemExit(f"La hoja no tiene la columna «{nombre}» (encontré: {', '.join(cab)})")


def dato(fila: list, i: int):
    return fila[i] if len(fila) > i else ""


def numero(fila: list, i: int, minimo: float = 0) -> float | None:
    v = dato(fila, i)
    return float(v) if isinstance(v, (int, float)) and v != "" and float(v) >= minimo else None


def fecha_de(fila: list, i: int) -> datetime.date | None:
    v = dato(fila, i)
    if isinstance(v, datetime.date):
        return v
    if isinstance(v, str) and re.match(r"^\d{4}-\d{2}-\d{2}$", v.strip()):
        return datetime.date.fromisoformat(v.strip())
    return None


# ---------------------------------------------------------------------------------------------
# El padrón: qué vehículo es cada código.
# ---------------------------------------------------------------------------------------------
def padron(libro) -> tuple[dict[int, dict], list[str]]:
    filas = next((f for n, f in libro.items() if n.lower().endswith("resumen por móvil")), None)
    if filas is None:
        raise SystemExit("No encontré la hoja «Resumen por Móvil» (es la que trae patente, marca y año).")
    cab = next(i for i, f in enumerate(filas[:8]) if f and str(f[0]).strip() == "Código")
    veh, descartes = {}, []
    for r in filas[cab + 1:]:
        if not r or not isinstance(dato(r, 0), int):
            continue
        cod, nombre = r[0], str(dato(r, 1)).strip()
        patente = str(dato(r, 3)).strip().upper().replace(" ", "").replace("-", "")
        if not PATENTE.match(patente):
            descartes.append(f"código {cod} «{nombre}»: patente {dato(r, 3)!r} no tiene formato argentino válido")
            continue
        anio = dato(r, 2) if isinstance(dato(r, 2), int) and 1950 <= dato(r, 2) <= 2100 else None
        # La planilla mezcla marca y modelo en un solo texto («Toyota Hiace», «AMAROK»). Se parte por
        # la primera palabra; cuando no hay segunda, el modelo queda sin dato en vez de repetir la marca.
        marca, _, modelo = nombre.partition(" ")
        tipo, tanque = SUPUESTOS.get(cod, (TIPO_POR_DEFECTO, TANQUE_POR_DEFECTO))
        veh[cod] = {"codigo": cod, "patente": patente, "marca": (marca or nombre)[:60],
                    "modelo": modelo.strip()[:60] or "—", "anio": anio, "tipo": tipo,
                    "tanque": tanque, "combustibles": set()}
    return veh, descartes


# ---------------------------------------------------------------------------------------------
# El libro de odómetro. La base rechaza una lectura menor a la anterior o mayor a una posterior, así
# que hay que elegir de antemano qué lecturas entran: se queda con la serie creciente más larga, que
# es la que descarta la menor cantidad de filas.
# ---------------------------------------------------------------------------------------------
def serie_creciente(kms: list[int]) -> set[int]:
    """Índices de la subsecuencia no decreciente más larga."""
    colas: list[int] = []        # colas[i] = índice del último elemento de la mejor serie de largo i+1
    previo: list[int | None] = [None] * len(kms)
    for i, x in enumerate(kms):
        j = bisect.bisect_right([kms[c] for c in colas], x)
        previo[i] = colas[j - 1] if j else None
        if j == len(colas):
            colas.append(i)
        else:
            colas[j] = i
    elegidos, cur = set(), colas[-1] if colas else None
    while cur is not None:
        elegidos.add(cur)
        cur = previo[cur]
    return elegidos


def momento(f: datetime.date, clase: str, orden: int) -> datetime.datetime:
    return datetime.datetime(f.year, f.month, f.day, HORAS[clase], min(orden, 59))


# ---------------------------------------------------------------------------------------------
# Armado de lo que se va a escribir.
# ---------------------------------------------------------------------------------------------
class Informe:
    def __init__(self):
        self.vehiculos: list[dict] = []     # los que hay que crear
        self.existentes: dict[int, str] = {}  # código -> patente que ya estaba en el sistema
        self.proveedores: list[str] = []
        self.cargas: list[dict] = []
        self.ordenes: list[dict] = []
        self.lecturas: list[dict] = []
        self.errores: list[str] = []
        self.avisos: list[str] = []
        self.descartes: dict[str, int] = defaultdict(int)

    def descartar(self, motivo: str):
        self.descartes[motivo] += 1


def preparar(libro, patentes_existentes: set[str], proveedores_existentes: set[str],
             tanque_lleno: bool) -> Informe:
    inf = Informe()
    veh, fuera = padron(libro)
    for d in fuera:
        inf.avisos.append(f"Queda afuera: {d}")

    # --- hechos con kilometraje, de las tres hojas, para ordenar el libro de odómetro ---
    hechos: dict[int, list[dict]] = defaultdict(list)
    por_dia: dict[tuple, int] = defaultdict(int)

    def agregar(cod, f, clase, km, extra):
        clave = (cod, f, clase)
        orden = por_dia[clave]
        por_dia[clave] += 1
        hechos[cod].append({"cuando": momento(f, clase, orden), "km": km, "clase": clase, **extra})

    cab, filas = tabla(libro, "Datos Combustible")
    i_f, i_c, i_t = col(cab, "Fecha"), col(cab, "Código"), col(cab, "Tipo")
    i_od, i_vol, i_pre, i_imp = col(cab, "Odómetro"), col(cab, "Volumen"), col(cab, "Precio unitario"), col(cab, "Importe")
    for r in filas:
        f, cod = fecha_de(r, i_f), dato(r, i_c)
        if f is None or cod not in veh:
            inf.descartar("carga de combustible sin fecha o de un vehículo que queda afuera")
            continue
        comb = "gnc" if str(dato(r, i_t)).strip().lower() == "gnc" else "nafta"
        litros, importe = numero(r, i_vol), numero(r, i_imp)
        if not litros or not importe or litros <= 0 or importe <= 0:
            inf.descartar("carga de combustible sin litros o sin importe")
            continue
        veh[cod]["combustibles"].add(comb)
        precio = numero(r, i_pre) or 0
        if abs(importe - litros * precio) > max(1.0, importe * 0.01):   # la base exige que cierren
            precio = round(importe / litros, 4)
            inf.descartar("precio por unidad recalculado para que cierre con el importe")
        km = numero(r, i_od, 100)
        agregar(cod, f, "combustible", int(km) if km else None,
                {"tipo": "carga", "combustible": comb, "litros": round(litros, 2),
                 "precio": round(precio, 4), "importe": round(importe, 2), "lleno": tanque_lleno})

    cab, filas = tabla(libro, "Datos Mantenimiento")
    i_f, i_c = col(cab, "Fecha"), col(cab, "Código")
    i_p, i_cant, i_tra = col(cab, "Comercio / proveedor"), col(cab, "Cantidad"), col(cab, "Repuesto / trabajo")
    i_km, i_imp = col(cab, "Km del vehículo"), col(cab, "Importe")
    items: dict[tuple, list[dict]] = defaultdict(list)
    for r in filas:
        f, cod = fecha_de(r, i_f), dato(r, i_c)
        if f is None or cod not in veh:
            inf.descartar("mantenimiento sin fecha o de un vehículo que queda afuera")
            continue
        importe = numero(r, i_imp)
        if not importe or importe <= 0:
            inf.descartar("mantenimiento sin importe")
            continue
        prov = str(dato(r, i_p)).strip()[:120] or "Sin proveedor"
        cant = numero(r, i_cant) or 1
        items[(cod, f, prov)].append({
            "concepto": (str(dato(r, i_tra)).strip() or "Sin detalle")[:200],
            "cantidad": cant if cant > 0 else 1, "importe": round(importe, 2),
            "km": numero(r, i_km, 100)})
    for (cod, f, prov), its in sorted(items.items(), key=lambda x: (x[0][1], str(x[0][0]))):
        kms = [i["km"] for i in its if i["km"]]
        agregar(cod, f, "mantenimiento", int(max(kms)) if kms else None,
                {"tipo": "orden", "proveedor": prov, "items": its,
                 "total": round(sum(i["importe"] for i in its), 2)})

    cab, filas = tabla(libro, "Datos Movimientos")
    i_f, i_c = col(cab, "Fecha"), col(cab, "Código")
    i_sal, i_reg = col(cab, "Km salida"), col(cab, "Km regreso")
    for r in filas:
        f, cod = fecha_de(r, i_f), dato(r, i_c)
        if f is None or cod not in veh:
            inf.descartar("movimiento sin fecha o de un vehículo que queda afuera")
            continue
        for i, clase in ((i_sal, "salida"), (i_reg, "regreso")):
            km = numero(r, i, 100)
            if km:
                agregar(cod, f, clase, int(km), {"tipo": "lectura"})
            else:
                inf.descartar("kilometraje de salida o regreso en blanco")

    # --- elegir qué lecturas entran, vehículo por vehículo ---
    for cod, hs in hechos.items():
        hs.sort(key=lambda h: (h["cuando"], h["km"] if h["km"] is not None else -1))
        con_km = [h for h in hs if h["km"] is not None]
        elegidos = serie_creciente([h["km"] for h in con_km])
        for n, h in enumerate(con_km):
            h["km_ok"] = n in elegidos
        for h in hs:
            if h["km"] is None:
                h["km_ok"] = False

    # --- pasarlo a registros ---
    for cod, v in sorted(veh.items()):
        if not v["combustibles"]:
            v["combustibles"] = {"nafta"}
        # El alta es el hecho más viejo del propio vehículo: la planilla no dice cuándo entró a la
        # flota, y poner a todos la misma fecha falsearía la antigüedad en los informes.
        propios = hechos.get(cod)
        v["desde"] = propios[0]["cuando"].date() if propios else datetime.date.today()
        if v["patente"] in patentes_existentes:
            inf.existentes[cod] = v["patente"]
        else:
            inf.vehiculos.append(v)

    vistos_prov = set(proveedores_existentes)
    for cod in sorted(hechos, key=str):
        for h in hechos[cod]:
            pat = veh[cod]["patente"]
            if h["tipo"] == "carga":
                if h["km"] is None:
                    inf.descartar("carga sin odómetro (la planilla trae 1 o la celda vacía)")
                    continue
                if not h["km_ok"]:
                    inf.descartar("carga descartada: su odómetro no encaja en la serie del vehículo")
                    continue
                inf.cargas.append({"patente": pat, "cuando": h["cuando"], "km": h["km"],
                                   "combustible": h["combustible"], "litros": h["litros"],
                                   "precio": h["precio"], "importe": h["importe"], "lleno": h["lleno"]})
            elif h["tipo"] == "orden":
                if h["proveedor"] not in vistos_prov:
                    vistos_prov.add(h["proveedor"])
                    inf.proveedores.append(h["proveedor"])
                if h["km"] is not None and not h["km_ok"]:
                    inf.descartar("orden importada sin kilometraje: el que traía no encaja en la serie")
                inf.ordenes.append({"patente": pat, "fecha": h["cuando"].date(),
                                    "proveedor": h["proveedor"], "items": h["items"],
                                    "total": h["total"], "km": h["km"] if h["km_ok"] else None})
            else:
                if not h["km_ok"]:
                    inf.descartar("lectura de odómetro descartada: no encaja en la serie del vehículo")
                    continue  # el movimiento se pierde entero: sin km no hay nada que guardar
                inf.lecturas.append({"patente": pat, "cuando": h["cuando"], "km": h["km"]})

    if not (inf.cargas or inf.ordenes or inf.lecturas):
        inf.errores.append("No quedó nada para importar.")
    return inf


# ---------------------------------------------------------------------------------------------
# Escritura. Una sola transacción; quien llama confirma o descarta.
# ---------------------------------------------------------------------------------------------
def aplicar(conn, inf: Informe, request_id: str) -> dict[str, int]:
    if inf.errores:
        raise ValueError("No se puede aplicar un informe con errores")
    cur = conn.cursor()
    cur.execute("select set_config('app.request_id', %s, true)", (request_id,))

    ids: dict[str, str] = {}
    for v in inf.vehiculos:
        combs = sorted(v["combustibles"])
        cur.execute(
            "insert into vehiculos (patente,tipo,marca,modelo,anio,combustible,combustibles,"
            "capacidad_tanque_l,capacidad_gnc_m3,fecha_alta) "
            "values (%s,%s,%s,%s,%s,%s,%s::tipo_combustible[],%s,%s,%s) returning id",
            (v["patente"], v["tipo"], v["marca"], v["modelo"], v["anio"], combs[0], combs,
             v["tanque"] if {"nafta", "gasoil"} & set(combs) else None,
             GNC_POR_DEFECTO if "gnc" in combs else None, v["desde"]))
        ids[v["patente"]] = cur.fetchone()[0]
    for p in sorted(inf.existentes.values()):
        cur.execute("select id from vehiculos where patente=%s and anulado_at is null", (p,))
        ids[p] = cur.fetchone()[0]

    prov_ids: dict[str, str] = {}
    for razon in inf.proveedores:
        cur.execute("insert into proveedores (razon_social,tipo) values (%s,'taller') returning id", (razon,))
        prov_ids[razon] = cur.fetchone()[0]
    cur.execute("select razon_social,id from proveedores where anulado_at is null")
    for razon, pid in cur.fetchall():
        prov_ids.setdefault(razon, pid)

    for l in inf.lecturas:
        cur.execute("insert into lecturas_odometro (vehiculo_id,km,fecha_hora,origen) "
                    "values (%s,%s,%s,'manual')", (ids[l["patente"]], l["km"], l["cuando"]))
    for c in inf.cargas:
        cur.execute(
            "insert into cargas_combustible (vehiculo_id,fecha_hora,litros,precio_litro,importe_total,"
            "km,tanque_lleno,combustible) values (%s,%s,%s,%s,%s,%s,%s,%s)",
            (ids[c["patente"]], c["cuando"], c["litros"], c["precio"], c["importe"],
             c["km"], c["lleno"], c["combustible"]))
    for o in inf.ordenes:
        concepto = ", ".join(i["concepto"] for i in o["items"])[:300]
        cur.execute(
            "insert into ordenes_mantenimiento (vehiculo_id,tipo,estado,proveedor_id,fecha_ingreso,"
            "fecha_egreso,km,descripcion,costo_mano_obra,costo_repuestos) "
            "values (%s,'correctivo','cerrada',%s,%s,%s,%s,%s,0,%s) returning id",
            (ids[o["patente"]], prov_ids.get(o["proveedor"]), o["fecha"], o["fecha"], o["km"],
             concepto or "Mantenimiento", o["total"]))
        oid = cur.fetchone()[0]
        for i in o["items"]:
            cur.execute("insert into orden_items (orden_id,concepto,cantidad,precio_unitario) "
                        "values (%s,%s,%s,%s)",
                        (oid, i["concepto"], i["cantidad"], round(i["importe"] / i["cantidad"], 2)))
    return {"vehículos": len(inf.vehiculos), "proveedores": len(inf.proveedores),
            "lecturas": len(inf.lecturas), "cargas": len(inf.cargas), "órdenes": len(inf.ordenes),
            "ítems": sum(len(o["items"]) for o in inf.ordenes)}


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Importa la planilla histórica de la flota (simulacro por defecto).")
    ap.add_argument("--archivo", required=True, type=Path)
    ap.add_argument("--aplicar", action="store_true", help="Escribe en la base (sin esto solo valida)")
    ap.add_argument("--tanque-lleno", action="store_true",
                    help="Marca todas las cargas como de tanque lleno (hace falta para el rendimiento en km/l)")
    args = ap.parse_args(argv)

    if not args.archivo.exists():
        print(f"No existe el archivo {args.archivo}", file=sys.stderr)
        return 2
    url = os.environ.get("DATABASE_URL")
    if not url:
        print("Falta la variable de entorno DATABASE_URL.", file=sys.stderr)
        return 2
    import psycopg2  # noqa: PLC0415  (solo hace falta al ejecutar contra una base)

    libro = leer_libro(args.archivo)
    conn = psycopg2.connect(url)
    try:
        cur = conn.cursor()
        cur.execute("select patente from vehiculos where anulado_at is null")
        patentes = {r[0] for r in cur.fetchall()}
        cur.execute("select razon_social from proveedores where anulado_at is null")
        provs = {r[0] for r in cur.fetchall()}

        inf = preparar(libro, patentes, provs, args.tanque_lleno)
        fechas = [c["cuando"].date() for c in inf.cargas] + [o["fecha"] for o in inf.ordenes]
        inf.desde = min(fechas) if fechas else datetime.date.today()

        print(f"\nPlanilla: {args.archivo}")
        print(f"Período: {inf.desde} a {max(fechas) if fechas else '—'}")
        print("\nSe va a dar de alta:")
        for v in inf.vehiculos:
            print(f"   {v['patente']}  {v['marca']} {v['modelo']} ({v['anio'] or 's/año'}) · "
                  f"{v['tipo']} · {'+'.join(sorted(v['combustibles']))} · tanque {v['tanque']} L")
        if inf.existentes:
            print(f"   (ya estaban en el sistema, se reutilizan: {', '.join(sorted(inf.existentes.values()))})")
        print(f"\nSe va a importar:")
        print(f"   {len(inf.cargas):>5} cargas de combustible")
        print(f"   {len(inf.ordenes):>5} órdenes de mantenimiento con {sum(len(o['items']) for o in inf.ordenes)} ítems")
        print(f"   {len(inf.lecturas):>5} lecturas de odómetro (de la hoja de movimientos)")
        print(f"   {len(inf.proveedores):>5} proveedores nuevos")
        if inf.descartes:
            print("\nQueda afuera:")
            for motivo, n in sorted(inf.descartes.items(), key=lambda x: -x[1]):
                print(f"   {n:>5}  {motivo}")
        if inf.avisos:
            print("\nAvisos:")
            for a in inf.avisos:
                print(f"   - {a}")
        if inf.errores:
            print("\nERRORES (no se escribe nada):", file=sys.stderr)
            for e in inf.errores:
                print(f"   - {e}", file=sys.stderr)
            return 1
        if not args.aplicar:
            print("\nSimulacro correcto: no se escribió nada. Para escribir, repetí con --aplicar.")
            return 0

        rid = f"planilla-{datetime.date.today().isoformat()}"
        hechos = aplicar(conn, inf, rid)
        conn.commit()
        print("\nAplicado (request_id «%s»):" % rid)
        for k, v in hechos.items():
            print(f"   {v:>5} {k}")
        return 0
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
