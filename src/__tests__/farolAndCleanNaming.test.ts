import { describe, it, expect } from 'vitest';
import JSZip from 'jszip';
import { PROVA_PAULISTA_FAROL_DATA } from '../data/provaPaulistaFarolData';
import {
  getFarolMatchesForLesson,
  getFarolSummaryForWeek,
  getProvaPaulistaFarol,
  parseLessonNumber,
} from '../features/curriculum/provaPaulistaFarol';
import {
  buildPlanExportFileName,
  getPlanFormatFileSlug,
} from '../features/documents/exportService';
import { documentEngine } from '../features/documents/documentEngine';
import { generateLessonPlanPdfBlob } from '../features/pdf/pdfEngine';
import { buildDocumentHTML } from '../lib/documentGenerator';
import { buildAvaEfapeDocumentHTML } from '../data/subjectMappings';
import {
  DEFAULT_PLAN_DISPLAY_OPTIONS,
  type PlanDisplayOptions,
  type PlanFormat,
  type WeekPlan,
} from '../types';

async function extractPdfText(blob: Blob): Promise<string> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const doc = await pdfjs.getDocument({ data: bytes }).promise;
  let full = '';
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    full += tc.items.map((it: any) => it.str || '').join(' ') + '\n';
  }
  return full;
}

function compactText(value: string): string {
  return String(value || '').replace(/\s+/g, '').toUpperCase();
}

async function extractDocxXml(buffer: Buffer): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const xml = await zip.file('word/document.xml')?.async('string');
  return xml || '';
}

const SAMPLE_WEEKS_MAT_6_B1: WeekPlan[] = [
  {
    semana: 1,
    periodo: '11/02 a 13/02/2027',
    aulas_escopo: '1, 2, 3, 4',
    ae: '<ul><li>AE1 – Compor e decompor números naturais de diferentes ordens.</li></ul>',
    acoes_bloom: '<ul><li>Compreender e aplicar valor posicional.</li></ul>',
    conteudos:
      '<ul><li>Aula 1: Sistema de numeração decimal</li><li>Aula 2: Valor posicional</li><li>Aula 3: Composição</li><li>Aula 4: Decomposição</li></ul>',
    estrategia: 'A- Aula expositiva dialogada;',
    estrategia_verificacao: 'Verificação oral em dupla.',
    avaliacao: 'Formativa / Registro no caderno',
    lessons: [
      {
        num: 1,
        aula: 'Aula 1',
        titulo: 'Aquecimento: Sistema de numeração decimal',
        conteudo: 'Características do sistema de numeração decimal',
        objetivos: 'Reconhecer o sistema decimal.',
      },
      {
        num: 2,
        aula: 'Aula 2',
        titulo: 'Desenvolvimento: Valor posicional',
        conteudo: 'Valor posicional e função do zero',
        objetivos: 'Identificar valor posicional.',
      },
      {
        num: 3,
        aula: 'Aula 3',
        titulo: 'Desenvolvimento: Composição',
        conteudo: 'Composição e decomposição',
        objetivos: 'Compor números naturais.',
      },
      {
        num: 999,
        aula: 'Atividade Verificadora',
        titulo: 'Verificação',
        conteudo: 'Atividade verificadora',
      },
    ],
  },
];

const DEFAULT_MARGINS = { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 };

describe('Faróis da Prova Paulista & Clean Naming (no Campinas Leste / default school)', () => {
  it('contains all 18 validated official SEDUC-SP Faróis (12 EF sum=20, 6 EM sum=25)', () => {
    expect(PROVA_PAULISTA_FAROL_DATA).toHaveLength(18);
    const ef = PROVA_PAULISTA_FAROL_DATA.filter(
      (f) => f.segmento === 'ENSINO FUNDAMENTAL ANOS FINAIS'
    );
    const em = PROVA_PAULISTA_FAROL_DATA.filter((f) => f.segmento === 'ENSINO MÉDIO');
    expect(ef).toHaveLength(12);
    expect(em).toHaveLength(6);

    for (const item of PROVA_PAULISTA_FAROL_DATA) {
      const sum = item.blocos.reduce((acc, b) => acc + b.questoes, 0);
      expect(sum).toBe(item.totalQuestoes);
      expect(item.totalQuestoes).toBe(
        item.segmento === 'ENSINO FUNDAMENTAL ANOS FINAIS' ? 20 : 25
      );
      for (const bloco of item.blocos) {
        expect(bloco.aeCode).toMatch(/^AE\d+$/);
        expect(bloco.descricao.length).toBeGreaterThan(10);
        expect(bloco.conteudos.length).toBeGreaterThan(0);
        for (const row of bloco.conteudos) {
          expect(row.conteudoAvaliado.length).toBeGreaterThan(5);
          expect(row.lessonNums.length).toBeGreaterThan(0);
        }
      }
    }

    // Lookup matches EF 6º-9º and EM 1ª-2ª (1º-3º Bim)
    expect(getProvaPaulistaFarol('Matemática', '6º Ano', '1º Bimestre', '2027')).not.toBeNull();
    expect(getProvaPaulistaFarol('matematica', '9º ano', '3º bimestre', '2027')).not.toBeNull();
    expect(getProvaPaulistaFarol('Matemática', '1ª Série', '1º Bimestre', '2027')).not.toBeNull();
    expect(getProvaPaulistaFarol('Matemática', '2ª Série', '3º Bimestre', '2027')).not.toBeNull();

    // Unavailable combinations return null
    expect(getProvaPaulistaFarol('Matemática', '6º Ano', '4º Bimestre', '2027')).toBeNull();
    expect(getProvaPaulistaFarol('Matemática', '3ª Série', '1º Bimestre', '2027')).toBeNull();
    expect(getProvaPaulistaFarol('Língua Portuguesa', '6º Ano', '1º Bimestre', '2027')).toBeNull();

    // Lesson matching ignores sentinel 999
    expect(parseLessonNumber({ num: 999, aula: '999' })).toBeNull();
    expect(parseLessonNumber({ aula: 'Aula 5' })).toBe(5);
    const farol6B1 = getProvaPaulistaFarol('Matemática', '6º Ano', '1º Bimestre', '2027');
    expect(getFarolMatchesForLesson(farol6B1, 2).length).toBeGreaterThan(0);
    expect(getFarolMatchesForLesson(farol6B1, 999)).toEqual([]);
    const weekSummary = getFarolSummaryForWeek(farol6B1, SAMPLE_WEEKS_MAT_6_B1[0].lessons);
    expect(weekSummary).not.toBeNull();
    expect(weekSummary?.items[0].aeCode).toBe('AE1');
  });

  it('never includes campinas or campinas-leste in any exported file name', async () => {
    const formats: PlanFormat[] = ['campinas-leste', 'campinas-leste-custom', 'ava-efape'];
    const exts: Array<'docx' | 'doc' | 'html' | 'pdf'> = ['docx', 'doc', 'html', 'pdf'];

    for (const format of formats) {
      const slug = getPlanFormatFileSlug(format);
      expect(slug.toLowerCase()).not.toContain('campinas');
      for (const ext of exts) {
        const name = buildPlanExportFileName(
          {
            academicYear: '2027',
            format,
            componente: 'Matemática',
            serie: '6º Ano',
            bimestre: '1º Bimestre',
          },
          ext
        );
        expect(name.toLowerCase()).not.toContain('campinas');
        expect(name).toMatch(new RegExp(`\\.${ext}$`));
      }

      const pdfRes = await generateLessonPlanPdfBlob({
        escola: '',
        diretoria: '',
        docente: '',
        segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
        componente: 'Matemática',
        serie: '6º Ano',
        bimestre: '1º Bimestre',
        semanas: SAMPLE_WEEKS_MAT_6_B1,
        trabalhosDate: '',
        avaliacoesDate: '',
        academicYear: '2027',
        format,
        margins: DEFAULT_MARGINS,
        displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
      });
      expect(pdfRes.fileName.toLowerCase()).not.toContain('campinas');
    }
  });

  it('omits Campinas Leste and hardcoded school/URE strings when empty, and renders user values when provided', async () => {
    const forbidden = [
      'campinas leste',
      'diretoria de ensino / unidade regional',
      'e.e. nome da unidade escolar',
      'e.e. unidade escolar',
    ];

    const emptyHtml = buildDocumentHTML(
      '',
      '',
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Matemática',
      '6º Ano',
      '1º Bimestre',
      SAMPLE_WEEKS_MAT_6_B1,
      '',
      '',
      '2027',
      DEFAULT_PLAN_DISPLAY_OPTIONS,
      ''
    );
    const emptyDocx = await documentEngine.generateNativeDocxBuffer({
      escola: '',
      diretoria: '',
      docente: '',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      format: 'campinas-leste',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const emptyDocxXml = await extractDocxXml(emptyDocx);
    const emptyPdf = await generateLessonPlanPdfBlob({
      escola: '',
      diretoria: '',
      docente: '',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      trabalhosDate: '',
      avaliacoesDate: '',
      format: 'campinas-leste',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const emptyPdfText = await extractPdfText(emptyPdf.blob);

    for (const phrase of forbidden) {
      expect(emptyHtml.toLowerCase()).not.toContain(phrase);
      expect(emptyDocxXml.toLowerCase()).not.toContain(phrase);
      expect(emptyPdfText.toLowerCase()).not.toContain(phrase);
    }

    // With user-supplied values
    const userUre = 'URE Personalizada Teste';
    const userEscola = 'Escola Estadual Horizonte Novo';
    const filledHtml = buildDocumentHTML(
      userEscola,
      'Prof. Teste',
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Matemática',
      '6º Ano',
      '1º Bimestre',
      SAMPLE_WEEKS_MAT_6_B1,
      '',
      '',
      '2027',
      DEFAULT_PLAN_DISPLAY_OPTIONS,
      userUre
    );
    const filledDocx = await documentEngine.generateNativeDocxBuffer({
      escola: userEscola,
      diretoria: userUre,
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      format: 'campinas-leste',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const filledDocxXml = await extractDocxXml(filledDocx);
    const filledPdf = await generateLessonPlanPdfBlob({
      escola: userEscola,
      diretoria: userUre,
      docente: 'Prof. Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      trabalhosDate: '',
      avaliacoesDate: '',
      format: 'campinas-leste',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const filledPdfText = await extractPdfText(filledPdf.blob);

    expect(filledHtml.toUpperCase()).toContain(userUre.toUpperCase());
    expect(filledHtml.toUpperCase()).toContain(userEscola.toUpperCase());
    expect(filledDocxXml.toUpperCase()).toContain(userUre.toUpperCase());
    expect(filledDocxXml.toUpperCase()).toContain(userEscola.toUpperCase());
    expect(compactText(filledPdfText)).toContain(compactText(userUre));
    expect(compactText(filledPdfText)).toContain(compactText(userEscola));
  });

  it('includes Farol da Prova Paulista in HTML, DOCX, and PDF for Oficial and EFAPE when available and enabled', async () => {
    // Oficial ON
    const onHtml = buildDocumentHTML(
      'Escola Teste',
      'Docente',
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Matemática',
      '6º Ano',
      '1º Bimestre',
      SAMPLE_WEEKS_MAT_6_B1,
      '',
      '',
      '2027',
      DEFAULT_PLAN_DISPLAY_OPTIONS,
      'URE Teste'
    );
    const onDocx = await documentEngine.generateNativeDocxBuffer({
      escola: 'Escola Teste',
      diretoria: 'URE Teste',
      docente: 'Docente',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      format: 'campinas-leste',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const onDocxXml = await extractDocxXml(onDocx);
    const onPdf = await generateLessonPlanPdfBlob({
      escola: 'Escola Teste',
      diretoria: 'URE Teste',
      docente: 'Docente',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      trabalhosDate: '',
      avaliacoesDate: '',
      format: 'campinas-leste',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const onPdfText = await extractPdfText(onPdf.blob);

    expect(onHtml).toContain('FAROL DA PROVA PAULISTA');
    expect(onHtml).toContain('20 QUESTÕES');
    expect(onHtml).toContain('Farol Prova Paulista:');
    expect(onDocxXml).toContain('FAROL DA PROVA PAULISTA');
    expect(onDocxXml).toContain('Farol Prova Paulista:');
    expect(compactText(onPdfText)).toContain(compactText('FAROL DA PROVA PAULISTA'));
    expect(compactText(onPdfText)).toContain(compactText('Farol Prova Paulista:'));

    // Oficial OFF
    const offOpts: PlanDisplayOptions = {
      ...DEFAULT_PLAN_DISPLAY_OPTIONS,
      showProvaPaulistaFarol: false,
    };
    const offHtml = buildDocumentHTML(
      'Escola Teste',
      'Docente',
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Matemática',
      '6º Ano',
      '1º Bimestre',
      SAMPLE_WEEKS_MAT_6_B1,
      '',
      '',
      '2027',
      offOpts
    );
    expect(offHtml).not.toContain('FAROL DA PROVA PAULISTA');
    expect(offHtml).not.toContain('Farol Prova Paulista:');

    // EFAPE ON
    const efapeHtml = buildAvaEfapeDocumentHTML(
      'Escola Teste',
      'Docente',
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Matemática',
      '6º Ano',
      '1º Bimestre',
      [],
      SAMPLE_WEEKS_MAT_6_B1,
      '',
      '',
      '2027',
      DEFAULT_PLAN_DISPLAY_OPTIONS,
      'URE Teste'
    );
    const efapeDocx = await documentEngine.generateNativeDocxBuffer({
      escola: 'Escola Teste',
      diretoria: 'URE Teste',
      docente: 'Docente',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      format: 'ava-efape',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const efapeDocxXml = await extractDocxXml(efapeDocx);
    const efapePdf = await generateLessonPlanPdfBlob({
      escola: 'Escola Teste',
      diretoria: 'URE Teste',
      docente: 'Docente',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: SAMPLE_WEEKS_MAT_6_B1,
      trabalhosDate: '',
      avaliacoesDate: '',
      format: 'ava-efape',
      margins: DEFAULT_MARGINS,
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });
    const efapePdfText = await extractPdfText(efapePdf.blob);

    expect(efapeHtml).toContain('Farol da Prova Paulista (Conteúdos Avaliados nesta Semana)');
    expect(efapeHtml).toContain('URE Teste');
    expect(efapeDocxXml).toContain('FAROL DA PROVA PAULISTA (CONTEÚDOS AVALIADOS NESTA SEMANA)');
    expect(efapeDocxXml).toContain('URE Teste');
    expect(compactText(efapePdfText)).toContain(
      compactText('FAROL DA PROVA PAULISTA (CONTEÚDOS AVALIADOS NESTA SEMANA)')
    );
    expect(compactText(efapePdfText)).toContain(compactText('URE Teste'));

    // Subject without Farol (Língua Portuguesa) omits Farol cleanly
    const lpHtml = buildDocumentHTML(
      'Escola Teste',
      'Docente',
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Língua Portuguesa',
      '6º Ano',
      '1º Bimestre',
      SAMPLE_WEEKS_MAT_6_B1,
      '',
      '',
      '2027',
      DEFAULT_PLAN_DISPLAY_OPTIONS
    );
    expect(lpHtml).not.toContain('FAROL DA PROVA PAULISTA');
    expect(lpHtml).not.toContain('Farol Prova Paulista:');
  });
});
