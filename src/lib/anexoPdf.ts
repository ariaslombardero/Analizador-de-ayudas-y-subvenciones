// PDF con anexo: la ficha y, detrás, los documentos originales. Cada «(doc. N, pág. X)» de la ficha es un enlace
// interno a esa página del anexo, donde la frase citada aparece resaltada en amarillo. Todo va en un solo archivo,
// que funciona sin internet y sirve para el expediente.
import { BlendMode, PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Documento } from './documentos';
import { ubicarCita, type DatoComprobado } from './ficha';

const MM = 72 / 25.4; // puntos por milímetro

export interface ReferenciasFicha {
  /** Sitios de las referencias de página en la ficha (mm, origen arriba a la izquierda). */
  referencias: Array<{ pagina: number; x: number; y: number; w: number; h: number; ver: number }>;
  anchoMm: number;
  altoMm: number;
}

/** Rectángulo en puntos del PDF (origen abajo a la izquierda). */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Busca la cita en una página y devuelve dónde resaltarla. Por defecto, con pdf.js en el navegador. */
export type Resaltador = (fuente: Documento, pagina: number, cita: string) => Promise<Rect[]>;

const bytesDe = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));

/** Resaltado con pdf.js: las posiciones de su texto están en el mismo sistema de coordenadas que dibuja pdf-lib. */
export const resaltarConPdfjs: Resaltador = async (fuente, pagina, cita) => {
  const { pdfjs } = await import('./documentos');
  const lib = await pdfjs();
  const pdf = await lib.getDocument({ data: bytesDe(fuente.base64!) }).promise;
  try {
    const contenido = await (await pdf.getPage(pagina)).getTextContent();
    const items = (contenido.items as any[]).filter((it) => typeof it.str === 'string');
    let texto = '';
    const inicios: number[] = [];
    for (const it of items) {
      inicios.push(texto.length);
      texto += it.str + (it.hasEOL ? '\n' : '');
    }
    const rangos = ubicarCita(texto, cita);
    const rects: Rect[] = [];
    items.forEach((it, i) => {
      const ini = inicios[i];
      if (!it.str.trim() || !rangos.some(([a, b]) => ini < b && ini + it.str.length > a)) return;
      const [, , , d, x, y] = it.transform;
      const h = it.height || Math.abs(d) || 10;
      rects.push({ x: x - 1, y: y - h * 0.25, w: it.width + 2, h: h * 1.3 });
    });
    return rects;
  } finally {
    pdf.destroy();
  }
};

/** Solo lo que cabe en las letras estándar del PDF. */
const winAnsi = (s: string) => s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\u0000-ÿ€–—…•]/gu, '');

export async function unirAnexo(
  fichaBytes: ArrayBuffer,
  ficha: ReferenciasFicha,
  anexo: { fuentes: Documento[]; datos: DatoComprobado[] },
  idioma: 'castellano' | 'gallego',
  resaltar: Resaltador = resaltarConPdfjs
): Promise<Uint8Array> {
  const gl = idioma === 'gallego';
  const out = await PDFDocument.load(fichaBytes);
  const paginasFicha = out.getPageCount();
  const letra = await out.embedFont(StandardFonts.Helvetica);
  const negrita = await out.embedFont(StandardFonts.HelveticaBold);

  // Cada documento PDF: una portadilla «Anexo — doc. N» y sus páginas. Se guarda dónde empieza cada uno.
  const inicio = new Map<number, number>();
  for (const [i, f] of anexo.fuentes.entries()) {
    if (f.tipo !== 'pdf' || !f.base64) continue;
    const src = await PDFDocument.load(bytesDe(f.base64), { ignoreEncryption: true });
    const portada = out.addPage([ficha.anchoMm * MM, ficha.altoMm * MM]);
    const alto = portada.getHeight();
    portada.drawRectangle({ x: 16 * MM, y: alto - 80 * MM, width: (ficha.anchoMm - 32) * MM, height: 26 * MM, color: rgb(130 / 255, 15 / 255, 33 / 255) });
    portada.drawText(winAnsi(`${gl ? 'ANEXO' : 'ANEXO'} — ${anexo.fuentes.length > 1 ? `doc. ${i + 1}` : gl ? 'documento analizado' : 'documento analizado'}`), {
      x: 22 * MM,
      y: alto - 64 * MM,
      size: 15,
      font: negrita,
      color: rgb(1, 1, 1),
    });
    portada.drawText(winAnsi(f.nombre).slice(0, 90), { x: 22 * MM, y: alto - 73 * MM, size: 9, font: letra, color: rgb(245 / 255, 205 / 255, 210 / 255) });
    portada.drawText(winAnsi(`${src.getPageCount()} ${gl ? 'páxinas' : 'páginas'}`), { x: 22 * MM, y: alto - 92 * MM, size: 9, font: letra, color: rgb(0.39, 0.45, 0.55) });
    const copiadas = await out.copyPages(src, src.getPageIndices());
    inicio.set(i, out.getPageCount());
    copiadas.forEach((p) => out.addPage(p));
  }

  // Resaltado de cada cita en su página (una vez por cita) y destino de cada enlace
  const destinos = new Map<number, { pagina: number; arriba: number | null }>();
  const hechas = new Map<string, number | null>();
  for (const ver of new Set(ficha.referencias.map((r) => r.ver))) {
    const d = anexo.datos[ver];
    const idx = d?.doc ? d.doc - 1 : 0;
    const desde = inicio.get(idx);
    if (!d || desde == null || !d.pagina) continue;
    const src = anexo.fuentes[idx];
    const destino = desde + d.pagina - 1;
    if (destino >= out.getPageCount()) continue;
    const clave = `${idx}|${d.pagina}|${d.cita}`;
    if (!hechas.has(clave)) {
      let arriba: number | null = null;
      if (d.cita) {
        try {
          const rects = await resaltar(src, d.pagina, d.cita);
          const pagina = out.getPage(destino);
          for (const r of rects) {
            pagina.drawRectangle({ x: r.x, y: r.y, width: r.w, height: r.h, color: rgb(1, 0.85, 0.2), opacity: 0.4, blendMode: BlendMode.Multiply });
            arriba = Math.max(arriba ?? -Infinity, r.y + r.h);
          }
        } catch {
          // Sin resaltado la página se enlaza igual
        }
      }
      hechas.set(clave, arriba);
    }
    destinos.set(ver, { pagina: destino, arriba: hechas.get(clave) ?? null });
  }

  // Enlaces desde la ficha
  for (const r of ficha.referencias) {
    const dest = destinos.get(r.ver);
    if (!dest || r.pagina > paginasFicha) continue;
    const pagFicha = out.getPage(r.pagina - 1);
    const alto = pagFicha.getHeight();
    const destino = out.getPage(dest.pagina);
    // Se llega un poco por encima de la frase, para verla con su contexto
    const arriba = dest.arriba != null ? Math.min(destino.getHeight(), dest.arriba + 90) : destino.getHeight();
    const enlace = out.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [r.x * MM, alto - (r.y + r.h) * MM, (r.x + r.w) * MM, alto - r.y * MM],
      Border: [0, 0, 0],
      Dest: [destino.ref, 'XYZ', null, arriba, null],
    });
    pagFicha.node.addAnnot(out.context.register(enlace));
  }

  return out.save();
}
