// Sorteo uniforme de capítulos. Sin dependencias: se incluye en las páginas y en las pruebas.

// Entero uniforme en 0..n-1. Usa crypto con rechazo para evitar el sesgo del módulo.
function enteroAlAzar(n) {
  var c = typeof crypto !== 'undefined' && crypto.getRandomValues ? crypto : null;
  if (!c) return Math.floor(Math.random() * n);
  var limite = Math.floor(4294967296 / n) * n;
  var caja = new Uint32Array(1);
  do { c.getRandomValues(caja); } while (caja[0] >= limite);
  return caja[0] % n;
}

// Un capítulo entre 1 y total, todos con la misma probabilidad.
function sortearCapitulo(total) {
  return enteroAlAzar(total) + 1;
}

// Un capítulo distinto de «actual», uniforme entre los total-1 restantes.
function sortearOtroCapitulo(total, actual) {
  if (!(actual >= 1 && actual <= total)) return sortearCapitulo(total);
  var n = enteroAlAzar(total - 1) + 1;
  return n >= actual ? n + 1 : n;
}
