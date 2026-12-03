// Flujo completo de un análisis: documentos → modelo → comprobación de citas → cálculos.
import { ESQUEMA_FICHA, ESQUEMA_IDEAS, validarFicha, type FichaModelo } from './esquema';
import { actuacionesDe, calcular, cifrasDistintas, comprobarFicha, hoyIso, prepararTexto, type Calculo, type Idioma, type Pagina } from './ficha';
import type { Documento } from './documentos';
import type { FichaBdns } from './bdns';
import { generarJson } from './ia/conectores';
import type { ConfigIa } from './ia/tipos';
import { instrucciones, instruccionesIdeas, mensaje } from './prompt';
import { PERFIL_LUGO, resumenPerfil, type PerfilEntidad, type PerfilResumen } from './perfil';

export interface Analisis {
  version: 2;
  ficha: FichaModelo;
  calculo: Calculo;
  idioma: Idioma;
  modelo: string;
  proveedor: ConfigIa['proveedor'];
  documentos: Array<{ nombre: string; paginas: number; letras: number; url?: string | null }>;
  /** Texto de las páginas, para volver a comprobar citas tras traducir (no se guarda en el historial). */
  paginas?: Pagina[];
  /** Los documentos analizados, para el visor (no se guardan en el historial). */
  fuentes?: Documento[];
  /** Ficha oficial de la BDNS, si el análisis se hizo por código (sí se guarda: es pequeña). */
  bdns?: FichaBdns | null;
  /** Para quién se analizó (tipo y población): la elegibilidad se recalcula con este perfil, no con el actual. */
  perfil?: PerfilResumen;
  /** Cuánto tardó el modelo y cuánto texto generó (tokens), para comparar modelos y ajustes. */
  medida?: { segundos: number | null; tokens: number | null };
  /** Lo que tardaron las ideas de proyecto (se piden después de la ficha). */
  medidaIdeas?: { segundos: number | null; tokens: number | null };
}

/** Nombre corto para citar un documento: sin extensión ni sellos de fecha y hora del nombre del fichero. */
export function nombreCorto(nombre: string): string {
  const limpio = nombre
    .replace(/(\.pdf)?(\.xsig)?\.(pdf|docx|txt|md)$/i, '')
    .replace(/[_ -]?\d{8}[_ -]?\d{4,6}/g, '')
    .replace(/_/g, ' ')
    .trim();
  return limpio.length > 40 ? `${limpio.slice(0, 38)}…` : limpio;
}

export function paginasDe(docs: Documento[]): Pagina[] {
  const varios = docs.length > 1;
  return docs.flatMap((d, i) =>
    d.paginas.map((p) => ({
      ...p,
      ...(varios ? { documento: nombreCorto(d.nombre), indice: i + 1 } : {}),
      // Un Word o un texto pegado llegan como una sola «página»: citar «pág. 1» sería engañoso
      ...(d.tipo !== 'pdf' ? { sinPaginas: true } : {}),
    }))
  );
}

export interface OpcionesAnalisis {
  perfil?: PerfilEntidad;
  hoy?: string;
  /** Texto de la respuesta acumulado mientras llega (para enseñar la ficha a medio escribir). */
  alAvanzar?: (texto: string) => void;
  /** Ficha de la BDNS: no se envía al modelo (así el contraste es independiente), solo se guarda y se compara. */
  bdns?: FichaBdns | null;
}

export async function analizar(c: ConfigIa, docs: Documento[], notas: string, idioma: Idioma, op: OpcionesAnalisis = {}): Promise<Analisis> {
  const { perfil = PERFIL_LUGO, hoy = hoyIso(), alAvanzar } = op;
  if (!docs.length && !notas.trim()) throw new Error('Añade un documento o pega el texto de la convocatoria.');
  // Si solo hay texto pegado, se trata como un documento más para poder comprobar las citas
  const todos: Documento[] = docs.length
    ? docs
    : [{ nombre: 'Texto pegado', tipo: 'txt', bytes: notas.length, paginas: [{ numero: 1, texto: notas }], letras: notas.replace(/\s/g, '').length }];
  const r = await generarJson(c, {
    sistema: instrucciones(perfil, idioma),
    mensaje: mensaje(hoy, docs.length ? notas : '', docs.map((d) => d.nombre)),
    documentos: todos,
    esquema: ESQUEMA_FICHA,
    alAvanzar,
  });
  const paginas = paginasDe(todos);
  const ficha = comprobarFicha(validarFicha(r.datos), prepararTexto(paginas));
  return {
    version: 2,
    ficha,
    calculo: calcular(ficha, hoy, idioma, op.bdns, resumenPerfil(perfil)),
    perfil: resumenPerfil(perfil),
    idioma,
    modelo: r.modelo,
    proveedor: c.proveedor,
    ...(op.bdns ? { bdns: op.bdns } : {}),
    documentos: todos.map((d) => ({ nombre: d.nombre, paginas: d.paginas.length, letras: d.letras, ...(d.url ? { url: d.url } : {}) })),
    paginas,
    fuentes: todos,
    medida: { segundos: r.segundos ?? null, tokens: r.tokens ?? null },
  };
}

/**
 * Ideas de proyecto, a petición. Se generan a partir de la ficha ya comprobada (sin volver a enviar los documentos),
 * así que son rápidas y solo usan lo que la convocatoria permite.
 */
export async function proponerIdeas(c: ConfigIa, a: Analisis, perfil: PerfilEntidad): Promise<Analisis> {
  const f = a.ficha;
  const v = (d: any) => d?.valor ?? null;
  // Lo que necesita para proponer: qué financia, a quién, cuánto y cómo puntúa (sin citas ni páginas)
  const resumen = {
    nombre: v(f.nombre),
    objeto: v(f.objeto),
    actuaciones_subvencionables: actuacionesDe(f).map(v).filter(Boolean),
    lineas: f.lineas?.map((l) => ({ nombre: l.nombre, descripcion: l.descripcion, dotacion: v(l.dotacion), tope: v(l.tope), intensidad: v(l.intensidad) })),
    gastos_subvencionables: f.gastos_subvencionables?.map(v).filter(Boolean),
    beneficiarios: { quien: v(f.beneficiarios?.detalle), tipos: f.beneficiarios?.tipos, poblacion_minima: f.beneficiarios?.poblacion_minima, poblacion_maxima: f.beneficiarios?.poblacion_maxima },
    presupuesto_total: v(f.presupuesto_total?.detalle),
    importe_maximo_por_solicitud: v(f.ayuda_maxima),
    // Si los topes cambian según quién solicita, cada idea debe respetar los de su solicitante
    topes_segun_quien_solicita: f.topes_por_tipo?.length ? f.topes_por_tipo.map((g) => ({ quien: g.solicitantes, minimo: v(g.ayuda_minima), maximo: v(g.ayuda_maxima) })) : undefined,
    importe_minimo_del_proyecto: v(f.inversion_minima),
    tipo_ayuda: f.cofinanciacion?.tipo_ayuda,
    intensidad: v(f.cofinanciacion?.detalle),
    criterios_valoracion: f.criterios_valoracion,
    plazo_de_ejecucion: v(f.fechas?.ejecucion),
    participacion: v(f.tramitacion?.participacion),
    solicitudes_por_entidad: v(f.tramitacion?.solicitudes_por_entidad),
  };
  const r = await generarJson(c, {
    sistema: instruccionesIdeas(perfil, a.idioma),
    mensaje: `Ficha de la convocatoria:\n${JSON.stringify(resumen)}\n\nPropón las ideas de proyecto en JSON.`,
    documentos: [],
    esquema: ESQUEMA_IDEAS,
  });
  const ideas = Array.isArray((r.datos as any)?.ideas) ? ((r.datos as any).ideas as FichaModelo['ideas']) : [];
  if (!ideas.length) throw new Error('El modelo no ha propuesto ninguna idea. Prueba otra vez.');
  return { ...a, ficha: { ...a.ficha, ideas }, medidaIdeas: { segundos: r.segundos ?? null, tokens: r.tokens ?? null } };
}

/**
 * Traduce los textos de la ficha (valores, justificaciones, ideas) sin tocar citas, cifras ni fechas.
 * Las citas siguen en el idioma del documento y su comprobación no cambia.
 */
/**
 * Al abrir un análisis guardado: los plazos se recalculan con la fecha de hoy y las cifras se comparan con sus
 * citas (las citas ya comprobadas siguen siéndolo; no hace falta el PDF).
 */
export function actualizarGuardado(a: Analisis, hoy = hoyIso()): Analisis {
  // Los análisis antiguos guardaban el nombre del documento (completo o corto) en vez de su número
  const numeroDe = (nombre: string) => {
    if (a.documentos.length < 2) return 0;
    return a.documentos.findIndex((d) => d.nombre === nombre || nombreCorto(d.nombre) === nombre) + 1;
  };
  const visitar = (x: any): any => {
    if (Array.isArray(x)) return x.map(visitar);
    if (x && typeof x === 'object') {
      if ('cita_estado' in x && typeof x.documento === 'string' && !x.doc && numeroDe(x.documento)) x = { ...x, doc: numeroDe(x.documento) };
      if ('cita_estado' in x && (x.cita_estado === 'verificada' || x.cita_estado === 'cifra_distinta') && typeof x.valor === 'string') {
        const distintas = cifrasDistintas(x.valor, x.cita);
        const { cifras_distintas: _c, ...resto } = x;
        return distintas.length ? { ...resto, cita_estado: 'cifra_distinta', cifras_distintas: distintas } : { ...resto, cita_estado: 'verificada' };
      }
      return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, visitar(v)]));
    }
    return x;
  };
  const ficha = visitar(a.ficha) as FichaModelo;
  return { ...a, ficha, calculo: calcular(ficha, hoy, a.idioma, a.bdns, a.perfil) };
}

/** Campos con texto redactado por el modelo. Las citas, estados, páginas, categorías y cifras no se tocan. */
const CAMPOS_TRADUCIBLES = new Set(['valor', 'razon', 'justificacion', 'nombre', 'descripcion', 'criterio', 'detalle', 'titulo', 'objetivo', 'encaja_en', 'actuaciones', 'encaje', 'beneficios', 'solicitante', 'importe_orientativo']);

/** Textos que hay que traducir, sin repetir, con dónde va cada uno. */
export function textosParaTraducir(ficha: unknown): { textos: string[]; poner: (traducidos: string[]) => FichaModelo } {
  const textos: string[] = [];
  const indice = new Map<string, number>();
  const id = (s: string) => {
    if (!indice.has(s)) {
      indice.set(s, textos.length);
      textos.push(s);
    }
    return indice.get(s)!;
  };
  // Solo frases con letras: «1.087.500 €» o «60» se quedan como están
  const traducible = (s: unknown): s is string => typeof s === 'string' && /\p{L}{3,}/u.test(s);
  const marcar = (x: any, campo: string | null): any => {
    if (Array.isArray(x)) return x.map((v) => (campo === 'actuaciones' && traducible(v) ? { __t: id(v) } : marcar(v, null)));
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, CAMPOS_TRADUCIBLES.has(k) && traducible(v) ? { __t: id(v) } : marcar(v, k)]));
    return x;
  };
  const plantilla = marcar(ficha, null);
  const poner = (traducidos: string[]): FichaModelo => {
    const volver = (x: any): any => {
      if (Array.isArray(x)) return x.map(volver);
      if (x && typeof x === 'object') {
        if (typeof x.__t === 'number') return traducidos[x.__t] || textos[x.__t];
        return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, volver(v)]));
      }
      return x;
    };
    return volver(plantilla);
  };
  return { textos, poner };
}

/**
 * Traduce solo los textos redactados por el modelo. Se le envía una lista numerada (sin citas, páginas ni
 * estructura) y el código los vuelve a colocar: es más corto y no puede tocar citas, cifras ni fechas.
 */
export async function traducir(c: ConfigIa, a: Analisis, idioma: Idioma): Promise<Analisis> {
  const lengua = idioma === 'gallego' ? 'gallego' : 'castellano';
  const { textos, poner } = textosParaTraducir(a.ficha);
  if (!textos.length) return { ...a, idioma, calculo: calcular(a.ficha, a.calculo.hoy, idioma, a.bdns, a.perfil) };
  const r = await generarJson(c, {
    sistema: `Traduces al ${lengua} textos de una ficha de una convocatoria de ayudas públicas. Devuelves cada texto con su mismo número. Traduce con naturalidad y sin resumir. No cambies cifras, importes, fechas, nombres propios, siglas ni referencias normativas.`,
    mensaje: JSON.stringify(textos.map((texto, n) => ({ n, texto }))),
    documentos: [],
    esquema: {
      type: 'object',
      additionalProperties: false,
      required: ['textos'],
      properties: {
        textos: {
          type: 'array',
          items: { type: 'object', additionalProperties: false, required: ['n', 'texto'], properties: { n: { type: 'integer' }, texto: { type: 'string' } } },
        },
      },
    },
  });
  const traducidos: string[] = [];
  for (const t of ((r.datos as any)?.textos ?? []) as Array<{ n: number; texto: string }>) {
    if (Number.isInteger(t?.n) && t.n >= 0 && t.n < textos.length && typeof t.texto === 'string' && t.texto.trim()) traducidos[t.n] = t.texto;
  }
  // Un texto que el modelo no devuelva se queda en el idioma original, nunca vacío
  const ficha = poner(traducidos);
  return { ...a, ficha, idioma, calculo: calcular(ficha, a.calculo.hoy, idioma, a.bdns, a.perfil) };
}
