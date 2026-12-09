// Genera el sitio estático en dist/ a partir de data/capitulos.json.
// Uso: node scripts/construir.mjs
//
// dist/index.html        los 81 capítulos en un <template>; un script en línea inserta uno al azar
// dist/capitulo/N.html   cada capítulo, completo y sin depender de JavaScript (/capitulo/N)
// dist/404.html          para direcciones inexistentes
// dist/app.js            «Leer otro capítulo» y «Copiar enlace»
// dist/capitulos.html    índice: los 81 capítulos con su primer verso (/capitulos)
// dist/sitemap.xml       portada, índice y capítulos, con las mismas URL que las canónicas
// dist/robots.txt        permite todo e indica el sitemap
// dist/favicon.ico, icono.png, apple-touch-icon.png, compartir.png   taijitu en tinta y papel

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { leerDatos, verificar } from './verificar.mjs';
import { COLOR_PAPEL, icoDePng, pngTaijitu } from './iconos.mjs';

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
const SITIO = 'Tao Te King al azar'; // nombre del sitio (og:site_name y WebSite)
const AUTORIA = 'InnerLight Software'; // pie del sitio («Un proyecto de …») y editor en WebSite
const LICENCIA_DEED = datos.licencia_url + 'deed.es';

// Dominio de las URL canónicas, del sitemap y de og:url. En Vercel se toma el dominio de
// producción (si se agrega un dominio propio, pasa a usarse solo); SITIO_URL lo fuerza.
const DOMINIO_POR_DEFECTO = 'https://taoalazar.vercel.app';
const dominio = (process.env.SITIO_URL
  || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL : DOMINIO_POR_DEFECTO)
).replace(/\/+$/, '');
const absoluta = (ruta) => dominio + ruta;

const css = leer('src/estilo.css').trim();
const sorteo = leer('src/sorteo.js').trim();
const appFuente = leer('src/app.js').trim();
const DECLARACION = 'var TOTAL = __TOTAL__;';
if (appFuente.split(DECLARACION).length !== 2) throw new Error(`src/app.js debe contener una vez «${DECLARACION}»`);
const guino = leer('src/guino.js').trim();
const app = `(function () {\n'use strict';\n\n${sorteo}\n\n${guino}\n\n${appFuente.replace(DECLARACION, `var TOTAL = ${TOTAL};`)}\n})();\n`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (objeto) => `<script type="application/ld+json">${JSON.stringify(objeto).replace(/</g, '\\u003c')}</script>`;

const IMAGEN_COMPARTIR = { ruta: '/compartir.png', lado: 600, alt: 'Taijitu, el símbolo del yin y el yang, en tinta sobre papel' };

function recortar(texto, largo) {
  if (texto.length <= largo) return texto;
  return texto.slice(0, texto.lastIndexOf(' ', largo - 1)).replace(/[\s,;:./]+$/, '') + '…';
}

// Primer verso, o su primera oración si es prosa larga, para el índice.
function incipit(c) {
  const primero = c.estrofas[0][0];
  const oracion = primero.match(/^.{20,90}?[.;:!?](?=\s|$)/);
  return oracion ? oracion[0] : recortar(primero, 80);
}

// «Capítulo 45 del Tao Te King, de Lao-Tse, en español: «Quien juzga… / Verá su…»», hasta 155 caracteres.
function descripcionCapitulo(c) {
  const prefijo = `Capítulo ${c.numero} del ${NOMBRE}, de ${datos.autor}, en español: «`;
  const texto = c.estrofas.map((e) => e.join(' / ')).join(' ');
  return prefijo + recortar(texto, 155 - prefijo.length - 1) + '»';
}

function articulo(c) {
  const estrofas = c.estrofas
    .map((e) => (e.length > 1
      ? `<p class="verso">${e.map((v) => `<span>${esc(v)}</span>`).join('<br>')}</p>`
      : `<p>${esc(e[0])}</p>`))
    .join('\n');
  // Sin JavaScript, «Leer otro capítulo» lleva a otro capítulo fijo; con JavaScript, sortea.
  const otro = ((c.numero - 1 + 40) % TOTAL) + 1;
  return `<article class="capitulo" id="capitulo-${c.numero}" data-numero="${c.numero}">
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

function datosCapitulo(c) {
  const url = absoluta(`/capitulo/${c.numero}`);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Chapter',
        '@id': url + '#capitulo',
        name: `${NOMBRE}, capítulo ${c.numero}`,
        position: c.numero,
        url,
        inLanguage: 'es',
        isPartOf: {
          '@type': 'Book',
          name: NOMBRE,
          alternateName: datos.obra,
          author: { '@type': 'Person', name: datos.autor },
          inLanguage: 'es',
        },
        isBasedOn: c.fuente,
        license: datos.licencia_url,
        creditText: datos.editorial,
        copyrightHolder: { '@type': 'Organization', name: 'Une Sacra', url: 'https://unesacra.com/' },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: NOMBRE, item: absoluta('/capitulos') },
          { '@type': 'ListItem', position: 2, name: `Capítulo ${c.numero}`, item: url },
        ],
      },
    ],
  };
}

function pagina({ titulo, descripcion, ruta, tipo = 'article', estructurados, indexable = true, cuerpo }) {
  const url = ruta ? absoluta(ruta) : null;
  const lineas = [
    `<title>${esc(titulo)}</title>`,
    `<meta name="description" content="${esc(descripcion)}">`,
    indexable ? null : '<meta name="robots" content="noindex">',
    url ? `<link rel="canonical" href="${esc(url)}">` : null,
    `<meta property="og:site_name" content="${esc(SITIO)}">`,
    '<meta property="og:locale" content="es_LA">',
    `<meta property="og:type" content="${tipo}">`,
    `<meta property="og:title" content="${esc(titulo)}">`,
    `<meta property="og:description" content="${esc(descripcion)}">`,
    url ? `<meta property="og:url" content="${esc(url)}">` : null,
    `<meta property="og:image" content="${esc(absoluta(IMAGEN_COMPARTIR.ruta))}">`,
    `<meta property="og:image:width" content="${IMAGEN_COMPARTIR.lado}">`,
    `<meta property="og:image:height" content="${IMAGEN_COMPARTIR.lado}">`,
    `<meta property="og:image:alt" content="${esc(IMAGEN_COMPARTIR.alt)}">`,
    '<meta name="twitter:card" content="summary">',
    '<meta name="theme-color" content="#f9f6ef" media="(prefers-color-scheme: light)">',
    '<meta name="theme-color" content="#161411" media="(prefers-color-scheme: dark)">',
    '<link rel="icon" href="/favicon.ico" sizes="48x48">',
    '<link rel="icon" href="/icono.png" type="image/png" sizes="192x192">',
    '<link rel="apple-touch-icon" href="/apple-touch-icon.png">',
    `<style>\n${css}\n</style>`,
    '<script src="/app.js" defer></script>',
    process.env.VERCEL_ENV === 'production' ? `<script defer src="/_vercel/insights/script.js"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-WZW2414JLY"></script>
<script>window.dataLayer = window.dataLayer || [];
function gtag() { window.dataLayer.push(arguments); }
gtag('js', new Date());
gtag('config', 'G-WZW2414JLY', { allow_google_signals: false, allow_ad_personalization_signals: false });
</script>` : null,
    estructurados ? jsonLd(estructurados) : null,
  ].filter(Boolean);
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${lineas.join('\n')}
</head>
<body>
<main>
${cuerpo}
<footer class="sitio"><a href="/capitulos">Los ${TOTAL} capítulos</a> · Un proyecto de ${esc(AUTORIA)}</footer>
</main>
</body>
</html>
`;
}

rmSync(salida, { recursive: true, force: true });
mkdirSync(join(salida, 'capitulo'), { recursive: true });

for (const c of capitulos) {
  writeFileSync(join(salida, 'capitulo', `${c.numero}.html`), pagina({
    titulo: `${NOMBRE}, capítulo ${c.numero} · ${datos.autor}`,
    descripcion: descripcionCapitulo(c),
    ruta: `/capitulo/${c.numero}`,
    estructurados: datosCapitulo(c),
    cuerpo: articulo(c),
  }));
}

// Portada: los 81 capítulos van en un <template> (inerte: no forma parte de la página que
// indexan los buscadores) y un script síncrono, justo después, inserta uno al azar antes del
// primer pintado. Sin pedidos extra ni redirecciones. El título no cambia con el sorteo.
const descripcionPortada = `Cada visita abre al azar un capítulo del ${NOMBRE} en español y destaca un párrafo y una palabra para invitarte a meditar.`;
writeFileSync(join(salida, 'index.html'), pagina({
  titulo: `${SITIO} · un capítulo de ${datos.autor} en español`,
  descripcion: descripcionPortada,
  ruta: '/',
  tipo: 'website',
  estructurados: {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: SITIO,
    url: absoluta('/'),
    inLanguage: 'es',
    description: descripcionPortada,
    publisher: { '@type': 'Organization', name: AUTORIA },
  },
  cuerpo: `<template id="capitulos">
${capitulos.map(articulo).join('\n')}
</template>
<script>
(function () {
${sorteo}
// Cada recarga trae otro capítulo: empezar siempre desde arriba.
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
var plantilla = document.getElementById('capitulos');
var elegido = plantilla.content.querySelector('#capitulo-' + sortearCapitulo(${TOTAL}));
plantilla.parentNode.insertBefore(document.importNode(elegido, true), plantilla);
})();
</script>
<noscript><p class="sin-js">Para sortear un capítulo hace falta JavaScript. <a href="/capitulo/1">Leer el capítulo 1</a>.</p></noscript>
<p class="credito">${esc(descripcionPortada)}</p>`,
}));

writeFileSync(join(salida, 'capitulos.html'), pagina({
  titulo: `${NOMBRE}: los ${TOTAL} capítulos en español · ${datos.autor}`,
  descripcion: `Índice del ${NOMBRE} de ${datos.autor} en español: los ${TOTAL} capítulos completos, cada uno con su primer verso.`,
  ruta: '/capitulos',
  tipo: 'website',
  cuerpo: `<h1>${NOMBRE} <span aria-hidden="true">·</span> Los ${TOTAL} capítulos</h1>
<ol class="indice">
${capitulos.map((c) => `<li><a href="/capitulo/${c.numero}"><span class="n">${c.numero}</span> <span class="incipit">${esc(incipit(c))}</span></a></li>`).join('\n')}
</ol>
<nav class="acciones" aria-label="Acciones">
<a class="accion" href="/">Leer un capítulo al azar</a>
</nav>`,
}));

writeFileSync(join(salida, '404.html'), pagina({
  titulo: `Página inexistente · ${NOMBRE}`,
  descripcion: `Esta página no existe. El ${NOMBRE} tiene ${TOTAL} capítulos.`,
  indexable: false,
  cuerpo: `<h1>${NOMBRE}</h1>
<div class="poema">
<p>Esta página no existe. El ${NOMBRE} tiene ${TOTAL} capítulos, del 1 al ${TOTAL}.</p>
</div>
<nav class="acciones" aria-label="Acciones">
<a class="accion" href="/">Leer un capítulo al azar</a>
</nav>`,
}));

writeFileSync(join(salida, 'app.js'), app);

const urls = ['/', '/capitulos', ...capitulos.map((c) => `/capitulo/${c.numero}`)];
writeFileSync(join(salida, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `<url><loc>${esc(absoluta(u))}</loc></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(salida, 'robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${absoluta('/sitemap.xml')}\n`);

// Íconos: favicon (Google pide un cuadrado de más de 48 px, PNG o ICO; no acepta SVG),
// ícono para iOS con fondo opaco e imagen para vistas previas al compartir.
const pngFavicon = pngTaijitu(48, { escala: 0.96, borde: 0.07 });
writeFileSync(join(salida, 'favicon.ico'), icoDePng(pngFavicon, 48));
writeFileSync(join(salida, 'icono.png'), pngTaijitu(192, { escala: 0.94 }));
writeFileSync(join(salida, 'apple-touch-icon.png'), pngTaijitu(180, { escala: 0.78, fondo: COLOR_PAPEL }));
writeFileSync(join(salida, IMAGEN_COMPARTIR.ruta.slice(1)), pngTaijitu(IMAGEN_COMPARTIR.lado, { escala: 0.56, fondo: COLOR_PAPEL, borde: 0.03 }));

console.log(`Sitio generado en dist/: ${TOTAL} capítulos, portada, índice, 404, sitemap, robots e íconos (dominio ${dominio}).`);
