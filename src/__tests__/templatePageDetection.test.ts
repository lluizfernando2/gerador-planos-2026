// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { getCombinedCurriculumDataByYear } from '../features/curriculum/curriculumMappers';
import {
  buildTemplatePlanContext,
  detectAnyFieldFromLabel,
  detectSummaryFieldFromLabel,
  extractVisualDocxModel,
  extractVisualXlsxModel,
  fillDocxTemplate,
  generateStarterDocxTemplate,
  generateStarterXlsxTemplate,
  resolveScalarCellText,
} from '../features/templates';
import type { TemplateFillOptions } from '../features/templates';

const DEFAULT_OPTIONS: TemplateFillOptions = {
  rowMode: 'semanal',
  includeSkillCodes: true,
  includeVerificationActivities: true,
  listStyle: 'bullets',
};

function createWorkbook(): ExcelJS.Workbook {
  const WorkbookCtor =
    (
      ExcelJS as unknown as {
        Workbook?: typeof ExcelJS.Workbook;
        default?: { Workbook?: typeof ExcelJS.Workbook };
      }
    ).Workbook ||
    (ExcelJS as unknown as { default?: { Workbook?: typeof ExcelJS.Workbook } }).default?.Workbook;
  if (!WorkbookCtor) {
    throw new Error('ExcelJS Workbook unavailable in test environment');
  }
  return new WorkbookCtor();
}

async function createMinimalDocxBuffer(documentBodyXml: string): Promise<ArrayBuffer> {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'
  );
  zip.file(
    'word/document.xml',
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${documentBodyXml}</w:body></w:document>`
  );
  return await zip.generateAsync({ type: 'arraybuffer' });
}

function getOfficial2027Context() {
  const data2027 = getCombinedCurriculumDataByYear('2027');
  const firstItem =
    data2027.find((item) => item.disciplina === 'Matemática' && item.ano === '6º Ano') ||
    data2027[0];
  const available = data2027.filter(
    (item) =>
      item.disciplina === firstItem.disciplina &&
      item.ano === firstItem.ano &&
      item.bimestre === firstItem.bimestre
  );
  return buildTemplatePlanContext({
    dataSource: 'oficial',
    orderedSelectedLessons: available.map((l) => `oficial|${l.id}`),
    availableLessons: available,
    planSubject: firstItem.disciplina,
    planGrade: firstItem.ano,
    planBimester: firstItem.bimestre,
    uploadedDb: {},
    items: data2027,
    schoolName: 'E.E. Professora Maria Clara',
    docenteName: 'Prof. Carlos Eduardo',
    selectedSegment: firstItem.segmento || 'ENSINO FUNDAMENTAL ANOS FINAIS',
    subjectCategory: 'FGB',
    trabalhosDate: '17 a 21/05/2027',
    avaliacoesDate: '21 a 25/06/2027',
    sarespDate: 'Novembro/2027',
    academicYear: '2027',
    options: DEFAULT_OPTIONS,
  });
}

describe('Template Page View detection & layout extraction', () => {
  it('detects curriculum summary labels and combines with identification labels safely', () => {
    expect(detectSummaryFieldFromLabel('Conteúdos:')).toBe('resumo_conteudos');
    expect(detectSummaryFieldFromLabel('Objetos de conhecimento')).toBe('resumo_conteudos');
    expect(detectSummaryFieldFromLabel('Habilidades')).toBe('resumo_habilidades');
    expect(detectSummaryFieldFromLabel('Aprendizagens essenciais:')).toBe('resumo_habilidades');
    expect(detectSummaryFieldFromLabel('Objetivos de aprendizagem:')).toBe('resumo_objetivos');
    expect(detectSummaryFieldFromLabel('Estratégias / Metodologia')).toBe('resumo_estrategias');
    expect(detectSummaryFieldFromLabel('Avaliação:')).toBe('resumo_avaliacoes');

    expect(detectAnyFieldFromLabel('Unidade Escolar:')).toBe('escola');
    expect(detectAnyFieldFromLabel('Habilidades:')).toBe('resumo_habilidades');

    // Ignores tags and overly long descriptions
    expect(detectSummaryFieldFromLabel('{{habilidades}}')).toBeNull();
    expect(
      detectSummaryFieldFromLabel(
        'Texto muito longo descrevendo todas as habilidades e objetivos gerais esperados para o semestre inteiro'
      )
    ).toBeNull();
  });

  it('extracts landscape Word page layout, tblGrid column widths, vertical table labels, and paragraph blanks', async () => {
    const bodyXml = `
      <w:tbl>
        <w:tblGrid>
          <w:gridCol w:w="5000"/>
          <w:gridCol w:w="9000"/>
        </w:tblGrid>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Escola</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Docente</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Objetos de conhecimento:</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
      <w:p><w:r><w:t>Habilidades:</w:t></w:r></w:p>
      <w:p><w:r><w:t></w:t></w:r></w:p>
      <w:sectPr>
        <w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>
        <w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/>
      </w:sectPr>
    `;

    const buf = await createMinimalDocxBuffer(bodyXml);
    const model = await extractVisualDocxModel(buf, 'ficha_escola.docx');

    expect(model.docxPageLayout).toEqual({
      widthPt: 841.9,
      heightPt: 595.3,
      marginTopPt: 36,
      marginRightPt: 36,
      marginBottomPt: 36,
      marginLeftPt: 36,
    });

    const tableBlock = model.docxBlocks?.find((b) => b.kind === 'table');
    expect(tableBlock?.kind).toBe('table');
    if (tableBlock?.kind === 'table') {
      expect(tableBlock.colWidthsPt).toEqual([250, 450]);
    }

    const bindings = model.initialAutoMapping.scalarBindings;
    expect(bindings['docx:tbl:0:r:1:c:0']?.fields).toEqual(['escola']);
    expect(bindings['docx:tbl:0:r:1:c:0']?.insertMode).toBe('replace');
    expect(bindings['docx:tbl:0:r:1:c:1']?.fields).toEqual(['docente']);
    expect(bindings['docx:tbl:0:r:2:c:1']?.fields).toEqual(['resumo_conteudos']);
    expect(bindings['docx:p:1']?.fields).toEqual(['resumo_habilidades']);
    expect(bindings['docx:p:1']?.insertMode).toBe('replace');

    // Fill using official 2027 context and confirm values appear in output XML
    const ctx = getOfficial2027Context();
    const filled = await fillDocxTemplate(
      buf,
      'ficha_escola.docx',
      ctx,
      DEFAULT_OPTIONS,
      {},
      model.initialAutoMapping
    );
    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const outXml = await outZip.files['word/document.xml'].async('string');

    expect(outXml).toContain('E.E. Professora Maria Clara');
    expect(outXml).toContain('Prof. Carlos Eduardo');
    if (ctx.scalars.resumo_conteudos) {
      const sample = ctx.scalars.resumo_conteudos.split('\n')[0].replace(/&/g, '&amp;');
      expect(outXml).toContain(sample);
    }
    if (ctx.scalars.resumo_habilidades) {
      const sample = ctx.scalars.resumo_habilidades.split('\n')[0].replace(/&/g, '&amp;');
      expect(outXml).toContain(sample);
    }
  });

  it('extracts Excel column widths plus vertical and summary labels in extractVisualXlsxModel', async () => {
    const wb = createWorkbook();
    const sheet = wb.addWorksheet('Plano');
    sheet.columns = [{ width: 22 }, { width: 30 }, { width: 24 }, { width: 40 }];
    sheet.getCell('A2').value = 'Escola';
    sheet.getCell('B2').value = 'Docente';
    sheet.getCell('A3').value = '';
    sheet.getCell('B3').value = '';
    sheet.getCell('C2').value = 'Habilidades:';
    sheet.getCell('D2').value = '';

    const arrayBuffer = await wb.xlsx.writeBuffer();
    const buf =
      arrayBuffer instanceof ArrayBuffer
        ? arrayBuffer
        : new Uint8Array(arrayBuffer as ArrayLike<number>).buffer;

    const model = await extractVisualXlsxModel(buf, 'modelo_vertical.xlsx');
    expect(model.xlsxSheets?.[0].colWidths?.slice(0, 4)).toEqual([22, 30, 24, 40]);

    const bindings = model.initialAutoMapping.scalarBindings;
    expect(bindings['xlsx:s:0:r:3:c:1']?.fields).toEqual(['escola']);
    expect(bindings['xlsx:s:0:r:3:c:1']?.insertMode).toBe('replace');
    expect(bindings['xlsx:s:0:r:3:c:2']?.fields).toEqual(['docente']);
    expect(bindings['xlsx:s:0:r:2:c:4']?.fields).toEqual(['resumo_habilidades']);
    expect(bindings['xlsx:s:0:r:2:c:4']?.insertMode).toBe('replace');
  });

  it('interpolates multi-tag starter .docx cells without duplicating values in preview or output', async () => {
    const starterBlob = await generateStarterDocxTemplate();
    const starterBuf = await starterBlob.arrayBuffer();
    const model = await extractVisualDocxModel(starterBuf, 'Modelo_Plano_Ensino_2027.docx');

    // Percentage widths fallback should produce colWidthsPt for fixed layout
    const headerTable = model.docxBlocks?.find((b) => b.kind === 'table');
    expect(headerTable?.kind).toBe('table');
    if (headerTable?.kind === 'table') {
      expect(headerTable.colWidthsPt?.length).toBe(4);
    }

    const ctx = getOfficial2027Context();
    const multiTagAddr = 'docx:tbl:0:r:2:c:3';
    const binding = model.initialAutoMapping.scalarBindings[multiTagAddr];
    expect(binding).toBeDefined();

    const rawText = '{{total_aulas}} aulas | SARESP: {{data_saresp}}';
    const preview = resolveScalarCellText(rawText, binding, ctx);
    expect(preview).toBe(`${ctx.scalars.total_aulas} aulas | SARESP: ${ctx.scalars.data_saresp}`);
    expect(preview.split('SARESP:').length).toBe(2);

    const filled = await fillDocxTemplate(
      starterBuf,
      'Modelo_Plano_Ensino_2027.docx',
      ctx,
      DEFAULT_OPTIONS,
      {},
      model.initialAutoMapping
    );
    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const outXml = await outZip.files['word/document.xml'].async('string');
    expect(outXml).toContain(`${ctx.scalars.total_aulas} aulas | SARESP: ${ctx.scalars.data_saresp}`);
    expect(outXml).not.toContain('{{total_aulas}}');
    expect(outXml).not.toContain('{{data_saresp}}');

    // Label cells next to {{tag}} cells must NOT be bound themselves
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:0:c:0']).toBeUndefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:0:c:2']).toBeUndefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:1:c:0']).toBeUndefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:1:c:2']).toBeUndefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:2:c:0']).toBeUndefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:2:c:2']).toBeUndefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:0:c:1']).toBeDefined();
    expect(model.initialAutoMapping.scalarBindings['docx:tbl:0:r:0:c:3']).toBeDefined();
  });

  it('does not bind Excel label cells adjacent to explicit {{tag}} cells in starter .xlsx', async () => {
    const starterBlob = await generateStarterXlsxTemplate();
    const starterBuf = await starterBlob.arrayBuffer();
    const model = await extractVisualXlsxModel(starterBuf, 'Modelo_Plano_Ensino_2027.xlsx');
    const bindings = model.initialAutoMapping.scalarBindings;

    // Row 2-4 label cells (A2, E2, A3, E3, A4, E4) sit next to {{tag}} cells
    expect(bindings['xlsx:s:0:r:2:c:1']).toBeUndefined();
    expect(bindings['xlsx:s:0:r:2:c:5']).toBeUndefined();
    expect(bindings['xlsx:s:0:r:3:c:1']).toBeUndefined();
    expect(bindings['xlsx:s:0:r:3:c:5']).toBeUndefined();
    expect(bindings['xlsx:s:0:r:4:c:1']).toBeUndefined();
    expect(bindings['xlsx:s:0:r:4:c:5']).toBeUndefined();

    // The actual {{tag}} cells MUST remain bound
    expect(bindings['xlsx:s:0:r:2:c:2']?.fields).toEqual(['escola']);
    expect(bindings['xlsx:s:0:r:2:c:6']?.fields).toEqual(['docente']);
  });
});
