// Consulta por código BDNS: la ficha oficial de la convocatoria y sus documentos. Sirve para tres cosas:
// 1) no tener que buscar el PDF; 2) contrastar lo que extrae el modelo con los datos oficiales (presupuesto,
// plazo, beneficiarios), una comprobación independiente de las citas; 3) saber si la BDNS la da por abierta.
// La API de la BDNS no admite peticiones desde una página web: se llama a través del intermediario de Vite (/bdns).

export interface FichaBdns {
  codigo: string;
  /** Identificador interno de la BDNS (sirve para pedir la ficha en PDF). */
  idInterno?: number | null;
  /** «Concurrencia competitiva - canónica», «Concesión directa - instrumental»… */
  tipoConvocatoria?: string | null;
  /** «Subvención y entrega dineraria sin contraprestación», «Préstamo»… */
  instrumento?: string | null;
  /** La sede tal como la escribe la BDNS (a veces es una frase con la dirección dentro). */
  sedeTexto?: string | null;
  /** Todas las direcciones de las bases: la original y sus modificaciones. */
  urlsBases?: string[];
  /** Ayuda de Estado: reglamento o régimen, si lo declara. */
  ayudaEstado?: string | null;
  titulo: string;
  tituloCooficial: string | null;
  organo: string;
  nivel: string | null;
  presupuesto: number | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  textoInicio: string | null;
  textoFin: string | null;
  /** Lo que dice la BDNS el día de la consulta. */
  abierto: boolean | null;
  tiposBeneficiario: string[];
  regiones: string[];
  fondos: string[];
  mrr: boolean;
  finalidad: string | null;
  basesReguladoras: string | null;
  urlBases: string | null;
  sede: string | null;
  anuncios: Array<{
    titulo: string;
    fecha: string | null;
    diario: string | null;
    url: string | null;
    /** Código del boletín (BOE-B-2026-32466): con él y la fecha se llega al PDF del BOE. */
    cve?: string | null;
    /** Texto del extracto tal como lo guarda la BDNS (sin etiquetas). */
    texto?: string | null;
  }>;
  documentos: Array<{ id: number; nombre: string; descripcion: string | null; bytes: number | null }>;
  /** Fecha de la consulta (AAAA-MM-DD). */
  consultada: string;
}

export class ErrorBdns extends Error {}

const textos = (lista: unknown): string[] =>
  Array.isArray(lista) ? lista.map((x: any) => String(x?.descripcion ?? '').trim()).filter(Boolean) : [];
const fecha = (s: unknown) => (typeof s === 'string' && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null);
/**
 * Dirección limpia. La BDNS a veces parte una dirección con un espacio («…id=BOE-A-2022- 11218») y otras veces pone
 * dos seguidas con texto en medio («…ted1358 modificada por https://…»): se unen los trozos que continúan la primera
 * (la anterior acaba en «-», «=», «/» o «_») y se descarta lo demás.
 */
export function url(s: unknown): string | null {
  if (typeof s !== 'string' || !/^https?:\/\//.test(s.trim())) return null;
  return urls(s)[0] ?? null;
}

/** Todas las direcciones de un campo de la BDNS («…ted1358 modificada por https://…ted1074» da dos). */
export function urls(s: unknown): string[] {
  if (typeof s !== 'string') return [];
  const lista: string[] = [];
  for (const t of s.trim().split(/\s+/)) {
    const limpio = t.replace(/^[(«"']+/, '').replace(/[)»"',.;]+$/, '');
    if (/^https?:\/\//.test(limpio)) lista.push(limpio);
    // Un trozo que continúa la dirección anterior («BOE-A-2022-» + «11218»)
    else if (lista.length && /[-=/_]$/.test(lista[lista.length - 1]) && /^[\w-]/.test(limpio)) lista[lista.length - 1] += limpio;
  }
  return [...new Set(lista)];
}

/** Texto sin etiquetas (el extracto viene en HTML). */
export function sinEtiquetas(html: string): string {
  return html
    .replace(/<\/(p|div|li|h\d)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;| /g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/** Fecha de publicación que va en la propia dirección del boletín («…/dog/Publicados/2026/20260803/…»). */
export function fechaDeUrl(u: string | null): string | null {
  const m = u?.match(/\/(20\d{2})(\d{2})(\d{2})\//);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** La BDNS corta los títulos en 255 caracteres: se marca con «…» para que no parezca una errata. */
const cortado = (s: unknown) => {
  const t = String(s ?? '');
  return t.length >= 255 ? `${t.trimEnd()}…` : t.trim();
};

export function normalizarBdns(raw: any, consultada: string): FichaBdns {
  const x = Array.isArray(raw) ? raw[0] : raw;
  if (!x || !x.codigoBDNS) throw new ErrorBdns('La BDNS no ha devuelto ninguna convocatoria con ese código.');
  const textoCorto = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : null);
  return {
    codigo: String(x.codigoBDNS),
    idInterno: typeof x.id === 'number' ? x.id : null,
    tipoConvocatoria: textoCorto(x.tipoConvocatoria),
    instrumento: textos(x.instrumentos).join('; ') || null,
    sedeTexto: textoCorto(x.sedeElectronica),
    urlsBases: urls(x.urlBasesReguladoras),
    ayudaEstado: [textoCorto(x.ayudaEstado), textoCorto(x.reglamento?.descripcion ?? x.reglamento)].filter(Boolean).join(' · ') || null,
    titulo: cortado(x.descripcion),
    tituloCooficial: x.descripcionLeng ? cortado(x.descripcionLeng) : null,
    organo: [x.organo?.nivel2, x.organo?.nivel3].filter(Boolean).join(' · '),
    nivel: x.organo?.nivel1 ?? null,
    presupuesto: typeof x.presupuestoTotal === 'number' ? x.presupuestoTotal : null,
    fechaInicio: fecha(x.fechaInicioSolicitud),
    fechaFin: fecha(x.fechaFinSolicitud),
    textoInicio: x.textInicio ? String(x.textInicio).trim() : null,
    textoFin: x.textFin ? String(x.textFin).trim() : null,
    abierto: typeof x.abierto === 'boolean' ? x.abierto : null,
    tiposBeneficiario: textos(x.tiposBeneficiarios),
    regiones: textos(x.regiones),
    fondos: textos(x.fondos),
    mrr: !!x.mrr,
    finalidad: x.descripcionFinalidad ?? null,
    basesReguladoras: x.descripcionBasesReguladoras ?? null,
    urlBases: url(x.urlBasesReguladoras),
    sede: url(x.sedeElectronica),
    anuncios: Array.isArray(x.anuncios)
      ? x.anuncios.map((a: any) => {
          const u = url(a?.url);
          // La fecha de la dirección del boletín es la de publicación; el campo de la BDNS a veces trae otra
          // (en la 921744, el fin del plazo: 3 de septiembre en vez del 3 de agosto)
          return {
            titulo: String(a?.titulo ?? '').trim(),
            fecha: fechaDeUrl(u) ?? fecha(a?.datPublicacion),
            diario: a?.desDiarioOficial ?? null,
            url: u,
            cve: textoCorto(a?.cve),
            texto: typeof a?.texto === 'string' && a.texto.trim() ? sinEtiquetas(a.texto) : null,
          };
        })
      : [],
    documentos: Array.isArray(x.documentos)
      ? x.documentos
          .filter((d: any) => d?.id != null)
          .map((d: any) => ({ id: Number(d.id), nombre: String(d.nombreFic ?? `documento_${d.id}.pdf`), descripcion: d.descripcion ?? null, bytes: typeof d.long === 'number' ? d.long : null }))
      : [],
    consultada,
  };
}

/** Dirección pública de la ficha en el buscador de la BDNS. */
export const urlFichaBdns = (codigo: string) => `https://www.infosubvenciones.es/bdnstrans/GE/es/convocatorias/${encodeURIComponent(codigo)}`;
/** La ficha en PDF que genera la BDNS (se descarga). */
export const urlFichaPdfBdns = (idInterno: number) => `https://www.infosubvenciones.es/bdnstrans/api/convocatorias/pdf?id=${idInterno}&vpd=GE`;
/** Un documento de la convocatoria en la BDNS (se descarga). */
export const urlDocumentoBdns = (id: number) => `https://www.infosubvenciones.es/bdnstrans/api/convocatorias/documentos?idDocumento=${id}`;

/** El extracto en PDF: en el BOE, por su código y fecha; si no, la dirección que da la BDNS. */
export function urlExtracto(a: FichaBdns['anuncios'][number]): string | null {
  if (a.cve && /^BOE-B-/.test(a.cve) && a.fecha) return `https://www.boe.es/boe/dias/${a.fecha.replace(/-/g, '/')}/pdfs/${a.cve}.pdf`;
  return a.url;
}

const codigoValido = (c: string) => /^\d{3,8}$/.test(c.trim());

async function pedir(ruta: string): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(`/bdns${ruta}`);
  } catch {
    throw new ErrorBdns('No se puede conectar con la BDNS. La consulta por código necesita la aplicación en marcha con «npm run dev».');
  }
  if (r.status === 404 || r.status === 204) throw new ErrorBdns('La BDNS no tiene ninguna convocatoria con ese código.');
  if (!r.ok) throw new ErrorBdns(`La BDNS respondió con un error (${r.status}). Prueba en unos minutos.`);
  return r;
}

export async function cargarBdns(codigo: string, hoy: string): Promise<FichaBdns> {
  if (!codigoValido(codigo)) throw new ErrorBdns('El código BDNS es un número de 3 a 8 cifras (por ejemplo, 917873).');
  const r = await pedir(`/convocatorias?vpd=GE&numConv=${encodeURIComponent(codigo.trim())}`);
  const tipo = r.headers.get('content-type') ?? '';
  if (!tipo.includes('json')) throw new ErrorBdns('La BDNS no ha devuelto datos. ¿Está en marcha la aplicación con «npm run dev»?');
  return normalizarBdns(await r.json(), hoy);
}

/** Descarga un documento de la convocatoria como archivo, para leerlo igual que uno subido a mano. */
export async function descargarDocumentoBdns(doc: FichaBdns['documentos'][number]): Promise<File> {
  const r = await pedir(`/convocatorias/documentos?idDocumento=${doc.id}`);
  const blob = await r.blob();
  const tipo = /\.pdf$/i.test(doc.nombre) ? 'application/pdf' : blob.type || 'application/octet-stream';
  return new File([blob], doc.nombre, { type: tipo });
}

/**
 * Documentos de la BDNS que son resoluciones de la convocatoria ya tramitada (concesión, listados de admitidos o
 * excluidos): sirven para ver a quién se concedió, pero no para la ficha, y la confunden.
 */
export function esResolucion(d: FichaBdns['documentos'][number]): boolean {
  const t = `${d.nombre} ${d.descripcion ?? ''}`;
  if (/documento de la convocatoria/i.test(d.descripcion ?? '')) return false;
  // Ojo: «bases para la concesión de subvenciones» no es una resolución de concesión
  return /resoluci[oó]n[\s_]+(de[\s_]+)?(concesi|definitiv|provisional|adxudic)|concesi[oó]n[\s_]+(definitiva|provisional)|_concesi[oó]n_|listad[oa]|lista[\s_]+(de[\s_]+)?(admitid|excluid|beneficiari)|desestim|denegad|relaci[oó]n[\s_]+de[\s_]+(beneficiari|solicitud)|ayudas[\s_]+concedidas/i.test(t);
}

/**
 * Documentos que se proponen marcados: todos, salvo las resoluciones de concesión y la versión en gallego (o en
 * castellano) cuando hay las dos, para no analizar dos veces el mismo texto.
 */
export function documentosPropuestos(b: FichaBdns, idioma: 'castellano' | 'gallego'): Set<number> {
  const esGal = (d: FichaBdns['documentos'][number]) => /_gal_|galego|gallego|\bgal\b/i.test(`${d.nombre} ${d.descripcion ?? ''}`);
  const esCas = (d: FichaBdns['documentos'][number]) => /_cas_|castellano|español|espanol/i.test(`${d.nombre} ${d.descripcion ?? ''}`);
  const hayAmbas = b.documentos.some(esGal) && b.documentos.some(esCas);
  const fuera = (d: FichaBdns['documentos'][number]) => esResolucion(d) || (hayAmbas && (idioma === 'gallego' ? esCas(d) : esGal(d)));
  return new Set(b.documentos.filter((d) => !fuera(d)).map((d) => d.id));
}

// ---------------------------------------------------------------------------
// Documentos oficiales fuera de la BDNS: las bases reguladoras y el extracto del boletín
// ---------------------------------------------------------------------------

/**
 * Un documento que se puede añadir al análisis, venga de donde venga. La BDNS solo guarda la convocatoria (y luego
 * las resoluciones); las bases, que son las que dicen qué se financia y cómo se puntúa, están en el BOE o en el
 * diario autonómico, y el extracto, que fija la fecha desde la que cuenta el plazo, también.
 */
export interface DocOficial {
  clave: string;
  grupo: 'convocatoria' | 'resolucion' | 'bases' | 'extracto';
  /** Nombre del archivo al añadirlo (empieza por su papel: «Bases reguladoras – …»). */
  nombre: string;
  descripcion: string | null;
  bytes: number | null;
  /** Dirección pública para abrirlo. */
  enlace: string | null;
  /** null: solo se puede abrir el enlace (por ejemplo, un índice del diario en vez del documento). */
  origen:
    | { tipo: 'bdns'; doc: FichaBdns['documentos'][number] }
    | { tipo: 'boe-pdf'; ruta: string }
    | { tipo: 'boe-pagina'; ruta: string }
    | { tipo: 'xunta-pdf'; ruta: string }
    | { tipo: 'texto'; texto: string }
    | null;
  /** Si la descarga falla, el texto que guarda la BDNS (solo los extractos). */
  respaldo?: string | null;
}

/** La dirección del BOE o del DOG como ruta del intermediario local, o null si es de otro sitio. */
function rutaDe(u: string): { sitio: 'boe' | 'xunta'; ruta: string } | null {
  const m = u.match(/^https?:\/\/(www\.)?(boe\.es|xunta\.gal)(\/[^\s]*)$/i);
  if (!m) return null;
  return { sitio: m[2].toLowerCase() === 'boe.es' ? 'boe' : 'xunta', ruta: m[3] };
}

/** Cómo se descarga el PDF de una dirección de bases reguladoras. */
export function origenBases(u: string): DocOficial['origen'] {
  const r = rutaDe(u);
  // Otros sitios (boletines provinciales, sedes): sin intermediario no se pueden descargar; queda el enlace
  if (!r) return null;
  if (r.sitio === 'boe') {
    // ELI: /eli/es/o/2021/12/01/ted1358 → /eli/es/o/2021/12/01/ted1358/dof/spa/pdf (la publicación original)
    if (/^\/eli\//.test(r.ruta)) return { tipo: 'boe-pdf', ruta: /\/pdf$/.test(r.ruta) ? r.ruta : `${r.ruta.replace(/\/+$/, '')}/dof/spa/pdf` };
    if (/\.pdf$/i.test(r.ruta)) return { tipo: 'boe-pdf', ruta: r.ruta };
    // /buscar/doc.php?id=BOE-A-2005-7751: la página enlaza el PDF; se busca al descargar
    if (/[?&]id=BOE-[AB]-\d{4}-\d+/.test(r.ruta)) return { tipo: 'boe-pagina', ruta: r.ruta };
    return null;
  }
  return /\.pdf$/i.test(r.ruta) ? { tipo: 'xunta-pdf', ruta: r.ruta } : null;
}

/** Nombre corto de una norma a partir de su dirección: «Orden TED/1358/2021», «BOE-A-2005-7751». */
export function nombreNorma(u: string): string {
  const eli = u.match(/\/eli\/es\/([a-z]+)\/(\d{4})\/\d{2}\/\d{2}\/([a-z]+)(\d+)/i);
  if (eli) {
    const tipo: Record<string, string> = { o: 'Orden', rd: 'Real Decreto', l: 'Ley', res: 'Resolución', d: 'Decreto' };
    return `${tipo[eli[1].toLowerCase()] ?? 'Norma'} ${eli[3].toUpperCase()}/${eli[4]}/${eli[2]}`;
  }
  const boe = u.match(/BOE-[AB]-\d{4}-\d+/);
  if (boe) return boe[0];
  return u.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60);
}

const archivo = (s: string) => s.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();

export function documentosOficiales(b: FichaBdns): DocOficial[] {
  const lista: DocOficial[] = [];
  for (const d of b.documentos) {
    lista.push({ clave: `bdns-${d.id}`, grupo: esResolucion(d) ? 'resolucion' : 'convocatoria', nombre: d.nombre, descripcion: d.descripcion, bytes: d.bytes, enlace: null, origen: { tipo: 'bdns', doc: d } });
  }
  (b.urlsBases ?? (b.urlBases ? [b.urlBases] : [])).forEach((u, i) => {
    const norma = nombreNorma(u);
    const papel = i === 0 ? 'Bases reguladoras' : 'Modificación de las bases';
    lista.push({
      clave: `bases-${i}`,
      grupo: 'bases',
      nombre: archivo(`${papel} – ${norma}.pdf`),
      descripcion: i === 0 && b.basesReguladoras ? b.basesReguladoras : norma,
      bytes: null,
      enlace: u,
      origen: origenBases(u),
    });
  });
  b.anuncios.forEach((a, i) => {
    const cve = a.cve ?? null;
    // BOE: el PDF del anuncio está en /boe/dias/AAAA/MM/DD/pdfs/BOE-B-….pdf
    let origen: DocOficial['origen'] = null;
    if (cve && /^BOE-B-/.test(cve) && a.fecha) origen = { tipo: 'boe-pdf', ruta: `/boe/dias/${a.fecha.replace(/-/g, '/')}/pdfs/${cve}.pdf` };
    else if (a.url) {
      const r = rutaDe(a.url);
      if (r?.sitio === 'xunta' && /\.pdf$/i.test(r.ruta)) origen = { tipo: 'xunta-pdf', ruta: r.ruta };
      else if (r?.sitio === 'boe' && /\.pdf$/i.test(r.ruta)) origen = { tipo: 'boe-pdf', ruta: r.ruta };
    }
    if (!origen && a.texto) origen = { tipo: 'texto', texto: a.texto };
    const diario = a.diario ? a.diario.split(/[.·]/)[0].trim() : 'boletín';
    lista.push({
      clave: `extracto-${i}`,
      grupo: 'extracto',
      nombre: archivo(`Extracto – ${cve ?? `${diario} ${a.fecha ?? ''}`}${origen?.tipo === 'texto' ? '.txt' : '.pdf'}`),
      descripcion: a.titulo || null,
      bytes: null,
      enlace: a.url,
      origen,
      respaldo: a.texto ?? null,
    });
  });
  return lista;
}

/** Claves que se proponen marcadas: convocatoria (sin duplicados de idioma), bases y extracto; resoluciones no. */
export function oficialesPropuestos(b: FichaBdns, idioma: 'castellano' | 'gallego'): Set<string> {
  const bdns = documentosPropuestos(b, idioma);
  return new Set(
    documentosOficiales(b)
      .filter((d) => d.origen && (d.origen.tipo !== 'bdns' || bdns.has(d.origen.doc.id)))
      .map((d) => d.clave)
  );
}

async function pedirFuera(ruta: string): Promise<Response> {
  let r: Response;
  try {
    r = await fetch(ruta);
  } catch {
    throw new ErrorBdns('No se puede conectar con el boletín. La descarga necesita la aplicación en marcha con «npm run dev».');
  }
  if (!r.ok) throw new ErrorBdns(`El boletín respondió con un error (${r.status}).`);
  return r;
}

/**
 * Descarga un documento oficial como archivo; si es un extracto y falla, usa el texto que guarda la BDNS.
 * Devuelve también la dirección pública del documento descargado, para enlazarlo desde la ficha exportada.
 */
export async function descargarOficial(d: DocOficial): Promise<{ archivo: File; url: string | null }> {
  const o = d.origen;
  if (!o) throw new ErrorBdns(`«${d.nombre}» no se puede descargar: ábrelo con su enlace y súbelo a mano.`);
  try {
    if (o.tipo === 'bdns') return { archivo: await descargarDocumentoBdns(o.doc), url: urlDocumentoBdns(o.doc.id) };
    if (o.tipo === 'texto') return { archivo: new File([o.texto], d.nombre, { type: 'text/plain' }), url: d.enlace };
    let ruta: string;
    if (o.tipo === 'boe-pagina') {
      // La página del BOE enlaza su PDF («/boe/dias/2005/05/12/pdfs/A16153-16159.pdf»)
      const html = await (await pedirFuera(`/boe${o.ruta}`)).text();
      const pdf = html.match(/href="(\/boe\/dias\/[^"]+?\.pdf)"/i)?.[1];
      if (!pdf) throw new ErrorBdns(`No se encuentra el PDF de «${d.nombre}» en la página del BOE.`);
      ruta = `/boe${pdf}`;
    } else ruta = o.tipo === 'boe-pdf' ? `/boe${o.ruta}` : `/xunta${o.ruta}`;
    const r = await pedirFuera(ruta);
    if (!(r.headers.get('content-type') ?? '').includes('pdf')) throw new ErrorBdns(`«${d.nombre}»: el boletín no ha devuelto un PDF.`);
    const publica = ruta.startsWith('/boe/') ? `https://www.boe.es${ruta.slice(4)}` : `https://www.xunta.gal${ruta.slice(6)}`;
    return { archivo: new File([await r.blob()], d.nombre, { type: 'application/pdf' }), url: publica };
  } catch (e) {
    if (d.respaldo) return { archivo: new File([d.respaldo], d.nombre.replace(/\.pdf$/i, '.txt'), { type: 'text/plain' }), url: d.enlace };
    throw e;
  }
}

/**
 * Dirección pública de un documento analizado, por su nombre, para análisis guardados antes de que se guardara:
 * los documentos añadidos desde la BDNS se llaman igual que en `documentosOficiales`.
 */
export function urlPublicaPorNombre(b: FichaBdns, nombre: string): string | null {
  const d = documentosOficiales(b).find((x) => x.nombre === nombre || x.nombre.replace(/\.pdf$/i, '.txt') === nombre);
  const o = d?.origen;
  if (!d || !o) return null;
  if (o.tipo === 'bdns') return urlDocumentoBdns(o.doc.id);
  if (o.tipo === 'boe-pdf') return `https://www.boe.es${o.ruta}`;
  if (o.tipo === 'xunta-pdf') return `https://www.xunta.gal${o.ruta}`;
  return d.enlace;
}

/** La ficha de la convocatoria en PDF, tal como la genera la BDNS (para abrirla, no para analizarla). */
export async function fichaPdfBdns(b: FichaBdns): Promise<Blob> {
  if (!b.idInterno) throw new ErrorBdns('La BDNS no ha dado el identificador de la ficha en PDF.');
  const r = await pedir(`/convocatorias/pdf?id=${b.idInterno}&vpd=GE`);
  return r.blob();
}

/** Estado de la convocatoria según la BDNS el día de la consulta. */
export function estadoBdns(b: FichaBdns, hoy: string): 'abierta' | 'proxima' | 'cerrada' | 'desconocido' {
  if (b.fechaInicio && b.fechaInicio > hoy) return 'proxima';
  if (b.fechaFin) return b.fechaFin < hoy ? 'cerrada' : 'abierta';
  // Sin fechas, vale lo que dijo la BDNS el día de la consulta (un análisis guardado puede tener un dato antiguo)
  if (b.abierto === true) return 'abierta';
  if (b.abierto === false) return 'cerrada';
  return 'desconocido';
}
