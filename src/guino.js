// Guiño al azar: en cada visita, una palabra y un párrafo del capítulo se resaltan sin decir nada.
// Funciones puras, sin dependencias: se incluyen en app.js y se prueban en Node.
// (Usa enteroAlAzar de sorteo.js.)

// Palabras sin contenido propio: artículos, preposiciones, conjunciones, pronombres y afines.
var PALABRAS_VACIAS = Object.create(null);
(
  'a al ante bajo con contra de del desde durante en entre hacia hasta mediante para por según sin so sobre tras ' +
  'el la los las lo un una unos unas ' +
  'y e ni o u pero mas sino aunque que porque pues como cuando donde mientras si ' +
  'yo me mi mis mí tu tus tú te ti él ella ello ellos ellas se sí su sus le les nos os ' +
  'nosotros nosotras vosotros usted ustedes conmigo contigo consigo ' +
  'nuestro nuestra nuestros nuestras vuestro vuestra suyo suya suyos suyas ' +
  'este esta esto estos estas ese esa eso esos esas aquel aquella aquello aquellos aquellas ' +
  'cual cuales quien quienes cuyo cuya cuyos cuyas qué cuál cuáles cómo dónde cuándo quién quiénes ' +
  'es son era eran fue fueron ser sea sean soy eres somos sido está están estar estoy estaba ' +
  'ha han he hay haber había habían puede pueden poder podía pueda tiene tienen tener tenía ' +
  'hace hacen hacerlo llama llaman ' +
  'todo toda todos todas mismo misma mismos mismas otro otra otros otras demás cada ' +
  'algún alguno alguna algunos algunas ningún ninguno ninguna ' +
  'poco poca pocos pocas mucho mucha muchos muchas ' +
  'no ya muy tan más así solo sólo también tampoco embargo obstante entonces luego aún aun vez veces modo manera'
).split(' ').forEach(function (p) { PALABRAS_VACIAS[p] = true; });

// Letras de cualquier alfabeto; si el navegador no entiende \p{L}, letras latinas con tildes.
function expresionPalabra() {
  try { return new RegExp('\\p{L}+', 'gu'); } catch (e) { return /[A-Za-zÀ-ÖØ-öø-ÿ]+/g; }
}

// Palabras con contenido de un texto: [{ clave, inicio, fin }], con la clave en minúsculas.
function palabrasDe(texto) {
  var re = expresionPalabra(), m, lista = [];
  while ((m = re.exec(texto))) {
    var clave = m[0].toLowerCase();
    if (!PALABRAS_VACIAS[clave]) lista.push({ clave: clave, inicio: m.index, fin: m.index + m[0].length });
  }
  return lista;
}

// Oraciones de un texto en prosa: [{ inicio, fin }], cada una con su puntuación final.
function oracionesDe(texto) {
  var re = /[^.?!…]+(?:[.?!…]+['"’”»)]*|$)/g, m, lista = [];
  while ((m = re.exec(texto))) {
    var trozo = m[0];
    var izquierda = trozo.length - trozo.replace(/^\s+/, '').length;
    var derecha = trozo.replace(/\s+$/, '').length;
    if (derecha > izquierda) lista.push({ inicio: m.index + izquierda, fin: m.index + derecha });
  }
  return lista;
}

// Candidatos a «párrafo», nunca el capítulo entero: cada estrofa; si hay una sola, cada verso;
// si es un único párrafo en prosa, cada oración. Con menos de dos candidatos no se resalta nada.
function unidadesParrafo(estrofas) {
  var unidades = [];
  if (estrofas.length > 1) {
    for (var i = 0; i < estrofas.length; i++) unidades.push({ estrofa: i });
  } else if (estrofas.length === 1 && estrofas[0].length > 1) {
    for (var j = 0; j < estrofas[0].length; j++) unidades.push({ estrofa: 0, verso: j });
  } else if (estrofas.length === 1) {
    oracionesDe(estrofas[0][0]).forEach(function (o) {
      unidades.push({ estrofa: 0, verso: 0, inicio: o.inicio, fin: o.fin });
    });
  }
  return unidades.length > 1 ? unidades : [];
}

// Una palabra distinta con igual probabilidad y, de ella, una de sus apariciones.
function elegirPalabra(candidatas) {
  var grupos = Object.create(null), claves = [];
  for (var i = 0; i < candidatas.length; i++) {
    var c = candidatas[i];
    if (!grupos[c.clave]) { grupos[c.clave] = []; claves.push(c.clave); }
    grupos[c.clave].push(c);
  }
  if (!claves.length) return null;
  var grupo = grupos[claves[enteroAlAzar(claves.length)]];
  return grupo[enteroAlAzar(grupo.length)];
}
