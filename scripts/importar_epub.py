"""Importa los 81 capítulos del EPUB en castellano de Une Sacra a data/capitulos.json.

Uso:
    python -I scripts/importar_epub.py RUTA/tao-te-ching-es-unesacra-com.epub

El EPUB se descarga de
https://unesacra.com/downloads/china/tao-te-ching/tao-te-ching-es-unesacra-com.epub

Solo usa la biblioteca estándar. Lee el XHTML con un parser XML (las entidades se
decodifican) y conserva la estructura: cada <p class="dt"> es una estrofa y cada
<br/> separa versos. El <span class="dsep"> vacío que acompaña a cada <br/> es un
adorno de maquetación y se descarta. El texto no se modifica: solo se colapsan los
espacios en blanco ASCII (saltos de línea del XML) dentro de cada verso.
"""

import datetime
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

XHTML = "{http://www.w3.org/1999/xhtml}"
OPF = "{http://www.idpf.org/2007/opf}"
DC = "{http://purl.org/dc/elements/1.1/}"

URL_LIBRO = "https://unesacra.com/es/leer/tradiciones-chinas/tao-te-ching/"
URL_EPUB = "https://unesacra.com/downloads/china/tao-te-ching/tao-te-ching-es-unesacra-com.epub"
TOTAL = 81

ESPACIOS_ASCII = re.compile(r"[ \t\r\n]+")
SALIDA = Path(__file__).resolve().parent.parent / "data" / "capitulos.json"


def fallar(mensaje):
    sys.exit("ERROR: " + mensaje)


def clases(elemento):
    return (elemento.get("class") or "").split()


def limpiar(texto):
    return ESPACIOS_ASCII.sub(" ", texto).strip()


def leer_credito(zf):
    raiz = ET.fromstring(zf.read("OEBPS/credits.xhtml"))
    dl = raiz.find(f".//{XHTML}dl")
    if dl is None:
        fallar("credits.xhtml no tiene la lista de créditos")
    claves = [limpiar("".join(e.itertext())) for e in dl.findall(f"{XHTML}dt")]
    valores = [limpiar("".join(e.itertext())) for e in dl.findall(f"{XHTML}dd")]
    return dict(zip(claves, valores))


def leer_opf(zf):
    raiz = ET.fromstring(zf.read("OEBPS/content.opf"))
    meta = raiz.find(f"{OPF}metadata")
    datos = {
        "titulo": meta.findtext(f"{DC}title"),
        "autor": meta.findtext(f"{DC}creator"),
        "editorial": meta.findtext(f"{DC}publisher"),
        "idioma": meta.findtext(f"{DC}language"),
        "contribuidor": meta.findtext(f"{DC}contributor"),
        "fuente_original": meta.findtext(f"{DC}source"),
    }
    for m in meta.findall(f"{OPF}meta"):
        if m.get("property") == "dcterms:license":
            datos["licencia_url"] = (m.text or "").strip()
        if m.get("property") == "dcterms:modified":
            datos["modificado"] = (m.text or "").strip()
    return datos


def estrofa_a_versos(p, numero):
    """Convierte un <p class="dt"> en la lista de sus versos."""
    versos = [p.text or ""]
    for hijo in p:
        etiqueta = hijo.tag.replace(XHTML, "")
        if etiqueta == "br":
            versos.append("")
        elif etiqueta == "span" and clases(hijo) == ["dsep"]:
            if "".join(hijo.itertext()).strip():
                fallar(f"capítulo {numero}: un span.dsep tiene texto")
        else:
            fallar(f"capítulo {numero}: marca inesperada <{etiqueta}> dentro de una estrofa")
        versos[-1] += hijo.tail or ""
    versos = [limpiar(v) for v in versos]
    if any(not v for v in versos):
        fallar(f"capítulo {numero}: verso vacío")
    return versos


def leer_capitulo(zf, nombre):
    crudo = zf.read(nombre).decode("utf-8")
    raiz = ET.fromstring(crudo)
    cuerpo = raiz.find(f"{XHTML}body")

    h1 = cuerpo.find(f"{XHTML}h1")
    if h1 is None or "dito-h" not in clases(h1):
        fallar(f"{nombre}: falta el título del capítulo")
    numero = int(limpiar("".join(h1.itertext())))
    if nombre != f"OEBPS/c{numero}.xhtml":
        fallar(f"{nombre}: el título dice {numero}")

    divs = [d for d in cuerpo.findall(f"{XHTML}div") if "dito" in clases(d)]
    if len(divs) != 1:
        fallar(f"capítulo {numero}: se esperaba un único div.dito")
    parrafos = list(divs[0])
    if any(e.tag != f"{XHTML}p" or clases(e) != ["dt"] for e in parrafos):
        fallar(f"capítulo {numero}: el div.dito contiene algo distinto de p.dt")
    estrofas = [estrofa_a_versos(p, numero) for p in parrafos]

    aviso = [p for p in cuerpo.findall(f"{XHTML}p") if "chapter-notice" in clases(p)]
    edicion = re.search(r"edición\s+([\d.]+)", "".join(aviso[0].itertext())) if aviso else None
    if not edicion:
        fallar(f"capítulo {numero}: no se encontró el aviso de edición")

    # Recuento independiente sobre el XHTML crudo, para comprobar que no se perdió nada.
    crudas = len(re.findall(r'<p class="dt"', crudo))
    saltos = len(re.findall(r"<br\s*/?>", crudo))
    if crudas != len(estrofas) or saltos != sum(len(e) - 1 for e in estrofas):
        fallar(f"capítulo {numero}: el recuento de estrofas o versos no coincide con el XHTML")

    return numero, estrofas, edicion.group(1)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    epub = Path(sys.argv[1])

    with zipfile.ZipFile(epub) as zf:
        opf = leer_opf(zf)
        credito = leer_credito(zf)
        nombres = [n for n in zf.namelist() if re.fullmatch(r"OEBPS/c\d+\.xhtml", n)]
        capitulos = [leer_capitulo(zf, n) for n in nombres]

    if opf.get("idioma") != "es":
        fallar(f"el EPUB no está en castellano (idioma: {opf.get('idioma')})")
    if opf.get("licencia_url") != "https://creativecommons.org/licenses/by-nc-sa/4.0/":
        fallar(f"licencia inesperada: {opf.get('licencia_url')}")

    version = credito.get("Versión", "")  # p. ej. «Traducción (edición 2.3)»
    traduccion = credito.get("Traducción", "")
    m = re.search(r"edición\s+([\d.]+)", version)
    if not m or not traduccion:
        fallar("los créditos no indican la versión y la traducción")
    numero_edicion = m.group(1)
    edicion = f"{version} — {traduccion}"

    capitulos.sort(key=lambda c: c[0])
    numeros = [c[0] for c in capitulos]
    if numeros != list(range(1, TOTAL + 1)):
        fallar(f"los capítulos no son exactamente 1..{TOTAL}: {numeros}")
    for numero, _, ed in capitulos:
        if ed != numero_edicion:
            fallar(f"capítulo {numero}: edición {ed}, los créditos dicen {numero_edicion}")

    datos = {
        "obra": opf["titulo"],
        "autor": opf["autor"],
        "editorial": "Une Sacra (unesacra.com)",
        "edicion": edicion,
        "licencia": "CC BY-NC-SA 4.0",
        "licencia_url": opf["licencia_url"],
        "fuente_libro": URL_LIBRO,
        "fuente_epub": URL_EPUB,
        "epub_modificado": opf.get("modificado"),
        "original": f"{credito.get('Fuente', '')} · {opf.get('fuente_original', '')}",
        "importado": datetime.date.today().isoformat(),
        "nota": "Cada estrofa es una lista de versos. El texto es el del EPUB, sin cambios.",
        "capitulos": [
            {
                "numero": numero,
                "estrofas": estrofas,
                "edicion": edicion,
                "fuente": f"{URL_LIBRO}capitulo-{numero}/",
            }
            for numero, estrofas, _ in capitulos
        ],
    }

    SALIDA.parent.mkdir(parents=True, exist_ok=True)
    SALIDA.write_text(json.dumps(datos, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    total_estrofas = sum(len(c["estrofas"]) for c in datos["capitulos"])
    total_versos = sum(len(e) for c in datos["capitulos"] for e in c["estrofas"])
    print(f"{len(capitulos)} capítulos · {total_estrofas} estrofas · {total_versos} versos")
    print(f"Edición: {edicion}")
    print(f"Escrito en {SALIDA}")


if __name__ == "__main__":
    main()
