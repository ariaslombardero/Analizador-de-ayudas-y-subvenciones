// Lectura de un JSON a medio llegar (respuesta en streaming): cierra lo que esté abierto para poder
// enseñar la ficha mientras se escribe. Si el final no se puede leer, retrocede hasta la última coma.

interface Corte {
  /** Hasta dónde se toma el texto. */
  fin: number;
  /** Lo que queda abierto en ese punto: '{' o '['. */
  pila: string;
}

export function leerJsonParcial(texto: string): unknown | null {
  const inicio = texto.indexOf('{');
  if (inicio < 0) return null;
  const pila: string[] = [];
  const cortes: Corte[] = [];
  let enCadena = false;
  let escape = false;
  for (let i = inicio; i < texto.length; i++) {
    const ch = texto[i];
    if (enCadena) {
      if (escape) escape = false;
      else if (ch === '\\') escape = true;
      else if (ch === '"') enCadena = false;
      continue;
    }
    if (ch === '"') enCadena = true;
    else if (ch === '{' || ch === '[') {
      pila.push(ch);
      // Justo tras abrir también se puede cortar: el objeto o la lista quedan vacíos
      cortes.push({ fin: i + 1, pila: pila.join('') });
    }
    else if (ch === '}' || ch === ']') {
      pila.pop();
      if (!pila.length) return probar(texto.slice(inicio, i + 1));
    } else if (ch === ',') cortes.push({ fin: i, pila: pila.join('') });
  }
  const cerrar = (p: string) => [...p].reverse().map((c) => (c === '{' ? '}' : ']')).join('');
  // 1) El final tal cual, cerrando la cadena si está abierta (así el texto aparece mientras se escribe)
  let cola = texto.slice(inicio);
  if (escape) cola = cola.slice(0, -1);
  const final = probar(cola + (enCadena ? '"' : '') + cerrar(pila.join('')));
  if (final != null) return final;
  // 2) Hasta una coma anterior: la última pareja clave-valor estaba a medias
  for (let k = cortes.length - 1, intentos = 0; k >= 0 && intentos < 40; k--, intentos++) {
    const r = probar(texto.slice(inicio, cortes[k].fin) + cerrar(cortes[k].pila));
    if (r != null) return r;
  }
  return null;
}

function probar(s: string): unknown | null {
  try {
    return JSON.parse(s);
  } catch {
    return null;
  }
}
