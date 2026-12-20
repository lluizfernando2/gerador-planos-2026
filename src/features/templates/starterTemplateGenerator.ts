import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import ExcelJS from 'exceljs';

function createExcelWorkbook(): ExcelJS.Workbook {
  const WorkbookCtor =
    (ExcelJS as unknown as { Workbook?: typeof ExcelJS.Workbook; default?: { Workbook?: typeof ExcelJS.Workbook } })
      .Workbook ||
    (ExcelJS as unknown as { default?: { Workbook?: typeof ExcelJS.Workbook } }).default?.Workbook;

  if (!WorkbookCtor) {
    throw new Error('Biblioteca ExcelJS indisponível neste ambiente.');
  }
  return new WorkbookCtor();
}

const THIN_BORDER = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '94A3B8' },
};

function makeCell(text: string, opts?: { bold?: boolean; fill?: string; color?: string; widthPct?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType] }): TableCell {
  return new TableCell({
    width: opts?.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    shading: opts?.fill ? { type: ShadingType.CLEAR, fill: opts.fill, color: 'auto' } : undefined,
    borders: THIN_BORDER,
    margins: { top: 80, bottom: 80, left: 110, right: 110 },
    children: [
      new Paragraph({
        alignment: opts?.align || AlignmentType.LEFT,
        children: [
          new TextRun({
            text,
            bold: opts?.bold ?? false,
            font: 'Calibri',
            size: 19,
            color: opts?.color || '0F172A',
          }),
        ],
      }),
    ],
  });
}

/**
 * Generates a clean, styled starter Word (.docx) template pre-wired with
 * `{{tag}}` placeholders and a repeating `{{#semanas}}` schedule table.
 */
export async function generateStarterDocxTemplate(): Promise<Blob> {
  const doc = new DocxDocument({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
              width: 16838,
              height: 11906,
            },
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: 'SECRETARIA DA EDUCAÇÃO DO ESTADO DE SÃO PAULO',
                bold: true,
                font: 'Calibri',
                size: 22,
                color: '1E3A5F',
              }),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: 'PLANO DE ENSINO BIMESTRAL — MODELO EDITÁVEL ({{ano_letivo}})',
                bold: true,
                font: 'Calibri',
                size: 24,
                color: '0F172A',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                children: [
                  makeCell('Unidade Escolar:', { bold: true, fill: 'EFF6FF', widthPct: 18 }),
                  makeCell('{{escola}}', { widthPct: 32 }),
                  makeCell('Docente:', { bold: true, fill: 'EFF6FF', widthPct: 15 }),
                  makeCell('{{docente}}', { widthPct: 35 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Componente Curricular:', { bold: true, fill: 'EFF6FF', widthPct: 18 }),
                  makeCell('{{disciplina}}', { widthPct: 32 }),
                  makeCell('Ano / Série:', { bold: true, fill: 'EFF6FF', widthPct: 15 }),
                  makeCell('{{serie}}', { widthPct: 35 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('Bimestre / Segmento:', { bold: true, fill: 'EFF6FF', widthPct: 18 }),
                  makeCell('{{bimestre}} — {{segmento}}', { widthPct: 32 }),
                  makeCell('Aulas / Previsão SARESP:', { bold: true, fill: 'EFF6FF', widthPct: 15 }),
                  makeCell('{{total_aulas}} aulas | SARESP: {{data_saresp}}', { widthPct: 35 }),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 200, after: 80 },
            children: [
              new TextRun({
                text: 'CRONOGRAMA SEMANAL DE AULAS E HABILIDADES',
                bold: true,
                font: 'Calibri',
                size: 20,
                color: '1E3A5F',
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            layout: TableLayoutType.FIXED,
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  makeCell('Semana', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 8, align: AlignmentType.CENTER }),
                  makeCell('Período', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 10, align: AlignmentType.CENTER }),
                  makeCell('Aulas', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 7, align: AlignmentType.CENTER }),
                  makeCell('Conteúdos / Objetos de Conhecimento', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 21 }),
                  makeCell('Habilidades / Aprendizagens Essenciais', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 20 }),
                  makeCell('Objetivos (Bloom)', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 14 }),
                  makeCell('Estratégias', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 10 }),
                  makeCell('Avaliação', { bold: true, fill: '1E3A5F', color: 'FFFFFF', widthPct: 10 }),
                ],
              }),
              new TableRow({
                children: [
                  makeCell('{{#semanas}}{{semana}}', { widthPct: 8, align: AlignmentType.CENTER }),
                  makeCell('{{periodo}}', { widthPct: 10, align: AlignmentType.CENTER }),
                  makeCell('{{aulas}}', { widthPct: 7, align: AlignmentType.CENTER }),
                  makeCell('{{conteudos}}', { widthPct: 21 }),
                  makeCell('{{habilidades}}', { widthPct: 20 }),
                  makeCell('{{objetivos}}', { widthPct: 14 }),
                  makeCell('{{estrategia}}', { widthPct: 10 }),
                  makeCell('{{avaliacao}}{{/semanas}}', { widthPct: 10 }),
                ],
              }),
            ],
          }),
          new Paragraph({
            spacing: { before: 160 },
            children: [
              new TextRun({
                text: 'Documento gerado em {{data_geracao}} — {{escola}}.',
                italics: true,
                font: 'Calibri',
                size: 18,
                color: '475569',
              }),
            ],
          }),
        ],
      },
    ],
  });

  return await Packer.toBlob(doc);
}

/**
 * Generates a clean, styled starter Excel (.xlsx) workbook with two tabs:
 * "Plano Semanal" (using `{{#semanas}}`) and "Plano por Aula" (using `{{#aulas}}`).
 */
export async function generateStarterXlsxTemplate(): Promise<Blob> {
  const workbook = createExcelWorkbook();
  workbook.creator = 'Currículo Priorizado 2026';
  workbook.created = new Date();

  const thinBorder: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
  };

  // Tab 1: Plano Semanal
  const sheetWeekly = workbook.addWorksheet('Plano Semanal', {
    views: [{ state: 'frozen', ySplit: 6 }],
  });

  sheetWeekly.columns = [
    { width: 12 },
    { width: 16 },
    { width: 12 },
    { width: 36 },
    { width: 34 },
    { width: 28 },
    { width: 24 },
    { width: 24 },
  ];

  sheetWeekly.mergeCells('A1:H1');
  const titleCell = sheetWeekly.getCell('A1');
  titleCell.value = 'PLANO DE ENSINO BIMESTRAL — MODELO EDITÁVEL ({{ano_letivo}})';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheetWeekly.getRow(1).height = 28;

  const metaRows: [string, string, string, string][] = [
    ['Escola:', '{{escola}}', 'Docente:', '{{docente}}'],
    ['Disciplina:', '{{disciplina}}', 'Ano / Série:', '{{serie}}'],
    ['Bimestre:', '{{bimestre}}', 'Segmento:', '{{segmento}}'],
  ];

  metaRows.forEach((entry, i) => {
    const r = i + 2;
    const row = sheetWeekly.getRow(r);
    row.height = 22;
    row.getCell(1).value = entry[0];
    row.getCell(1).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A5F' } };
    row.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    sheetWeekly.mergeCells(r, 2, r, 4);
    row.getCell(2).value = entry[1];
    row.getCell(2).font = { name: 'Calibri', size: 10 };

    row.getCell(5).value = entry[2];
    row.getCell(5).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF1E3A5F' } };
    row.getCell(5).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } };
    sheetWeekly.mergeCells(r, 6, r, 8);
    row.getCell(6).value = entry[3];
    row.getCell(6).font = { name: 'Calibri', size: 10 };

    for (let c = 1; c <= 8; c++) {
      row.getCell(c).border = thinBorder;
      row.getCell(c).alignment = { vertical: 'middle', wrapText: true };
    }
  });

  const weeklyHeaders = [
    'Semana',
    'Período',
    'Aulas',
    'Conteúdos / Objetos de Conhecimento',
    'Habilidades / AE',
    'Objetivos (Bloom)',
    'Estratégias',
    'Avaliação',
  ];

  const headerRow = sheetWeekly.getRow(6);
  headerRow.height = 26;
  weeklyHeaders.forEach((h, idx) => {
    const cell = headerRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0369A1' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = thinBorder;
  });

  const weeklyTags = [
    '{{#semanas}}{{semana}}',
    '{{periodo}}',
    '{{aulas}}',
    '{{conteudos}}',
    '{{habilidades}}',
    '{{objetivos}}',
    '{{estrategia}}',
    '{{avaliacao}}{{/semanas}}',
  ];

  const tplRow = sheetWeekly.getRow(7);
  tplRow.height = 36;
  weeklyTags.forEach((tag, idx) => {
    const cell = tplRow.getCell(idx + 1);
    cell.value = tag;
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: idx < 3 ? 'center' : 'left', vertical: 'top', wrapText: true };
    cell.border = thinBorder;
  });

  // Tab 2: Plano por Aula
  const sheetLessons = workbook.addWorksheet('Plano por Aula', {
    views: [{ state: 'frozen', ySplit: 3 }],
  });

  sheetLessons.columns = [
    { width: 14 },
    { width: 14 },
    { width: 32 },
    { width: 36 },
    { width: 36 },
    { width: 32 },
  ];

  sheetLessons.mergeCells('A1:F1');
  const lTitle = sheetLessons.getCell('A1');
  lTitle.value = 'DETALHAMENTO POR AULA — {{disciplina}} ({{serie}} • {{bimestre}})';
  lTitle.font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FFFFFFFF' } };
  lTitle.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF065F46' } };
  lTitle.alignment = { horizontal: 'center', vertical: 'middle' };
  sheetLessons.getRow(1).height = 26;

  const lessonHeaders = ['Aula', 'Semana', 'Título / Tema', 'Conteúdo', 'Habilidade / AE', 'Objetivos'];
  const lHeaderRow = sheetLessons.getRow(3);
  lHeaderRow.height = 24;
  lessonHeaders.forEach((h, idx) => {
    const cell = lHeaderRow.getCell(idx + 1);
    cell.value = h;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF047857' } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = thinBorder;
  });

  const lessonTags = [
    '{{#aulas}}{{aula}}',
    '{{semana}}',
    '{{titulo}}',
    '{{conteudos}}',
    '{{habilidades}}',
    '{{objetivos}}{{/aulas}}',
  ];
  const lTplRow = sheetLessons.getRow(4);
  lTplRow.height = 30;
  lessonTags.forEach((tag, idx) => {
    const cell = lTplRow.getCell(idx + 1);
    cell.value = tag;
    cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
    cell.alignment = { horizontal: idx < 2 ? 'center' : 'left', vertical: 'top', wrapText: true };
    cell.border = thinBorder;
  });

  const outBuffer = await workbook.xlsx.writeBuffer();
  return new Blob([outBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
