// Ficha en Word con el diseño de los informes de MencIA Licita: logotipo rojo en la cabecera, banda de título
// en rojo oscuro con el logotipo blanco, títulos con filete rojo, tablas con cabecera roja y pie con «Página X de Y».
import {
  AlignmentType,
  BorderStyle,
  Document,
  ExternalHyperlink,
  Footer,
  Header,
  HeadingLevel,
  ImageRun,
  Packer,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  convertMillimetersToTwip,
} from 'docx';
import { saveAs } from 'file-saver';
import { marked } from 'marked';

import { GRIS, OSCURO, ROJO, ROJO_OSCURO, ROSA_SUAVE, logoMencia, textosDocumento, type Logo } from './marca';

const FUENTE = 'Arial';
const SIN_BORDE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };

export interface OpcionesWord {
  /** Nombre de la convocatoria, para la banda de título. */
  titulo?: string;
  idioma?: 'castellano' | 'gallego';
  /** Logotipo de la cabecera ya convertido a PNG (en el navegador se carga solo; null = sin logotipo). */
  logo?: Logo | null;
  /** false: solo devuelve el documento, sin descargarlo. */
  descargar?: boolean;
  /** Texto de la banda bajo el título (p. ej. «Resumen para decisión»). */
  subtitulo?: string;
}

type Formato = { bold?: boolean; italics?: boolean; color?: string; size?: number };

/** Texto con negritas, cursivas y enlaces de un bloque de Markdown. Los enlaces web son hipervínculos de Word. */
function trozos(tokens: any[], f: Formato = {}): Array<TextRun | ExternalHyperlink> {
  const runs: Array<TextRun | ExternalHyperlink> = [];
  for (const t of tokens) {
    const g = { ...f, ...(t.type === 'strong' ? { bold: true } : {}), ...(t.type === 'em' ? { italics: true, color: f.color ?? GRIS } : {}) };
    if (t.type === 'link' && /^https?:\/\//.test(t.href ?? ''))
      runs.push(new ExternalHyperlink({ link: t.href, children: [new TextRun({ text: t.text, font: FUENTE, ...g, color: ROJO, underline: {} })] }));
    else if (t.type === 'link') runs.push(new TextRun({ text: t.text, font: FUENTE, ...g, color: ROJO }));
    else if (t.tokens?.length) runs.push(...trozos(t.tokens, g));
    else if (t.type === 'br') runs.push(new TextRun({ break: 1 }));
    else runs.push(new TextRun({ text: t.text ?? t.raw ?? '', font: FUENTE, ...g }));
  }
  return runs;
}

const celdaBorde = { style: BorderStyle.SINGLE, size: 4, color: 'E2E8F0' };

function tabla(t: any): Table {
  const filas: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: t.header.map(
        (c: any) =>
          new TableCell({
            shading: { fill: ROJO_OSCURO, type: ShadingType.CLEAR, color: 'auto' },
            margins: { top: 80, bottom: 80, left: 100, right: 100 },
            borders: { top: celdaBorde, bottom: celdaBorde, left: celdaBorde, right: celdaBorde },
            children: [new Paragraph({ children: [new TextRun({ text: c.text, bold: true, color: 'FFFFFF', size: 18, font: FUENTE })] })],
          })
      ),
    }),
    ...t.rows.map(
      (fila: any[], i: number) =>
        new TableRow({
          children: fila.map(
            (c: any) =>
              new TableCell({
                shading: { fill: i % 2 ? 'F8FAFC' : 'FFFFFF', type: ShadingType.CLEAR, color: 'auto' },
                margins: { top: 80, bottom: 80, left: 100, right: 100 },
                borders: { top: celdaBorde, bottom: celdaBorde, left: celdaBorde, right: celdaBorde },
                children: [new Paragraph({ children: trozos(c.tokens ?? [{ type: 'text', text: c.text }], { size: 18 }) })],
              })
          ),
        })
    ),
  ];
  return new Table({ rows: filas, width: { size: 100, type: WidthType.PERCENTAGE } });
}

/** Cuerpo del documento a partir del Markdown de la ficha. */
export function cuerpoDocx(markdown: string): Array<Paragraph | Table> {
  const salida: Array<Paragraph | Table> = [];
  const lista = (l: any, nivel: number) => {
    for (const item of l.items) {
      const partes: any[] = item.tokens || [{ type: 'text', text: item.text }];
      salida.push(
        new Paragraph({
          children: trozos(partes.filter((p) => p.type !== 'list' && p.type !== 'space')),
          bullet: { level: Math.min(nivel, 8) },
          spacing: { after: 80 },
        })
      );
      partes.filter((p) => p.type === 'list').forEach((sub) => lista(sub, nivel + 1));
    }
  };
  for (const t of marked.lexer(markdown) as any[]) {
    if (t.type === 'heading') {
      const texto = t.text.replace(/\*\*/g, '');
      salida.push(
        new Paragraph({
          heading: t.depth <= 2 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
          pageBreakBefore: /^PARTE [BC]/i.test(texto),
          spacing: { before: 320, after: 140 },
          children: [new TextRun({ text: texto, bold: true, size: t.depth <= 2 ? 24 : 21, color: t.depth <= 2 ? ROJO_OSCURO : OSCURO, font: FUENTE })],
          ...(t.depth <= 2 ? { border: { bottom: { color: ROJO, space: 4, style: BorderStyle.SINGLE, size: 6 } } } : {}),
        })
      );
    } else if (t.type === 'paragraph') {
      salida.push(new Paragraph({ children: trozos(t.tokens ?? [{ type: 'text', text: t.text }]), spacing: { after: 120 } }));
    } else if (t.type === 'list') {
      lista(t, 0);
      salida.push(new Paragraph({ spacing: { after: 80 } }));
    } else if (t.type === 'table') {
      salida.push(tabla(t));
      salida.push(new Paragraph({ spacing: { after: 160 } }));
    } else if (t.type === 'blockquote') {
      salida.push(
        new Paragraph({
          children: trozos(t.tokens?.[0]?.tokens ?? [{ type: 'text', text: t.text }], { color: ROJO_OSCURO }),
          spacing: { before: 140, after: 140 },
          indent: { left: convertMillimetersToTwip(5), right: convertMillimetersToTwip(5) },
          border: { left: { color: ROJO, style: BorderStyle.SINGLE, size: 24, space: 10 } },
        })
      );
    } else if (t.type === 'hr') {
      // Las partes ya empiezan en página nueva: el filete sobra
    } else if (t.type !== 'space') {
      salida.push(new Paragraph({ children: [new TextRun({ text: t.raw ?? '', font: FUENTE })], spacing: { after: 120 } }));
    }
  }
  return salida;
}

/** Banda de título: recuadro rojo oscuro con el nombre de la aplicación y la convocatoria (el logotipo va solo en la cabecera). */
function banda(titulo: string, pie: string, aplicacion: string): Table {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            shading: { fill: ROJO_OSCURO, type: ShadingType.CLEAR, color: 'auto' },
            margins: { top: 260, bottom: 260, left: 300, right: 300 },
            borders: { top: SIN_BORDE, bottom: SIN_BORDE, left: SIN_BORDE, right: SIN_BORDE },
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [new TextRun({ text: aplicacion, bold: true, size: 16, color: ROSA_SUAVE, font: FUENTE, characterSpacing: 20 })],
              }),
              new Paragraph({ spacing: { after: 100 }, children: [new TextRun({ text: titulo, bold: true, size: 30, color: 'FFFFFF', font: FUENTE })] }),
              new Paragraph({ children: [new TextRun({ text: pie, size: 17, color: ROSA_SUAVE, font: FUENTE })] }),
            ],
          }),
        ],
      }),
    ],
  });
}

export async function exportToDocx(markdown: string, filename = 'analisis_convocatoria.docx', op: OpcionesWord = {}) {
  const { gl, titulo, aplicacion, pieBanda: pie, piePagina } = textosDocumento(op.idioma, op.titulo, op.subtitulo);
  const logo = op.logo !== undefined ? op.logo : await logoMencia();
  const altoCabecera = 22;

  const doc = new Document({
    title: titulo,
    subject: gl ? 'Análise de convocatoria de axudas' : 'Análisis de convocatoria de ayudas',
    creator: 'Analizador de ayudas y subvenciones · MencIA · Diputación de Lugo',
    styles: { default: { document: { run: { font: FUENTE, size: 21, color: OSCURO }, paragraph: { spacing: { line: 276 } } } } },
    sections: [
      {
        properties: {
          page: {
            margin: { top: convertMillimetersToTwip(24), bottom: convertMillimetersToTwip(24), left: convertMillimetersToTwip(22), right: convertMillimetersToTwip(22) },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: { bottom: { color: 'DCE2DF', space: 6, style: BorderStyle.SINGLE, size: 6 } },
                children: [
                  // Solo el logotipo de MencIA (ya dice «Deputación de Lugo»)
                  logo
                    ? new ImageRun({ type: 'png', data: logo.bytes, transformation: { width: Math.round(altoCabecera / logo.proporcion), height: altoCabecera }, altText: { name: 'MencIA', title: 'MencIA', description: 'MencIA, Estratexia de Intelixencia Artificial da Deputación de Lugo' } })
                    : new TextRun({ text: 'MencIA', bold: true, color: ROJO, size: 22, font: FUENTE }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `${piePagina} `, size: 16, color: GRIS, italics: true, font: FUENTE }),
                  new TextRun({ children: [PageNumber.CURRENT, gl ? ' de ' : ' de ', PageNumber.TOTAL_PAGES], size: 16, color: GRIS, bold: true, font: FUENTE }),
                ],
              }),
            ],
          }),
        },
        children: [banda(titulo, pie, aplicacion), new Paragraph({ spacing: { after: 200 } }), ...cuerpoDocx(markdown)],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  if (op.descargar !== false) saveAs(blob, filename);
  return blob;
}
