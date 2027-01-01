import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { LOGO_SP_BASE64 } from '../../data/logoSp';
import { escapeHtml } from '../../lib/escapeHtml';
import { AdaptedSeducDocument, FullAdaptationBundle, SeducDocumentType } from './types';

const DOC_THEME: Record<SeducDocumentType, { primaryHex: string; lightHex: string; borderHex: string }> = {
  'guia-aprendizagem': { primaryHex: '1E3A8A', lightHex: 'EFF6FF', borderHex: '93C5FD' },
  recomposicao: { primaryHex: '9A3412', lightHex: 'FFF7ED', borderHex: 'FDBA74' },
  'guia-aprendizagem-pei': { primaryHex: '065F46', lightHex: 'ECFDF5', borderHex: '6EE7B7' },
  'pei-colaborativo': { primaryHex: '5B21B6', lightHex: 'F5F3FF', borderHex: 'C4B5FD' },
};

function escapeMdCell(cell: string): string {
  return String(cell || '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n+/g, '<br>')
    .trim();
}

export function renderAdaptedDocumentToMarkdown(doc: AdaptedSeducDocument): string {
  const lines: string[] = [];

  lines.push(`# ${doc.documentLabel}`);
  lines.push(`**${doc.subtitle}**`);
  lines.push('');
  lines.push(`> **Fundamentação:** ${doc.legalBasis}`);
  lines.push('');
  lines.push('## Identificação');
  lines.push('');
  lines.push('| Campo | Informação |');
  lines.push('| :--- | :--- |');
  for (const [k, v] of Object.entries(doc.identification)) {
    lines.push(`| **${escapeMdCell(k)}** | ${escapeMdCell(v)} |`);
  }
  lines.push('');

  if (doc.alignmentSummary.notes.length > 0) {
    lines.push('## Diagnóstico de Alinhamento ao Escopo-Sequência');
    lines.push('');
    for (const note of doc.alignmentSummary.notes) {
      lines.push(`- ${note}`);
    }
    lines.push('');
  }

  for (const section of doc.sections) {
    lines.push(`## ${section.title}`);
    lines.push('');

    if (section.paragraphs) {
      for (const p of section.paragraphs) {
        lines.push(p);
        lines.push('');
      }
    }

    if (section.bullets && section.bullets.length > 0) {
      for (const b of section.bullets) {
        lines.push(`- ${b}`);
      }
      lines.push('');
    }

    if (section.table) {
      if (section.table.title) {
        lines.push(`### ${section.table.title}`);
        lines.push('');
      }
      const headers = section.table.headers;
      lines.push(`| ${headers.map(escapeMdCell).join(' | ')} |`);
      lines.push(`| ${headers.map(() => ':---').join(' | ')} |`);
      for (const row of section.table.rows) {
        const padded = headers.map((_, idx) => escapeMdCell(row[idx] || ''));
        lines.push(`| ${padded.join(' | ')} |`);
      }
      lines.push('');
    }
  }

  lines.push('---');
  lines.push(
    `_Gerado automaticamente em ${new Date(doc.generatedAt).toLocaleString('pt-BR')} a partir de \`${doc.sourceSummary.fileName}\` (${doc.sourceSummary.scopeLessonsCount} aula(s) do Escopo-Sequência)._`
  );

  return lines.join('\n');
}

export function renderAdaptedDocumentToHtml(doc: AdaptedSeducDocument): string {
  const theme = DOC_THEME[doc.documentType];
  const primary = `#${theme.primaryHex}`;
  const light = `#${theme.lightHex}`;
  const border = `#${theme.borderHex}`;

  const idRowsHtml = Object.entries(doc.identification)
    .map(
      ([label, value]) => `
        <tr>
          <td width="30%" style="width: 30%; border: 1pt solid #cbd5e1; padding: 6pt 8pt; background-color: ${light}; color: ${primary}; font-weight: bold; vertical-align: top;">${escapeHtml(label)}</td>
          <td width="70%" style="width: 70%; border: 1pt solid #cbd5e1; padding: 6pt 8pt; color: #1e293b; vertical-align: top;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  const sectionsHtml = doc.sections
    .map((section) => {
      const paragraphsHtml = (section.paragraphs || [])
        .map(
          (p) =>
            `<p style="margin: 0 0 8pt 0; text-align: justify; line-height: 1.45; color: #1e293b;">${escapeHtml(p).replace(/\n/g, '<br/>')}</p>`
        )
        .join('');

      const bulletsHtml =
        section.bullets && section.bullets.length > 0
          ? `<ul style="margin: 4pt 0 10pt 18pt; padding: 0; color: #1e293b;">${section.bullets
              .map((b) => `<li style="margin-bottom: 4pt; line-height: 1.4;">${escapeHtml(b)}</li>`)
              .join('')}</ul>`
          : '';

      let tableHtml = '';
      if (section.table) {
        const colCount = section.table.headers.length || 1;
        const pct = `${(100 / colCount).toFixed(2)}%`;
        const colGroup = `<colgroup>${section.table.headers
          .map(() => `<col width="${pct}" style="width: ${pct};">`)
          .join('')}</colgroup>`;
        const thead = `<thead><tr style="background-color: ${primary}; color: #ffffff;">${section.table.headers
          .map(
            (h) =>
              `<th width="${pct}" style="width: ${pct}; border: 1pt solid ${primary}; padding: 6pt 7pt; text-align: left; font-weight: bold; font-size: 9.5pt;">${escapeHtml(h)}</th>`
          )
          .join('')}</tr></thead>`;
        const tbody = `<tbody>${section.table.rows
          .map((row, rowIdx) => {
            const bg = rowIdx % 2 === 0 ? '#ffffff' : '#f8fafc';
            return `<tr style="background-color: ${bg}; page-break-inside: avoid;">${section.table!.headers
              .map(
                (_, colIdx) =>
                  `<td width="${pct}" style="width: ${pct}; border: 1pt solid #cbd5e1; padding: 6pt 7pt; vertical-align: top; font-size: 9.5pt; color: #1e293b; word-wrap: break-word; overflow-wrap: break-word;">${escapeHtml(
                    row[colIdx] || ''
                  ).replace(/\n/g, '<br/>')}</td>`
              )
              .join('')}</tr>`;
          })
          .join('')}</tbody>`;

        tableHtml = `
          ${section.table.title ? `<p style="margin: 6pt 0 4pt 0; font-weight: bold; font-size: 10pt; color: ${primary};">${escapeHtml(section.table.title)}</p>` : ''}
          <table border="1" width="100%" style="width: 100%; border-collapse: collapse; margin: 4pt 0 12pt 0; border: 1pt solid ${primary}; table-layout: fixed; mso-table-layout-alt: fixed; mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
            ${colGroup}
            ${thead}
            ${tbody}
          </table>`;
      }

      return `
        <section style="margin-bottom: 16pt; page-break-inside: avoid;">
          <div style="border-left: 4pt solid ${primary}; padding-left: 8pt; margin-bottom: 6pt; background-color: ${light}; padding-top: 4pt; padding-bottom: 4pt;">
            <h2 style="margin: 0; font-size: 11.5pt; font-weight: bold; color: ${primary}; text-transform: uppercase;">${escapeHtml(section.title)}</h2>
          </div>
          ${paragraphsHtml}
          ${bulletsHtml}
          ${tableHtml}
        </section>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.documentLabel)} — ${escapeHtml(doc.subtitle)}</title>
  <style>
    @page Section1 {
      size: 21.0cm 29.7cm;
      margin: 1.5cm;
    }
    div.Section1 { page: Section1; }
    body {
      font-family: Cambria, 'Cambria Math', Georgia, serif;
      font-size: 10.5pt;
      color: #1e293b;
      margin: 0 auto;
      padding: 18pt;
      max-width: 21cm;
      background-color: #ffffff;
    }
  </style>
</head>
<body>
  <div class="Section1">
    <table border="0" width="100%" style="width: 100%; border-collapse: collapse; margin-bottom: 14pt; border-bottom: 2pt solid ${primary};">
      <tr>
        <td width="130" style="width: 130px; vertical-align: middle; padding-bottom: 8pt;">
          <img src="${LOGO_SP_BASE64}" alt="Governo do Estado de São Paulo" style="width: 120px; height: auto; display: block;" />
        </td>
        <td style="vertical-align: middle; text-align: center; padding-bottom: 8pt;">
          <div style="font-size: 9pt; font-weight: bold; color: #475569; letter-spacing: 0.5pt;">GOVERNO DO ESTADO DE SÃO PAULO</div>
          <div style="font-size: 10pt; font-weight: bold; color: #0f172a; margin-top: 2pt;">SECRETARIA DA EDUCAÇÃO DO ESTADO DE SÃO PAULO — SEDUC-SP</div>
          <h1 style="margin: 5pt 0 3pt 0; font-size: 13.5pt; font-weight: bold; color: ${primary}; text-transform: uppercase;">${escapeHtml(doc.documentLabel)}</h1>
          <div style="font-size: 9.5pt; color: #334155; background-color: ${light}; border: 1pt solid ${border}; display: inline-block; padding: 2pt 10pt; border-radius: 4pt;">${escapeHtml(doc.subtitle)}</div>
        </td>
        ${
          doc.documentType === 'guia-aprendizagem' || doc.documentType === 'guia-aprendizagem-pei'
            ? `<td width="110" style="width: 110px; vertical-align: middle; text-align: center; padding-bottom: 8pt;">
                 <div style="border: 1pt dashed ${border}; padding: 8pt 4pt; font-size: 7.5pt; color: #475569; background-color: ${light}; border-radius: 4pt;">Inserir símbolo<br/>da unidade<br/>de ensino</div>
               </td>`
            : ''
        }
      </tr>
    </table>

    <table border="1" width="100%" style="width: 100%; border-collapse: collapse; margin-bottom: 16pt; border: 1.5pt solid ${primary}; table-layout: fixed; mso-table-layout-alt: fixed; mso-table-lspace: 0pt; mso-table-rspace: 0pt;">
      <colgroup>
        <col width="30%" style="width: 30%;">
        <col width="70%" style="width: 70%;">
      </colgroup>
      <tbody>
        ${idRowsHtml}
      </tbody>
    </table>

    ${sectionsHtml}

    <footer style="margin-top: 18pt; padding-top: 8pt; border-top: 1pt solid #cbd5e1; font-size: 8.5pt; color: #64748b; text-align: center;">
      Documento adaptado ao Escopo-Sequência Oficial SEDUC-SP • Origem: ${escapeHtml(doc.sourceSummary.fileName)} • Aulas no Escopo: ${doc.sourceSummary.scopeLessonsCount} • Gerado em ${escapeHtml(new Date(doc.generatedAt).toLocaleDateString('pt-BR'))}
    </footer>
  </div>
</body>
</html>`;
}

function makeDocxBorders(colorHex: string) {
  return {
    top: { style: BorderStyle.SINGLE, size: 4, color: colorHex },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: colorHex },
    left: { style: BorderStyle.SINGLE, size: 4, color: colorHex },
    right: { style: BorderStyle.SINGLE, size: 4, color: colorHex },
  };
}

function makeDocxCell(
  text: string,
  opts: {
    bold?: boolean;
    fill?: string;
    color?: string;
    widthPct?: number;
    borderColor?: string;
    sizeHalfPt?: number;
  } = {}
): TableCell {
  const lines = String(text || '').split(/\r?\n/);
  return new TableCell({
    width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill, color: 'auto' } : undefined,
    borders: makeDocxBorders(opts.borderColor || 'CBD5E1'),
    margins: { top: 80, bottom: 80, left: 100, right: 100 },
    children: lines.map(
      (line) =>
        new Paragraph({
          spacing: { after: 40 },
          children: [
            new TextRun({
              text: line,
              bold: opts.bold ?? false,
              font: 'Calibri',
              size: opts.sizeHalfPt ?? 19,
              color: opts.color || '1E293B',
            }),
          ],
        })
    ),
  });
}

export async function renderAdaptedDocumentToDocxBuffer(doc: AdaptedSeducDocument): Promise<Buffer> {
  const theme = DOC_THEME[doc.documentType];
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 40 },
      children: [
        new TextRun({
          text: 'GOVERNO DO ESTADO DE SÃO PAULO — SECRETARIA DA EDUCAÇÃO (SEDUC-SP)',
          bold: true,
          font: 'Calibri',
          size: 20,
          color: '475569',
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: doc.documentLabel.toUpperCase(),
          bold: true,
          font: 'Calibri',
          size: 28,
          color: theme.primaryHex,
        }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: doc.subtitle,
          italics: true,
          font: 'Calibri',
          size: 21,
          color: '334155',
        }),
      ],
    }),
    ...(doc.documentType === 'guia-aprendizagem' || doc.documentType === 'guia-aprendizagem-pei'
      ? [
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 80 },
            children: [
              new TextRun({
                text: '[Símbolo da Unidade de Ensino — canto superior direito]',
                italics: true,
                font: 'Calibri',
                size: 16,
                color: '64748B',
              }),
            ],
          }),
        ]
      : []),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      layout: TableLayoutType.FIXED,
      rows: Object.entries(doc.identification).map(
        ([label, value]) =>
          new TableRow({
            children: [
              makeDocxCell(label, {
                bold: true,
                fill: theme.lightHex,
                color: theme.primaryHex,
                widthPct: 30,
                borderColor: theme.borderHex,
              }),
              makeDocxCell(value, {
                widthPct: 70,
                borderColor: theme.borderHex,
              }),
            ],
          })
      ),
    }),
    new Paragraph({ spacing: { after: 140 }, children: [] }),
  ];

  for (const section of doc.sections) {
    children.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_2,
        spacing: { before: 180, after: 80 },
        shading: { type: ShadingType.CLEAR, fill: theme.lightHex, color: 'auto' },
        children: [
          new TextRun({
            text: section.title,
            bold: true,
            font: 'Calibri',
            size: 23,
            color: theme.primaryHex,
          }),
        ],
      })
    );

    if (section.paragraphs) {
      for (const p of section.paragraphs) {
        children.push(
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 90 },
            children: [
              new TextRun({
                text: p,
                font: 'Calibri',
                size: 20,
                color: '1E293B',
              }),
            ],
          })
        );
      }
    }

    if (section.bullets) {
      for (const bullet of section.bullets) {
        children.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 55 },
            children: [
              new TextRun({
                text: bullet,
                font: 'Calibri',
                size: 20,
                color: '1E293B',
              }),
            ],
          })
        );
      }
    }

    if (section.table) {
      if (section.table.title) {
        children.push(
          new Paragraph({
            spacing: { before: 60, after: 60 },
            children: [
              new TextRun({
                text: section.table.title,
                bold: true,
                font: 'Calibri',
                size: 20,
                color: theme.primaryHex,
              }),
            ],
          })
        );
      }

      const colCount = section.table.headers.length || 1;
      const colPct = Math.floor(100 / colCount);

      const headerRow = new TableRow({
        tableHeader: true,
        children: section.table.headers.map((header) =>
          makeDocxCell(header, {
            bold: true,
            fill: theme.primaryHex,
            color: 'FFFFFF',
            widthPct: colPct,
            borderColor: theme.primaryHex,
            sizeHalfPt: 18,
          })
        ),
      });

      const bodyRows = section.table.rows.map(
        (row, rowIdx) =>
          new TableRow({
            children: section.table!.headers.map((_, colIdx) =>
              makeDocxCell(row[colIdx] || '', {
                fill: rowIdx % 2 === 1 ? 'F8FAFC' : undefined,
                widthPct: colPct,
                borderColor: 'CBD5E1',
                sizeHalfPt: 18,
              })
            ),
          })
      );

      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          layout: TableLayoutType.FIXED,
          rows: [headerRow, ...bodyRows],
        })
      );
      children.push(new Paragraph({ spacing: { after: 100 }, children: [] }));
    }
  }

  const docxDoc = new DocxDocument({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 850, bottom: 850, left: 850, right: 850 },
          },
        },
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(docxDoc));
}

export function renderBundleToJson(bundle: FullAdaptationBundle): string {
  const compactExtraction = {
    sourcePath: bundle.extraction.sourcePath,
    fileName: bundle.extraction.fileName,
    fileType: bundle.extraction.fileType,
    charCount: bundle.extraction.charCount,
    tablesCount: bundle.extraction.tables.length,
    sectionsCount: bundle.extraction.sections.length,
    placeholdersFound: bundle.extraction.placeholdersFound,
    metadata: bundle.extraction.metadata,
    pedagogical: bundle.extraction.pedagogical,
    warnings: bundle.extraction.warnings,
  };

  const compactScope = {
    disciplina: bundle.scopeMatch.disciplina,
    categoria: bundle.scopeMatch.categoria,
    segmento: bundle.scopeMatch.segmento,
    serie: bundle.scopeMatch.serie,
    bimestre: bundle.scopeMatch.bimestre,
    bimestresIncluidos: bundle.scopeMatch.bimestresIncluidos,
    anoLetivo: bundle.scopeMatch.anoLetivo,
    anoLetivoFonte: bundle.scopeMatch.anoLetivoFonte,
    totalAulas: bundle.scopeMatch.totalAulas,
    uniqueSkillCodes: bundle.scopeMatch.uniqueSkillCodes,
    uniqueSkills: bundle.scopeMatch.uniqueSkills,
    uniqueContents: bundle.scopeMatch.uniqueContents,
    uniqueObjectives: bundle.scopeMatch.uniqueObjectives,
    weeksCount: bundle.scopeMatch.weeks.length,
    officialRecoveryItemsCount: bundle.scopeMatch.officialRecoveryItems.length,
    farolPaulistaCount: bundle.scopeMatch.farolPaulista.length,
    alignment: bundle.scopeMatch.alignment,
    warnings: bundle.scopeMatch.warnings,
  };

  return JSON.stringify(
    {
      extraction: compactExtraction,
      scopeSequenceMatch: compactScope,
      adaptedDocument: bundle.adaptedDocument,
    },
    null,
    2
  );
}
