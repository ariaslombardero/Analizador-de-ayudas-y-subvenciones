import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
} from 'docx';
import { saveAs } from 'file-saver';
import { marked } from 'marked';

const institutionalColor = 'DA291C'; // Red from MencIA

export const exportToDocx = async (markdownText: string, filename: string = 'analisis_convocatoria.docx') => {
  const tokens = marked.lexer(markdownText);
  const docElements: any[] = [];

  // Add a neat title
  docElements.push(
    new Paragraph({
      text: 'Análisis de Convocatoria',
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      spacing: { after: 400 },
    })
  );

  const processTextTokens = (tokens: any[], format: any = {}): TextRun[] => {
    const runs: TextRun[] = [];
    tokens.forEach((token) => {
      const currentFormat = { ...format };
      if (token.type === 'strong') currentFormat.bold = true;
      if (token.type === 'em') currentFormat.italics = true;

      // Si el token tiene subtokens (ej. bloque de texto, strong, em con cosas anidadas)
      if (token.tokens && token.tokens.length > 0) {
        runs.push(...processTextTokens(token.tokens, currentFormat));
      } else if (token.type === 'strong' || token.type === 'em') {
        runs.push(new TextRun({ text: token.text, ...currentFormat }));
      } else if (token.type === 'link') {
        runs.push(new TextRun({ text: `${token.text} (${token.href})`, color: '0563C1', ...currentFormat }));
      } else if (token.type === 'text' || token.type === 'escape' || token.type === 'html') {
        // Usa token.text porque token.raw contiene caracteres markdown si este texto era parte de algo raw
        runs.push(new TextRun({ text: token.text || token.raw, ...currentFormat }));
      } else {
        runs.push(new TextRun({ text: token.text || token.raw || '', ...currentFormat }));
      }
    });
    return runs;
  };

  for (const token of tokens) {
    if (token.type === 'heading') {
      const headingLevel =
        token.depth === 1
          ? HeadingLevel.HEADING_1
          : token.depth === 2
          ? HeadingLevel.HEADING_2
          : token.depth === 3
          ? HeadingLevel.HEADING_3
          : HeadingLevel.HEADING_4;

      docElements.push(
        new Paragraph({
          children: [new TextRun({ text: token.text, color: token.depth === 2 ? institutionalColor : undefined })],
          heading: headingLevel,
          spacing: { before: 400, after: 200 },
          pageBreakBefore: token.text.toUpperCase().includes('PARTE B'),
        })
      );
    } else if (token.type === 'paragraph') {
      docElements.push(
        new Paragraph({
          children: processTextTokens(token.tokens || [{ type: 'text', text: token.text }]),
          spacing: { after: 200 },
        })
      );
    } else if (token.type === 'list') {
      token.items.forEach((item: any) => {
        docElements.push(
          new Paragraph({
            children: processTextTokens(item.tokens || [{ type: 'text', text: item.text }]),
            bullet: { level: 0 },
            spacing: { after: 100 },
          })
        );
      });
      docElements.push(new Paragraph({ spacing: { after: 200 } })); // extra space after list
    } else if (token.type === 'table') {
      const tableRows: TableRow[] = [];

      // Headers
      if (token.header && token.header.length > 0) {
        tableRows.push(
          new TableRow({
            children: token.header.map(
              (cell: any) =>
                new TableCell({
                  children: [
                    new Paragraph({
                      children: [new TextRun({ text: cell.text, bold: true, color: 'FFFFFF' })],
                      alignment: AlignmentType.CENTER,
                    }),
                  ],
                  shading: { fill: institutionalColor },
                  margins: { top: 100, bottom: 100, left: 100, right: 100 },
                  borders: getTableBorders(),
                })
            ),
          })
        );
      }

      // Rows
      if (token.rows && token.rows.length > 0) {
        token.rows.forEach((row: any[]) => {
          tableRows.push(
            new TableRow({
              children: row.map(
                (cell: any) =>
                  new TableCell({
                    children: [
                      new Paragraph({
                        children: processTextTokens(cell.tokens || [{ type: 'text', text: cell.text }]),
                      }),
                    ],
                    margins: { top: 100, bottom: 100, left: 100, right: 100 },
                    borders: getTableBorders(),
                  })
              ),
            })
          );
        });
      }

      docElements.push(
        new Table({
          rows: tableRows,
          width: { size: 100, type: WidthType.PERCENTAGE },
        })
      );
      docElements.push(new Paragraph({ spacing: { before: 200, after: 200 } }));
    } else if (token.type === 'space') {
      // Ignorar espacio vacío grande
    } else if (token.type === 'blockquote') {
         docElements.push(
             new Paragraph({
                 children: processTextTokens(token.tokens || [{ type: 'text', text: token.text }]),
                 spacing: { before: 100, after: 100 },
                 indent: { left: 720 },
                 border: { left: { color: institutionalColor, size: 20, space: 10, style: BorderStyle.SINGLE } }
             })
         );
    } else {
        // Fallback for other elements
        docElements.push(
            new Paragraph({
              text: token.raw || '',
              spacing: { after: 200 },
            })
          );
    }
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: docElements,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  saveAs(blob, filename);
};

function getTableBorders() {
    return {
        top: { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' },
        bottom: { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' },
        left: { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' },
        right: { style: BorderStyle.SINGLE, size: 1, color: 'CCCCCC' },
    };
}
