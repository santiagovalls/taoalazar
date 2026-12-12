// Pruebas: datos, sorteo uniforme y el sitio generado.
// Uso:
//   npm test                                         construye dist/ y lo prueba con servir.mjs
//   node scripts/probar.mjs https://taoalazar.vercel.app   prueba el sitio publicado

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { leerDatos, verificar, TOTAL } from './verificar.mjs';
import { crearServidor } from './servir.mjs';

const leer = (ruta) => readFileSync(new URL('../' + ruta, import.meta.url), 'utf8');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let pruebas = 0;
const prueba = async (nombre, fn) => { await fn(); pruebas++; console.log('✓ ' + nombre); };

const datos = leerDatos();
const remoto = process.argv[2] ? process.argv[2].replace(/\/+$/, '') : null;

await prueba('datos: capítulos 1 a 81 sin faltantes, duplicados ni textos vacíos', () => {
  assert.deepEqual(verificar(datos), []);
  assert.deepEqual(datos.capitulos.map((c) => c.numero), Array.from({ length: TOTAL }, (_, i) => i + 1));
});

await prueba('datos: el verificador detecta faltantes, duplicados y textos vacíos', () => {
  const copia = () => structuredClone(datos);
  const sinUno = copia(); sinUno.capitulos.splice(44, 1);
  assert.ok(verificar(sinUno).some((e) => e.includes('falta el capítulo 45')));
  const duplicado = copia(); duplicado.capitulos[45].numero = 45;
  assert.ok(verificar(duplicado).some((e) => e.includes('duplicado')));
  const vacio = copia(); vacio.capitulos[0].estrofas = [];
  assert.ok(verificar(vacio).some((e) => e.includes('texto vacío')));
  const versoVacio = copia(); versoVacio.capitulos[80].estrofas[0][0] = ' ';
  assert.ok(verificar(versoVacio).some((e) => e.includes('vacío')));
  const mismoTexto = copia(); mismoTexto.capitulos[1].estrofas = mismoTexto.capitulos[0].estrofas;
  assert.ok(verificar(mismoTexto).some((e) => e.includes('mismo texto')));
});

// Sorteo: carga src/sorteo.js tal como se incluye en las páginas.
const contexto = vm.createContext({ crypto: webcrypto, Uint32Array, Math });
vm.runInContext(leer('src/sorteo.js'), contexto);
vm.runInContext(leer('src/guino.js'), contexto);
const { sortearCapitulo, sortearOtroCapitulo, palabrasDe, oracionesDe, unidadesParrafo, elegirPalabra } = contexto;

// Valor crítico de χ² para p = 0,001 (aproximación de Wilson-Hilferty; sobra para k > 10).
const chiCritico = (gl) => gl * (1 - 2 / (9 * gl) + 3.0902 * Math.sqrt(2 / (9 * gl))) ** 3;

function chiCuadrado(cuentas, esperado) {
  return cuentas.reduce((s, c) => s + (c - esperado) ** 2 / esperado, 0);
}

await prueba('sorteo: 1 a 81 con igual probabilidad (χ², 810 000 tiradas)', () => {
  const cuentas = new Array(TOTAL).fill(0);
  for (let i = 0; i < 810000; i++) {
    const n = sortearCapitulo(TOTAL);
    assert.ok(Number.isInteger(n) && n >= 1 && n <= TOTAL, `fuera de rango: ${n}`);
    cuentas[n - 1]++;
  }
  const chi = chiCuadrado(cuentas, 10000);
  assert.ok(chi < 124.84, `χ² = ${chi.toFixed(1)} (80 g.l., límite p=0,001: 124,84)`);
});

await prueba('sorteo: «Leer otro» nunca repite el actual y reparte parejo entre los otros 80', () => {
  for (const actual of [1, 2, 45, 80, 81]) {
    const cuentas = new Array(TOTAL).fill(0);
    for (let i = 0; i < 160000; i++) cuentas[sortearOtroCapitulo(TOTAL, actual) - 1]++;
    assert.equal(cuentas[actual - 1], 0, `repitió el ${actual}`);
    const otros = cuentas.filter((_, i) => i !== actual - 1);
    assert.ok(otros.every((c) => c > 0));
    const chi = chiCuadrado(otros, 2000);
    assert.ok(chi < 123.59, `actual ${actual}: χ² = ${chi.toFixed(1)} (79 g.l., límite 123,59)`);
  }
});

await prueba('guiño: en los 81 capítulos hay al menos 2 «párrafos» posibles (nunca todo el capítulo) y palabras', () => {
  for (const c of datos.capitulos) {
    const unidades = unidadesParrafo(c.estrofas);
    assert.ok(unidades.length >= 2, `capítulo ${c.numero}: ${unidades.length} unidades`);
    if (c.estrofas.length > 1) assert.equal(unidades.length, c.estrofas.length);
    else if (c.estrofas[0].length > 1) assert.ok(unidades.every((u) => u.verso !== undefined && u.inicio === undefined));
    else {
      const texto = c.estrofas[0][0];
      for (const u of unidades) {
        const oracion = texto.slice(u.inicio, u.fin);
        assert.ok(oracion.length < texto.length && oracion === oracion.trim() && /[.?!…]['"’”»)]*$/.test(oracion), `cap. ${c.numero}: «${oracion}»`);
      }
    }
    const distintas = new Set(c.estrofas.flat().flatMap((l) => palabrasDe(l).map((p) => p.clave)));
    assert.ok(distintas.size >= 10, `capítulo ${c.numero}: ${distintas.size} palabras`);
  }
  assert.equal(unidadesParrafo([['Una sola oración, sin más.']]).length, 0, 'con una sola unidad no se resalta nada');
});

await prueba('guiño: oraciones de los capítulos en prosa de un solo párrafo (11 y 24)', () => {
  for (const n of [11, 24]) {
    const texto = datos.capitulos[n - 1].estrofas[0][0];
    const oraciones = oracionesDe(texto);
    assert.equal(oraciones.length, 4, `capítulo ${n}`);
    assert.equal(oraciones.map((o) => texto.slice(o.inicio, o.fin)).join(' '), texto, `capítulo ${n}: las oraciones reconstruyen el texto`);
  }
});

await prueba('guiño: palabras con contenido, sin artículos, preposiciones ni conjunciones', () => {
  const claves = (t) => Array.from(palabrasDe(t), (p) => p.clave); // arreglo de este contexto, no del vm
  assert.deepEqual(claves('El Tao que puede ser recorrido no es el Tao duradero e inmutable.'), ['tao', 'recorrido', 'tao', 'duradero', 'inmutable']);
  assert.deepEqual(claves('Así él, más que nadie, sí sabe qué hacer; y todas las cosas vuelven a su raíz.'), ['nadie', 'sabe', 'hacer', 'cosas', 'vuelven', 'raíz']);
  const p = palabrasDe('(Concebido como) sin nombre')[0];
  assert.deepEqual([p.clave, p.inicio, p.fin], ['concebido', 1, 10]);
});

await prueba('guiño: cada palabra distinta del capítulo con igual probabilidad (χ²)', () => {
  for (const n of [1, 45, 71]) {
    const candidatas = datos.capitulos[n - 1].estrofas.flat().flatMap((l, i) => palabrasDe(l).map((p) => ({ ...p, linea: i })));
    const claves = [...new Set(candidatas.map((c) => c.clave))];
    const cuentas = Object.fromEntries(claves.map((k) => [k, 0]));
    const porTirada = 3000;
    for (let i = 0; i < claves.length * porTirada; i++) {
      const elegida = elegirPalabra(candidatas);
      assert.ok(candidatas.includes(elegida));
      cuentas[elegida.clave]++;
    }
    const chi = chiCuadrado(Object.values(cuentas), porTirada);
    assert.ok(chi < chiCritico(claves.length - 1), `capítulo ${n}: χ² = ${chi.toFixed(1)} con ${claves.length - 1} g.l.`);
  }
});

// Sitio: el publicado (si se pasó una URL) o dist/ servido con las reglas de vercel.json.
const servidor = remoto ? null : crearServidor();
if (servidor) await new Promise((ok) => servidor.listen(0, ok));
const base = remoto || `http://localhost:${servidor.address().port}`;
const pedir = (ruta) => fetch(base + ruta, { redirect: 'manual' });
const texto = async (ruta, estado = 200) => {
  const r = await pedir(ruta);
  assert.equal(r.status, estado, ruta);
  return r.text();
};
const canonicaDe = (html) => (html.match(/<link rel="canonical" href="([^"]+)">/) || [])[1];
const jsonLdDe = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const PIE = '<footer class="sitio"><a href="/capitulos">Los 81 capítulos</a> · Un proyecto de InnerLight Software</footer>';
const dimensionesPng = (b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
const esPng = (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
let dominio;

try {
  await prueba('portada: título fijo, canónica, WebSite y los 81 capítulos en un <template>', async () => {
    const html = await texto('/');
    const titulo = 'Tao al Azar — Dejá que el Tao te encuentre';
    assert.ok(html.includes(`<title>${titulo}</title>`));
    assert.ok(html.includes(`<meta property="og:title" content="${titulo}">`));
    dominio = canonicaDe(html).replace(/\/$/, '');
    assert.match(dominio, /^https:\/\/[^/]+$/);
    assert.ok(html.includes(`<meta property="og:url" content="${dominio}/">`));
    assert.ok(html.includes('<meta property="og:type" content="website">'));
    const [sitio] = jsonLdDe(html);
    assert.equal(sitio['@type'], 'WebSite');
    assert.equal(sitio.url, dominio + '/');
    assert.equal(sitio.publisher.name, 'InnerLight Software');
    assert.equal(html.split(PIE).length - 1, 1, 'pie del sitio');
    const plantilla = html.match(/<template id="capitulos">([\s\S]*?)<\/template>/)[1];
    assert.equal((plantilla.match(/<article class="capitulo" id="capitulo-\d+" data-numero="\d+">/g) || []).length, TOTAL);
    assert.equal(html.split('<article').length - 1, TOTAL, 'no debe haber capítulos fuera del <template>');
    assert.ok(!/document\.title/.test(html), 'el sorteo no debe cambiar el título');
  });

  await prueba('portada: el script inserta exactamente un capítulo al azar (2000 aperturas)', async () => {
    const html = await texto('/');
    const script = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
    const vistos = new Set();
    for (let i = 0; i < 2000; i++) {
      const insertados = [];
      const plantilla = {
        content: { querySelector: (sel) => ({ sel }) },
        parentNode: { insertBefore: (nodo, ref) => { assert.equal(ref, plantilla); insertados.push(nodo); } },
      };
      const documento = {
        getElementById: (id) => (assert.equal(id, 'capitulos'), plantilla),
        importNode: (nodo, profundo) => (assert.equal(profundo, true), nodo),
      };
      vm.runInNewContext(script, { document: documento, history: {}, crypto: webcrypto, Uint32Array, Math });
      assert.equal(insertados.length, 1);
      const n = Number(insertados[0].sel.replace('#capitulo-', ''));
      assert.ok(Number.isInteger(n) && n >= 1 && n <= TOTAL);
      vistos.add(n);
    }
    assert.equal(vistos.size, TOTAL, 'en 2000 aperturas deberían aparecer los 81');
  });

  await prueba('capítulos: /capitulo/1 a /capitulo/81 con texto completo, créditos, metadatos y JSON-LD', async () => {
    for (const c of datos.capitulos) {
      const ruta = `/capitulo/${c.numero}`;
      const html = await texto(ruta);
      const titulo = `Tao Te King, capítulo ${c.numero} · Lao-Tse`;
      assert.ok(html.includes(`<title>${titulo}</title>`), ruta);
      assert.ok(titulo.length <= 60);
      const descripcion = html.match(/<meta name="description" content="([^"]*)">/)[1];
      assert.ok(descripcion.startsWith(`Capítulo ${c.numero} del Tao Te King, de Lao-Tse, en español: «`), ruta);
      assert.ok(descripcion.length <= 160, `${ruta}: descripción de ${descripcion.length}`);
      assert.equal(canonicaDe(html), dominio + ruta);
      assert.ok(html.includes(`<meta property="og:url" content="${dominio}${ruta}">`));
      assert.ok(html.includes(`Capítulo ${c.numero}</h1>`));

      const poema = html.match(/<div class="poema">([\s\S]*?)<\/div>/)[1];
      assert.equal((poema.match(/<p[ >]/g) || []).length, c.estrofas.length, `${ruta}: estrofas`);
      assert.equal((poema.match(/<span>/g) || []).length,
        c.estrofas.filter((e) => e.length > 1).reduce((s, e) => s + e.length, 0), `${ruta}: versos`);
      for (const verso of c.estrofas.flat()) assert.ok(poema.includes(esc(verso)), `${ruta}: falta «${verso}»`);

      assert.ok(html.includes(`href="${c.fuente}"`), 'enlace al capítulo fuente');
      assert.ok(html.includes('Une Sacra (<a href="https://unesacra.com/">unesacra.com</a>)'));
      assert.ok(html.includes('https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es'));
      assert.ok(html.includes(esc(c.edicion)));
      assert.ok(html.includes('Adaptación de formato'));
      assert.equal(html.split(PIE).length - 1, 1, `${ruta}: pie del sitio`);

      const [ld] = jsonLdDe(html);
      const [capitulo, migas] = ld['@graph'];
      assert.equal(capitulo['@type'], 'Chapter');
      assert.equal(capitulo.position, c.numero);
      assert.equal(capitulo.url, dominio + ruta);
      assert.equal(capitulo.isBasedOn, c.fuente);
      assert.equal(capitulo.license, 'https://creativecommons.org/licenses/by-nc-sa/4.0/');
      assert.equal(capitulo.isPartOf.author.name, 'Lao-Tse');
      assert.equal(migas['@type'], 'BreadcrumbList');
      assert.equal(migas.itemListElement[0].item, dominio + '/capitulos');
      assert.equal(migas.itemListElement.at(-1).item, dominio + ruta);
    }
  });

  await prueba('índice: /capitulos enlaza los 81 capítulos en orden, con su primer verso', async () => {
    const html = await texto('/capitulos');
    assert.ok(html.includes('<title>Tao Te King: los 81 capítulos en español · Lao-Tse</title>'));
    assert.equal(canonicaDe(html), dominio + '/capitulos');
    const enlaces = [...html.matchAll(/<li><a href="\/capitulo\/(\d+)"><span class="n">(\d+)<\/span> <span class="incipit">([^<]+)<\/span><\/a><\/li>/g)];
    assert.deepEqual(enlaces.map((m) => Number(m[1])), datos.capitulos.map((c) => c.numero));
    for (const [, n, numero, incipit] of enlaces) {
      assert.equal(n, numero);
      const primero = esc(datos.capitulos[n - 1].estrofas[0][0]);
      assert.ok(primero.startsWith(incipit.replace(/…$/, '')), `capítulo ${n}: «${incipit}»`);
    }
    assert.equal(html.split(PIE).length - 1, 1);
  });

  await prueba('íconos e imagen para compartir: PNG/ICO del tamaño declarado y enlazados en cada página', async () => {
    const binario = async (ruta, tipo) => {
      const r = await pedir(ruta);
      assert.equal(r.status, 200, ruta);
      assert.match(r.headers.get('content-type'), tipo, ruta);
      return Buffer.from(await r.arrayBuffer());
    };
    for (const [ruta, lado] of [['/icono.png', 192], ['/apple-touch-icon.png', 180], ['/compartir.png', 600]]) {
      const png = await binario(ruta, /image\/png/);
      assert.ok(esPng(png), ruta);
      assert.deepEqual(dimensionesPng(png), [lado, lado], ruta);
    }
    const ico = await binario('/favicon.ico', /icon/);
    assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4), ico[6], ico[7]], [0, 1, 1, 48, 48]);
    const png = ico.subarray(ico.readUInt32LE(18));
    assert.ok(esPng(png) && png.length === ico.readUInt32LE(14));
    assert.deepEqual(dimensionesPng(png), [48, 48]);

    for (const ruta of ['/', '/capitulos', '/capitulo/1', '/capitulo/81']) {
      const html = await texto(ruta);
      assert.ok(html.includes('<link rel="icon" href="/favicon.ico" sizes="48x48">'), ruta);
      assert.ok(html.includes('<link rel="icon" href="/icono.png" type="image/png" sizes="192x192">'), ruta);
      assert.ok(html.includes('<link rel="apple-touch-icon" href="/apple-touch-icon.png">'), ruta);
      assert.ok(html.includes(`<meta property="og:image" content="${dominio}/compartir.png">`), ruta);
    }
  });

  await prueba('sitemap y robots: 83 URL que coinciden con las canónicas y responden 200', async () => {
    const xml = await texto('/sitemap.xml');
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    const esperadas = ['/', '/capitulos', ...datos.capitulos.map((c) => `/capitulo/${c.numero}`)].map((r) => dominio + r);
    assert.deepEqual(locs, esperadas);
    for (const loc of locs) {
      const html = await texto(loc.slice(dominio.length));
      assert.equal(canonicaDe(html), loc);
    }
    const robots = await texto('/robots.txt');
    assert.ok(robots.includes('User-agent: *') && robots.includes('Allow: /'));
    assert.ok(robots.includes(`Sitemap: ${dominio}/sitemap.xml`));
  });

  await prueba('rutas: variantes de URL redirigen a la permanente (308)', async () => {
    for (const [ruta, destino] of [['/capitulo/45/', '/capitulo/45'], ['/capitulo/45.html', '/capitulo/45'], ['/index.html', '/']]) {
      const r = await pedir(ruta);
      assert.equal(r.status, 308, ruta);
      assert.equal(new URL(r.headers.get('location'), base).pathname, destino, ruta);
    }
  });

  await prueba('rutas: capítulos inexistentes dan 404 con la página propia y noindex', async () => {
    for (const ruta of ['/capitulo/0', '/capitulo/82', '/capitulo/abc', '/capitulo', '/capitulos/1']) {
      const html = await texto(ruta, 404);
      assert.ok(html.includes('Esta página no existe'), ruta);
      assert.ok(html.includes('<meta name="robots" content="noindex">'), ruta);
    }
  });

  await prueba('app.js: se sirve y compila', async () => {
    const r = await pedir('/app.js');
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /javascript/);
    const codigo = await r.text();
    new vm.Script(codigo);
    assert.ok(codigo.includes('var TOTAL = 81;'));
  });

  if (remoto) {
    await prueba('producción: sin x-robots-tag noindex', async () => {
      for (const ruta of ['/', '/capitulo/45', '/sitemap.xml']) {
        const r = await pedir(ruta);
        assert.ok(!/noindex/i.test(r.headers.get('x-robots-tag') || ''), ruta);
      }
    });
  }
} finally {
  if (servidor) servidor.close();
}

console.log(`\n${pruebas} pruebas superadas${remoto ? ` contra ${remoto}` : ''}.`);
