// Verifica data/capitulos.json: capítulos 1 a 81, sin faltantes, duplicados ni textos vacíos.
// Uso: node scripts/verificar.mjs   (también lo usa el generador antes de construir)

import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const TOTAL = 81;
export const RUTA_DATOS = fileURLToPath(new URL('../data/capitulos.json', import.meta.url));
const FUENTE = 'https://unesacra.com/es/leer/tradiciones-chinas/tao-te-ching/capitulo-';

export function leerDatos() {
  return JSON.parse(readFileSync(RUTA_DATOS, 'utf8'));
}

export function verificar(datos) {
  const errores = [];
  const capitulos = datos && datos.capitulos;
  if (!Array.isArray(capitulos)) return ['falta la lista "capitulos"'];

  for (const campo of ['obra', 'editorial', 'edicion', 'licencia', 'licencia_url']) {
    if (typeof datos[campo] !== 'string' || !datos[campo].trim()) errores.push(`falta "${campo}"`);
  }

  const vistos = new Map();
  const textos = new Map();
  capitulos.forEach((c, i) => {
    const n = c.numero;
    const donde = `capítulo ${n} (posición ${i + 1})`;
    if (!Number.isInteger(n) || n < 1 || n > TOTAL) {
      errores.push(`${donde}: número fuera de 1..${TOTAL}`);
      return;
    }
    if (vistos.has(n)) errores.push(`capítulo ${n} duplicado`);
    vistos.set(n, true);
    if (n !== i + 1) errores.push(`${donde}: fuera de orden`);

    if (typeof c.edicion !== 'string' || !c.edicion.trim()) errores.push(`${donde}: sin edición`);
    if (c.fuente !== `${FUENTE}${n}/`) errores.push(`${donde}: URL de origen inesperada (${c.fuente})`);

    if (!Array.isArray(c.estrofas) || c.estrofas.length === 0) {
      errores.push(`${donde}: texto vacío`);
      return;
    }
    c.estrofas.forEach((estrofa, j) => {
      if (!Array.isArray(estrofa) || estrofa.length === 0) {
        errores.push(`${donde}, estrofa ${j + 1}: vacía`);
        return;
      }
      estrofa.forEach((verso, k) => {
        const lugar = `${donde}, estrofa ${j + 1}, verso ${k + 1}`;
        if (typeof verso !== 'string' || !verso.trim()) errores.push(`${lugar}: vacío`);
        else if (verso !== verso.trim()) errores.push(`${lugar}: espacios sobrantes`);
        else if (/[<>]|&[#a-z0-9]+;|[\u0000-\u001f]/i.test(verso)) errores.push(`${lugar}: marcas o caracteres de control`);
      });
    });

    const clave = JSON.stringify(c.estrofas);
    if (textos.has(clave)) errores.push(`capítulos ${textos.get(clave)} y ${n} tienen el mismo texto`);
    textos.set(clave, n);
  });

  for (let n = 1; n <= TOTAL; n++) if (!vistos.has(n)) errores.push(`falta el capítulo ${n}`);
  if (capitulos.length !== TOTAL) errores.push(`hay ${capitulos.length} capítulos, se esperaban ${TOTAL}`);
  return errores;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const datos = leerDatos();
  const errores = verificar(datos);
  if (errores.length) {
    console.error(`Datos inválidos (${errores.length}):\n- ` + errores.join('\n- '));
    process.exit(1);
  }
  const estrofas = datos.capitulos.reduce((s, c) => s + c.estrofas.length, 0);
  const versos = datos.capitulos.reduce((s, c) => s + c.estrofas.flat().length, 0);
  console.log(`OK: capítulos 1 a ${TOTAL}, sin faltantes, duplicados ni textos vacíos (${estrofas} estrofas, ${versos} versos).`);
}
