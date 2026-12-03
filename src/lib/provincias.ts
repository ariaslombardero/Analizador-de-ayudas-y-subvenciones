// Provincias con su comunidad autónoma, para elegir el ámbito del perfil de una lista (en vez de escribirlo) y para
// casarlo con la provincia del INE, que escribe algunos nombres al revés («Coruña, A»).

export const PROVINCIAS: Array<[provincia: string, comunidad: string]> = [
  ['Almería', 'Andalucía'], ['Cádiz', 'Andalucía'], ['Córdoba', 'Andalucía'], ['Granada', 'Andalucía'], ['Huelva', 'Andalucía'], ['Jaén', 'Andalucía'], ['Málaga', 'Andalucía'], ['Sevilla', 'Andalucía'],
  ['Huesca', 'Aragón'], ['Teruel', 'Aragón'], ['Zaragoza', 'Aragón'],
  ['Asturias', 'Principado de Asturias'],
  ['Illes Balears', 'Illes Balears'],
  ['Las Palmas', 'Canarias'], ['Santa Cruz de Tenerife', 'Canarias'],
  ['Cantabria', 'Cantabria'],
  ['Ávila', 'Castilla y León'], ['Burgos', 'Castilla y León'], ['León', 'Castilla y León'], ['Palencia', 'Castilla y León'], ['Salamanca', 'Castilla y León'], ['Segovia', 'Castilla y León'], ['Soria', 'Castilla y León'], ['Valladolid', 'Castilla y León'], ['Zamora', 'Castilla y León'],
  ['Albacete', 'Castilla-La Mancha'], ['Ciudad Real', 'Castilla-La Mancha'], ['Cuenca', 'Castilla-La Mancha'], ['Guadalajara', 'Castilla-La Mancha'], ['Toledo', 'Castilla-La Mancha'],
  ['Barcelona', 'Cataluña'], ['Girona', 'Cataluña'], ['Lleida', 'Cataluña'], ['Tarragona', 'Cataluña'],
  ['Alicante/Alacant', 'Comunitat Valenciana'], ['Castellón/Castelló', 'Comunitat Valenciana'], ['Valencia/València', 'Comunitat Valenciana'],
  ['Badajoz', 'Extremadura'], ['Cáceres', 'Extremadura'],
  ['A Coruña', 'Galicia'], ['Lugo', 'Galicia'], ['Ourense', 'Galicia'], ['Pontevedra', 'Galicia'],
  ['Madrid', 'Comunidad de Madrid'],
  ['Murcia', 'Región de Murcia'],
  ['Navarra', 'Comunidad Foral de Navarra'],
  ['Araba/Álava', 'País Vasco'], ['Bizkaia', 'País Vasco'], ['Gipuzkoa', 'País Vasco'],
  ['La Rioja', 'La Rioja'],
  ['Ceuta', 'Ciudad Autónoma de Ceuta'], ['Melilla', 'Ciudad Autónoma de Melilla'],
];

/** «Lugo, Galicia» */
export const ambitoDe = (provincia: string) => {
  const p = PROVINCIAS.find(([x]) => x === provincia);
  return p ? (p[0] === p[1] ? p[0] : `${p[0]}, ${p[1]}`) : provincia;
};

/** La provincia de un ámbito («Lugo, Galicia» → «Lugo»), o null si no es una de la lista. */
export function provinciaDe(ambito: string): string | null {
  const a = ambito.trim();
  return PROVINCIAS.find(([p]) => a === p || a.startsWith(`${p},`))?.[0] ?? null;
}

/** Nombre como se dice («Coruña, A» → «A Coruña»; «Palmas, Las» → «Las Palmas»). */
export function nombreLegible(nombre: string): string {
  const m = nombre.match(/^(.+), (A|As|O|Os|La|Las|Los|El|Les|L'|Illes)$/);
  return m ? `${m[2]}${m[2].endsWith("'") ? '' : ' '}${m[1]}` : nombre;
}

const sinTildes = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const partes = (s: string) => nombreLegible(s).split('/').map(sinTildes);

/** ¿Es la misma provincia? Compara cada forma del nombre («Alicante/Alacant»), sin tildes ni orden del artículo. */
export const mismaProvincia = (a: string, b: string) => partes(a).some((x) => partes(b).includes(x));
