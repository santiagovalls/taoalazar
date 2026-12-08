// Servidor local para probar dist/ con las mismas reglas que vercel.json:
// cleanUrls (/capitulo/45 sirve capitulo/45.html y /capitulo/45.html redirige),
// trailingSlash: false (/capitulo/45/ redirige) y 404.html para lo inexistente.
// Uso: node scripts/servir.mjs [puerto]

import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

export function crearServidor(dir = fileURLToPath(new URL('../dist', import.meta.url))) {
  const archivo = (ruta) => {
    const completa = normalize(join(dir, ruta));
    return completa.startsWith(normalize(dir)) && existsSync(completa) && statSync(completa).isFile() ? completa : null;
  };
  const enviar = (res, estado, ruta) => {
    res.writeHead(estado, { 'Content-Type': TIPOS[extname(ruta)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(readFileSync(ruta));
  };
  const redirigir = (res, destino) => {
    res.writeHead(308, { Location: destino });
    res.end();
  };

  return createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let ruta;
    try { ruta = decodeURIComponent(url.pathname); } catch { ruta = '/\0'; }
    const consulta = url.search;

    if (ruta.length > 1 && ruta.endsWith('/')) return redirigir(res, ruta.replace(/\/+$/, '') + consulta);
    if (ruta.endsWith('.html')) {
      const limpia = ruta === '/index.html' ? '/' : ruta.slice(0, -5);
      return redirigir(res, limpia + consulta);
    }

    const encontrado = ruta === '/' ? archivo('index.html') : archivo(ruta) || archivo(ruta + '.html');
    if (encontrado) return enviar(res, 200, encontrado);
    return enviar(res, 404, join(dir, '404.html'));
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const puerto = Number(process.argv[2]) || 4173;
  crearServidor().listen(puerto, () => console.log(`Sirviendo dist/ en http://localhost:${puerto}`));
}
