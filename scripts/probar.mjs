// Pruebas: datos, sorteo uniforme y el sitio generado servido con las reglas de vercel.json.
// Uso: npm test   (construye dist/ y luego corre esto)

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
const { sortearCapitulo, sortearOtroCapitulo } = contexto;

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

// Sitio servido localmente con las reglas de vercel.json.
const servidor = crearServidor();
await new Promise((ok) => servidor.listen(0, ok));
const base = `http://localhost:${servidor.address().port}`;
const pedir = (ruta) => fetch(base + ruta, { redirect: 'manual' });

try {
  await prueba('sitio: /capitulo/1 a /capitulo/81 responden 200 con su texto completo y créditos', async () => {
    for (const c of datos.capitulos) {
      const r = await pedir(`/capitulo/${c.numero}`);
      assert.equal(r.status, 200, `/capitulo/${c.numero}`);
      const html = await r.text();
      assert.ok(html.includes(`<title>Capítulo ${c.numero} · Tao Te King</title>`));
      assert.ok(html.includes(`Capítulo ${c.numero}</h1>`));
      for (const verso of c.estrofas.flat()) assert.ok(html.includes(esc(verso)), `cap. ${c.numero}: falta «${verso}»`);
      const poema = html.match(/<div class="poema">([\s\S]*?)<\/div>/)[1];
      assert.equal((poema.match(/<p[ >]/g) || []).length, c.estrofas.length, `cap. ${c.numero}: estrofas`);
      assert.equal((poema.match(/<span>/g) || []).length,
        c.estrofas.filter((e) => e.length > 1).reduce((s, e) => s + e.length, 0), `cap. ${c.numero}: versos`);
      assert.ok(html.includes(`href="${c.fuente}"`), 'enlace al capítulo fuente');
      assert.ok(html.includes('Une Sacra (<a href="https://unesacra.com/">unesacra.com</a>)'));
      assert.ok(html.includes('https://creativecommons.org/licenses/by-nc-sa/4.0/deed.es'));
      assert.ok(html.includes(esc(c.edicion)));
      assert.ok(html.includes('Adaptación de formato'));
      assert.ok(!html.includes(' hidden>\n<h1'), 'el capítulo no debe estar oculto');
    }
  });

  await prueba('sitio: variantes de URL redirigen a la permanente (308)', async () => {
    for (const [ruta, destino] of [['/capitulo/45/', '/capitulo/45'], ['/capitulo/45.html', '/capitulo/45'], ['/index.html', '/']]) {
      const r = await pedir(ruta);
      assert.equal(r.status, 308, ruta);
      assert.equal(r.headers.get('location'), destino, ruta);
    }
  });

  await prueba('sitio: capítulos inexistentes dan 404 con la página propia', async () => {
    for (const ruta of ['/capitulo/0', '/capitulo/82', '/capitulo/abc', '/capitulo', '/capitulos/1']) {
      const r = await pedir(ruta);
      assert.equal(r.status, 404, ruta);
      assert.ok((await r.text()).includes('Esta página no existe'));
    }
  });

  await prueba('portada: trae los 81 capítulos ocultos y el script muestra exactamente uno', async () => {
    const r = await pedir('/');
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.equal((html.match(/<article class="capitulo" id="capitulo-\d+" data-numero="\d+" hidden>/g) || []).length, TOTAL);
    const script = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
    const vistos = new Set();
    for (let i = 0; i < 2000; i++) {
      const elementos = {};
      const documento = { title: '', getElementById: (id) => (elementos[id] = { hidden: true }) };
      vm.runInNewContext(script, { document: documento, history: {}, crypto: webcrypto, Uint32Array, Math });
      const ids = Object.keys(elementos);
      assert.equal(ids.length, 1);
      const n = Number(ids[0].replace('capitulo-', ''));
      assert.ok(n >= 1 && n <= TOTAL && elementos[ids[0]].hidden === false);
      assert.equal(documento.title, `Capítulo ${n} · Tao Te King`);
      vistos.add(n);
    }
    assert.equal(vistos.size, TOTAL, 'en 2000 aperturas deberían aparecer los 81');
  });

  await prueba('sitio: «Un proyecto de InnerLigth Software» aparece una vez en cada página', async () => {
    const pie = '<footer class="sitio">Un proyecto de InnerLigth Software</footer>';
    for (const ruta of ['/', '/capitulo/999', ...datos.capitulos.map((c) => `/capitulo/${c.numero}`)]) {
      const html = await (await pedir(ruta)).text();
      assert.equal(html.split(pie).length - 1, 1, ruta);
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
} finally {
  servidor.close();
}

console.log(`\n${pruebas} pruebas superadas.`);
