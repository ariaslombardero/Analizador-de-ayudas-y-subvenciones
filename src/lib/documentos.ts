// Lectura de los documentos en el navegador. El PDF se guarda dos veces: en base64 para los modelos que lo leen
// directamente (los modelos que lo admiten ven la maquetación y las tablas) y como texto por páginas, que sirve para comprobar
// las citas y para los modelos que solo reciben texto (entre ellos, los locales).
import type { Pagina } from './ficha';

export interface Documento {
  nombre: string;
  tipo: 'pdf' | 'docx' | 'txt';
  /** Solo PDF: contenido en base64, sin el prefijo data:. */
  base64?: string;
  bytes: number;
  paginas: Pagina[];
  /** Letras extraídas: un PDF escaneado sin capa de texto da casi cero. */
  letras: number;
  /** Dirección pública del documento (BOE, DOG, BDNS), si se añadió desde la BDNS: la ficha exportada lo enlaza. */
  url?: string | null;
}

/** Límites prácticos: los servicios que leen el PDF aceptan unos 20-30 MB por petición entre todos los ficheros. */
export const MAX_BYTES_TOTAL = 18 * 1024 * 1024;
export const MAX_DOCUMENTOS = 6;

let pdfjsCargado: Promise<typeof import('pdfjs-dist')> | null = null;
/** pdf.js, cargado una sola vez (lo usan la lectura de texto y el visor). */
export async function pdfjs() {
  if (!pdfjsCargado) {
    pdfjsCargado = (async () => {
      const lib = await import('pdfjs-dist');
      const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
      lib.GlobalWorkerOptions.workerSrc = worker.default;
      return lib;
    })();
  }
  return pdfjsCargado;
}

/** Texto de cada página de un PDF. */
export async function paginasDePdf(datos: ArrayBuffer): Promise<Pagina[]> {
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(datos.slice(0)) }).promise;
  const paginas: Pagina[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const p = await pdf.getPage(n);
    const contenido = await p.getTextContent();
    let texto = '';
    for (const it of contenido.items as Array<{ str?: string; hasEOL?: boolean }>) {
      texto += (it.str ?? '') + (it.hasEOL ? '\n' : ' ');
    }
    paginas.push({ numero: n, texto });
  }
  await pdf.destroy();
  return paginas;
}

function aBase64(datos: ArrayBuffer): string {
  const bytes = new Uint8Array(datos);
  let bin = '';
  const bloque = 0x8000;
  for (let i = 0; i < bytes.length; i += bloque) bin += String.fromCharCode(...bytes.subarray(i, i + bloque));
  return btoa(bin);
}

export async function leerDocumento(f: File): Promise<Documento> {
  const nombre = f.name;
  const ext = nombre.toLowerCase().split('.').pop();
  const datos = await f.arrayBuffer();
  let doc: Documento;
  if (ext === 'pdf') {
    const paginas = await paginasDePdf(datos);
    doc = { nombre, tipo: 'pdf', base64: aBase64(datos), bytes: f.size, paginas, letras: 0 };
  } else if (ext === 'docx') {
    const { default: mammoth } = await import('mammoth');
    const r = await mammoth.extractRawText({ arrayBuffer: datos });
    doc = { nombre, tipo: 'docx', bytes: f.size, paginas: [{ numero: 1, texto: r.value }], letras: 0 };
  } else if (ext === 'txt' || ext === 'md') {
    doc = { nombre, tipo: 'txt', bytes: f.size, paginas: [{ numero: 1, texto: new TextDecoder().decode(datos) }], letras: 0 };
  } else if (ext === 'doc') {
    throw new Error(`«${nombre}» es un Word antiguo (.doc). Guárdalo como .docx o PDF y vuelve a subirlo.`);
  } else {
    throw new Error(`«${nombre}»: formato no admitido. Usa PDF, Word (.docx) o texto.`);
  }
  doc.letras = doc.paginas.reduce((s, p) => s + p.texto.replace(/\s/g, '').length, 0);
  return doc;
}

/** Texto plano de todos los documentos, con marcas de documento y página, para los modelos que solo leen texto. */
export function textoParaModelo(docs: Documento[]): string {
  return docs
    .map((d) => `=== DOCUMENTO: ${d.nombre} ===\n` + d.paginas.map((p) => (d.tipo === 'pdf' ? `--- Página ${p.numero} ---\n` : '') + p.texto).join('\n'))
    .join('\n\n');
}
