// Genera el sitio estático en dist/ a partir de data/capitulos.json.
// Uso: node scripts/construir.mjs
//
// dist/index.html        los 81 capítulos ocultos; un script en línea muestra uno al azar
// dist/capitulo/N.html   cada capítulo, completo y sin depender de JavaScript (/capitulo/N)
// dist/404.html          para direcciones inexistentes
// dist/app.js            «Leer otro capítulo» y «Copiar enlace»

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerDatos, verificar } from './verificar.mjs';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const salida = join(raiz, 'dist');
const leer = (ruta) => readFileSync(join(raiz, ruta), 'utf8');

const datos = leerDatos();
const errores = verificar(datos);
if (errores.length) {
  console.error('No se construye: datos inválidos.\n- ' + errores.join('\n- '));
  process.exit(1);
}

const capitulos = datos.capitulos;
const TOTAL = capitulos.length;
const NOMBRE = 'Tao Te King';
const PROYECTO = 'Un proyecto de InnerLigth Software'; // pie del sitio, en todas las páginas
const LICENCIA_DEED = datos.licencia_url + 'deed.es';
const dominio = process.env.SITIO_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : '');
const absoluta = (ruta) => dominio.replace(/\/$/, '') + ruta;

const css = leer('src/estilo.css').trim();
const sorteo = leer('src/sorteo.js').trim();
const appFuente = leer('src/app.js').trim();
const DECLARACION = 'var TOTAL = __TOTAL__;';
if (appFuente.split(DECLARACION).length !== 2) throw new Error(`src/app.js debe contener una vez «${DECLARACION}»`);
const app = `(function () {\n'use strict';\n\n${sorteo}\n\n${appFuente.replace(DECLARACION, `var TOTAL = ${TOTAL};`)}\n})();\n`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function resumen(capitulo, largo = 155) {
  const texto = capitulo.estrofas.map((e) => e.join(' / ')).join(' ');
  if (texto.length <= largo) return texto;
  return texto.slice(0, texto.lastIndexOf(' ', largo)).replace(/[\s,;:.]+$/, '') + '…';
}

function articulo(c, { oculto = false } = {}) {
  const estrofas = c.estrofas
    .map((e) => (e.length > 1
      ? `<p class="verso">${e.map((v) => `<span>${esc(v)}</span>`).join('<br>')}</p>`
      : `<p>${esc(e[0])}</p>`))
    .join('\n');
  // Sin JavaScript, «Leer otro capítulo» lleva a otro capítulo fijo; con JavaScript, sortea.
  const otro = ((c.numero - 1 + 40) % TOTAL) + 1;
  return `<article class="capitulo" id="capitulo-${c.numero}" data-numero="${c.numero}"${oculto ? ' hidden' : ''}>
<h1>${NOMBRE} <span aria-hidden="true">·</span> Capítulo ${c.numero}</h1>
<div class="poema">
${estrofas}
</div>
<nav class="acciones" aria-label="Acciones">
<a class="accion" href="/capitulo/${otro}" data-accion="otro">Leer otro capítulo</a>
<button class="accion" type="button" data-accion="copiar" hidden>Copiar enlace</button>
</nav>
<p class="aviso" role="status" aria-live="polite"></p>
<footer class="credito">
<p>${esc(datos.obra)}, de ${esc(datos.autor)}. ${esc(c.edicion)}.</p>
<p>Texto: Une Sacra (<a href="https://unesacra.com/">unesacra.com</a>) · <a href="${esc(c.fuente)}">Capítulo ${c.numero} en Une Sacra</a> · Licencia <a rel="license" href="${esc(LICENCIA_DEED)}">${esc(datos.licencia)}</a></p>
<p>Adaptación de formato: solo se cambiaron la tipografía y la diagramación; las palabras, las estrofas y los cortes de verso son los de la fuente. Esta adaptación se comparte con la misma licencia.</p>
</footer>
</article>`;
}

function pagina({ titulo, descripcion, ruta, cuerpo, cabeza = '' }) {
  const canonica = ruta ? `\n<link rel="canonical" href="${esc(absoluta(ruta))}">` : '';
  const ogUrl = ruta && dominio ? `\n<meta property="og:url" content="${esc(absoluta(ruta))}">` : '';
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(titulo)}</title>
<meta name="description" content="${esc(descripcion)}">${canonica}
<meta property="og:type" content="article">
<meta property="og:title" content="${esc(titulo)}">
<meta property="og:description" content="${esc(descripcion)}">${ogUrl}
<meta name="theme-color" content="#f9f6ef" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#161411" media="(prefers-color-scheme: dark)">
<link rel="icon" href="data:,">
<style>
${css}
</style>
<script src="/app.js" defer></script>${cabeza}
</head>
<body>
<main>
${cuerpo}
<footer class="sitio">${esc(PROYECTO)}</footer>
</main>
</body>
</html>
`;
}

rmSync(salida, { recursive: true, force: true });
mkdirSync(join(salida, 'capitulo'), { recursive: true });

for (const c of capitulos) {
  writeFileSync(join(salida, 'capitulo', `${c.numero}.html`), pagina({
    titulo: `Capítulo ${c.numero} · ${NOMBRE}`,
    descripcion: resumen(c),
    ruta: `/capitulo/${c.numero}`,
    cuerpo: articulo(c),
  }));
}

// Portada: todos los capítulos ocultos y un script síncrono, justo después, que muestra uno
// al azar antes del primer pintado. Así no hay pedidos extra ni redirecciones.
writeFileSync(join(salida, 'index.html'), pagina({
  titulo: `${NOMBRE} al azar`,
  descripcion: `Un capítulo del ${NOMBRE} en castellano, elegido al azar cada vez que se abre la página.`,
  cuerpo: `${capitulos.map((c) => articulo(c, { oculto: true })).join('\n')}
<script>
(function () {
${sorteo}
// Cada recarga trae otro capítulo: empezar siempre desde arriba.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
var n = sortearCapitulo(${TOTAL});
document.getElementById('capitulo-' + n).hidden = false;
document.title = 'Capítulo ' + n + ' · ${NOMBRE}';
})();
</script>
<noscript><p class="sin-js">Para sortear un capítulo hace falta JavaScript. <a href="/capitulo/1">Leer el capítulo 1</a>.</p></noscript>`,
}));

writeFileSync(join(salida, '404.html'), pagina({
  titulo: `Página inexistente · ${NOMBRE}`,
  descripcion: `Esta página no existe. El ${NOMBRE} tiene ${TOTAL} capítulos.`,
  cuerpo: `<h1>${NOMBRE}</h1>
<div class="poema">
<p>Esta página no existe. El ${NOMBRE} tiene ${TOTAL} capítulos, del 1 al ${TOTAL}.</p>
</div>
<nav class="acciones" aria-label="Acciones">
<a class="accion" href="/">Leer un capítulo al azar</a>
</nav>`,
}));

writeFileSync(join(salida, 'app.js'), app);

console.log(`Sitio generado en dist/: ${TOTAL} capítulos, portada y 404${dominio ? ` (dominio ${dominio})` : ''}.`);
