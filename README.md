# Tao Te King al azar

Sitio estático, público, gratuito y sin fines comerciales. Cada vez que alguien abre `/`
aparece un capítulo del Tao Te King en castellano, elegido al azar entre los 81 con igual
probabilidad. Cada capítulo tiene además una dirección fija: `/capitulo/1` … `/capitulo/81`.

Sin base de datos, sin claves de API, sin dependencias, sin servicios pagos ni pedidos a
terceros: las páginas no cargan fuentes, imágenes ni scripts externos.

Un proyecto de InnerLigth Software. La línea aparece al pie de cada página y se define en
la constante `PROYECTO` de `scripts/construir.mjs`.

## Texto y licencia

- **Fuente:** Une Sacra (unesacra.com), *Tao Te Ching*, de Lao-Tse.
  Traducción (edición 2.3) — Traducción popular, a partir de la versión inglesa de James Legge.
  <https://unesacra.com/es/leer/tradiciones-chinas/tao-te-ching/>
- **Importado de:** el EPUB de la editorial,
  <https://unesacra.com/downloads/china/tao-te-ching/tao-te-ching-es-unesacra-com.epub>
  (`dcterms:modified` 2026-12-02), el 2026-12-08.
- **Licencia del texto:** [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es).
  El original (Legge, Project Gutenberg n.º 216) es de dominio público.
- **Adaptación:** solo de formato (tipografía y diagramación). Las palabras, las estrofas y los
  cortes de verso son los del EPUB. El texto adaptado se comparte con la misma licencia,
  CC BY-NC-SA 4.0. Cada página lo indica al pie, con el crédito «Une Sacra (unesacra.com)»,
  la edición, un enlace al capítulo en la fuente y otro a la licencia.

Según Une Sacra, sus traducciones populares se hacen con apoyo de inteligencia artificial a
partir de un texto libre y no fueron revisadas por especialistas
(<https://unesacra.com/es/acerca/metodologia/>).

## Datos

`data/capitulos.json` guarda los 81 capítulos. El sitio no consulta Une Sacra: funciona
aunque esa página esté fuera de línea.

```json
{
  "numero": 45,
  "estrofas": [["Quien juzga pobres sus grandes logros", "Verá su vigor durar mucho.", "…"], ["La acción constante vence al frío; …"]],
  "edicion": "Traducción (edición 2.3) — Traducción popular, a partir de la versión inglesa de James Legge",
  "fuente": "https://unesacra.com/es/leer/tradiciones-chinas/tao-te-ching/capitulo-45/"
}
```

`estrofas` es el texto: una lista de estrofas, cada una con sus versos. Una estrofa en prosa es
una lista de un solo elemento.

## Estructura

```
data/capitulos.json        los 81 capítulos (fuente de verdad del sitio)
src/estilo.css             estilos (se incrustan en cada página)
src/sorteo.js              sorteo uniforme (crypto.getRandomValues con rechazo)
src/app.js                 «Leer otro capítulo» y «Copiar enlace»
scripts/construir.mjs      genera dist/
scripts/verificar.mjs      1 a 81, sin faltantes, duplicados ni textos vacíos
scripts/probar.mjs         pruebas (datos, sorteo, sitio servido)
scripts/servir.mjs         servidor local con las reglas de vercel.json
scripts/importar_epub.py   EPUB → data/capitulos.json
scripts/contrastar.py      compara capítulos con sus páginas en unesacra.com
vercel.json                construcción y URLs limpias
```

El generador produce `dist/capitulo/N.html` (cada capítulo completo, legible sin JavaScript),
`dist/index.html` (los 81 capítulos ocultos y un script en línea que muestra uno antes del
primer pintado, sin redirecciones ni pedidos extra), `dist/404.html` y `dist/app.js`.

## Uso local

Requiere Node 18 o posterior.

```sh
npm test         # construye dist/ y corre las pruebas
npm run servir   # construye y sirve en http://localhost:4173
```

## Publicar en Vercel (plan gratuito)

1. Subir este repositorio a GitHub, GitLab o Bitbucket.
2. En Vercel, «Add New… → Project» e importar el repositorio. `vercel.json` ya define todo:
   comando `node scripts/construir.mjs`, carpeta `dist`, `cleanUrls` y sin barra final.
   No hace falta configurar variables de entorno.

O desde la línea de comandos: `vercel` (vista previa) y `vercel --prod`.

En Vercel, la etiqueta canónica de cada capítulo usa el dominio de producción
(`VERCEL_PROJECT_PRODUCTION_URL`). Para fijar otro: variable `SITIO_URL=https://ejemplo.org`.

## Actualizar el texto

Si Une Sacra publica una edición nueva:

```sh
python -I scripts/importar_epub.py ruta/al/tao-te-ching-es-unesacra-com.epub
python -I scripts/contrastar.py 1 45 81    # compara con las páginas en línea
npm test
```

El importador falla si falta un capítulo, si aparece una marca inesperada o si el recuento de
estrofas y versos no coincide con el XHTML del EPUB.
