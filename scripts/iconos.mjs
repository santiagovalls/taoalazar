// Dibuja el taijitu (yin-yang) en los colores del sitio y lo codifica como PNG o ICO.
// Sin dependencias: geometría con suavizado por supermuestreo y zlib de Node.

import { deflateSync } from 'node:zlib';

const TINTA = [30, 27, 23];   // #1e1b17
const PAPEL = [249, 246, 239]; // #f9f6ef

// Color de un punto (u, v) del círculo unidad, con v hacia abajo. null = fuera del círculo.
function colorTaijitu(u, v, borde) {
  const r = Math.hypot(u, v);
  if (r > 1) return null;
  if (r > 1 - borde) return TINTA;
  const arriba = Math.hypot(u, v + 0.5);
  const abajo = Math.hypot(u, v - 0.5);
  if (arriba < 0.15) return TINTA;
  if (abajo < 0.15) return PAPEL;
  if (arriba < 0.5) return PAPEL;
  if (abajo < 0.5) return TINTA;
  return u > 0 ? TINTA : PAPEL;
}

// RGBA de tamano×tamano. escala: diámetro del símbolo sobre el lado; fondo: null (transparente) o RGB.
function pixeles(tamano, { escala = 0.94, fondo = null, borde = 0.05, muestras = 4 } = {}) {
  const datos = Buffer.alloc(tamano * tamano * 4);
  const radio = (tamano * escala) / 2;
  const centro = tamano / 2;
  const n = muestras * muestras;
  for (let y = 0; y < tamano; y++) {
    for (let x = 0; x < tamano; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < muestras; sy++) {
        for (let sx = 0; sx < muestras; sx++) {
          const u = (x + (sx + 0.5) / muestras - centro) / radio;
          const v = (y + (sy + 0.5) / muestras - centro) / radio;
          const c = colorTaijitu(u, v, borde) || fondo;
          if (c) { r += c[0]; g += c[1]; b += c[2]; a += 1; }
        }
      }
      const i = (y * tamano + x) * 4;
      if (a) {
        datos[i] = Math.round(r / a);
        datos[i + 1] = Math.round(g / a);
        datos[i + 2] = Math.round(b / a);
        datos[i + 3] = Math.round((255 * a) / n);
      }
    }
  }
  return datos;
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buffer) {
  let c = 0xffffffff;
  for (const byte of buffer) c = TABLA_CRC[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloque(tipo, contenido) {
  const largo = Buffer.alloc(4);
  largo.writeUInt32BE(contenido.length);
  const tipoYContenido = Buffer.concat([Buffer.from(tipo, 'ascii'), contenido]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(tipoYContenido));
  return Buffer.concat([largo, tipoYContenido, crc]);
}

export function pngTaijitu(tamano, opciones) {
  const rgba = pixeles(tamano, opciones);
  const filas = Buffer.alloc(tamano * (tamano * 4 + 1));
  for (let y = 0; y < tamano; y++) {
    filas[y * (tamano * 4 + 1)] = 0; // sin filtro
    rgba.copy(filas, y * (tamano * 4 + 1) + 1, y * tamano * 4, (y + 1) * tamano * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamano, 0);
  ihdr.writeUInt32BE(tamano, 4);
  ihdr[8] = 8;  // bits por canal
  ihdr[9] = 6;  // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloque('IHDR', ihdr),
    bloque('IDAT', deflateSync(filas, { level: 9 })),
    bloque('IEND', Buffer.alloc(0)),
  ]);
}

// ICO con un único PNG adentro (lo aceptan todos los navegadores actuales).
export function icoDePng(png, tamano) {
  const cabecera = Buffer.alloc(22);
  cabecera.writeUInt16LE(0, 0);
  cabecera.writeUInt16LE(1, 2); // tipo: ícono
  cabecera.writeUInt16LE(1, 4); // una imagen
  cabecera[6] = tamano >= 256 ? 0 : tamano;
  cabecera[7] = tamano >= 256 ? 0 : tamano;
  cabecera.writeUInt16LE(1, 10);  // planos
  cabecera.writeUInt16LE(32, 12); // bits por píxel
  cabecera.writeUInt32LE(png.length, 14);
  cabecera.writeUInt32LE(22, 18);
  return Buffer.concat([cabecera, png]);
}

export const COLOR_PAPEL = PAPEL;
