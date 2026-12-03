// Lo que calcula el código a partir de la ficha del modelo: días restantes, puntuación ponderada,
// recomendación, comprobación de las citas y la ficha en Markdown (pantalla, Word, PDF y copiar).
import type { CategoriaBeneficiario, Dato, FichaModelo, IvaSubvencionable, Procedimiento, TipoAyuda, TipoBeneficiario } from './esquema';
import type { PerfilResumen, TipoEntidad } from './perfil';
import { MARGEN_DIAS, fechasDe, finDePlazo, limiteGeneroso, plazoDe } from './plazo';
import { estadoBdns, nombreNorma, urlExtracto, urlFichaBdns, urlFichaPdfBdns, urls, type FichaBdns } from './bdns';

const MESES_ES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_GL = ['xaneiro', 'febreiro', 'marzo', 'abril', 'maio', 'xuño', 'xullo', 'agosto', 'setembro', 'outubro', 'novembro', 'decembro'];
/** «2026-07-07» → «7 de julio de 2026». */
export function fechaLarga(f: string, lang: 'castellano' | 'gallego'): string {
  const [a, m, d] = f.split('-').map(Number);
  return `${d} de ${(lang === 'gallego' ? MESES_GL : MESES_ES)[m - 1]} de ${a}`;
}

export type Idioma = 'castellano' | 'gallego';
const tx = (lang: Idioma, es: string, gl: string) => (lang === 'gallego' ? gl : es);

// ---------------------------------------------------------------------------
// Fechas
// ---------------------------------------------------------------------------

/** Fecha local de hoy como AAAA-MM-DD. */
export function hoyIso(ahora = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}`;
}

/** Días naturales desde hoy hasta la fecha (negativo si ya pasó). null si la fecha no es válida. */
export function diasHasta(fecha: string | null, hoy: string): number | null {
  if (!fecha || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return null;
  const a = Date.UTC(+hoy.slice(0, 4), +hoy.slice(5, 7) - 1, +hoy.slice(8, 10));
  const b = Date.UTC(+fecha.slice(0, 4), +fecha.slice(5, 7) - 1, +fecha.slice(8, 10));
  if (Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}

// ---------------------------------------------------------------------------
// Citas
// ---------------------------------------------------------------------------

/** cifra_distinta: la cita está en el documento, pero sus cifras o fechas no son las del dato. */
export type EstadoCita = 'verificada' | 'cifra_distinta' | 'no_encontrada' | 'sin_texto' | 'sin_cita';

/** Texto normalizado para comparar: minúsculas, sin tildes, sin guiones de corte de línea y espacios únicos. */
export function normalizar(s: string): string {
  return s
    .replace(/-\s*\n\s*/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[«»“”"'‘’]/g, '')
    .replace(/[^\p{L}\p{N}%€.,;:()/-]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface Pagina {
  numero: number;
  texto: string;
  /** Documento al que pertenece la página, cuando se analizan varios. */
  documento?: string;
  /** Número del documento (1, 2…), cuando se analizan varios. */
  indice?: number;
  /** Word o texto pegado: no hay páginas de verdad, así que no se cita ninguna. */
  sinPaginas?: boolean;
}

export interface TextoDocumento {
  paginas: Pagina[];
  /** Concatenación normalizada, para buscar rápido. */
  normalizado: string;
  /** Inicio de cada página en `normalizado`. */
  inicios: number[];
  /** Solo letras, números, % y €: los PDF suelen partir palabras («Ag enda», «202 6») y mover comas. */
  compacto: string;
  /** Inicio de cada página en `compacto`. */
  iniciosCompacto: number[];
}

/** Quita espacios y puntuación de un texto ya normalizado. */
export const compactar = (normalizado: string) => normalizado.replace(/[^\p{L}\p{N}%€]/gu, '');

export function prepararTexto(paginas: Pagina[]): TextoDocumento {
  let normalizado = '';
  let compacto = '';
  const inicios: number[] = [];
  const iniciosCompacto: number[] = [];
  for (const p of paginas) {
    const n = normalizar(p.texto);
    inicios.push(normalizado.length);
    iniciosCompacto.push(compacto.length);
    normalizado += n + ' ';
    compacto += compactar(n);
  }
  return { paginas, normalizado, inicios, compacto, iniciosCompacto };
}

function paginaDe(doc: TextoDocumento, pos: number): Pagina | null {
  let i = doc.iniciosCompacto.length - 1;
  while (i > 0 && doc.iniciosCompacto[i] > pos) i--;
  return doc.paginas[i] ?? null;
}

export interface ResultadoCita {
  estado: EstadoCita;
  pagina: number | null;
  documento?: string;
  doc?: number;
}

const encontrada = (p: Pagina | null): ResultadoCita => ({
  estado: 'verificada',
  pagina: p && !p.sinPaginas ? p.numero : null,
  ...(p?.documento ? { documento: p.documento } : {}),
  ...(p?.indice ? { doc: p.indice } : {}),
});

/**
 * Busca la cita en el texto sin tener en cuenta espacios ni puntuación (el texto que sale de un PDF trae
 * palabras partidas). Exacta o, si el modelo cambió alguna palabra, por coincidencia del 80 % de sus grupos
 * de cuatro palabras dentro de una misma zona del texto.
 */
export function buscarCita(doc: TextoDocumento | null, cita: string | null): ResultadoCita {
  if (!cita || !cita.trim()) return { estado: 'sin_cita', pagina: null };
  if (!doc || doc.compacto.length < 200) return { estado: 'sin_texto', pagina: null };
  const c = normalizar(cita);
  const cc = compactar(c);
  if (cc.length < 8) return { estado: 'sin_cita', pagina: null };
  const pos = doc.compacto.indexOf(cc);
  if (pos >= 0) return encontrada(paginaDe(doc, pos));
  // Cita con saltos marcados («…» o «...»): cada trozo tiene que estar, en orden y cerca del anterior
  const trozos = cita.split(/\s*(?:…|\.{3}|\[\.\.\.\]|\(\.\.\.\))\s*/).map((t) => compactar(normalizar(t))).filter((t) => t.length >= 8);
  if (trozos.length > 1) {
    let desde = doc.compacto.indexOf(trozos[0]);
    const primero = desde;
    let bien = desde >= 0;
    for (let k = 1; bien && k < trozos.length; k++) {
      const p = doc.compacto.indexOf(trozos[k], desde + trozos[k - 1].length);
      bien = p >= 0 && p - desde < 3000;
      desde = p;
    }
    if (bien) return encontrada(paginaDe(doc, primero));
  }
  const palabras = c.split(' ');
  if (palabras.length < 6) return { estado: 'no_encontrada', pagina: null };
  const grupos: string[] = [];
  for (let i = 0; i + 4 <= palabras.length; i++) grupos.push(compactar(palabras.slice(i, i + 4).join(' ')));
  const posiciones = grupos.map((g) => (g.length >= 8 ? doc.compacto.indexOf(g) : -1)).filter((p) => p >= 0);
  if (posiciones.length / grupos.length < 0.8) return { estado: 'no_encontrada', pagina: null };
  // Los grupos encontrados tienen que estar cerca unos de otros (no repartidos por todo el documento)
  posiciones.sort((a, b) => a - b);
  const mediana = posiciones[Math.floor(posiciones.length / 2)];
  const cerca = posiciones.filter((p) => Math.abs(p - mediana) < cc.length * 3 + 200);
  if (cerca.length / grupos.length < 0.8) return { estado: 'no_encontrada', pagina: null };
  return encontrada(paginaDe(doc, mediana));
}

/**
 * Dónde está la cita dentro de un texto, en posiciones del texto original, para resaltarla en el visor.
 * Misma regla que buscarCita: sin espacios ni puntuación; si no aparece entera, sus trozos («…») o sus grupos
 * de cuatro palabras. Devuelve [] si no se encuentra.
 */
export function ubicarCita(texto: string, cita: string | null | undefined): Array<[number, number]> {
  if (!cita || !texto) return [];
  // Texto compacto con la posición original de cada letra
  let compacto = '';
  const origen: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const c = compactar(texto[i].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase());
    for (const ch of c) {
      compacto += ch;
      origen.push(i);
    }
  }
  const rangos: Array<[number, number]> = [];
  const marcar = (aguja: string, desde = 0) => {
    if (aguja.length < 6) return -1;
    const p = compacto.indexOf(aguja, desde);
    if (p >= 0) rangos.push([origen[p], origen[p + aguja.length - 1] + 1]);
    return p;
  };
  const c = normalizar(cita);
  if (marcar(compactar(c)) >= 0) return rangos;
  const trozos = cita.split(/\s*(?:…|\.{3}|\[\.\.\.\]|\(\.\.\.\))\s*/).map((t) => compactar(normalizar(t))).filter((t) => t.length >= 8);
  if (trozos.length > 1) {
    let desde = 0;
    for (const t of trozos) {
      const p = marcar(t, desde);
      if (p >= 0) desde = p + t.length;
    }
    if (rangos.length) return rangos;
  }
  const palabras = c.split(' ');
  for (let i = 0; i + 4 <= palabras.length; i += 2) marcar(compactar(palabras.slice(i, i + 4).join(' ')));
  // Une los trozos solapados o contiguos
  rangos.sort((a, b) => a[0] - b[0]);
  const unidos: Array<[number, number]> = [];
  for (const r of rangos) {
    const u = unidos[unidos.length - 1];
    if (u && r[0] <= u[1] + 3) u[1] = Math.max(u[1], r[1]);
    else unidos.push([...r]);
  }
  return unidos;
}

/** Dato con el resultado de comprobar su cita. Un «confirmado» cuya cita no aparece baja a «sin verificar». */
export interface DatoComprobado extends Dato {
  cita_estado: EstadoCita;
  documento?: string;
  /** Número del documento donde está la cita (1, 2…), cuando se analizan varios. */
  doc?: number;
  /** Cifras o fechas del dato que no están en su cita (la cita existe, pero no dice lo mismo). */
  cifras_distintas?: string[];
}

/** Importes y cantidades de un texto: «1.087.500 €» → 1087500, «250.000,00» → 250000, «60 %» → 60 %. */
export function cifrasDe(texto: string | null | undefined): { importes: number[]; porcentajes: number[] } {
  const importes: number[] = [];
  const porcentajes: number[] = [];
  if (!texto) return { importes, porcentajes };
  // Sin fechas: se comparan aparte
  const t = texto.replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/.-]\d{1,2}[/.-]\d{4}\b/g, ' ');
  for (const m of t.matchAll(/(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*(%|por\s*ciento|por\s*cento)?/g)) {
    const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(n)) continue;
    // Un año suelto («2026», «2021-2027») no es un importe
    if (/^\d{4}$/.test(m[1]) && n >= 1990 && n <= 2100 && !m[2]) continue;
    if (m[2]) porcentajes.push(n);
    else if (n >= 100) importes.push(n); // «1 mes», «art. 36» o «3 líneas» no son cifras que comprobar
  }
  return { importes, porcentajes };
}

/**
 * Cifras y fechas del dato que no aparecen en su cita. Solo compara lo comparable: si la cita no trae ningún
 * importe (o porcentaje, o fecha), no se puede decir que el dato la contradiga.
 */
export function cifrasDistintas(valor: string, cita: string | null): string[] {
  if (!cita) return [];
  const v = cifrasDe(valor);
  const c = cifrasDe(cita);
  const igual = (a: number, b: number) => Math.abs(a - b) < 0.005;
  const fuera: string[] = [];
  const fmt = (n: number) => n.toLocaleString('es-ES', { maximumFractionDigits: 2 });
  if (c.importes.length) for (const n of v.importes) if (!c.importes.some((x) => igual(x, n))) fuera.push(fmt(n));
  if (c.porcentajes.length) for (const n of v.porcentajes) if (!c.porcentajes.some((x) => igual(x, n))) fuera.push(`${fmt(n)} %`);
  const fv = fechasDe(valor);
  const fc = fechasDe(cita);
  if (fc.length) for (const f of fv) if (!fc.includes(f)) fuera.push(f);
  return fuera;
}

export function comprobarDato(d: Dato, doc: TextoDocumento | null): DatoComprobado {
  if (!d || d.estado === 'no_consta' || d.valor == null || d.valor === '') {
    return { valor: null, estado: 'no_consta', cita: null, pagina: null, razon: null, cita_estado: 'sin_cita' };
  }
  const r = buscarCita(doc, d.cita);
  if (r.estado === 'verificada') {
    const distintas = cifrasDistintas(d.valor, d.cita);
    if (distintas.length) return { ...d, pagina: r.pagina, cita_estado: 'cifra_distinta', cifras_distintas: distintas, ...(r.documento ? { documento: r.documento } : {}), ...(r.doc ? { doc: r.doc } : {}) };
  }
  // La página la da el texto cuando la cita aparece; si no, la que dijo el modelo no se puede dar por buena.
  return { ...d, pagina: r.estado === 'verificada' ? r.pagina : r.estado === 'sin_texto' ? d.pagina : null, cita_estado: r.estado, ...(r.documento ? { documento: r.documento } : {}), ...(r.doc ? { doc: r.doc } : {}) };
}

/** Recorre la ficha y comprueba todos los datos (los objetos con `estado` y `valor`). */
export function comprobarFicha(f: FichaModelo, doc: TextoDocumento | null): FichaModelo {
  const visitar = (x: any): any => {
    if (Array.isArray(x)) return x.map(visitar);
    if (x && typeof x === 'object') {
      if ('estado' in x && 'valor' in x && 'cita' in x) return comprobarDato(x as Dato, doc);
      return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, visitar(v)]));
    }
    return x;
  };
  const comprobada: FichaModelo = visitar(f);
  // Los puntos de un criterio («25 puntos») no se comparan como cifras (son menores de 100): se comprueban aparte
  comprobada.criterios_valoracion = (comprobada.criterios_valoracion ?? []).map((k) => {
    const fu = k?.fuente as DatoComprobado | undefined;
    if (!fu || fu.cita_estado !== 'verificada') return k;
    const fuera = puntosDistintos(fu.valor ?? '', fu.cita);
    return fuera.length ? { ...k, fuente: { ...fu, cita_estado: 'cifra_distinta', cifras_distintas: fuera } } : k;
  });
  return comprobada;
}

/** Puntos de un texto: «25 puntos», «hasta 30 ptos.», «máximo 20 pts». */
const puntosDe = (t: string | null | undefined) => [...(t ?? '').matchAll(/(\d+(?:,\d+)?)\s*(?:puntos?|ptos?\.?|pts?\.?)/gi)].map((m) => Number(m[1].replace(',', '.')));

/** Puntos del criterio que no aparecen en su cita (si la cita trae puntos). */
export function puntosDistintos(valor: string, cita: string | null): string[] {
  const c = puntosDe(cita);
  if (!c.length) return [];
  return puntosDe(valor)
    .filter((n) => !c.includes(n))
    .map((n) => `${n.toLocaleString('es-ES')} ${n === 1 ? 'punto' : 'puntos'}`);
}

/** Recuento de citas para el resumen de trazabilidad. */
export function recuentoCitas(f: FichaModelo) {
  const r = { verificada: 0, cifra_distinta: 0, no_encontrada: 0, sin_texto: 0, inferido: 0, no_consta: 0 };
  const visitar = (x: any) => {
    if (Array.isArray(x)) return x.forEach(visitar);
    if (x && typeof x === 'object') {
      if ('cita_estado' in x) {
        if (x.estado === 'no_consta') r.no_consta++;
        else if (x.estado === 'inferido') r.inferido++;
        else if (x.cita_estado === 'verificada') r.verificada++;
        else if (x.cita_estado === 'cifra_distinta') r.cifra_distinta++;
        else if (x.cita_estado === 'sin_texto') r.sin_texto++;
        else r.no_encontrada++;
        return;
      }
      Object.values(x).forEach(visitar);
    }
  };
  visitar(f);
  return r;
}

// ---------------------------------------------------------------------------
// Puntuación
// ---------------------------------------------------------------------------

export const PUNTOS_ELEGIBILIDAD: Record<CategoriaBeneficiario, number> = {
  diputacion_expresa: 10,
  entidades_locales: 9,
  agrupaciones: 6,
  solo_municipios: 4,
  no_elegible: 0,
  no_consta: 5,
};

/** Escala de la cofinanciación (porcentaje de ayuda sobre el gasto subvencionable). */
export function puntosCofinanciacion(pct: number | null): number | null {
  if (pct == null || Number.isNaN(pct)) return null;
  if (pct >= 100) return 10;
  if (pct >= 90) return 9;
  if (pct >= 80) return 7.5;
  if (pct >= 60) return 5.5;
  if (pct >= 40) return 3.5;
  return 1.5;
}

/** Ajuste de la capacidad de preparación por el plazo que queda. */
export function ajustePlazo(dias: number | null): number {
  if (dias == null || dias < 0) return 0;
  if (dias < 30) return -3;
  if (dias < 60) return -1;
  return 0;
}

export type Recomendacion = 'ALTA' | 'MEDIA' | 'REVISAR' | 'DESCARTAR' | 'CERRADA' | 'PROBABLEMENTE_CERRADA';

/** Umbrales únicos para la etiqueta, el color y la recomendación. */
export function recomendacionDe(total: number, dias: number | null, probablementeCerrada = false): Recomendacion {
  if (dias != null && dias < 0) return 'CERRADA';
  if (probablementeCerrada) return 'PROBABLEMENTE_CERRADA';
  if (total >= 7.5) return 'ALTA';
  if (total >= 6) return 'MEDIA';
  if (total >= 4) return 'REVISAR';
  return 'DESCARTAR';
}

export interface FilaPuntuacion {
  clave: string;
  peso: number;
  puntos: number;
  origen: 'calculado' | 'modelo';
  justificacion: string;
}

export interface Calculo {
  hoy: string;
  dias_restantes: number | null;
  filas: FilaPuntuacion[];
  total: number;
  recomendacion: Recomendacion;
  avisos: string[];
  /** Cuando el plazo está escrito como texto: el límite generoso calculado y de dónde sale. */
  plazo_estimado?: {
    publicacion: string;
    plazo: string;
    limite: string;
    pasado: boolean;
    /** Último día del plazo calculado como la Ley 39/2015 (para enseñarlo; `limite` es solo el margen interno). */
    fin?: string;
    /** El cálculo no es exacto: días hábiles (sin festivos) o contado desde la convocatoria porque falta el extracto. */
    finAproximado?: boolean;
  } | null;
}

/** Límite generoso del plazo cuando no hay fecha de cierre escrita (ver plazo.ts). */
export function estimarPlazo(f: FichaModelo, hoy: string): Calculo['plazo_estimado'] {
  if (f.fechas?.fin_solicitud_fecha) return null;
  // El plazo suele contar desde el extracto en el boletín; si no consta, desde la convocatoria
  const ext = f.fechas?.extracto;
  const pub = ext?.valor ? ext : f.fechas?.publicacion;
  const fin = f.fechas?.fin_solicitud;
  if (!pub?.valor || !fin?.valor) return null;
  const publicacion = fechasDe(pub.valor)[0] ?? fechasDe(pub.cita)[0];
  const plazo = plazoDe(fin.valor) ?? plazoDe(fin.cita);
  if (!publicacion || !plazo) return null;
  const limite = limiteGeneroso(publicacion, plazo);
  const texto = `${plazo.cantidad} ${plazo.unidad === 'meses' ? (plazo.cantidad === 1 ? 'mes' : 'meses') : plazo.unidad === 'dias_habiles' ? 'días hábiles' : 'días'}`;
  const calculado = finDePlazo(publicacion, plazo);
  return { publicacion, plazo: texto, limite, pasado: limite < hoy, fin: calculado.fecha, finAproximado: calculado.aproximado || !ext?.valor };
}

const redondear = (n: number) => Math.round(n * 10) / 10;
const acotar = (n: number) => Math.max(0, Math.min(10, Number.isFinite(n) ? n : 0));

// ── Elegibilidad según el perfil ──

type Texto2 = [string, string];

/** Tipos de beneficiario por los que cada tipo de entidad puede solicitar directamente. */
const DIRECTOS: Record<TipoEntidad, TipoBeneficiario[]> = {
  diputacion: ['provincias'],
  ayuntamiento: ['municipios'],
  mancomunidad: ['mancomunidades'],
  comarca: ['comarcas'],
  consorcio: ['consorcios'],
  entidad_local_menor: ['entidades_locales_menores'],
  area_metropolitana: ['areas_metropolitanas'],
  otra: [],
};
/** «Entidades locales» en general incluye a todas las del art. 3 LBRL (los consorcios no lo son). */
const SON_ENTIDAD_LOCAL: TipoEntidad[] = ['diputacion', 'ayuntamiento', 'mancomunidad', 'comarca', 'entidad_local_menor', 'area_metropolitana'];
const TIPOS_LOCALES: TipoBeneficiario[] = ['entidades_locales', 'municipios', 'provincias', 'islas', 'comarcas', 'areas_metropolitanas', 'mancomunidades', 'entidades_locales_menores', 'agrupaciones', 'consorcios'];

const PERFIL_POR_DEFECTO_RESUMEN: PerfilResumen = { nombre: 'Diputación Provincial de Lugo', tipo: 'diputacion', poblacion: 325048 };

/** Importe en euros de un dato («300.000 €» → 300000), o null si no consta. */
const importeDe = (d: Dato | undefined): number | null => (d?.valor && d.estado !== 'no_consta' ? (cifrasDe(d.valor).importes[0] ?? null) : null);

export interface TopesEntidad {
  /** Ayuda mínima para la entidad del perfil, si la convocatoria la fija por tipo de entidad. */
  minimo: number | null;
  maximo: number | null;
  minDato?: Dato;
  maxDato?: Dato;
  /** El grupo de la convocatoria en el que entra la entidad («diputaciones provinciales…»), si hay topes por tipo. */
  grupo: string | null;
}

/**
 * Topes que se aplican a la entidad del perfil. Si la convocatoria los fija por tipo de entidad, el de su grupo;
 * si no, el máximo general (el mínimo general es del proyecto, no de la ayuda: va aparte).
 */
export function topesPara(f: FichaModelo, perfil: PerfilResumen = PERFIL_POR_DEFECTO_RESUMEN): TopesEntidad {
  const grupos = (f.topes_por_tipo ?? []).filter((g) => g?.tipos?.length);
  const g =
    grupos.find((x) => DIRECTOS[perfil.tipo].some((t) => x.tipos.includes(t))) ??
    grupos.find((x) => x.tipos.includes('entidades_locales') && SON_ENTIDAD_LOCAL.includes(perfil.tipo));
  if (g) return { minimo: importeDe(g.ayuda_minima), maximo: importeDe(g.ayuda_maxima), minDato: g.ayuda_minima, maxDato: g.ayuda_maxima, grupo: g.solicitantes };
  return { minimo: null, maximo: importeDe(f.ayuda_maxima), maxDato: f.ayuda_maxima, grupo: null };
}

const eurosRedondos = (n: number) => `${Math.round(n).toLocaleString('es-ES')} €`;

/**
 * Lo que tendría que poner la entidad, calculado por el código a partir del tipo de ayuda, el porcentaje y el tope
 * que le corresponde. `importe` solo cuando se puede calcular (porcentaje con tope, o ayuda total).
 */
export function aportacionEstimada(f: FichaModelo, topes: TopesEntidad): { importe: number | null; texto: Texto2 } {
  const tipo = f.cofinanciacion?.tipo_ayuda;
  const pct = f.cofinanciacion?.porcentaje_maximo ?? null;
  if (tipo === 'total' || pct === 100) return { importe: 0, texto: ['Ninguna: la ayuda cubre el 100 % del gasto subvencionable.', 'Ningunha: a axuda cubre o 100 % do gasto subvencionable.'] };
  if (tipo === 'reparto')
    return {
      importe: null,
      texto: [
        'No se sabe de antemano: la ayuda se reparte según la puntuación o la población, y lo que no cubra lo pone la entidad.',
        'Non se sabe de antemán: a axuda repártese segundo a puntuación ou a poboación, e o que non cubra pono a entidade.',
      ],
    };
  if (tipo === 'importe_fijo') return { importe: null, texto: ['La diferencia entre el coste del proyecto y el importe fijo de la ayuda.', 'A diferenza entre o custo do proxecto e o importe fixo da axuda.'] };
  if (pct != null && pct > 0 && pct < 100) {
    if (topes.maximo) {
      const proyecto = topes.maximo / (pct / 100);
      const propia = proyecto - topes.maximo;
      return {
        importe: propia,
        texto: [
          `Con la ayuda máxima (${eurosRedondos(topes.maximo)}, el ${pct} %): proyecto de ${eurosRedondos(proyecto)} y aportación propia de ${eurosRedondos(propia)} (el ${100 - pct} %).`,
          `Coa axuda máxima (${eurosRedondos(topes.maximo)}, o ${pct} %): proxecto de ${eurosRedondos(proyecto)} e achega propia de ${eurosRedondos(propia)} (o ${100 - pct} %).`,
        ],
      };
    }
    return { importe: null, texto: [`El ${100 - pct} % del proyecto, como mínimo.`, `O ${100 - pct} % do proxecto, como mínimo.`] };
  }
  const v = f.cofinanciacion?.aportacion_propia?.valor;
  return { importe: null, texto: v ? [v, v] : ['No consta: verificar en las bases.', 'Non consta: verificar nas bases.'] };
}

/**
 * Si la entidad del perfil puede solicitar, a partir de los tipos de beneficiario que da la convocatoria y de sus
 * límites de población. Los análisis antiguos (sin tipos) usan su clasificación, pensada para una diputación.
 */
export function elegibilidad(f: FichaModelo, perfil: PerfilResumen = PERFIL_POR_DEFECTO_RESUMEN): { puntos: number; texto: Texto2; aviso?: Texto2 } {
  const tipos = f.beneficiarios?.tipos;
  if (!tipos?.length) {
    const cat = f.beneficiarios?.categoria ?? 'no_consta';
    const antiguo: Record<CategoriaBeneficiario, Texto2> = {
      diputacion_expresa: ['Nombra expresamente a las diputaciones o a la administración provincial.', 'Nomea expresamente as deputacións ou a administración provincial.'],
      entidades_locales: ['Admite entidades locales: la provincia lo es (art. 3.1 LBRL), así que la diputación puede solicitar directamente.', 'Admite entidades locais: a provincia éo (art. 3.1 LBRL), así que a deputación pode solicitar directamente.'],
      agrupaciones: ['Solo admite agrupaciones, consorcios o mancomunidades.', 'Só admite agrupacións, consorcios ou mancomunidades.'],
      solo_municipios: ['Solo pueden solicitar los ayuntamientos; la diputación puede asistirlos.', 'Só poden solicitar os concellos; a deputación pode asistilos.'],
      no_elegible: ['Las entidades locales no son beneficiarias.', 'As entidades locais non son beneficiarias.'],
      no_consta: ['No consta quién puede solicitar: verificar en las bases.', 'Non consta quen pode solicitar: verificar nas bases.'],
    };
    // La clasificación antigua solo tiene sentido para una diputación
    if (cat !== 'no_consta' && perfil.tipo !== 'diputacion') return { puntos: 5, texto: ['Análisis anterior a la elegibilidad por perfil: vuelve a analizarla para calcularla.', 'Análise anterior á elixibilidade por perfil: volve analizala para calculala.'] };
    return { puntos: PUNTOS_ELEGIBILIDAD[cat] ?? 5, texto: antiguo[cat] };
  }

  const nombre = perfil.nombre.trim() || 'la entidad';
  const nome = perfil.nombre.trim() || 'a entidade';
  const directo = DIRECTOS[perfil.tipo].some((t) => tipos.includes(t));
  const generico = tipos.includes('entidades_locales') && SON_ENTIDAD_LOCAL.includes(perfil.tipo);
  if (directo || generico) {
    // Límites de población: comprobables solo si el perfil tiene su población
    const min = f.beneficiarios.poblacion_minima ?? null;
    const max = f.beneficiarios.poblacion_maxima ?? null;
    const pob = perfil.poblacion;
    if (pob != null && ((min != null && pob < min) || (max != null && pob > max))) {
      const n = (x: number) => x.toLocaleString('es-ES');
      const limES = [min != null ? `al menos ${n(min)}` : '', max != null ? `como mucho ${n(max)}` : ''].filter(Boolean).join(' y ');
      const limGL = [min != null ? `polo menos ${n(min)}` : '', max != null ? `como moito ${n(max)}` : ''].filter(Boolean).join(' e ');
      return {
        puntos: 2,
        texto: [`Puede solicitar por su tipo, pero la convocatoria exige ${limES} habitantes y ${nombre} tiene ${n(pob)}.`, `Pode solicitar polo seu tipo, pero a convocatoria esixe ${limGL} habitantes e ${nome} ten ${n(pob)}.`],
        aviso: ['Por población, la entidad del perfil no cumpliría el requisito: compruébalo en las bases.', 'Por poboación, a entidade do perfil non cumpriría o requisito: compróbao nas bases.'],
      };
    }
    if (directo) {
      // Se dice qué tipo nombra la convocatoria («provincias»), no que nombre a la entidad del perfil
      const t = DIRECTOS[perfil.tipo].find((x) => tipos.includes(x))!;
      const [es, gl] = NOMBRE_TIPO_BENEFICIARIO[t];
      return { puntos: 10, texto: [`Admite ${es}: ${nombre} puede solicitar directamente.`, `Admite ${gl}: ${nome} pode solicitar directamente.`] };
    }
    return { puntos: 9, texto: ['Admite entidades locales en general (art. 3 LBRL): la entidad del perfil puede solicitar directamente.', 'Admite entidades locais en xeral (art. 3 LBRL): a entidade do perfil pode solicitar directamente.'] };
  }

  // Sin acceso directo: vías indirectas
  if (perfil.tipo === 'diputacion' && tipos.some((t) => ['municipios', 'mancomunidades', 'entidades_locales_menores'].includes(t)))
    return { puntos: 4, texto: ['Solo pueden solicitar los municipios u otras entidades locales: la diputación puede asistirlos, pero no solicitar.', 'Só poden solicitar os municipios ou outras entidades locais: a deputación pode asistilos, pero non solicitar.'] };
  if (tipos.includes('agrupaciones') || (tipos.includes('mancomunidades') && perfil.tipo === 'ayuntamiento'))
    return { puntos: 6, texto: ['Puede participar en agrupación (o a través de una mancomunidad), no sola.', 'Pode participar en agrupación (ou a través dunha mancomunidade), non soa.'] };
  if (perfil.tipo === 'ayuntamiento' && tipos.includes('provincias'))
    return { puntos: 3, texto: ['Solo pueden solicitar las provincias: el ayuntamiento podría beneficiarse a través de la diputación.', 'Só poden solicitar as provincias: o concello podería beneficiarse a través da deputación.'] };
  if (!tipos.some((t) => TIPOS_LOCALES.includes(t)))
    return { puntos: 0, texto: ['Las entidades locales no son beneficiarias.', 'As entidades locais non son beneficiarias.'] };
  return { puntos: 3, texto: ['Pueden solicitar otras entidades locales, no las del tipo del perfil.', 'Poden solicitar outras entidades locais, non as do tipo do perfil.'] };
}

/** Puntos de cofinanciación según el tipo de ayuda y, si lo hay, el porcentaje. */
export function cofinanciacion(f: FichaModelo): { puntos: number | null; texto: Texto2 } {
  const c = f.cofinanciacion;
  const pct = c?.porcentaje_maximo ?? null;
  switch (c?.tipo_ayuda) {
    case 'total':
      return { puntos: 10, texto: ['Financia el 100 % del gasto: no exige aportación propia.', 'Financia o 100 % do gasto: non esixe achega propia.'] };
    case 'importe_fijo':
      return { puntos: 8.5, texto: ['Importe fijo por beneficiario o proyecto: la aportación depende del coste del proyecto.', 'Importe fixo por beneficiario ou proxecto: a achega depende do custo do proxecto.'] };
    case 'reparto':
      return { puntos: 7, texto: ['El crédito se reparte por criterios (población, puntuación…): el importe final no se conoce de antemano.', 'O crédito repártese por criterios (poboación, puntuación…): o importe final non se coñece de antemán.'] };
  }
  const p = puntosCofinanciacion(pct);
  if (p == null) return { puntos: null, texto: ['No consta: verificar.', 'Non consta: verificar.'] };
  return { puntos: p, texto: [`Ayuda de hasta el ${pct} % del gasto subvencionable.`, `Axuda de ata o ${pct} % do gasto subvencionable.`] };
}

export function calcular(f: FichaModelo, hoy: string, lang: Idioma, bdns?: FichaBdns | null, perfil?: PerfilResumen | null): Calculo {
  const avisos: string[] = [];
  // La fecha de cierre del documento manda (puede haber una ampliación); si no la escribe, vale la de la BDNS
  const finDocumento = f.fechas?.fin_solicitud_fecha ?? null;
  const dias = diasHasta(finDocumento ?? bdns?.fechaFin ?? null, hoy);
  if (!finDocumento && bdns?.fechaFin)
    avisos.push(tx(lang, `Fecha de cierre tomada de la BDNS: ${fechaLarga(bdns.fechaFin, lang)}.`, `Data de peche tomada da BDNS: ${fechaLarga(bdns.fechaFin, lang)}.`));
  if (finDocumento && bdns?.fechaFin && finDocumento !== bdns.fechaFin)
    avisos.push(
      tx(
        lang,
        `El documento cierra el ${fechaLarga(finDocumento, lang)} y la BDNS dice ${fechaLarga(bdns.fechaFin, lang)}: puede haber una ampliación o una corrección. Compruébalo.`,
        `O documento pecha o ${fechaLarga(finDocumento, lang)} e a BDNS di ${fechaLarga(bdns.fechaFin, lang)}: pode haber unha ampliación ou unha corrección. Compróbao.`
      )
    );
  const eleg = elegibilidad(f, perfil ?? undefined);
  const cof = cofinanciacion(f);
  if (cof.puntos == null) avisos.push(tx(lang, 'No consta el porcentaje ni el tipo de ayuda: la cofinanciación se puntúa con 5 hasta verificarlo.', 'Non consta a porcentaxe nin o tipo de axuda: o cofinanciamento puntúase con 5 ata verificalo.'));
  if (eleg.aviso) avisos.push(tx(lang, ...eleg.aviso));

  const ajuste = ajustePlazo(dias);
  const cap = f.valoracion?.capacidad_tecnica;
  const capPuntos = acotar((cap?.puntos ?? 5) + ajuste);
  let capJust = cap?.justificacion ?? '';
  if (ajuste < 0) capJust += tx(lang, ` Se restan ${-ajuste} puntos porque quedan ${dias} días para preparar la solicitud.`, ` Réstanse ${-ajuste} puntos porque quedan ${dias} días para preparar a solicitude.`);

  const filas: FilaPuntuacion[] = [
    { clave: 'elegibilidad', peso: 0.3, puntos: eleg.puntos, origen: 'calculado', justificacion: tx(lang, ...eleg.texto) },
    { clave: 'territorial', peso: 0.2, puntos: acotar(f.valoracion?.relevancia_territorial?.puntos ?? 5), origen: 'modelo', justificacion: f.valoracion?.relevancia_territorial?.justificacion ?? '' },
    { clave: 'capacidad', peso: 0.2, puntos: capPuntos, origen: 'modelo', justificacion: capJust.trim() },
    { clave: 'alineacion', peso: 0.15, puntos: acotar(f.valoracion?.alineacion_estrategica?.puntos ?? 5), origen: 'modelo', justificacion: f.valoracion?.alineacion_estrategica?.justificacion ?? '' },
    {
      clave: 'cofinanciacion', peso: 0.15, puntos: cof.puntos ?? 5, origen: 'calculado',
      justificacion: tx(lang, ...cof.texto),
    },
  ];
  const total = redondear(filas.reduce((s, r) => s + r.puntos * r.peso, 0));

  if (dias != null && dias < 0) avisos.push(tx(lang, `El plazo de solicitud terminó hace ${-dias} días.`, `O prazo de solicitude rematou hai ${-dias} días.`));
  else if (dias != null && dias < 30) avisos.push(tx(lang, `Quedan ${dias} días para presentar la solicitud.`, `Quedan ${dias} días para presentar a solicitude.`));
  // Sin fecha de cierre, el estado que da la BDNS manda sobre la estimación por el texto del plazo
  const estado = dias == null && bdns ? estadoBdns(bdns, hoy) : 'desconocido';
  const consulta = bdns ? fechaLarga(bdns.consultada, lang) : '';
  if (estado === 'cerrada')
    avisos.push(tx(lang, `La BDNS la da por cerrada (consulta del ${consulta}).`, `A BDNS dáa por pechada (consulta do ${consulta}).`));
  else if (estado === 'abierta')
    avisos.push(tx(lang, `La BDNS la da por abierta (consulta del ${consulta}); el plazo es: ${bdns?.textoFin ?? 'ver la convocatoria'}.`, `A BDNS dáa por aberta (consulta do ${consulta}); o prazo é: ${bdns?.textoFin ?? 'ver a convocatoria'}.`));
  else if (estado === 'proxima' && bdns?.fechaInicio)
    avisos.push(tx(lang, `Aún no ha abierto: el plazo empieza el ${fechaLarga(bdns.fechaInicio, lang)}.`, `Aínda non abriu: o prazo empeza o ${fechaLarga(bdns.fechaInicio, lang)}.`));
  if (estado === 'cerrada') return { hoy, dias_restantes: dias, filas, total: redondear(filas.reduce((s, r) => s + r.puntos * r.peso, 0)), recomendacion: 'CERRADA', avisos, plazo_estimado: null };

  const estimado = dias == null && estado === 'desconocido' ? estimarPlazo(f, hoy) : null;
  if (estimado?.pasado) {
    avisos.push(
      tx(
        lang,
        `Probablemente cerrada: se publicó el ${fechaLarga(estimado.publicacion, lang)} y el plazo es de ${estimado.plazo}. Aun dejando ${MARGEN_DIAS} días de margen por si el extracto salió más tarde, terminaría como muy tarde el ${fechaLarga(estimado.limite, lang)}. Compruébalo en el boletín.`,
        `Probablemente pechada: publicouse o ${fechaLarga(estimado.publicacion, lang)} e o prazo é de ${estimado.plazo}. Aínda deixando ${MARGEN_DIAS} días de marxe por se o extracto saíu máis tarde, remataría como moi tarde o ${fechaLarga(estimado.limite, lang)}. Compróbao no boletín.`
      )
    );
  } else if (dias == null && estado === 'desconocido' && f.fechas?.fin_solicitud?.valor) {
    avisos.push(tx(lang, 'El plazo depende de otra fecha (publicación del extracto u otra): compruébalo en el boletín.', 'O prazo depende doutra data (publicación do extracto ou outra): compróbao no boletín.'));
  }

  return { hoy, dias_restantes: dias, filas, total, recomendacion: recomendacionDe(total, dias, !!estimado?.pasado), avisos, plazo_estimado: estimado };
}

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

export const ETIQUETA_RECOMENDACION: Record<Recomendacion, [string, string]> = {
  ALTA: ['ALTA PRIORIDAD', 'ALTA PRIORIDADE'],
  MEDIA: ['PRIORIDAD MEDIA', 'PRIORIDADE MEDIA'],
  REVISAR: ['REVISAR', 'REVISAR'],
  DESCARTAR: ['DESCARTAR', 'DESCARTAR'],
  CERRADA: ['PLAZO CERRADO', 'PRAZO PECHADO'],
  PROBABLEMENTE_CERRADA: ['PROBABLEMENTE CERRADA', 'PROBABLEMENTE PECHADA'],
};

export const COLOR_RECOMENDACION: Record<Recomendacion, string> = {
  ALTA: '#16a34a',
  MEDIA: '#d97706',
  REVISAR: '#ea580c',
  DESCARTAR: '#dc2626',
  CERRADA: '#64748b',
  PROBABLEMENTE_CERRADA: '#64748b',
};

export const NOMBRE_CRITERIO: Record<string, [string, string]> = {
  elegibilidad: ['Elegibilidad institucional', 'Elixibilidade institucional'],
  territorial: ['Relevancia territorial', 'Relevancia territorial'],
  capacidad: ['Capacidad técnica y administrativa', 'Capacidade técnica e administrativa'],
  alineacion: ['Alineación estratégica', 'Aliñamento estratéxico'],
  cofinanciacion: ['Viabilidad de cofinanciación', 'Viabilidade de cofinanciamento'],
};

/** Categoría de trazabilidad de un dato: la que cuenta el resumen y por la que se navega. */
export type Trazabilidad = 'verificada' | 'cifra_distinta' | 'no_encontrada' | 'sin_texto' | 'inferido' | 'no_consta';

export function trazabilidadDe(d: Dato | undefined): Trazabilidad {
  const dc = d as DatoComprobado | undefined;
  if (!dc || dc.estado === 'no_consta' || dc.valor == null || dc.valor === '') return 'no_consta';
  if (dc.estado === 'inferido') return 'inferido';
  if (dc.cita_estado === 'verificada') return 'verificada';
  if (dc.cita_estado === 'cifra_distinta') return 'cifra_distinta';
  if (dc.cita_estado === 'sin_texto') return 'sin_texto';
  return 'no_encontrada';
}

/**
 * Un dato en una línea: valor, marca de trazabilidad (modo auditoría) y dónde está. Lo que no consta lo dice siempre.
 * Con `ref` (solo en pantalla), la marca lleva un ancla `#dato/ref` para saltar a ella y el sitio, un enlace
 * `#ver/ref` que abre el visor del documento.
 */
/** «2026-10-06» → «06/10/2026» dentro de un texto (para leerlo; el JSON y las citas conservan su forma). */
export const fechasLegibles = (s: string) => s.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');

/**
 * Dirección web de un documento abierto por una página: el visor de PDF de los navegadores entiende «#page=N».
 * Las descargas de la BDNS no se abren en el navegador, así que van sin página.
 */
/** Dirección de descarga de un documento de la BDNS (no se abre en el navegador). */
export const esDescargaBdns = (url: string) => /infosubvenciones\.es\/bdnstrans\/api\//.test(url);

export function urlConPagina(url: string, pagina: number | null | undefined): string {
  if (!pagina || /infosubvenciones\.es/.test(url) || !/\.pdf($|[?#])|\/pdf$/i.test(url)) return url;
  return `${url.replace(/#.*$/, '')}#page=${pagina}`;
}

export function lineaDato(
  d: Dato | undefined,
  lang: Idioma,
  auditoria: boolean,
  ref?: number,
  /** Fuera de la pantalla: la dirección web del documento de cada dato, para enlazar «(doc. 2, pág. 5)». */
  webDe?: (dc: DatoComprobado) => string | null
): string {
  const original = d as DatoComprobado | undefined;
  const dc = original && original.valor ? { ...original, valor: fechasLegibles(original.valor), razon: original.razon ? fechasLegibles(original.razon) : original.razon } : original;
  const ancla = (texto: string) => (ref == null ? texto : `[${texto}](#dato/${ref})`);
  if (!dc || dc.estado === 'no_consta' || dc.valor == null || dc.valor === '') {
    return auditoria ? ancla(`❌ ${tx(lang, 'No consta', 'Non consta')}`) : tx(lang, 'No consta', 'Non consta');
  }
  // Documento numerado («doc. 2») cuando hay varios; los análisis antiguos guardaban el nombre
  const doc = dc.doc ? `doc. ${dc.doc}` : dc.documento;
  const donde = [doc, dc.pagina ? `${tx(lang, 'pág.', 'páx.')} ${dc.pagina}` : ''].filter(Boolean).join(', ');
  // Con el visor, una cita comprobada sin página (Word o texto pegado) también se puede abrir
  const comprobada = dc.cita_estado === 'verificada' || dc.cita_estado === 'cifra_distinta';
  const textoSitio = donde || (ref != null && comprobada ? tx(lang, 'ver en el texto', 'ver no texto') : '');
  const web = ref == null && donde && webDe ? webDe(dc) : null;
  const pag = !textoSitio
    ? ''
    : ref != null && comprobada
      ? ` [(${textoSitio})](#ver/${ref})`
      : web
        ? ` [(${textoSitio})](${urlConPagina(web, dc.pagina)})`
        : ` *(${textoSitio})*`;
  if (dc.estado === 'inferido') {
    const razon = dc.razon ? ` — ${dc.razon}` : '';
    return auditoria
      ? `${dc.valor} ${ancla(`⚠️ *${tx(lang, 'Inferido', 'Inferido')}${razon}*`)}${pag}`
      : `${dc.valor} *(${tx(lang, 'estimado', 'estimado')})*`;
  }
  if (!auditoria) return `${dc.valor}${pag}`;
  const marca =
    dc.cita_estado === 'verificada'
      ? `✅ *${tx(lang, 'Cita comprobada', 'Cita comprobada')}*`
      : dc.cita_estado === 'cifra_distinta'
        ? `⚠️ *${tx(lang, `La cita no dice ${(dc.cifras_distintas ?? []).map(fechasLegibles).join(', ')}: revisa la cifra`, `A cita non di ${(dc.cifras_distintas ?? []).map(fechasLegibles).join(', ')}: revisa a cifra`)}*`
      : dc.cita_estado === 'sin_texto'
        ? `☑️ *${tx(lang, 'Según el modelo (documento sin texto para comprobar)', 'Segundo o modelo (documento sen texto para comprobar)')}*`
        : dc.cita_estado === 'sin_cita'
          ? `🔍 *${tx(lang, 'Sin verificar: el modelo no dio cita', 'Sen verificar: o modelo non deu cita')}*`
          : `🔍 *${tx(lang, 'Sin verificar: la cita no aparece en el documento', 'Sen verificar: a cita non aparece no documento')}*`;
  return `${dc.valor} ${ancla(marca)}${pag}`;
}

const lista = (items: string[]) => (items.length ? items.map((i) => `- ${i}`).join('\n') : '');

export interface OpcionesFicha {
  /** Solo en pantalla: anclas por dato y enlaces al visor. */
  enlaces?: boolean;
  /** Documentos analizados: con más de uno, se listan con su número («doc. 2»). */
  documentos?: Array<{ nombre: string; paginas: number; url?: string | null }>;
  /** Ficha de la BDNS, si el análisis se hizo por código: añade el apartado de contraste. */
  bdns?: FichaBdns | null;
}

const euros = (n: number) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

/**
 * Contraste con los datos oficiales de la BDNS: lo que el modelo sacó del documento frente a lo que publica la
 * BDNS. Es una comprobación independiente de las citas (si coinciden dos fuentes distintas, el dato es fiable).
 */
/** Suma de los puntos de los criterios, solo si todos los traen (con uno sin puntos, la suma no dice nada). */
export function sumaCriterios(f: FichaModelo): number | null {
  const k = f.criterios_valoracion ?? [];
  if (k.length < 2 || k.some((x) => typeof x.puntos_maximos !== 'number')) return null;
  return Math.round(k.reduce((t, x) => t + (x.puntos_maximos as number), 0) * 100) / 100;
}

export function contrasteBdns(f: FichaModelo, b: FichaBdns, hoy: string, lang: Idioma): string[] {
  const s: string[] = [];
  const ok = `✅ *${tx(lang, 'coincide', 'coincide')}*`;
  const mal = `⚠️ *${tx(lang, 'no coincide: revísalo', 'non coincide: revísao')}*`;
  const filas: string[] = [];

  // Presupuesto
  const importeFicha = f.presupuesto_total?.importe ?? cifrasDe(f.presupuesto_total?.detalle?.valor).importes[0] ?? null;
  if (b.presupuesto != null) {
    // La BDNS a veces trae el importe con las unidades mal (80.000.000.000 en vez de 80.000.000): si la diferencia
    // es exactamente un factor de 100 o de 1000, lo más probable es un error de la BDNS, no de la ficha
    const factor = importeFicha ? b.presupuesto / importeFicha : 0;
    const errorUnidades = [100, 1000, 0.01, 0.001].some((k) => Math.abs(factor / k - 1) < 0.001);
    const comparacion =
      importeFicha == null
        ? `*(${tx(lang, 'la ficha no lo trae', 'a ficha non o trae')})*`
        : Math.abs(importeFicha - b.presupuesto) < 1
          ? ok
          : errorUnidades
            ? `⚠️ *${tx(lang, 'la BDNS parece tener un error de unidades', 'a BDNS parece ter un erro de unidades')} (${tx(lang, 'ficha', 'ficha')}: ${euros(importeFicha)})*`
            : `${mal} *(${tx(lang, 'ficha', 'ficha')}: ${euros(importeFicha)})*`;
    filas.push(`${tx(lang, 'Presupuesto total', 'Orzamento total')}: ${euros(b.presupuesto)} ${comparacion}`);
  }

  // Plazo
  const finFicha = f.fechas?.fin_solicitud_fecha ?? null;
  if (b.fechaInicio || b.fechaFin) {
    const rango = [b.fechaInicio ? fechaLarga(b.fechaInicio, lang) : '…', b.fechaFin ? fechaLarga(b.fechaFin, lang) : '…'].join(tx(lang, ' al ', ' ao '));
    const comparacion = b.fechaFin && finFicha ? (finFicha === b.fechaFin ? ok : `${mal} *(${tx(lang, 'ficha', 'ficha')}: ${fechaLarga(finFicha, lang)})*`) : '';
    filas.push(`${tx(lang, 'Plazo de solicitud', 'Prazo de solicitude')}: ${tx(lang, 'del', 'do')} ${rango} ${comparacion}`.trim());
  } else if (b.textoInicio || b.textoFin) {
    filas.push(`${tx(lang, 'Plazo de solicitud', 'Prazo de solicitude')}: ${[b.textoInicio, b.textoFin].filter(Boolean).join(' — ')}`);
  }
  const estado = estadoBdns(b, hoy);
  const nombreEstado: Record<string, [string, string]> = {
    abierta: ['abierta', 'aberta'],
    proxima: ['todavía no abierta', 'aínda non aberta'],
    cerrada: ['cerrada', 'pechada'],
    desconocido: ['sin dato', 'sen dato'],
  };
  filas.push(`${tx(lang, 'Estado según la BDNS', 'Estado segundo a BDNS')}: **${tx(lang, ...nombreEstado[estado])}** *(${tx(lang, 'consulta del', 'consulta do')} ${fechaLarga(b.consultada, lang)})*`);

  if (b.tiposBeneficiario.length) filas.push(`${tx(lang, 'Beneficiarios (catálogo BDNS)', 'Beneficiarios (catálogo BDNS)')}: ${b.tiposBeneficiario.join('; ').toLowerCase()}`);
  if (b.regiones.length) filas.push(`${tx(lang, 'Ámbito', 'Ámbito')}: ${b.regiones.join('; ')}`);
  filas.push(`${tx(lang, 'Fondos', 'Fondos')}: ${b.fondos.length ? b.fondos.join('; ') : tx(lang, 'no declara fondos europeos', 'non declara fondos europeos')}${b.mrr ? ' · MRR' : ''}`);
  if (b.organo) filas.push(`${tx(lang, 'Órgano', 'Órgano')}: ${b.organo}`);

  // Enlaces oficiales
  const bases = b.urlsBases?.length ? b.urlsBases : b.urlBases ? [b.urlBases] : [];
  const sede = b.sede ?? urls(b.sedeTexto ?? '')[0] ?? null;
  const enlaces = [
    `[${tx(lang, 'Ficha en la BDNS', 'Ficha na BDNS')}](${urlFichaBdns(b.codigo)})`,
    ...(b.idInterno ? [`[${tx(lang, 'Ficha PDF de la BDNS (se descarga)', 'Ficha PDF da BDNS (descárgase)')}](${urlFichaPdfBdns(b.idInterno)})`] : []),
    ...bases.map((u, i) => `[${i === 0 ? tx(lang, 'Bases reguladoras', 'Bases reguladoras') : tx(lang, 'Modificación de las bases', 'Modificación das bases')} (${nombreNorma(u)})](${u})`),
    ...b.anuncios
      .map((a) => ({ a, u: urlExtracto(a) }))
      .filter(({ u }) => u)
      .map(({ a, u }) => `[${tx(lang, 'Extracto', 'Extracto')} ${a.diario ? a.diario.split(/[.·]/)[0].trim() : tx(lang, 'en el boletín', 'no boletín')}${a.fecha ? ` ${fechaLarga(a.fecha, lang)}` : ''}](${u})`),
    ...(sede ? [`[${tx(lang, 'Sede electrónica', 'Sede electrónica')}](${sede})`] : []),
  ];
  filas.push(`${tx(lang, 'Enlaces oficiales', 'Ligazóns oficiais')}: ${enlaces.join(' · ')}`);

  s.push(`🔎 **${tx(lang, `Contraste con la BDNS (código ${b.codigo})`, `Contraste coa BDNS (código ${b.codigo})`)}:**`);
  s.push(lista(filas));
  return s;
}

/** La ficha para la pantalla y los datos en el orden en que aparecen (el índice es el de `#dato/N` y `#ver/N`). */
export function fichaPantalla(f: FichaModelo, c: Calculo, lang: Idioma, auditoria: boolean, documentos?: OpcionesFicha["documentos"], bdns?: FichaBdns | null) {
  const datos: DatoComprobado[] = [];
  const markdown = fichaMarkdown(f, c, lang, auditoria, { enlaces: true, documentos, bdns }, datos);
  return { markdown, datos };
}

/** Recuento por categoría de una lista de datos (la que se ve en la ficha). */
export function recuentoDe(datos: Array<Dato | undefined>): Record<Trazabilidad, number> {
  const r: Record<Trazabilidad, number> = { verificada: 0, cifra_distinta: 0, no_encontrada: 0, sin_texto: 0, inferido: 0, no_consta: 0 };
  for (const d of datos) r[trazabilidadDe(d)]++;
  return r;
}

const NOMBRE_TIPO_BENEFICIARIO: Record<TipoBeneficiario, Texto2> = {
  entidades_locales: ['entidades locales en general', 'entidades locais en xeral'],
  municipios: ['municipios', 'municipios'],
  provincias: ['provincias (diputaciones)', 'provincias (deputacións)'],
  islas: ['islas (cabildos y consejos)', 'illas (cabidos e consellos)'],
  comarcas: ['comarcas', 'comarcas'],
  areas_metropolitanas: ['áreas metropolitanas', 'áreas metropolitanas'],
  mancomunidades: ['mancomunidades', 'mancomunidades'],
  entidades_locales_menores: ['entidades locales menores', 'entidades locais menores'],
  agrupaciones: ['agrupaciones de entidades', 'agrupacións de entidades'],
  consorcios: ['consorcios', 'consorcios'],
  otras_administraciones: ['otras administraciones', 'outras administracións'],
  universidades: ['universidades', 'universidades'],
  empresas: ['empresas', 'empresas'],
  entidades_sin_animo_de_lucro: ['entidades sin ánimo de lucro', 'entidades sen ánimo de lucro'],
  personas_fisicas: ['personas físicas', 'persoas físicas'],
  otros: ['otros', 'outros'],
};
export const NOMBRE_TIPO_AYUDA: Record<TipoAyuda, Texto2> = {
  porcentaje: ['porcentaje del gasto subvencionable', 'porcentaxe do gasto subvencionable'],
  importe_fijo: ['importe fijo por beneficiario o proyecto', 'importe fixo por beneficiario ou proxecto'],
  total: ['100 % del gasto, sin aportación propia', '100 % do gasto, sen achega propia'],
  reparto: ['reparto del crédito por criterios', 'reparto do crédito por criterios'],
  no_consta: ['no consta', 'non consta'],
};
export const NOMBRE_PROCEDIMIENTO: Record<Procedimiento, Texto2> = {
  concurrencia_competitiva: ['concurrencia competitiva', 'concorrencia competitiva'],
  concurrencia_no_competitiva: ['concurrencia no competitiva', 'concorrencia non competitiva'],
  orden_de_llegada: ['por orden de llegada', 'por orde de chegada'],
  concesion_directa: ['concesión directa', 'concesión directa'],
  no_consta: ['no consta', 'non consta'],
};
export const NOMBRE_IVA: Record<IvaSubvencionable, Texto2> = { si: ['sí', 'si'], no: ['no', 'non'], parcial: ['en parte', 'en parte'], no_consta: ['no consta', 'non consta'] };

/**
 * Qué se puede hacer con la ayuda. Si el modelo no las devolvió (o el análisis es anterior a este campo), el objeto
 * de la convocatoria: toda convocatoria financia algo y la ficha nunca debe decir «no consta».
 */
export function actuacionesDe(f: FichaModelo): Dato[] {
  const propias = (f.actuaciones ?? []).filter((d) => d?.valor);
  if (propias.length) return propias;
  return f.objeto?.valor ? [f.objeto] : [];
}

export function fichaMarkdown(f: FichaModelo, c: Calculo, lang: Idioma, auditoria: boolean, op: OpcionesFicha = {}, registro?: DatoComprobado[]): string {
  const NADA: DatoComprobado = { valor: null, estado: 'no_consta', cita: null, pagina: null, razon: null, cita_estado: 'sin_cita' };
  // Fuera de la pantalla, «(doc. 2, pág. 5)» enlaza al documento oficial en la web, si se sabe de dónde vino
  const docs = op.documentos ?? [];
  const webDe = (dc: DatoComprobado) => {
    const i = dc.doc ? dc.doc - 1 : dc.documento ? docs.findIndex((x) => x.nombre === dc.documento) : docs.length === 1 ? 0 : -1;
    const u = docs[i]?.url ?? null;
    // Los documentos de la BDNS solo se descargan (sin extensión y sin abrirse por la página): la referencia lleva a
    // la ficha de la convocatoria en la BDNS, que se abre en el navegador; la descarga queda en la lista de documentos
    if (u && esDescargaBdns(u)) return op.bdns ? urlFichaBdns(op.bdns.codigo) : u;
    return u;
  };
  const L = (d: Dato | undefined) => {
    const ref = op.enlaces && registro ? registro.push(((d as DatoComprobado) ?? NADA)) - 1 : undefined;
    return lineaDato(d, lang, auditoria, ref, op.enlaces ? undefined : webDe);
  };
  const nc = tx(lang, 'No consta', 'Non consta');
  const s: string[] = [];

  // Al descargar con trazabilidad, quien lea el documento necesita saber qué significa cada marca
  if (auditoria && !op.enlaces) {
    const enWeb = docs.some((d) => d.url);
    const deBdns = !!op.bdns && docs.some((d) => d.url && esDescargaBdns(d.url));
    s.push(
      `> **${tx(lang, 'Cómo leer esta ficha', 'Como ler esta ficha')}.** ${tx(
        lang,
        `Cada dato indica de qué documento y página sale («doc. 2, pág. 5»)${enWeb ? `, con enlace al documento oficial abierto en esa página${deBdns ? ' (los documentos que solo están en la BDNS llevan a su ficha en la BDNS)' : ''}` : ''}. ✅ cita comprobada: la frase está en el documento · ⚠️ inferido o cifra que no coincide con su cita: revísalo · 🔍 sin verificar · ❌ no consta en los documentos. La lista de documentos analizados está al final de la parte A.`,
        `Cada dato indica de que documento e páxina sae («doc. 2, páx. 5»)${enWeb ? `, con ligazón ao documento oficial aberto nesa páxina${deBdns ? ' (os documentos que só están na BDNS levan á súa ficha na BDNS)' : ''}` : ''}. ✅ cita comprobada: a frase está no documento · ⚠️ inferido ou cifra que non coincide coa súa cita: revísao · 🔍 sen verificar · ❌ non consta nos documentos. A lista de documentos analizados está ao final da parte A.`
      )}`
    );
  }

  s.push(`## ${tx(lang, 'PARTE A — Ficha técnica', 'PARTE A — Ficha técnica')}`);
  s.push(`📌 **${tx(lang, 'Nombre de la convocatoria', 'Nome da convocatoria')}:** ${L(f.nombre)}`);
  s.push(`🏛️ **${tx(lang, 'Organismo convocante', 'Organismo convocante')}:** ${L(f.organismo)}`);
  s.push(`🎯 **${tx(lang, 'Objeto', 'Obxecto')}:** ${L(f.objeto)}`);
  s.push(`🏷️ **${tx(lang, 'Fondo', 'Fondo')}:** ${f.fondo?.categoria ?? nc}${f.fondo?.detalle?.valor ? ` — ${L(f.fondo.detalle)}` : ''}`);

  // Qué se puede hacer (siempre hay algo: si la ficha no lo enumera, el objeto de la convocatoria)
  const actuaciones = actuacionesDe(f);
  const propias = f.actuaciones?.some((d) => d?.valor);
  s.push(`🧭 **${tx(lang, 'Líneas de actuación', 'Liñas de actuación')}:**`);
  s.push(
    !actuaciones.length
      ? `- ${nc}`
      : propias
        ? lista(actuaciones.map(L))
        : // El objeto ya va arriba con su cita: aquí solo su texto, para no contarlo dos veces en la trazabilidad
          `- ${actuaciones[0].valor} *(${tx(lang, 'la convocatoria no enumera actuaciones: se toma su objeto', 'a convocatoria non enumera actuacións: tómase o seu obxecto')})*`
  );

  // Cómo se reparte el crédito, solo si se divide en líneas o tramos
  if (f.lineas?.length) {
    const algunaIntensidad = f.lineas.some((l) => l.intensidad?.valor);
    const algunTope = f.lineas.some((l) => l.tope?.valor);
    s.push(`📊 **${tx(lang, 'Reparto por líneas o tramos', 'Reparto por liñas ou tramos')}:**`);
    s.push(
      f.lineas
        .map(
          (l) =>
            `- **${l.nombre}.** ${l.descripcion}` +
            (l.dotacion?.valor ? `\n  - ${tx(lang, 'Dotación', 'Dotación')}: ${L(l.dotacion)}` : '') +
            // Si ninguna línea tiene un porcentaje propio, la intensidad general ya está en «Cofinanciación»
            (algunaIntensidad ? `\n  - ${tx(lang, 'Intensidad', 'Intensidade')}: ${L(l.intensidad)}` : '') +
            (algunTope ? `\n  - ${tx(lang, 'Máximo por solicitud', 'Máximo por solicitude')}: ${L(l.tope)}` : '')
        )
        .join('\n')
    );
  }

  s.push(`💡 **${tx(lang, 'Gastos subvencionables', 'Gastos subvencionables')}:**`);
  s.push(f.gastos_subvencionables?.length ? lista(f.gastos_subvencionables.map(L)) : `- ${nc}`);

  s.push(`🏛️ **${tx(lang, 'Entidades beneficiarias', 'Entidades beneficiarias')}:** ${L(f.beneficiarios?.detalle)}`);
  const tipos = f.beneficiarios?.tipos ?? [];
  if (tipos.length || f.beneficiarios?.poblacion_minima != null || f.beneficiarios?.poblacion_maxima != null) {
    const n = (x: number) => x.toLocaleString('es-ES');
    const pmin = f.beneficiarios.poblacion_minima;
    const pmax = f.beneficiarios.poblacion_maxima;
    const pob =
      pmin != null && pmax != null
        ? tx(lang, `de ${n(pmin)} a ${n(pmax)} habitantes`, `de ${n(pmin)} a ${n(pmax)} habitantes`)
        : pmin != null
          ? tx(lang, `desde ${n(pmin)} habitantes`, `desde ${n(pmin)} habitantes`)
          : pmax != null
            ? tx(lang, `hasta ${n(pmax)} habitantes`, `ata ${n(pmax)} habitantes`)
            : '';
    s.push(
      lista([
        ...(tipos.length ? [`${tx(lang, 'Pueden solicitar', 'Poden solicitar')}: ${tipos.map((t) => tx(lang, ...NOMBRE_TIPO_BENEFICIARIO[t])).join(', ')}`] : []),
        ...(pob ? [`${tx(lang, 'Población del solicitante', 'Poboación do solicitante')}: ${pob}`] : []),
      ])
    );
  }

  s.push(`💶 **${tx(lang, 'Presupuesto y topes', 'Orzamento e topes')}:**`);
  s.push(
    lista([
      `${tx(lang, 'Presupuesto total', 'Orzamento total')}: ${L(f.presupuesto_total?.detalle)}`,
      `${tx(lang, 'Importe máximo por solicitud', 'Importe máximo por solicitude')}: ${L(f.ayuda_maxima)}`,
      `${tx(lang, 'Importe mínimo del proyecto', 'Importe mínimo do proxecto')}: ${L(f.inversion_minima)}`,
    ])
  );
  // Topes distintos según quién solicita: uno por grupo, con su cita
  const topesTipo = (f.topes_por_tipo ?? []).filter((g) => g?.solicitantes);
  if (topesTipo.length) {
    s.push(`*${tx(lang, 'Topes según quién solicita', 'Topes segundo quen solicita')}:*`);
    s.push(
      lista(
        topesTipo.map(
          (g) =>
            `**${g.solicitantes}**\n  - ${tx(lang, 'Ayuda mínima', 'Axuda mínima')}: ${L(g.ayuda_minima)}\n  - ${tx(lang, 'Ayuda máxima', 'Axuda máxima')}: ${L(g.ayuda_maxima)}`
        )
      )
    );
  }

  s.push(`💰 **${tx(lang, 'Cofinanciación', 'Cofinanciamento')}:**`);
  s.push(
    lista([
      ...(f.cofinanciacion?.tipo_ayuda ? [`${tx(lang, 'Tipo de ayuda', 'Tipo de axuda')}: ${tx(lang, ...NOMBRE_TIPO_AYUDA[f.cofinanciacion.tipo_ayuda])}`] : []),
      `${tx(lang, 'Intensidad de la ayuda', 'Intensidade da axuda')}: ${L(f.cofinanciacion?.detalle)}`,
      `${tx(lang, 'Aportación propia', 'Achega propia')}: ${L(f.cofinanciacion?.aportacion_propia)}`,
      `${tx(lang, 'Compatibilidad con otras ayudas', 'Compatibilidade con outras axudas')}: ${L(f.cofinanciacion?.compatibilidad)}`,
    ])
  );

  s.push(`🎯 **${tx(lang, 'Criterios de valoración', 'Criterios de valoración')}:**`);
  s.push(
    f.criterios_valoracion?.length
      ? lista(
          f.criterios_valoracion.map((k) =>
            // Con su fuente (análisis desde el 01-12-2026), los puntos llevan su cita comprobada y su página
            k.fuente?.valor
              ? `${k.criterio}${k.detalle ? `: ${k.detalle}` : ''} — ${L(k.fuente)}`
              : `${k.criterio}${k.puntos_maximos != null ? ` (${k.puntos_maximos} ${tx(lang, 'puntos', 'puntos')})` : ''}${k.detalle ? `: ${k.detalle}` : ''}`
          )
        )
      : `- ${nc}`
  );
  const sumaPuntos = sumaCriterios(f);
  if (sumaPuntos != null)
    s.push(
      sumaPuntos === 100
        ? `*${tx(lang, 'Total', 'Total')}: 100 ${tx(lang, 'puntos', 'puntos')}*`
        : `⚠️ *${tx(lang, 'Total', 'Total')}: ${sumaPuntos.toLocaleString('es-ES')} ${tx(lang, 'puntos', 'puntos')}. ${tx(lang, 'No suman 100: puede faltar algún criterio o la escala ser otra; revísalo en las bases.', 'Non suman 100: pode faltar algún criterio ou a escala ser outra; revísao nas bases.')}*`
    );

  const plazo =
    c.dias_restantes == null
      ? c.plazo_estimado?.pasado
        ? ` — **${tx(lang, 'probablemente cerrada', 'probablemente pechada')}**`
        : ''
      : c.dias_restantes < 0
        ? ` — **${tx(lang, 'plazo cerrado', 'prazo pechado')}**`
        : ` — **${tx(lang, `quedan ${c.dias_restantes} días`, `quedan ${c.dias_restantes} días`)}** ${tx(lang, `(a ${c.hoy})`, `(a ${c.hoy})`)}`;
  const extractoBdns = op.bdns?.anuncios.find((a) => a.fecha) ?? null;
  // Si el plazo solo está como texto («un mes desde…»), la fecha que sale de contarlo (Ley 39/2015, art. 30)
  const pe = c.plazo_estimado;
  const finCalculado =
    pe?.fin && !f.fechas?.fin_solicitud_fecha && !fechasDe(f.fechas?.fin_solicitud?.valor).length
      ? ` → ${pe.finAproximado ? tx(lang, 'hacia el', 'cara ao') : tx(lang, 'hasta el', 'ata o')} ${fechasLegibles(pe.fin)} *(${tx(lang, 'calculado', 'calculado')})*`
      : '';
  s.push(`🗓️ **${tx(lang, 'Fechas', 'Datas')}:**`);
  s.push(
    lista([
      `${tx(lang, 'Convocatoria', 'Convocatoria')}: ${L(f.fechas?.publicacion)}`,
      // El extracto suele publicarse después del documento analizado: si no lo trae, se toma de la BDNS
      ...(f.fechas?.extracto?.valor || !extractoBdns
        ? f.fechas?.extracto
          ? [`${tx(lang, 'Extracto en el boletín', 'Extracto no boletín')}: ${L(f.fechas.extracto)}`]
          : []
        : [`${tx(lang, 'Extracto en el boletín', 'Extracto no boletín')}: ${fechaLarga(extractoBdns.fecha!, lang)}${extractoBdns.diario ? ` (${extractoBdns.diario.split('.')[0]})` : ''} *(${tx(lang, 'según la BDNS', 'segundo a BDNS')})*`]),
      `${tx(lang, 'Inicio de solicitudes', 'Inicio de solicitudes')}: ${L(f.fechas?.inicio_solicitud)}`,
      `${tx(lang, 'Fin de solicitudes', 'Fin de solicitudes')}: ${L(f.fechas?.fin_solicitud)}${finCalculado}${plazo}`,
      `${tx(lang, 'Plazo de ejecución', 'Prazo de execución')}: ${L(f.fechas?.ejecucion)}`,
      `${tx(lang, 'Plazo de justificación', 'Prazo de xustificación')}: ${L(f.fechas?.justificacion)}`,
    ])
  );

  s.push(`📍 **${tx(lang, 'Ámbito territorial', 'Ámbito territorial')}:** ${L(f.ambito)}`);

  const tr = f.tramitacion;
  if (tr) {
    const conCategoria = (nombre: string | null, d: Dato | undefined) => {
      const linea = L(d);
      // La categoría (procedimiento, IVA) se antepone al dato cuando el modelo la ha identificado
      return nombre ? `**${nombre}**${(d as DatoComprobado | undefined)?.valor ? ` — ${linea}` : ''}` : linea;
    };
    s.push(`📝 **${tx(lang, 'Tramitación', 'Tramitación')}:**`);
    s.push(
      lista([
        `${tx(lang, 'Procedimiento', 'Procedemento')}: ${conCategoria(tr.procedimiento && tr.procedimiento !== 'no_consta' ? tx(lang, ...NOMBRE_PROCEDIMIENTO[tr.procedimiento]) : null, tr.procedimiento_detalle)}`,
        `${tx(lang, 'IVA subvencionable', 'IVE subvencionable')}: ${conCategoria(tr.iva && tr.iva !== 'no_consta' ? tx(lang, ...NOMBRE_IVA[tr.iva]) : null, tr.iva_detalle)}`,
        `${tx(lang, 'Pago', 'Pagamento')}: ${L(tr.pago)}`,
        `${tx(lang, 'Puntuación mínima', 'Puntuación mínima')}: ${conCategoria(tr.puntuacion_minima != null ? `${tr.puntuacion_minima} ${tx(lang, 'puntos', 'puntos')}` : null, tr.puntuacion_minima_detalle)}`,
        `${tx(lang, 'Solicitudes por entidad', 'Solicitudes por entidade')}: ${L(tr.solicitudes_por_entidad)}`,
        `${tx(lang, 'Participación', 'Participación')}: ${L(tr.participacion)}`,
        `${tx(lang, 'Presentación', 'Presentación')}: ${L(tr.presentacion)}`,
        `${tx(lang, 'Resolución', 'Resolución')}: ${L(tr.resolucion)}`,
      ])
    );
    s.push(`📎 **${tx(lang, 'Documentación a presentar', 'Documentación para presentar')}:**`);
    s.push(tr.documentacion?.length ? lista(tr.documentacion.map(L)) : `- ${nc}`);
  }

  s.push(`⚠️ **${tx(lang, 'Requisitos críticos y alertas', 'Requisitos críticos e alertas')}:**`);
  s.push(f.requisitos_y_alertas?.length ? lista(f.requisitos_y_alertas.map(L)) : `- ${nc}`);
  s.push(`🔗 **${tx(lang, 'Referencia', 'Referencia')}:** ${L(f.referencia)}`);
  if (op.bdns) s.push(...contrasteBdns(f, op.bdns, c.hoy, lang));
  // Con la dirección de cada documento, la ficha se puede comprobar aunque circule sola (sin los originales)
  const conEnlace = (d: (typeof docs)[number]) =>
    !d.url
      ? d.nombre
      : esDescargaBdns(d.url)
        ? `[${d.nombre}](${d.url}) *(${tx(lang, 'se descarga de la BDNS; si se guarda sin extensión, añade «.pdf» al nombre', 'descárgase da BDNS; se se garda sen extensión, engade «.pdf» ao nome')})*`
        : `[${d.nombre}](${d.url})`;
  if (docs.length > 1) {
    s.push(`📂 **${tx(lang, 'Documentos analizados', 'Documentos analizados')}:**`);
    s.push(lista(docs.map((d, i) => `doc. ${i + 1}: ${conEnlace(d)}${d.paginas > 1 ? ` (${d.paginas} ${tx(lang, 'págs.', 'páxs.')})` : ''}`)));
  } else if (docs.length === 1 && docs[0].url) {
    s.push(`📂 **${tx(lang, 'Documento analizado', 'Documento analizado')}:** ${conEnlace(docs[0])}${docs[0].paginas > 1 ? ` (${docs[0].paginas} ${tx(lang, 'págs.', 'páxs.')})` : ''}`);
  }

  s.push('---');
  s.push(`## ${tx(lang, 'PARTE B — Evaluación de encaje', 'PARTE B — Avaliación de encaixe')}`);
  // La tabla va en un único bloque: si sus filas se separan con líneas en blanco deja de ser una tabla
  const tabla = [
    `| ${tx(lang, 'Criterio', 'Criterio')} | ${tx(lang, 'Peso', 'Peso')} | ${tx(lang, 'Puntos', 'Puntos')} | ${tx(lang, 'Justificación', 'Xustificación')} |`,
    '|---|---|---|---|',
  ];
  for (const r of c.filas) {
    const origen = auditoria ? (r.origen === 'calculado' ? ` *(${tx(lang, 'calculado', 'calculado')})*` : ` *(${tx(lang, 'valoración IA', 'valoración IA')})*`) : '';
    const nombre = tx(lang, ...(NOMBRE_CRITERIO[r.clave] ?? [r.clave, r.clave]));
    tabla.push(`| ${nombre}${origen} | ${Math.round(r.peso * 100)} % | ${r.puntos.toFixed(1)} | ${r.justificacion.replace(/\|/g, '/').replace(/\n/g, ' ')} |`);
  }
  s.push(tabla.join('\n'));
  s.push(`**${tx(lang, 'PUNTUACIÓN TOTAL PONDERADA', 'PUNTUACIÓN TOTAL PONDERADA')}: ${c.total.toFixed(1)} / 10**`);
  s.push(`**${tx(lang, 'Recomendación', 'Recomendación')}:** ${tx(lang, ...ETIQUETA_RECOMENDACION[c.recomendacion])}`);
  if (c.avisos.length) s.push(lista(c.avisos.map((a) => `⚠️ ${a}`)));

  s.push('---');
  s.push(`## ${tx(lang, 'PARTE C — Ideas de proyecto', 'PARTE C — Ideas de proxecto')}`);
  if (!f.ideas?.length) s.push(tx(lang, 'Sin ideas propuestas.', 'Sen ideas propostas.'));
  for (const i of f.ideas ?? []) {
    s.push(`📌 **${i.titulo}**`);
    s.push(`**${tx(lang, 'Objetivo', 'Obxectivo')}:** ${i.objetivo}`);
    if (i.encaja_en) s.push(`**${tx(lang, 'Encaja en', 'Encaixa en')}:** ${i.encaja_en}`);
    if (i.solicitante) s.push(`**${tx(lang, 'Quién la solicitaría', 'Quen a solicitaría')}:** ${i.solicitante}`);
    if (i.importe_orientativo) s.push(`**${tx(lang, 'Importe orientativo', 'Importe orientativo')}:** ${i.importe_orientativo}`);
    s.push(`**${tx(lang, 'Actuaciones propuestas', 'Actuacións propostas')}:**\n${lista(i.actuaciones ?? [])}`);
    s.push(`**${tx(lang, 'Encaje institucional', 'Encaixe institucional')}:** ${i.encaje}`);
    s.push(`**${tx(lang, 'Beneficios esperados', 'Beneficios esperados')}:** ${i.beneficios}`);
  }
  return s.join('\n\n');
}

/** JSON para descargar o integrar: la ficha comprobada más lo calculado. */
export function fichaJson(f: FichaModelo, c: Calculo, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ ...extra, fecha_analisis: c.hoy, dias_restantes: c.dias_restantes, puntuacion: c.total, recomendacion: c.recomendacion, criterios: c.filas, avisos: c.avisos, ficha: f }, null, 2);
}
