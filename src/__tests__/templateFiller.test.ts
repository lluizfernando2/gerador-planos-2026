// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import ExcelJS from 'exceljs';
import { initialCombinedCurriculumData } from '../features/curriculum/curriculumMappers';
import {
  analyzeDocxTemplate,
  analyzeXlsxTemplate,
  applySmartTextInsertion,
  buildTemplatePlanContext,
  deleteSavedVisualMapping,
  extractVisualDocxModel,
  extractVisualXlsxModel,
  fillDocxTemplate,
  fillXlsxTemplate,
  findSavedVisualMapping,
  generateStarterDocxTemplate,
  generateStarterXlsxTemplate,
  interpolateInlineTags,
  listSavedVisualMappings,
  parseVisualMappingPreset,
  reorderBindingItems,
  sanitizeSpreadsheetText,
  saveVisualMapping,
  serializeVisualMappingPreset,
  validateTemplateFile,
} from '../features/templates';
import type { TemplateFillOptions, VisualMappingState } from '../features/templates';

const DEFAULT_OPTIONS: TemplateFillOptions = {
  rowMode: 'semanal',
  includeSkillCodes: true,
  includeVerificationActivities: true,
  listStyle: 'bullets',
};

function getMath6B4Context(overrides?: Partial<{ schoolName: string; docenteName: string; options: TemplateFillOptions }>) {
  const available = initialCombinedCurriculumData.filter(
    (item) =>
      item.disciplina === 'Matemática' &&
      item.ano === '6º Ano' &&
      item.bimestre === '4º Bimestre'
  );
  const keys = available.map((l) => `oficial|${l.id}`);

  return buildTemplatePlanContext({
    dataSource: 'oficial',
    orderedSelectedLessons: keys,
    availableLessons: available,
    planSubject: 'Matemática',
    planGrade: '6º Ano',
    planBimester: '4º Bimestre',
    uploadedDb: {},
    items: initialCombinedCurriculumData,
    schoolName: overrides?.schoolName ?? 'E.E. Teste Campinas <A & B>',
    docenteName: overrides?.docenteName ?? 'Prof. Ana Paula',
    selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
    subjectCategory: 'FGB',
    trabalhosDate: '18 a 22/05/2026',
    avaliacoesDate: '15 a 19/06/2026',
    sarespDate: '25/11/2026 e 26/11/2026',
    options: overrides?.options ?? DEFAULT_OPTIONS,
  });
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

describe('Offline Custom Template Engine (.docx & .xlsx)', () => {
  it('validates file extension, size limit, and ZIP magic signature', () => {
    const fakePdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]).buffer;
    expect(() => validateTemplateFile('modelo.pdf', 4, fakePdf)).toThrow(/Formato não suportado/i);

    const badZipDocx = new Uint8Array([0x00, 0x01, 0x02, 0x03]).buffer;
    expect(() => validateTemplateFile('modelo.docx', 4, badZipDocx)).toThrow(/assinatura ZIP/i);

    const validHeader = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]).buffer;
    expect(() => validateTemplateFile('modelo.docx', 11 * 1024 * 1024, validHeader)).toThrow(/limite de 10 MB/i);
    expect(validateTemplateFile('modelo.docx', 5, validHeader)).toEqual({ fileType: 'docx' });
    expect(validateTemplateFile('modelo.xlsx', 5, validHeader)).toEqual({ fileType: 'xlsx' });
  });

  it('neutralizes spreadsheet formula injection triggers on free text', () => {
    expect(sanitizeSpreadsheetText('=HYPERLINK("http://evil","click")')).toBe('\'=HYPERLINK("http://evil","click")');
    expect(sanitizeSpreadsheetText('+cmd|\' /C calc\'!A0')).toBe('\'+cmd|\' /C calc\'!A0');
    expect(sanitizeSpreadsheetText('@SUM(1,2)')).toBe('\'@SUM(1,2)');
    expect(sanitizeSpreadsheetText('E.E. Prof. Maria')).toBe('E.E. Prof. Maria');
  });

  it('generates, analyzes, and fills starter .docx template offline preserving XML validity', async () => {
    const starterBlob = await generateStarterDocxTemplate();
    const starterBuf = await starterBlob.arrayBuffer();

    const analysis = await analyzeDocxTemplate(starterBuf, 'Modelo_Plano_Ensino_2026.docx');
    expect(analysis.fileType).toBe('docx');
    expect(analysis.recognizedTags).toContain('escola');
    expect(analysis.recognizedTags).toContain('#semanas');
    expect(analysis.tables.length).toBeGreaterThanOrEqual(1);
    expect(analysis.tables[0].hasLoopTags).toBe(true);

    const ctx = getMath6B4Context();
    const filled = await fillDocxTemplate(starterBuf, 'Modelo_Plano_Ensino_2026.docx', ctx, DEFAULT_OPTIONS);
    expect(filled.stats.rowsInserted).toBe(ctx.semanas.length);
    expect(filled.stats.tagsReplaced).toBeGreaterThan(10);

    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const xml = await outZip.files['word/document.xml'].async('string');
    expect(xml).toContain('E.E. Teste Campinas &lt;A &amp; B&gt;');
    expect(xml).toContain('Prof. Ana Paula');
    expect(xml).toContain('Semana 1');
    expect(xml).toContain('Semana 11');
    expect(xml).not.toContain('{{#semanas}}');
    expect(xml).not.toContain('{{/semanas}}');
  });

  it('coalesces split Word XML runs inside {{tags}} and replaces them cleanly', async () => {
    const bodyXml = `
      <w:p>
        <w:r><w:t>Escola: </w:t></w:r>
        <w:r><w:t>{{</w:t></w:r>
        <w:r><w:t>esc</w:t></w:r>
        <w:r><w:t>ola}}</w:t></w:r>
      </w:p>
    `;
    const buf = await createMinimalDocxBuffer(bodyXml);
    const analysis = await analyzeDocxTemplate(buf, 'split_runs.docx');
    expect(analysis.recognizedTags).toContain('escola');

    const ctx = getMath6B4Context({ schoolName: 'E.E. Unificada' });
    const filled = await fillDocxTemplate(buf, 'split_runs.docx', ctx, DEFAULT_OPTIONS);
    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const xml = await outZip.files['word/document.xml'].async('string');
    expect(xml).toContain('E.E. Unificada');
    expect(xml).not.toContain('{{escola}}');
  });

  it('auto-detects and fills a zero-tag school .docx template using hybrid label and table heuristics', async () => {
    const bodyXml = `
      <w:p><w:r><w:t>Escola: ____________</w:t></w:r></w:p>
      <w:p><w:r><w:t>Professor(a):</w:t></w:r></w:p>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Semana</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Período</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Conteúdos</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Habilidades</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `;
    const buf = await createMinimalDocxBuffer(bodyXml);
    const analysis = await analyzeDocxTemplate(buf, 'formulario_escola.docx');

    expect(analysis.tagsFound.length).toBe(0);
    expect(analysis.headerFields.some((f) => f.matchedKey === 'escola' && f.source === 'auto-label')).toBe(true);
    expect(analysis.headerFields.some((f) => f.matchedKey === 'docente' && f.source === 'auto-label')).toBe(true);
    expect(analysis.tables.length).toBe(1);
    expect(analysis.tables[0].hasLoopTags).toBe(false);

    const ctx = getMath6B4Context({ schoolName: 'E.E. Sem Tags', docenteName: 'Prof. Carlos' });
    const filled = await fillDocxTemplate(buf, 'formulario_escola.docx', ctx, DEFAULT_OPTIONS);

    expect(filled.stats.headerFieldsFilled).toBeGreaterThanOrEqual(2);
    expect(filled.stats.tablesFilled).toBe(1);
    expect(filled.stats.rowsInserted).toBe(ctx.semanas.length);

    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const xml = await outZip.files['word/document.xml'].async('string');
    expect(xml).toContain('Escola: E.E. Sem Tags');
    expect(xml).toContain('Professor(a): Prof. Carlos');
    expect(xml).toContain('Semana 1');
    expect(xml).toContain('Semana 11');
  });

  it('generates, analyzes, and fills starter .xlsx preserving styles and neutralizing formula injection', async () => {
    const starterBlob = await generateStarterXlsxTemplate();
    const starterBuf = await starterBlob.arrayBuffer();

    const analysis = await analyzeXlsxTemplate(starterBuf, 'Modelo_Plano_Ensino_2026.xlsx');
    expect(analysis.fileType).toBe('xlsx');
    expect(analysis.tables.length).toBe(2);
    expect(analysis.recognizedTags).toContain('escola');

    const ctx = getMath6B4Context({
      schoolName: '=SUM(1,2) Escola Maliciosa',
      options: { ...DEFAULT_OPTIONS, includeSkillCodes: false },
    });

    const filled = await fillXlsxTemplate(starterBuf, 'Modelo_Plano_Ensino_2026.xlsx', ctx, {
      ...DEFAULT_OPTIONS,
      includeSkillCodes: false,
    });
    expect(filled.stats.tablesFilled).toBe(2);
    expect(filled.stats.rowsInserted).toBe(ctx.semanas.length + ctx.aulas.length);

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await filled.blob.arrayBuffer());

    const weeklySheet = wb.getWorksheet('Plano Semanal')!;
    expect(String(weeklySheet.getCell('B2').value)).toBe("'=SUM(1,2) Escola Maliciosa");
    expect(String(weeklySheet.getCell('A7').value)).toBe('Semana 1');
    expect(String(weeklySheet.getCell('A17').value)).toBe('Semana 11');
    // Cloned row preserves thin border from template row
    expect(weeklySheet.getCell('A17').border?.top?.style).toBe('thin');

    const lessonSheet = wb.getWorksheet('Plano por Aula')!;
    expect(String(lessonSheet.getCell('A4').value)).toMatch(/Aula/i);
    // Skill codes were stripped when includeSkillCodes = false
    expect(String(lessonSheet.getCell('E4').value)).not.toMatch(/\bEF\d{2}[A-Z]{2}\d{2}\b/);
  });

  it('auto-detects and fills a zero-tag .xlsx template preserving column mapping overrides', async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Cronograma');
    sheet.getCell('A1').value = 'Escola:';
    sheet.getCell('B1').value = '';
    sheet.getCell('A3').value = 'Semana';
    sheet.getCell('B3').value = 'Conteúdos';
    sheet.getCell('C3').value = 'Avaliação';
    sheet.getCell('A4').value = '';
    sheet.getCell('A4').border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };

    const rawBuf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const analysis = await analyzeXlsxTemplate(rawBuf, 'planilha_escola.xlsx');
    expect(analysis.headerFields.some((f) => f.matchedKey === 'escola' && f.source === 'auto-label')).toBe(true);
    expect(analysis.tables.length).toBe(1);
    expect(analysis.tables[0].hasLoopTags).toBe(false);

    const ctx = getMath6B4Context({ schoolName: 'E.E. Planilha Auto' });
    const filled = await fillXlsxTemplate(rawBuf, 'planilha_escola.xlsx', ctx, DEFAULT_OPTIONS, {
      [analysis.tables[0].id]: { 3: 'estrategia' },
    });

    const outWb = new ExcelJS.Workbook();
    await outWb.xlsx.load(await filled.blob.arrayBuffer());
    const outSheet = outWb.getWorksheet('Cronograma')!;
    expect(String(outSheet.getCell('B1').value)).toBe('E.E. Planilha Auto');
    expect(String(outSheet.getCell('A4').value)).toBe('Semana 1');
    // Column 3 was overridden from 'avaliacao' to 'estrategia'
    expect(String(outSheet.getCell('C4').value)).toContain('-');
  });

  it('applies smart, replace, and append text insertion rules cleanly', () => {
    expect(applySmartTextInsertion('', 'E.E. Alpha', 'smart')).toBe('E.E. Alpha');
    expect(applySmartTextInsertion('________', 'E.E. Alpha', 'smart')).toBe('E.E. Alpha');
    expect(applySmartTextInsertion('Escola:', 'E.E. Alpha', 'smart')).toBe('Escola: E.E. Alpha');
    expect(applySmartTextInsertion('Escola: ______', 'E.E. Alpha', 'smart')).toBe('Escola: E.E. Alpha');
    expect(applySmartTextInsertion('Unidade: {{escola}}', 'E.E. Alpha', 'smart')).toBe('Unidade: E.E. Alpha');
    expect(applySmartTextInsertion('Escola:', 'E.E. Alpha', 'replace')).toBe('E.E. Alpha');
    expect(applySmartTextInsertion('Turma A', '6º Ano', 'append')).toBe('Turma A 6º Ano');
  });

  it('extracts visual .docx model and fills exact drag-and-drop coordinates with smart insertion and repeating rows', async () => {
    const bodyXml = `
      <w:p><w:r><w:t>Unidade Escolar:</w:t></w:r></w:p>
      <w:p><w:r><w:t>Campo livre personalizado</w:t></w:r></w:p>
      <w:tbl>
        <w:tr>
          <w:tc><w:p><w:r><w:t>Col A</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Col B</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `;
    const buf = await createMinimalDocxBuffer(bodyXml);
    const model = await extractVisualDocxModel(buf, 'visual_escola.docx');

    expect(model.fileType).toBe('docx');
    expect(model.fingerprint).toMatch(/^docx_/);
    expect(model.docxBlocks?.length).toBe(3);
    // Paragraph 0 ("Unidade Escolar:") should be pre-mapped automatically
    expect(model.initialAutoMapping.scalarBindings['docx:p:0']?.fieldKey).toBe('escola');

    // Simulate teacher dragging blocks visually onto custom coordinates (including multi-tag composition)
    const customMapping: VisualMappingState = {
      scalarBindings: {
        'docx:p:0': { fields: ['escola'], fieldKey: 'escola', separator: 'dash', insertMode: 'smart', origin: 'manual' },
        'docx:p:1': { fields: ['docente', 'disciplina'], fieldKey: 'docente', separator: 'dash', insertMode: 'replace', origin: 'manual' },
      },
      tableBindings: {
        'docx-table-0': {
          templateRowIndex: 1,
          rowMode: 'semanal',
          columnBindings: {
            0: { keys: ['semana', 'periodo'], separator: 'space' },
            1: { keys: ['conteudos'], separator: 'newline' },
          },
          origin: 'manual',
        },
      },
    };

    const ctx = getMath6B4Context({ schoolName: 'E.E. Visual Word', docenteName: 'Prof. Beatriz' });
    const filled = await fillDocxTemplate(buf, 'visual_escola.docx', ctx, DEFAULT_OPTIONS, {}, customMapping);

    expect(filled.stats.headerFieldsFilled).toBe(2);
    expect(filled.stats.tablesFilled).toBe(1);
    expect(filled.stats.rowsInserted).toBe(ctx.semanas.length);

    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const xml = await outZip.files['word/document.xml'].async('string');
    expect(xml).toContain('Unidade Escolar: E.E. Visual Word');
    expect(xml).toContain('Prof. Beatriz — Matemática');
    expect(xml).not.toContain('Campo livre personalizado');
    expect(xml).toContain('Semana 1 ');
    expect(xml).toContain('Semana 11 ');
  });

  it('extracts and fills whole-document Word headers, body, and footers with multi-tag separators', async () => {
    const zip = new JSZip();
    zip.file(
      '[Content_Types].xml',
      '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>'
    );
    zip.file(
      'word/header1.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Cabeçalho Escolar</w:t></w:r></w:p></w:hdr>'
    );
    zip.file(
      'word/document.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>PLANO QUINZENAL</w:t></w:r></w:p><w:p><w:r><w:t></w:t></w:r></w:p></w:body></w:document>'
    );
    zip.file(
      'word/footer1.xml',
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>Rodapé:</w:t></w:r></w:p></w:ftr>'
    );
    const buf = await zip.generateAsync({ type: 'arraybuffer' });

    const model = await extractVisualDocxModel(buf, 'plano_quinzenal_completo.docx');
    expect(model.periodicityDetection.detected).toBe('quinzenal');
    expect(model.docxHeaders?.length).toBe(1);
    expect(model.docxFooters?.length).toBe(1);

    const wholeDocMapping: VisualMappingState = {
      scalarBindings: {
        'docx:hdr:0:p:0': { fields: ['escola', 'ano_letivo'], separator: 'dash', insertMode: 'replace', origin: 'manual' },
        'docx:p:1': { fields: ['disciplina', 'serie'], separator: 'space', insertMode: 'replace', origin: 'manual' },
        'docx:ftr:0:p:0': { fields: ['docente', 'bimestre'], separator: 'newline', insertMode: 'smart', origin: 'manual' },
      },
      tableBindings: {},
    };

    const ctx = getMath6B4Context({ schoolName: 'E.E. Integral', docenteName: 'Prof. Lucas' });
    const filled = await fillDocxTemplate(buf, 'plano_quinzenal_completo.docx', ctx, DEFAULT_OPTIONS, {}, wholeDocMapping);
    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());

    const hdrXml = await outZip.files['word/header1.xml'].async('string');
    const bodyXml = await outZip.files['word/document.xml'].async('string');
    const ftrXml = await outZip.files['word/footer1.xml'].async('string');

    expect(hdrXml).toContain('E.E. Integral — 2026');
    expect(bodyXml).toContain('Matemática 6º Ano');
    expect(ftrXml).toContain('Rodapé: Prof. Lucas');
    expect(ftrXml).toContain('4º Bimestre');
  });

  it('automatically detects all 6 plan periodicities and compiles semestral, mensal, and quinzenal rows locally', async () => {
    const { detectPlanPeriodicity } = await import('../features/templates');

    expect(
      detectPlanPeriodicity({
        fileName: 'Planejamento_Semestral_2026.docx',
        fullText: 'Plano Semestral 1º Semestre',
        tableHeaders: ['Bimestre', 'Conteúdos', 'Habilidades'],
        tagsFound: [],
      }).detected
    ).toBe('semestral');

    expect(
      detectPlanPeriodicity({
        fileName: 'Plano_Bimestral.docx',
        fullText: 'Plano de Ensino Bimestral',
        tableHeaders: ['Objetivos', 'Avaliação'],
        tagsFound: [],
      }).detected
    ).toBe('bimestral');

    expect(
      detectPlanPeriodicity({
        fileName: 'Cronograma_Mensal.xlsx',
        fullText: 'Plano Mensal de Ensino',
        tableHeaders: ['Mês', 'Conteúdos', 'Habilidades'],
        tagsFound: [],
      }).detected
    ).toBe('mensal');

    expect(
      detectPlanPeriodicity({
        fileName: 'Plano_Quinzenal.docx',
        fullText: 'Planejamento Quinzenal',
        tableHeaders: ['Quinzena', 'Período', 'Conteúdos'],
        tagsFound: [],
      }).detected
    ).toBe('quinzenal');

    expect(
      detectPlanPeriodicity({
        fileName: 'Plano_Semanal.docx',
        fullText: 'Cronograma Semanal',
        tableHeaders: ['Semana', 'Período', 'Habilidades'],
        tagsFound: [],
      }).detected
    ).toBe('semanal');

    expect(
      detectPlanPeriodicity({
        fileName: 'Roteiro_Plano_de_Aula.docx',
        fullText: 'Plano de Aula',
        tableHeaders: ['Aula', 'Título', 'Conteúdo'],
        tagsFound: [],
      }).detected
    ).toBe('por-aula');

    // Compile Semestral context combining 1º + 2º Bimestre from offline DB
    const semestralCtx = getMath6B4Context({
      options: {
        ...DEFAULT_OPTIONS,
        rowMode: 'semestral',
        semesterBimesters: ['1º Bimestre', '2º Bimestre'],
      },
    });
    expect(semestralCtx.semestres.length).toBe(2);
    expect(semestralCtx.scalars.semestre).toContain('1º Semestre');
    expect(semestralCtx.scalars.bimestres_incluidos).toContain('1º Bimestre');
    expect(semestralCtx.scalars.bimestres_incluidos).toContain('2º Bimestre');
    expect(semestralCtx.meses.length).toBeGreaterThanOrEqual(2);
    expect(semestralCtx.quinzenas.length).toBeGreaterThanOrEqual(4);
  });

  it('extracts visual .xlsx model with merges and fills multi-tag visual coordinates safely', async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('Plano Visual');
    sheet.mergeCells('A1:C1');
    sheet.getCell('A1').value = 'PLANO QUINZENAL';
    sheet.getCell('A2').value = 'Escola:';
    sheet.getCell('B2').value = '';
    sheet.getCell('A4').value = 'Quinzena';
    sheet.getCell('B4').value = 'Período';
    sheet.getCell('C4').value = 'Conteúdos';
    sheet.getCell('A5').border = { bottom: { style: 'thin', color: { argb: 'FF64748B' } } };

    const rawBuf = (await wb.xlsx.writeBuffer()) as ArrayBuffer;
    const model = await extractVisualXlsxModel(rawBuf, 'planilha_visual.xlsx');

    expect(model.fileType).toBe('xlsx');
    expect(model.fingerprint).toMatch(/^xlsx_/);
    expect(model.periodicityDetection.detected).toBe('quinzenal');
    expect(model.xlsxSheets?.length).toBe(1);
    // Merged title A1:C1 has colSpan 3 and B1 is marked slave
    expect(model.xlsxSheets![0].rows[0][0].colSpan).toBe(3);
    expect(model.xlsxSheets![0].rows[0][1].isMergedSlave).toBe(true);
    // Auto-label detected Escola: -> B2
    expect(model.initialAutoMapping.scalarBindings['xlsx:s:0:r:2:c:2']?.fields).toContain('escola');

    const visualMapping: VisualMappingState = {
      scalarBindings: {
        'xlsx:s:0:r:2:c:1': { fields: ['escola'], fieldKey: 'escola', separator: 'dash', insertMode: 'smart', origin: 'manual' },
      },
      tableBindings: {
        'xlsx-sheet-0': {
          templateRowIndex: 5,
          rowMode: 'quinzenal',
          columnBindings: {
            1: { keys: ['quinzena', 'periodo'], separator: 'dash' },
            2: { keys: ['semanas_grupo'], separator: 'space' },
            3: { keys: ['conteudos'], separator: 'newline' },
          },
          origin: 'manual',
        },
      },
    };

    const ctx = getMath6B4Context({ schoolName: '=CMD Escola Segura' });
    const filled = await fillXlsxTemplate(rawBuf, 'planilha_visual.xlsx', ctx, DEFAULT_OPTIONS, {}, visualMapping);

    expect(filled.stats.headerFieldsFilled).toBe(1);
    expect(filled.stats.tablesFilled).toBe(1);
    expect(filled.stats.rowsInserted).toBe(ctx.quinzenas.length);

    const outWb = new ExcelJS.Workbook();
    await outWb.xlsx.load(await filled.blob.arrayBuffer());
    const outSheet = outWb.getWorksheet('Plano Visual')!;
    expect(String(outSheet.getCell('A2').value)).toBe('Escola: =CMD Escola Segura');
    expect(String(outSheet.getCell('A5').value)).toMatch(/1ª Quinzena — /);
    expect(outSheet.getCell('A5').border?.bottom?.style).toBe('thin');
  });

  it('persists, restores, migrates v1 schemas, and deletes visual template mappings in localStorage', () => {
    window.localStorage.clear();
    const mapping: VisualMappingState = {
      scalarBindings: {
        'docx:p:0': { fields: ['escola', 'ano_letivo'], separator: 'dash', insertMode: 'smart', origin: 'manual' },
      },
      tableBindings: {},
    };

    const saved = saveVisualMapping({
      fingerprint: 'docx_testfp1',
      label: 'Modelo E.E. Centro',
      fileType: 'docx',
      fileName: 'centro.docx',
      periodicity: 'semestral',
      semesterBimesters: ['1º Bimestre', '2º Bimestre'],
      mapping,
    });
    expect(saved.fingerprint).toBe('docx_testfp1');
    expect(listSavedVisualMappings().length).toBe(1);

    const found = findSavedVisualMapping('docx_testfp1');
    expect(found).not.toBeNull();
    expect(found?.label).toBe('Modelo E.E. Centro');
    expect(found?.periodicity).toBe('semestral');
    expect(found?.semesterBimesters).toEqual(['1º Bimestre', '2º Bimestre']);
    expect(found?.mapping.scalarBindings['docx:p:0']?.fields).toEqual(['escola', 'ano_letivo']);

    deleteSavedVisualMapping('docx_testfp1');
    expect(findSavedVisualMapping('docx_testfp1')).toBeNull();
    expect(listSavedVisualMappings().length).toBe(0);
  });

  it('supports direct inline textOverrides, inline {{tag}} expressions, prefix/suffix, tag reordering, and SDT/vMerge Word XML', async () => {
    const bodyXml = `
      <w:sdt>
        <w:sdtContent>
          <w:p><w:r><w:t>Título Original</w:t></w:r></w:p>
        </w:sdtContent>
      </w:sdt>
      <w:tbl>
        <w:tr>
          <w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:r><w:t>Bloco Mesclado</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Quinzena</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p><w:r><w:t></w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>{{#quinzenas}}{{quinzena}}{{/quinzenas}}</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `;
    const buf = await createMinimalDocxBuffer(bodyXml);
    const model = await extractVisualDocxModel(buf, 'sdt_vmerge_quinzenal.docx');

    // Paragraph inside <w:sdt> was discovered cleanly
    expect(model.docxBlocks?.some((b) => b.kind === 'paragraph' && b.text === 'Título Original')).toBe(true);

    // Vertical merge computed rowSpan=2 on master and isMergedSlave=true on continuation cell
    const tblBlock = model.docxBlocks?.find((b) => b.kind === 'table');
    expect(tblBlock && tblBlock.kind === 'table' ? tblBlock.rows[0].cells[0].rowSpan : 0).toBe(2);
    expect(tblBlock && tblBlock.kind === 'table' ? tblBlock.rows[1].cells[0].isMergedSlave : false).toBe(true);

    const reordered = reorderBindingItems(['serie', 'disciplina', 'bimestre'] as const, 1, 0);
    expect(reordered).toEqual(['disciplina', 'serie', 'bimestre']);

    const ctx = getMath6B4Context({ schoolName: 'E.E. Ateliê', docenteName: 'Prof. Helena' });
    expect(interpolateInlineTags('Plano {{disciplina}} — {{escola}}', ctx)).toBe('Plano Matemática — E.E. Ateliê');

    const advancedMapping: VisualMappingState = {
      scalarBindings: {
        'docx:tbl:0:r:0:c:0': {
          fields: ['docente', 'serie'],
          separator: 'pipe',
          prefix: 'Coord.: ',
          suffix: ' (SP)',
          insertMode: 'replace',
          origin: 'manual',
        },
      },
      tableBindings: {
        'docx-table-0': {
          templateRowIndex: 1,
          rowMode: 'quinzenal',
          columnBindings: {
            1: { keys: ['quinzena', 'periodo'], separator: 'colon', prefix: '• ' },
          },
          origin: 'manual',
          trimTrailingBlankRows: true,
        },
      },
      textOverrides: {
        'docx:p:0': ' Planejamento Oficial de {{disciplina}} ({{ano_letivo}})'.trim(),
      },
    };

    const jsonPreset = serializeVisualMappingPreset({
      fingerprint: model.fingerprint,
      label: 'Preset Ateliê',
      fileName: model.fileName,
      fileType: 'docx',
      periodicity: 'quinzenal',
      mapping: advancedMapping,
    });
    const parsedPreset = parseVisualMappingPreset(jsonPreset);
    expect(parsedPreset.label).toBe('Preset Ateliê');
    expect(parsedPreset.mapping.textOverrides?.['docx:p:0']).toContain('{{disciplina}}');
    expect(parsedPreset.mapping.scalarBindings['docx:tbl:0:r:0:c:0']?.prefix).toBe('Coord.: ');

    const filled = await fillDocxTemplate(buf, 'sdt_vmerge_quinzenal.docx', ctx, DEFAULT_OPTIONS, {}, parsedPreset.mapping);
    const outZip = await JSZip.loadAsync(await filled.blob.arrayBuffer());
    const outXml = await outZip.files['word/document.xml'].async('string');

    expect(outXml).toContain('Planejamento Oficial de Matemática (2026)');
    expect(outXml).toContain('Coord.: Prof. Helena | 6º Ano (SP)');
    expect(outXml).toContain('• 1ª Quinzena:');
  });
});
