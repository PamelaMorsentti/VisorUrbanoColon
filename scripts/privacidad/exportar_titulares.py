#!/usr/bin/env python3
"""Genera el CSV de titulares para cargar en Supabase (tabla privado.parcela_titular).

El CSV contiene datos personales: NO se guarda en el repositorio. Se genera en la
PC (o en una carpeta privada) y se importa desde el panel de Supabase.

Uso:
  python exportar_titulares.py RUTA/Parcela.dbf SALIDA.csv [--fuente "Catastro oct-2025"]

Para recuperar el DBF original desde el historial de git (antes de la limpieza):
  git show "9246e9a^:attached_assets/SHP Octubre2025/Parcela.dbf" > Parcela_original.dbf
"""
import argparse, csv, sys
from collections import OrderedDict
from pathlib import Path

import shapefile  # pyshp

sys.path.insert(0, str(Path(__file__).parent))
from limpiar_nombres import limpiar_titular  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("dbf")
    ap.add_argument("salida")
    ap.add_argument("--fuente", default="Catastro municipal oct-2025")
    a = ap.parse_args()

    salida = Path(a.salida).resolve()
    repo = Path(__file__).resolve().parents[2]
    if repo in salida.parents and "privado" not in salida.parts:
        sys.exit("La salida está dentro del repositorio: elegí una carpeta fuera de él.")

    r = shapefile.Reader(dbf=open(a.dbf, "rb"), encoding="latin1")
    por_ncp: "OrderedDict[str, list[str]]" = OrderedDict()
    for rec in r.records():
        ncp = str(rec["NCP"] or "").strip()
        nombre = " ".join(str(rec["NOMBRE"] or "").split())
        if not ncp:
            continue
        lista = por_ncp.setdefault(ncp, [])
        if nombre and nombre not in lista:
            lista.append(nombre)

    filas = 0
    with open(salida, "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["ncp", "nombre", "titularidad_clase", "fuente"])
        for ncp, nombres in por_ncp.items():
            if not nombres:
                continue
            nombre = " / ".join(nombres)
            clase = "institucional" if all(limpiar_titular(n) for n in nombres) else "persona"
            w.writerow([ncp, nombre, clase, a.fuente])
            filas += 1
    print(f"{filas} parcelas con titular → {salida}")


if __name__ == "__main__":
    main()
