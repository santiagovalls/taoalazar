// Acciones bajo cada capítulo: «Leer otro capítulo» y «Copiar enlace».
// El generador antepone src/sorteo.js y pone en TOTAL la cantidad de capítulos.

var TOTAL = __TOTAL__;

function urlPermanente(numero) {
  return location.origin + '/capitulo/' + numero;
}

function copiarConSeleccion(texto) {
  var area = document.createElement('textarea');
  area.value = texto;
  area.setAttribute('readonly', '');
  area.style.position = 'fixed';
  area.style.top = '0';
  area.style.opacity = '0';
  document.body.appendChild(area);
  area.select();
  var hecho = false;
  try { hecho = document.execCommand('copy'); } catch (e) { hecho = false; }
  document.body.removeChild(area);
  return hecho;
}

function copiar(texto) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(texto).catch(function () {
      if (!copiarConSeleccion(texto)) throw new Error('sin portapapeles');
    });
  }
  return copiarConSeleccion(texto) ? Promise.resolve() : Promise.reject(new Error('sin portapapeles'));
}

var temporizador;
function avisar(articulo, mensaje) {
  var aviso = articulo.querySelector('.aviso');
  aviso.textContent = mensaje;
  clearTimeout(temporizador);
  temporizador = setTimeout(function () { aviso.textContent = ''; }, 4000);
}

document.addEventListener('click', function (evento) {
  var boton = evento.target.closest('[data-accion]');
  if (!boton) return;
  var articulo = boton.closest('article.capitulo');
  var actual = Number(articulo.getAttribute('data-numero'));

  if (boton.getAttribute('data-accion') === 'otro') {
    var destino = '/capitulo/' + sortearOtroCapitulo(TOTAL, actual);
    if (evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey) {
      boton.setAttribute('href', destino); // pestaña nueva: el navegador sigue el enlace sorteado
      return;
    }
    evento.preventDefault();
    location.assign(destino);
  } else if (boton.getAttribute('data-accion') === 'copiar') {
    var url = urlPermanente(actual);
    copiar(url).then(
      function () { avisar(articulo, 'Enlace copiado.'); },
      function () { avisar(articulo, 'No se pudo copiar. El enlace es ' + url); }
    );
  }
});

// Sin JavaScript el botón de copiar no serviría: se muestra solo cuando este código corre.
Array.prototype.forEach.call(document.querySelectorAll('[data-accion="copiar"]'), function (b) {
  b.hidden = false;
});
