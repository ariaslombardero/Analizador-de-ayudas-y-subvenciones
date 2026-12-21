// Ficha en PDF con el mismo diseño que el Word: logotipo en la cabecera de cada
// página, banda de título en color oscuro, apartados con filete, tabla con cabecera de color y «Página X de Y».
// Sale del mismo Markdown que el Word. Las letras estándar del PDF no tienen emojis: las marcas de verificación
// (✅ 🔍 ⚠️ ❌ ☑️) pasan a etiquetas de color y los iconos decorativos se quitan.
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { marked } from 'marked';
import type { Documento } from './documentos';
import type { DatoComprobado } from './ficha';
import { MARCA } from '../marca';
import { ACENTO, ACENTO_OSCURO, ACENTO_SUAVE, GRIS, OSCURO, cargarLogo, textosDocumento, type IdiomaDoc, type Logo } from './marca';

export interface OpcionesPdf {
  titulo?: string;
  idioma?: IdiomaDoc;
  /** Logotipo ya convertido a PNG (en el navegador se carga solo; null = sin logotipo). */
  logo?: Logo | null;
  /** false: solo devuelve el documento, sin descargarlo. */
  descargar?: boolean;
  /** Texto de la banda bajo el título (p. ej. «Resumen para decisión»). */
  subtitulo?: string;
  /**
   * Documentos originales que se añaden al final, con enlaces desde cada «(doc. N, pág. X)» de la ficha y la frase
   * resaltada. El markdown debe ser el de la ficha de pantalla (con «#ver/N») y `datos`, su lista de datos.
   */
  anexo?: { fuentes: Documento[]; datos: DatoComprobado[] };
}

/** Sitio de una referencia de página en la ficha (en mm, origen arriba a la izquierda). */
interface ReferenciaPdf {
  pagina: number;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Índice del dato en `anexo.datos`. */
  ver: number;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];

/** Color de cada marca de verificación. */
const MARCAS: Record<string, Rgb> = {
  '✅': [21, 128, 61], // cita comprobada
  '🔍': [194, 65, 12], // sin verificar
  '⚠️': [180, 83, 9], // inferido o aviso
  '⚠': [180, 83, 9],
  '❌': [100, 116, 139], // no consta
  '☑️': [71, 85, 105], // según el modelo
  '☑': [71, 85, 105],
};
const RE_MARCA = /(✅|🔍|⚠️|⚠|❌|☑️|☑)/u;

/** Deja solo lo que cabe en las letras estándar del PDF (WinAnsi). */
function paraPdf(s: string): string {
  return s
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[→⇒]/g, '->')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[  ]/g, ' ')
    .replace(/[^\u0000-ÿ€–—…•‰]/gu, '')
    .replace(/ {2,}/g, ' ');
}

interface Trozo {
  texto: string;
  negrita?: boolean;
  cursiva?: boolean;
  color?: Rgb;
  /** Referencia de página de un dato («#ver/N» de la ficha de pantalla): con anexo, enlace a esa página. */
  ver?: number;
  /** Enlace a una web (documento oficial, BDNS, BOE…). */
  url?: string;
}

/** Trozos de texto con su estilo a partir de los tokens de Markdown de una línea. */
export function trozosDe(tokens: any[], estilo: Omit<Trozo, 'texto'> = {}): Trozo[] {
  const out: Trozo[] = [];
  for (const t of tokens) {
    const e = { ...estilo, ...(t.type === 'strong' ? { negrita: true } : {}), ...(t.type === 'em' ? { cursiva: true } : {}) };
    // Enlaces internos de la ficha: el ancla de un dato es texto normal; «#ver/N» es la referencia de página
    if (t.type === 'link' && typeof t.href === 'string' && t.href.startsWith('#dato/')) out.push(...trozosDe(t.tokens ?? [{ type: 'text', text: t.text }], e));
    else if (t.type === 'link' && typeof t.href === 'string' && t.href.startsWith('#ver/'))
      out.push(...trozosDe(t.tokens ?? [{ type: 'text', text: t.text }], { ...e, cursiva: true, color: rgb(ACENTO), ver: Number(t.href.slice(5)) }));
    else if (t.type === 'link' && typeof t.href === 'string' && /^https?:\/\//.test(t.href))
      out.push(...trozosDe(t.tokens ?? [{ type: 'text', text: t.text }], { ...e, color: rgb(ACENTO), url: t.href }));
    else if (t.type === 'link') out.push({ texto: t.text, ...e, color: rgb(ACENTO) });
    else if (t.tokens?.length) out.push(...trozosDe(t.tokens, e));
    else out.push({ texto: t.text ?? t.raw ?? '', ...e });
  }
  return out;
}

/** Convierte las marcas en color: la marca colorea el texto que la sigue en su trozo o, si no hay, el trozo siguiente. */
export function aplicarMarcas(trozos: Trozo[]): Trozo[] {
  const out: Trozo[] = [];
  let pendiente: Rgb | null = null;
  for (const t of trozos) {
    const partes = t.texto.split(RE_MARCA);
    for (const p of partes) {
      if (MARCAS[p]) {
        pendiente = MARCAS[p];
        continue;
      }
      const limpio = paraPdf(p);
      if (!limpio) continue;
      if (pendiente && limpio.trim() && t.ver == null) {
        out.push({ ...t, texto: limpio, color: pendiente, negrita: true });
        // Una marca colorea su etiqueta y, si va en cursiva, la página que la sigue
        pendiente = t.cursiva ? pendiente : null;
        continue;
      }
      out.push({ ...t, texto: limpio, ...(pendiente && t.cursiva && t.ver == null ? { color: pendiente } : {}) });
    }
    if (!t.cursiva && t.texto.trim() && !RE_MARCA.test(t.texto)) pendiente = null;
  }
  // Al quitar un emoji quedan dos espacios seguidos, y al principio sobra el del icono decorativo
  const limpio: Trozo[] = [];
  for (const t of out) {
    const previo = limpio.length ? limpio[limpio.length - 1].texto : '';
    const texto = !limpio.length || /\s$/.test(previo) ? t.texto.replace(/^\s+/, '') : t.texto;
    if (texto) limpio.push({ ...t, texto });
  }
  return limpio;
}

export async function exportToPdf(markdown: string, filename = 'analisis_convocatoria.pdf', op: OpcionesPdf = {}): Promise<Blob> {
  const { titulo, aplicacion, pieBanda, piePagina } = textosDocumento(op.idioma, op.titulo, op.subtitulo);
  const logo = op.logo !== undefined ? op.logo : await cargarLogo(900);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  doc.setProperties({ title: paraPdf(titulo), subject: 'Análisis de convocatoria de ayudas', creator: `Analizador de ayudas y subvenciones · ${MARCA.nombre}` });
  const anchoPag = doc.internal.pageSize.getWidth();
  const altoPag = doc.internal.pageSize.getHeight();
  const mx = 16;
  const ancho = anchoPag - mx * 2;
  const ARRIBA = 26;
  const ABAJO = altoPag - 20;
  let y = ARRIBA;

  const sitio = (alto: number) => {
    if (y + alto > ABAJO) {
      doc.addPage();
      y = ARRIBA;
    }
  };
  const fuente = (t: Partial<Trozo>, tam: number) => {
    doc.setFont('helvetica', t.negrita && t.cursiva ? 'bolditalic' : t.negrita ? 'bold' : t.cursiva ? 'italic' : 'normal');
    doc.setFontSize(tam);
  };

  /** Escribe texto con estilos, partiendo renglones por palabras. `sangria` es el margen izquierdo extra. */
  const escribir = (trozos: Trozo[], tam: number, sangria = 0, color: Rgb = rgb(OSCURO)) => {
    const interlinea = tam * 0.48;
    const palabras: Trozo[] = [];
    for (const t of trozos) {
      const partes = t.texto.split(/(\s+)/);
      for (const p of partes) if (p) palabras.push({ ...t, texto: /\s/.test(p) ? ' ' : p });
    }
    const renglones: Trozo[][] = [[]];
    let x = 0;
    const max = ancho - sangria;
    for (const p of palabras) {
      fuente(p, tam);
      const w = doc.getTextWidth(p.texto);
      if (p.texto === ' ') {
        if (x > 0) {
          renglones[renglones.length - 1].push(p);
          x += w;
        }
        continue;
      }
      if (x > 0 && x + w > max) {
        const r = renglones[renglones.length - 1];
        while (r.length && r[r.length - 1].texto === ' ') r.pop();
        renglones.push([]);
        x = 0;
      }
      renglones[renglones.length - 1].push(p);
      x += w;
    }
    for (const r of renglones) {
      sitio(interlinea);
      let cx = mx + sangria;
      for (const p of r) {
        fuente(p, tam);
        doc.setTextColor(...(p.color ?? color));
        doc.text(p.texto, cx, y);
        const w = doc.getTextWidth(p.texto);
        // Enlace web: se pulsa sobre el propio texto
        if (p.url && p.texto.trim()) doc.link(cx, y - tam * 0.3528 * 0.85, w, tam * 0.3528 * 1.15, { url: p.url });
        // Dónde queda cada referencia de página, para enlazarla con el anexo
        if (p.ver != null) {
          const pagina = doc.getCurrentPageInfo().pageNumber;
          const ultima = referencias[referencias.length - 1];
          // Las palabras seguidas de una misma referencia forman un solo enlace por renglón
          if (ultima && ultima.ver === p.ver && ultima.pagina === pagina && Math.abs(ultima.x + ultima.w - cx) < 0.5 && Math.abs(ultima.y - (y - tam * 0.3528 * 0.85)) < 0.1) ultima.w += w;
          else referencias.push({ pagina, x: cx, y: y - tam * 0.3528 * 0.85, w, h: tam * 0.3528 * 1.15, ver: p.ver });
        }
        cx += w;
      }
      y += interlinea;
    }
  };
  const referencias: ReferenciaPdf[] = [];

  // ── Banda de título ──
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  const lineasTitulo = (doc.splitTextToSize(paraPdf(titulo), ancho - 12) as string[]).slice(0, 4);
  const altoBanda = 24 + (lineasTitulo.length - 1) * 6.2;
  doc.setFillColor(...rgb(ACENTO_OSCURO));
  doc.roundedRect(mx, y, ancho, altoBanda, 2.5, 2.5, 'F');
  doc.setFontSize(7.5);
  doc.setTextColor(...rgb(ACENTO_SUAVE));
  doc.setCharSpace(0.4);
  doc.text(aplicacion, mx + 6, y + 7.5);
  doc.setCharSpace(0);
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text(lineasTitulo, mx + 6, y + 14.5, { lineHeightFactor: 1.25 });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...rgb(ACENTO_SUAVE));
  doc.text(paraPdf(pieBanda), mx + 6, y + altoBanda - 4.5);
  y += altoBanda + 9;
  const conAnexo = !!op.anexo?.fuentes.some((f) => f.tipo === 'pdf' && f.base64);
  if (conAnexo) {
    const gl = op.idioma === 'gallego';
    escribir(
      [
        {
          texto: gl
            ? 'Os documentos analizados van ao final, como anexo. Preme unha referencia de páxina en cor para ir a ela: a frase citada aparece resaltada en amarelo.'
            : 'Los documentos analizados van al final, como anexo. Pulsa una referencia de página en color para ir a ella: la frase citada aparece resaltada en amarillo.',
          cursiva: true,
          color: rgb(GRIS),
        },
      ],
      8.5
    );
    y += 3;
  }

  // ── Cuerpo ──
  const lista = (l: any, nivel: number) => {
    for (const item of l.items) {
      const partes: any[] = item.tokens || [{ type: 'text', text: item.text }];
      const sangria = 4 + nivel * 6;
      sitio(5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...rgb(nivel ? GRIS : ACENTO_OSCURO));
      doc.text(nivel ? '–' : '•', mx + sangria - 3.5, y);
      escribir(aplicarMarcas(trozosDe(partes.filter((p) => p.type !== 'list' && p.type !== 'space'))), 9, sangria);
      y += 0.8;
      partes.filter((p) => p.type === 'list').forEach((sub) => lista(sub, nivel + 1));
    }
  };

  for (const t of marked.lexer(markdown) as any[]) {
    if (t.type === 'heading') {
      const texto = paraPdf(t.text.replace(/\*\*/g, '')).trim();
      if (/^PARTE [BC]/i.test(texto) && y > ARRIBA + 1) {
        doc.addPage();
        y = ARRIBA;
      }
      sitio(14);
      y += 3;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(t.depth <= 2 ? 12 : 10);
      doc.setTextColor(...rgb(t.depth <= 2 ? ACENTO_OSCURO : OSCURO));
      doc.text(texto, mx, y);
      y += 2.2;
      if (t.depth <= 2) {
        doc.setDrawColor(...rgb(ACENTO));
        doc.setLineWidth(0.4);
        doc.line(mx, y, mx + ancho, y);
      }
      y += 6;
    } else if (t.type === 'paragraph') {
      escribir(aplicarMarcas(trozosDe(t.tokens ?? [{ type: 'text', text: t.text }])), 9.5);
      y += 2.2;
    } else if (t.type === 'list') {
      lista(t, 0);
      y += 2;
    } else if (t.type === 'table') {
      const celda = (c: any) => aplicarMarcas(trozosDe(c.tokens ?? [{ type: 'text', text: c.text }])).map((x) => x.texto).join('').trim();
      sitio(20);
      autoTable(doc, {
        startY: y,
        head: [t.header.map(celda)],
        body: t.rows.map((f: any[]) => f.map(celda)),
        margin: { top: ARRIBA, bottom: 22, left: mx, right: mx },
        styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.2, textColor: rgb(OSCURO), lineColor: [226, 232, 240], lineWidth: 0.2, valign: 'top' },
        headStyles: { fillColor: rgb(ACENTO_OSCURO), textColor: [255, 255, 255], fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        // Tabla de puntuación (criterio, peso, puntos, justificación) o tabla de dos columnas (concepto y dato)
        columnStyles:
          t.header.length >= 4
            ? { 0: { cellWidth: 46, fontStyle: 'bold' }, 1: { cellWidth: 15, halign: 'center' }, 2: { cellWidth: 15, halign: 'center' } }
            : { 0: { cellWidth: 52, fontStyle: 'bold' } },
      });
      y = ((doc as any).lastAutoTable?.finalY ?? y + 20) + 6;
    } else if (t.type === 'blockquote') {
      escribir(aplicarMarcas(trozosDe(t.tokens?.[0]?.tokens ?? [{ type: 'text', text: t.text }])), 9, 4, rgb(ACENTO_OSCURO));
      y += 2;
    }
    // hr: las partes ya empiezan en página nueva; space: nada
  }

  // ── Cabecera y pie en todas las páginas ──
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    if (logo) {
      const alto = 7;
      // Con alias, el logotipo se guarda una sola vez aunque salga en todas las páginas
      doc.addImage(logo.bytes, 'PNG', mx, 9, alto / logo.proporcion, alto, 'logo', 'FAST');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(...rgb(ACENTO));
      doc.text(MARCA.nombre, mx, 14);
    }
    doc.setDrawColor(220, 226, 223);
    doc.setLineWidth(0.35);
    doc.line(mx, 18.5, anchoPag - mx, 18.5);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(mx, altoPag - 13, anchoPag - mx, altoPag - 13);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(...rgb(GRIS));
    doc.text(`${piePagina} ${p} de ${total}`, anchoPag / 2, altoPag - 8.5, { align: 'center' });
  }

  let blob: Blob;
  if (conAnexo && op.anexo) {
    // pdf-lib solo se descarga si hay anexo
    const { unirAnexo } = await import('./anexoPdf');
    const bytes = await unirAnexo(doc.output('arraybuffer'), { referencias, anchoMm: anchoPag, altoMm: altoPag }, op.anexo, op.idioma ?? 'castellano');
    blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
    if (op.descargar !== false) {
      const { saveAs } = await import('file-saver');
      saveAs(blob, filename);
    }
    return blob;
  }
  blob = doc.output('blob');
  if (op.descargar !== false) doc.save(filename);
  return blob;
}

export type { ReferenciaPdf };
