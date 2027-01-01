import JSZip from 'jszip';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { documentEngine } from '../features/documents/documentEngine';
import {
  buildPrintIframeHtml,
  buildStandaloneHtmlDocument,
} from '../features/documents/exportService';
import { generateLessonPlanPdfBlob } from '../features/pdf/pdfEngine';
import { generateBimesterPlan } from '../features/planning/planGenerator';
import { CurriculumItem, DEFAULT_PLAN_DISPLAY_OPTIONS } from '../types';

const sampleLessons: CurriculumItem[] = [
  {
    id: 'm6-1',
    ano: '6º Ano',
    bimestre: '1º Bimestre',
    aula: '1',
    disciplina: 'Matemática',
    titulo: 'Sistema de numeração decimal',
    conteudo: 'Ordens e classes numéricas',
    objetivos: 'Compreender o valor posicional dos algarismos (EF06MA02)',
    habilidade: 'EF06MA02',
    aprendizagem: 'AE1 - Reconhecer as representações decimais dos números racionais.',
    anoLetivo: '2027',
  },
  {
    id: 'm6-2',
    ano: '6º Ano',
    bimestre: '1º Bimestre',
    aula: '2',
    disciplina: 'Matemática',
    titulo: 'Operações com números naturais',
    conteudo: 'Adição e subtração no cotidiano',
    objetivos: 'Resolver problemas envolvendo operações com números naturais',
    habilidade: 'EF06MA03',
    aprendizagem: 'AE3 - Resolver e elaborar problemas com operações fundamentais.',
    anoLetivo: '2027',
  },
  {
    id: 'm6-3',
    ano: '6º Ano',
    bimestre: '1º Bimestre',
    aula: '3',
    disciplina: 'Matemática',
    titulo: 'Frações equivalentes',
    conteudo: 'Comparação e ordenação de frações',
    objetivos: 'Comparar frações com diferentes denominadores',
    habilidade: 'EF06MA07',
    aprendizagem: 'AE4 - Compreender, comparar e ordenar frações.',
    anoLetivo: '2027',
  },
  {
    id: 'm6-4',
    ano: '6º Ano',
    bimestre: '1º Bimestre',
    aula: '4',
    disciplina: 'Matemática',
    titulo: 'Porcentagens básicas',
    conteudo: '10%, 25%, 50%, 75% e 100%',
    objetivos: 'Calcular porcentagens em problemas do cotidiano',
    habilidade: 'EF06MA13',
    aprendizagem: 'AE11 - Resolver problemas envolvendo porcentagens.',
    anoLetivo: '2027',
  },
];

async function extractPdfText(blob: Blob): Promise<{ text: string; pageCount: number }> {
  const pdfjs: any = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  let combined = '';
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    combined += content.items.map((it: any) => it.str || '').join(' ') + '\n';
  }
  return { text: combined, pageCount: doc.numPages };
}

describe('HTML Gold-Standard Clone Parity (Oficial, Oficial Editável e EFAPE)', () => {
  const margins = { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 };

  it('clones Modelo Oficial HTML into DOCX and PDF with SP logo, exact colors, sections, and A4 portrait', async () => {
    const { docHtml, fullWeeks } = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleLessons.map((l) => `oficial|${l.id}`),
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: sampleLessons,
      schoolName: 'E.E. Modelo Estadual',
      docenteName: 'Profa. Maria Clara',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'A definir',
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });

    // DOCX verification
    const docxBuffer = await documentEngine.generateNativeDocxBuffer({
      escola: 'E.E. Modelo Estadual',
      docente: 'Profa. Maria Clara',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: fullWeeks,
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      academicYear: '2027',
      format: 'campinas-leste',
      margins,
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const zip = await JSZip.loadAsync(docxBuffer);
    const mediaFiles = Object.keys(zip.files).filter((k) => k.startsWith('word/media/'));
    expect(mediaFiles.length).toBeGreaterThanOrEqual(1);

    const xml = await zip.file('word/document.xml')!.async('string');
    const xmlUpper = xml.toUpperCase();
    for (const color of ['FFC000', '00B0F0', 'A31515', '002060', 'FEF3C7', 'FFFBEB', 'D97706', '000000']) {
      expect(xmlUpper, `expected DOCX to contain color ${color}`).toContain(color);
    }
    expect(xml).toContain('PLANO DE ENSINO COM DESENVOLVIMENTO DO PLANO DE AULA');
    expect(xml).toContain('APRENDIZAGENS ESSENCIAIS (AE) DO BIMESTRE:');
    expect(xml).toContain('Taxonomia de Bloom');
    expect(xml).toContain('ESTRATÉGIA/METODOLOGIAS');
    expect(xml).toContain('PLANO DE AULA SEMANAL');
    expect(xml).toContain('REFERÊNCIAS');
    expect(xml).toContain('SARESP');

    // A4 portrait check (w < h)
    const pgSz = xml.match(/<w:pgSz[^>]*w:w="(\d+)"[^>]*w:h="(\d+)"/);
    expect(pgSz).not.toBeNull();
    expect(Number(pgSz![1])).toBeLessThan(Number(pgSz![2]));

    // PDF verification
    const pdfRes = await generateLessonPlanPdfBlob({
      escola: 'E.E. Modelo Estadual',
      docente: 'Profa. Maria Clara',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: fullWeeks,
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      academicYear: '2027',
      format: 'campinas-leste',
      margins,
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const parsedPdf = await PDFDocument.load(await pdfRes.blob.arrayBuffer());
    const p0 = parsedPdf.getPage(0).getSize();
    expect(p0.width).toBeLessThan(p0.height);

    const extracted = await extractPdfText(pdfRes.blob);
    expect(extracted.text).toContain('PLANO DE ENSINO');
    expect(extracted.text).toContain('APRENDIZAGENS ESSENCIAIS');
    expect(extracted.text).toContain('Taxonomia de Bloom');
    expect(extracted.text).toContain('METODOLOGIAS');
    expect(extracted.text).toContain('PLANO DE AULA SEMANAL');
    expect(extracted.text).toContain('REFERÊNCIAS');
    expect(extracted.text).toContain('SARESP');

    // Standalone HTML & Print HTML parity
    const standalone = buildStandaloneHtmlDocument(docHtml, 'campinas-leste', '2027', margins);
    expect(standalone).toContain('size: A4 portrait');
    expect(standalone).toContain('Cambria');
    expect(standalone).toContain('#ffc000');
    expect(standalone).toContain('#00b0f0');

    const printHtml = buildPrintIframeHtml(docHtml, 'campinas-leste', margins);
    expect(printHtml).toContain('size: A4 portrait');
    expect(printHtml).not.toContain('td { border: 1pt solid black !important;');
  });

  it('clones Modo Oficial 1 Editável (campinas-leste-custom) preserving custom project allocations', async () => {
    const customAlloc = {
      0: {
        lessonKeys: [`oficial|${sampleLessons[0].id}`, `oficial|${sampleLessons[1].id}`],
        projectDates: '',
        projectDescription: '',
      },
      1: {
        lessonKeys: [],
        projectDates: '18 a 22/02/2027',
        projectDescription: 'Feira Matemática Integrada',
      },
    };

    const { docHtml, fullWeeks } = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleLessons.map((l) => `oficial|${l.id}`),
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      planFormat: 'campinas-leste-custom',
      uploadedDb: {},
      weeklyCustomAllocations: customAlloc,
      items: sampleLessons,
      schoolName: 'E.E. Customizada',
      docenteName: 'Prof. Carlos',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'A definir',
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });

    expect(docHtml).toContain('Feira Matemática Integrada');

    const docxBuffer = await documentEngine.generateNativeDocxBuffer({
      escola: 'E.E. Customizada',
      docente: 'Prof. Carlos',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: fullWeeks,
      academicYear: '2027',
      format: 'campinas-leste-custom',
      margins,
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const zip = await JSZip.loadAsync(docxBuffer);
    const xml = await zip.file('word/document.xml')!.async('string');
    expect(xml.toUpperCase()).toContain('FFC000');
    expect(xml.toUpperCase()).toContain('00B0F0');
    expect(xml).toContain('Feira Matemática Integrada');

    const pdfRes = await generateLessonPlanPdfBlob({
      escola: 'E.E. Customizada',
      docente: 'Prof. Carlos',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: fullWeeks,
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      academicYear: '2027',
      format: 'campinas-leste-custom',
      margins,
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const extracted = await extractPdfText(pdfRes.blob);
    expect(extracted.text).toContain('Feira Matemática Integrada');
  });

  it('clones Modelo EFAPE (ava-efape) with all 11 sections, exact colors, signatures, footer, and 1 week per page', async () => {
    const efapeWeeks = [
      {
        semana: 1,
        periodo: '11/02 a 13/02/2027',
        aulas_escopo: 'Aula 1, Aula 2',
        ae: '<li>EF06MA02 - Reconhecer representações decimais</li><li>EF06MA03 - Resolver operações fundamentais</li>',
        acoes_bloom: '<li>Compreender</li>',
        conteudos: '<li>Ordens e classes</li><li>Adição e subtração</li>',
        estrategia: 'A- Aula expositiva',
        avaliacao: 'Formativa',
        lessons: sampleLessons.slice(0, 2),
        prioritySummary: {
          exam: 'SARESP' as const,
          codes: ['EF06MA02', 'EF06MA03'],
          focusNotes: ['Números racionais'],
          lessonCount: 2,
        },
      },
      {
        semana: 2,
        periodo: '15/02 a 19/02/2027',
        aulas_escopo: 'Aula 3, Aula 4',
        ae: '<li>EF06MA07 - Comparar frações</li><li>EF06MA13 - Calcular porcentagens</li>',
        acoes_bloom: '<li>Aplicar</li>',
        conteudos: '<li>Frações equivalentes</li><li>Porcentagens básicas</li>',
        estrategia: 'E- Aprendizagem baseada em problemas',
        avaliacao: 'Formativa',
        lessons: sampleLessons.slice(2, 4),
        prioritySummary: {
          exam: 'SARESP' as const,
          codes: ['EF06MA07', 'EF06MA13'],
          focusNotes: ['Frações e porcentagens'],
          lessonCount: 2,
        },
      },
    ];

    const docxBuffer = await documentEngine.generateNativeDocxBuffer({
      escola: 'E.E. Modelo EFAPE',
      docente: 'Profa. Ana Paula',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: efapeWeeks,
      academicYear: '2027',
      format: 'ava-efape',
      margins,
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const zip = await JSZip.loadAsync(docxBuffer);
    expect(Object.keys(zip.files).some((k) => k.startsWith('word/media/'))).toBe(true);
    const xml = await zip.file('word/document.xml')!.async('string');
    const xmlUpper = xml.toUpperCase();
    for (const color of ['DE2728', '1B365D', 'F3F4F6', 'FAFAFA', 'F9FAFB', 'FEF3C7', 'D97706']) {
      expect(xmlUpper, `expected EFAPE DOCX to contain color ${color}`).toContain(color);
    }
    for (const section of [
      'DADOS DE IDENTIFICAÇÃO',
      'HABILIDADES',
      'OBJETO DE CONHECIMENTO',
      'FOCO PEDAGÓGICO',
      'OBJETIVOS DA AULA',
      'APRENDIZAGEM ESSENCIAL',
      'ESPAÇO FÍSICO OU AMBIENTE DE APRENDIZAGEM',
      'ESTRATÉGIAS DE DESENVOLVIMENTO',
      'ABERTURA:',
      'DESENVOLVIMENTO:',
      'ENCERRAMENTO:',
      'CRITÉRIOS DE AVALIAÇÃO',
      'INSTRUMENTOS DE AVALIAÇÃO',
      'REFERÊNCIAS',
      'Assinatura do(a) Professor(a)',
      'COORDENAÇÃO PEDAGÓGICA / DIREÇÃO',
      'avaefape.educacao.sp.gov.br',
    ]) {
      expect(xml, `expected EFAPE DOCX to contain "${section}"`).toContain(section);
    }

    const pdfRes = await generateLessonPlanPdfBlob({
      escola: 'E.E. Modelo EFAPE',
      docente: 'Profa. Ana Paula',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: efapeWeeks,
      trabalhosDate: '',
      avaliacoesDate: '',
      academicYear: '2027',
      format: 'ava-efape',
      margins,
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    expect(pdfRes.pageCount).toBeGreaterThanOrEqual(2);
    const extracted = await extractPdfText(pdfRes.blob);
    expect(extracted.text).toContain('AVA-EFAPE');
    expect(extracted.text).toContain('HABILIDADES');
    expect(extracted.text).toContain('ABERTURA:');
    expect(extracted.text).toContain('avaefape.educacao.sp.gov.br');
  });

  it('toggles bullet markers and numbering across HTML, DOCX, and PDF via useTopicMarkersAndNumbering', async () => {
    const optsOn = { ...DEFAULT_PLAN_DISPLAY_OPTIONS, useTopicMarkersAndNumbering: true };
    const optsOff = { ...DEFAULT_PLAN_DISPLAY_OPTIONS, useTopicMarkersAndNumbering: false };

    const planOn = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleLessons.map((l) => `oficial|${l.id}`),
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: sampleLessons,
      schoolName: 'E.E. Marcadores',
      docenteName: 'Prof. Teste',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      trabalhosDate: '',
      avaliacoesDate: '',
      sarespDate: '',
      academicYear: '2027',
      displayOptions: optsOn,
    });

    const planOff = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleLessons.map((l) => `oficial|${l.id}`),
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: sampleLessons,
      schoolName: 'E.E. Marcadores',
      docenteName: 'Prof. Teste',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      trabalhosDate: '',
      avaliacoesDate: '',
      sarespDate: '',
      academicYear: '2027',
      displayOptions: optsOff,
    });

    // HTML assertions
    expect(planOn.docHtml).toContain('list-style-type: disc');
    expect(planOn.docHtml).toContain('<strong>1.</strong>');
    expect(planOn.docHtml).toContain('<strong>2.</strong>');
    expect(planOff.docHtml).not.toContain('list-style-type: disc');
    expect(planOff.docHtml).not.toContain('<strong>1.</strong>');
    expect(planOff.docHtml).not.toContain('<strong>2.</strong>');
    expect(planOff.docHtml).toContain('★ Prioritária SARESP');
    expect(planOff.docHtml).toContain('Ordens e classes numéricas');

    // DOCX assertions
    const docxOn = await documentEngine.generateNativeDocxBuffer({
      escola: 'E.E. Marcadores',
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: planOn.fullWeeks,
      academicYear: '2027',
      format: 'campinas-leste',
      margins,
      displayOptions: optsOn,
    });
    const docxOff = await documentEngine.generateNativeDocxBuffer({
      escola: 'E.E. Marcadores',
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: planOff.fullWeeks,
      academicYear: '2027',
      format: 'campinas-leste',
      margins,
      displayOptions: optsOff,
    });
    const xmlOn = await (await JSZip.loadAsync(docxOn)).file('word/document.xml')!.async('string');
    const xmlOff = await (await JSZip.loadAsync(docxOff)).file('word/document.xml')!.async('string');
    expect(xmlOn).toContain('• ');
    expect(xmlOn).toContain('1. ');
    expect(xmlOff).not.toContain('• ');
    expect(xmlOff).toContain('Ordens e classes numéricas');

    // PDF assertions
    const pdfOn = await generateLessonPlanPdfBlob({
      escola: 'E.E. Marcadores',
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: planOn.fullWeeks,
      trabalhosDate: '',
      avaliacoesDate: '',
      academicYear: '2027',
      format: 'campinas-leste',
      margins,
      displayOptions: optsOn,
    });
    const pdfOff = await generateLessonPlanPdfBlob({
      escola: 'E.E. Marcadores',
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: planOff.fullWeeks,
      trabalhosDate: '',
      avaliacoesDate: '',
      academicYear: '2027',
      format: 'campinas-leste',
      margins,
      displayOptions: optsOff,
    });
    const txtOn = (await extractPdfText(pdfOn.blob)).text;
    const txtOff = (await extractPdfText(pdfOff.blob)).text;
    expect(txtOn).toContain('•');
    expect(txtOn).toContain('1.');
    expect(txtOff).not.toContain('•');
    expect(txtOff).toContain('Ordens e classes numéricas');
  });
});
