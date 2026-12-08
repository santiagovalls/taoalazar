"""Contrasta capítulos de data/capitulos.json con sus páginas en unesacra.com.

Uso:
    python -I scripts/contrastar.py 1 45 81              # descarga las páginas
    python -I scripts/contrastar.py --dir CARPETA 1 45 81  # usa CARPETA/cap1.html, ...

Compara estrofa por estrofa y verso por verso. En la página web cada estrofa es un
<div class="verse dito-trecho"> y, en las partes en verso, cada verso es un
<span class="verse-par">. Solo se colapsan los espacios en blanco ASCII.
"""

import json
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

DATOS = Path(__file__).resolve().parent.parent / "data" / "capitulos.json"
ESPACIOS_ASCII = re.compile(r"[ \t\r\n]+")
VACIOS = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}


def limpiar(texto):
    return ESPACIOS_ASCII.sub(" ", texto).strip()


class LectorCapitulo(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.pila = []  # (etiqueta, clases) dentro de la estrofa actual
        self.estrofas = []
        self.versos = None
        self.suelto = None
        self.numero_articulo = None

    def handle_starttag(self, etiqueta, atributos):
        atributos = dict(atributos)
        cls = (atributos.get("class") or "").split()
        if etiqueta == "article" and "dito-cartao" in cls:
            self.numero_articulo = atributos.get("data-dito-capitulo")
        if self.versos is None:
            if etiqueta == "div" and "dito-trecho" in cls:
                self.versos, self.suelto, self.pila = [], "", [(etiqueta, cls)]
            return
        if etiqueta in VACIOS:
            return
        self.pila.append((etiqueta, cls))
        if "verse-par" in cls:
            self.versos.append("")

    def handle_endtag(self, etiqueta):
        if self.versos is None or etiqueta in VACIOS:
            return
        self.pila.pop()
        if not self.pila:
            if self.versos:
                if limpiar(self.suelto):
                    raise ValueError("texto fuera de los versos: " + self.suelto)
                self.estrofas.append([limpiar(v) for v in self.versos])
            else:
                self.estrofas.append([limpiar(self.suelto)])
            self.versos = None

    def handle_data(self, datos):
        if self.versos is None:
            return
        cls = {c for _, lista in self.pila for c in lista}
        if "verse-num" in cls:
            return
        if "verse-par" in cls:
            self.versos[-1] += datos
        elif "verse-text" in cls:
            self.suelto += datos


def obtener_html(capitulo, carpeta):
    if carpeta:
        return (Path(carpeta) / f"cap{capitulo['numero']}.html").read_text(encoding="utf-8")
    pedido = urllib.request.Request(capitulo["fuente"], headers={"User-Agent": "tao-al-azar/1.0 (contraste)"})
    with urllib.request.urlopen(pedido, timeout=30) as r:
        return r.read().decode("utf-8")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    argumentos = sys.argv[1:]
    carpeta = None
    if argumentos[:1] == ["--dir"]:
        carpeta, argumentos = argumentos[1], argumentos[2:]
    numeros = [int(a) for a in argumentos] or [1, 45, 81]

    datos = json.loads(DATOS.read_text(encoding="utf-8"))
    por_numero = {c["numero"]: c for c in datos["capitulos"]}
    errores = 0
    for n in numeros:
        capitulo = por_numero[n]
        lector = LectorCapitulo()
        html = obtener_html(capitulo, carpeta)
        lector.feed(html)
        web, local = lector.estrofas, capitulo["estrofas"]
        edicion = re.search(r"edición\s+([\d.]+)", html)
        ed_local = re.search(r"edición\s+([\d.]+)", capitulo["edicion"]).group(1)

        problemas = []
        if lector.numero_articulo != str(n):
            problemas.append(f"la página es del capítulo {lector.numero_articulo}")
        if not edicion or edicion.group(1) != ed_local:
            problemas.append(f"edición web {edicion and edicion.group(1)} ≠ local {ed_local}")
        if len(web) != len(local):
            problemas.append(f"estrofas: web {len(web)} ≠ local {len(local)}")
        for i, (ew, el) in enumerate(zip(web, local), 1):
            if len(ew) != len(el):
                problemas.append(f"estrofa {i}: versos web {len(ew)} ≠ local {len(el)}")
            for j, (vw, vl) in enumerate(zip(ew, el), 1):
                if vw != vl:
                    problemas.append(f"estrofa {i}, verso {j}:\n    web:   {vw}\n    local: {vl}")

        versos = sum(len(e) for e in local)
        if problemas:
            errores += 1
            print(f"Capítulo {n}: DIFERENCIAS")
            for p in problemas:
                print("  - " + p)
        else:
            print(f"Capítulo {n}: idéntico ({len(local)} estrofas, {versos} versos, edición {ed_local})")
    sys.exit(1 if errores else 0)


if __name__ == "__main__":
    main()
