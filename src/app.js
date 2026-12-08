// Acciones bajo cada capítulo («Leer otro capítulo» y «Copiar enlace») y guiño al azar.
// El generador antepone src/sorteo.js y src/guino.js, y pone en TOTAL la cantidad de capítulos.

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

// Guiño al azar: resalta un «párrafo» y una palabra del capítulo visible, distintos en cada
// visita. No cambia el texto: solo envuelve en <span> o agrega una clase. Si algo falla, el
// capítulo queda como estaba y las acciones de arriba siguen funcionando.
function hijos(elemento, etiqueta) {
  return Array.prototype.filter.call(elemento.children, function (h) { return h.tagName === etiqueta; });
}

function envolver(nodo, inicio, fin, clase) {
  var rango = document.createRange();
  rango.setStart(nodo, inicio);
  rango.setEnd(nodo, fin);
  var marca = document.createElement('span');
  marca.className = clase;
  rango.surroundContents(marca);
}

function guinoAlAzar(articulo) {
  var poema = articulo && articulo.querySelector('.poema');
  if (!poema) return;
  var parrafos = hijos(poema, 'P');
  var estrofas = parrafos.map(function (p) {
    return p.classList.contains('verso')
      ? hijos(p, 'SPAN').map(function (v) { return v.textContent; })
      : [p.textContent];
  });

  // Primero el párrafo (una oración parte el nodo de texto), después las palabras candidatas.
  var unidades = unidadesParrafo(estrofas);
  if (unidades.length) {
    var u = unidades[enteroAlAzar(unidades.length)];
    var p = parrafos[u.estrofa];
    if (u.inicio !== undefined) {
      if (p.childNodes.length === 1 && p.firstChild.nodeType === 3) envolver(p.firstChild, u.inicio, u.fin, 'azar-parrafo');
    } else if (u.verso !== undefined) {
      hijos(p, 'SPAN')[u.verso].classList.add('azar-parrafo');
    } else {
      p.classList.add('azar-parrafo');
    }
  }

  var candidatas = [];
  var recorrido = document.createTreeWalker(poema, NodeFilter.SHOW_TEXT);
  for (var nodo = recorrido.nextNode(); nodo; nodo = recorrido.nextNode()) {
    palabrasDe(nodo.data).forEach(function (c) { c.nodo = nodo; candidatas.push(c); });
  }
  var elegida = elegirPalabra(candidatas);
  if (elegida) envolver(elegida.nodo, elegida.inicio, elegida.fin, 'azar-palabra');
}

try {
  guinoAlAzar(document.querySelector('main > article.capitulo'));
} catch (e) {
  // El guiño es un adorno: si falla, no hay nada que avisar.
}
