// Datos oficiales del INE para el perfil de la entidad. La API del INE es pública, no pide clave y admite peticiones
// desde una página web (CORS abierto): se consulta directamente desde el navegador, sin modelo. Si la red o una
// extensión del equipo cortan esa conexión, se repite por la propia web de la aplicación (/ine/, ver vercel.json).
// Las cifras las trae el código tal cual; nada de esto pasa por la IA.
//
// Tablas usadas:
// - Cifras oficiales de población de los municipios (operación 22): una tabla por provincia, «X: Población por
//   municipios y sexo» (código PROV-MUN). Da la población de cada municipio y del total provincial, por años.
// - Indicadores demográficos básicos (operación 33), por provincia: edad media (3199), índice de envejecimiento
//   (1489) y tasa de dependencia (1490).

const API = 'https://servicios.ine.es/wstempus/js/ES';
/** Primero el INE directamente; si no se puede, a través de la propia web. */
const VIAS = [API, '/ine'];
const ESPERA_MS = [10_000, 25_000];
let viaBuena = 0;
const SEXO_TOTAL = '18:451';
export const urlTablaIne = (id: number) => `https://www.ine.es/jaxiT3/Tabla.htm?t=${id}`;

export interface Provincia {
  /** Id del valor en la variable «Provincias» (115) del INE. */
  id: number;
  nombre: string;
  /** Código INE de dos cifras («27»). */
  codigo: string;
}

export interface SerieMunicipio {
  nombre: string;
  /** Población por año, del más reciente al más antiguo. */
  datos: Array<{ anyo: number; valor: number }>;
}

export interface IndicadoresIne {
  /** Qué se consultó: «Provincia de Lugo», «Municipio de Sarria», «5 municipios de Lugo». */
  territorio: string;
  /** Fecha de la consulta (AAAA-MM-DD). */
  consultado: string;
  poblacion: { valor: number; anyo: number } | null;
  /** Población hace unos diez años (o el año más antiguo disponible), para ver la tendencia. */
  evolucion: { valor: number; anyo: number } | null;
  /** Municipios por tamaño (solo si el territorio tiene varios). */
  tramos: { hasta1000: number; hasta5000: number; hasta10000: number; hasta20000: number; hasta30000: number; mas30000: number; total: number } | null;
  /** Indicadores de la provincia (el INE no los da por municipio en esta operación). */
  edadMedia: { valor: number; anyo: number } | null;
  envejecimiento: { valor: number; anyo: number } | null;
  dependencia: { valor: number; anyo: number } | null;
  /** Provincia a la que se refieren los indicadores anteriores. */
  provinciaIndicadores: string | null;
  fuentes: Array<{ nombre: string; url: string }>;
}

async function pedir<T>(ruta: string): Promise<T> {
  let estado = 0;
  // Se empieza por la vía que funcionó la última vez, para no esperar en cada consulta a una conexión cortada
  for (const via of viaBuena === 0 ? [0, 1] : [1, 0]) {
    try {
      const r = await fetch(`${VIAS[via]}${ruta}`, { signal: AbortSignal.timeout(ESPERA_MS[via]) });
      if (!r.ok) {
        estado = r.status;
        continue;
      }
      // Un cortafuegos puede contestar con su propia página de aviso: si no es JSON, tampoco vale
      const datos = (await r.json()) as T;
      viaBuena = via;
      return datos;
    } catch {
      // Conexión cortada, sin respuesta a tiempo o respuesta que no es JSON: se prueba la otra vía
    }
  }
  if (estado) throw new Error(`El INE respondió con un error (${estado}). Prueba en unos minutos.`);
  throw new Error('No se puede conectar con el INE. Puede que la red de este equipo lo bloquee: prueba en unos minutos o escribe la población a mano.');
}

/** Las provincias (sin el total nacional), por orden alfabético. */
export async function provinciasIne(): Promise<Provincia[]> {
  const v = await pedir<any[]>('/VALORES_VARIABLE/115');
  return v
    .filter((x) => /^\d{2}$/.test(String(x.Codigo)) && x.Codigo !== '00')
    .map((x) => ({ id: Number(x.Id), nombre: String(x.Nombre), codigo: String(x.Codigo) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

let tablasPoblacion: Promise<Map<string, number>> | null = null;
/** Id de la tabla «Provincia: Población por municipios y sexo» de cada provincia (se pide una vez). */
async function tablaPoblacion(provincia: string): Promise<number> {
  tablasPoblacion ??= pedir<any[]>('/TABLAS_OPERACION/22').then(
    (t) => new Map(t.filter((x) => x.Codigo === 'PROV-MUN').map((x) => [String(x.Nombre).split(':')[0].trim(), Number(x.Id)]))
  );
  // Si falla, no se guarda el fallo: la siguiente consulta lo vuelve a intentar
  tablasPoblacion.catch(() => (tablasPoblacion = null));
  const id = (await tablasPoblacion).get(provincia);
  if (!id) throw new Error(`El INE no tiene la tabla de población por municipios de «${provincia}».`);
  return id;
}

/** Nombre del municipio de una serie («Sarria. Total. Total habitantes. Personas.» → «Sarria»). */
const nombreSerie = (s: string) => s.split('. Total')[0].trim();

/**
 * Población por municipio de una provincia en los últimos `anyos` años. La serie más grande es el total provincial
 * (la tabla trae los municipios y la provincia con el mismo formato de nombre).
 */
export async function poblacionProvincia(provincia: Provincia, anyos = 11): Promise<{ tabla: number; total: SerieMunicipio; municipios: SerieMunicipio[] }> {
  const tabla = await tablaPoblacion(provincia.nombre);
  const d = await pedir<any[]>(`/DATOS_TABLA/${tabla}?nult=${anyos}&tv=${SEXO_TOTAL}`);
  const series: SerieMunicipio[] = d
    .map((x) => ({
      nombre: nombreSerie(String(x.Nombre)),
      datos: (x.Data ?? []).filter((p: any) => typeof p.Valor === 'number').map((p: any) => ({ anyo: Number(p.Anyo), valor: Number(p.Valor) })).sort((a: any, b: any) => b.anyo - a.anyo),
    }))
    .filter((s) => s.datos.length);
  if (!series.length) throw new Error('El INE no ha devuelto datos de población para esa provincia.');
  const ultimo = (s: SerieMunicipio) => s.datos[0]?.valor ?? 0;
  const total = series.reduce((m, s) => (ultimo(s) > ultimo(m) ? s : m), series[0]);
  // En provincias de un solo municipio (Ceuta, Melilla) el total y el municipio coinciden
  const municipios = series.length > 1 ? series.filter((s) => s !== total) : series;
  return { tabla, total, municipios: municipios.sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) };
}

async function indicadorProvincia(tabla: number, provincia: Provincia, conSexo: boolean): Promise<{ valor: number; anyo: number } | null> {
  const tv = [`115:${provincia.id}`, ...(conSexo ? [SEXO_TOTAL] : [])].map((t) => `tv=${t}`).join('&');
  const d = await pedir<any[]>(`/DATOS_TABLA/${tabla}?nult=1&${tv}`);
  const p = d?.[0]?.Data?.[0];
  return p && typeof p.Valor === 'number' ? { valor: p.Valor, anyo: Number(p.Anyo) } : null;
}

/** Cuenta los municipios por tamaño (los cortes habituales en las convocatorias). */
export function tramosDe(municipios: SerieMunicipio[]): IndicadoresIne['tramos'] {
  const v = municipios.map((m) => m.datos[0]?.valor ?? 0);
  const hasta = (n: number) => v.filter((x) => x <= n).length;
  return { hasta1000: hasta(1000), hasta5000: hasta(5000), hasta10000: hasta(10000), hasta20000: hasta(20000), hasta30000: hasta(30000), mas30000: v.filter((x) => x > 30000).length, total: v.length };
}

/** Suma las series de varios municipios año a año (para una mancomunidad o comarca). */
function sumar(series: SerieMunicipio[]): SerieMunicipio['datos'] {
  const porAnyo = new Map<number, number>();
  for (const s of series) for (const p of s.datos) porAnyo.set(p.anyo, (porAnyo.get(p.anyo) ?? 0) + p.valor);
  // Solo los años en que están todos (si a uno le falta un año, la suma no sería comparable)
  const completos = [...porAnyo.entries()].filter(([a]) => series.every((s) => s.datos.some((p) => p.anyo === a)));
  return completos.map(([anyo, valor]) => ({ anyo, valor })).sort((a, b) => b.anyo - a.anyo);
}

/**
 * Indicadores del territorio de la entidad. `municipios` vacío = toda la provincia (una diputación); uno = ese
 * municipio (un ayuntamiento); varios = su suma (una mancomunidad o comarca).
 */
export async function indicadoresIne(provincia: Provincia, municipios: string[], hoy: string): Promise<IndicadoresIne> {
  const [pob, edad, env, dep] = await Promise.all([
    poblacionProvincia(provincia),
    indicadorProvincia(3199, provincia, true).catch(() => null),
    indicadorProvincia(1489, provincia, false).catch(() => null),
    indicadorProvincia(1490, provincia, false).catch(() => null),
  ]);
  const elegidos = municipios.length ? pob.municipios.filter((m) => municipios.includes(m.nombre)) : [];
  if (municipios.length && elegidos.length !== municipios.length) throw new Error('Algún municipio elegido no está en la tabla del INE.');
  const datos = elegidos.length === 0 ? pob.total.datos : elegidos.length === 1 ? elegidos[0].datos : sumar(elegidos);
  const territorio =
    elegidos.length === 0
      ? `Provincia de ${provincia.nombre}`
      : elegidos.length === 1
        ? `Municipio de ${elegidos[0].nombre} (${provincia.nombre})`
        : `${elegidos.length} municipios de ${provincia.nombre}: ${elegidos.map((m) => m.nombre).join(', ')}`;
  return {
    territorio,
    consultado: hoy,
    poblacion: datos[0] ?? null,
    evolucion: datos.length > 1 ? datos[datos.length - 1] : null,
    tramos: elegidos.length === 1 ? null : tramosDe(elegidos.length ? elegidos : pob.municipios),
    edadMedia: edad,
    envejecimiento: env,
    dependencia: dep,
    provinciaIndicadores: provincia.nombre,
    fuentes: [
      { nombre: `Cifras oficiales de población (Padrón): ${provincia.nombre}`, url: urlTablaIne(pob.tabla) },
      ...(edad ? [{ nombre: 'Edad media por provincia', url: urlTablaIne(3199) }] : []),
      ...(env ? [{ nombre: 'Índice de envejecimiento por provincia', url: urlTablaIne(1489) }] : []),
      ...(dep ? [{ nombre: 'Tasa de dependencia por provincia', url: urlTablaIne(1490) }] : []),
    ],
  };
}

const n = (x: number, dec = 0) => x.toLocaleString('es-ES', { minimumFractionDigits: dec, maximumFractionDigits: dec });

/** Los indicadores en frases cortas, para la pantalla y para el modelo (siempre con el año de cada dato). */
export function lineasIndicadores(i: IndicadoresIne): string[] {
  const l: string[] = [];
  if (i.poblacion) {
    const var_ = i.evolucion ? ((i.poblacion.valor - i.evolucion.valor) / i.evolucion.valor) * 100 : null;
    l.push(
      `Población: ${n(i.poblacion.valor)} habitantes (${i.poblacion.anyo})` +
        (i.evolucion && var_ != null ? `; ${var_ >= 0 ? '+' : ''}${n(var_, 1)} % desde ${i.evolucion.anyo} (${n(i.evolucion.valor)})` : '')
    );
  }
  if (i.tramos)
    l.push(
      `Municipios (${i.tramos.total}): ${i.tramos.hasta1000} de hasta 1.000 habitantes, ${i.tramos.hasta5000} de hasta 5.000, ${i.tramos.hasta10000} de hasta 10.000, ${i.tramos.hasta20000} de hasta 20.000, ${i.tramos.hasta30000} de hasta 30.000 y ${i.tramos.mas30000} de más de 30.000`
    );
  const prov = i.provinciaIndicadores ? ` (provincia de ${i.provinciaIndicadores})` : '';
  if (i.edadMedia) l.push(`Edad media${prov}: ${n(i.edadMedia.valor, 1)} años (${i.edadMedia.anyo})`);
  if (i.envejecimiento) l.push(`Índice de envejecimiento${prov}: ${n(i.envejecimiento.valor, 1)} % (mayores de 64 por cada 100 menores de 16, ${i.envejecimiento.anyo})`);
  if (i.dependencia) l.push(`Tasa de dependencia${prov}: ${n(i.dependencia.valor, 1)} % (${i.dependencia.anyo})`);
  return l;
}
