import { describe, expect, it } from 'vitest';
import {
  analyzeLessonPriority,
  stripSkillCodesFromText,
  summarizeLessonsPriority,
} from '../features/curriculum/prioritySkills';
import { generateBimesterPlan } from '../features/planning/planGenerator';
import { PlanningToDocumentAdapter } from '../features/documents/adapter/PlanningToDocumentAdapter';
import { buildTemplatePlanContext } from '../features/templates/templateContextBuilder';
import { CurriculumItem, DEFAULT_PLAN_DISPLAY_OPTIONS } from '../types';

const sampleMathEFLessons: CurriculumItem[] = [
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
    titulo: 'Pensamento computacional plugado',
    conteudo: 'Fluxogramas simples',
    objetivos: 'Construir sequências lógicas',
    habilidade: 'EF06CO05',
    aprendizagem: 'Construir algoritmos com laços de repetição.',
    anoLetivo: '2027',
  },
  {
    id: 'm6-4',
    ano: '6º Ano',
    bimestre: '1º Bimestre',
    aula: '4',
    disciplina: 'Matemática',
    titulo: 'Frações equivalentes',
    conteudo: 'Comparação e ordenação de frações',
    objetivos: 'Comparar frações com diferentes denominadores',
    habilidade: 'EF06MA07',
    aprendizagem: 'AE4 - Compreender, comparar e ordenar frações.',
    anoLetivo: '2027',
  },
  {
    id: 'm6-5',
    ano: '6º Ano',
    bimestre: '1º Bimestre',
    aula: '5',
    disciplina: 'Matemática',
    titulo: 'Porcentagens básicas',
    conteudo: '10%, 25%, 50%, 75% e 100%',
    objetivos: 'Calcular porcentagens em problemas do cotidiano',
    habilidade: 'EF06MA13',
    aprendizagem: 'AE11 - Resolver problemas envolvendo porcentagens.',
    anoLetivo: '2027',
  },
];

const sampleMathEMLessons: CurriculumItem[] = [
  {
    id: 'mm1-1',
    ano: '1ª Série',
    bimestre: '1º Bimestre',
    aula: '1',
    disciplina: 'Matemática',
    titulo: 'Números racionais e proporcionalidade',
    conteudo: 'Grandezas diretamente e inversamente proporcionais',
    objetivos: 'Resolver problemas com variação de grandezas',
    habilidade: 'EM13MAT103',
    aprendizagem: 'AE1 - Utilizar operações com números racionais em grandezas e medidas.',
    anoLetivo: '2027',
  },
  {
    id: 'mm1-2',
    ano: '1ª Série',
    bimestre: '1º Bimestre',
    aula: '2',
    disciplina: 'Matemática',
    titulo: 'Função afim e gráficos',
    conteudo: 'Modelagem algébrica',
    objetivos: 'Analisar dependência entre grandezas',
    habilidade: 'EM13MAT401',
    aprendizagem: 'AE4 - Interpretar funções polinomiais de 1º grau em gráficos.',
    anoLetivo: '2027',
  },
];

describe('prioritySkills catalog & helpers', () => {
  it('identifies official 2027 Matemática EF SARESP priority skills', () => {
    for (const code of ['EF06MA02', 'EF07MA12', 'EF08MA20', 'EF09MA08', 'EF09MA21']) {
      const info = analyzeLessonPriority(
        { habilidade: code, disciplina: 'Matemática' },
        'ENSINO FUNDAMENTAL ANOS FINAIS',
        'Matemática'
      );
      expect(info, `expected ${code} to be prioritized for SARESP`).not.toBeNull();
      expect(info?.exam).toBe('SARESP');
      expect(info?.codes).toContain(code);
    }
  });

  it('identifies official 2027 Matemática EM Provão Paulista priority skills', () => {
    for (const code of ['EM13MAT103', 'EM13MAT308', 'EM13MAT401', 'EF07MA18']) {
      const info = analyzeLessonPriority(
        { habilidade: code, disciplina: 'Matemática' },
        'ENSINO MÉDIO',
        'Matemática'
      );
      expect(info, `expected ${code} to be prioritized for Provão Paulista`).not.toBeNull();
      expect(info?.exam).toBe('Provão Paulista');
      expect(info?.codes).toContain(code);
    }
  });

  it('identifies other evaluated subjects across EF and EM', () => {
    expect(
      analyzeLessonPriority({ habilidade: 'EF69LP05A', disciplina: 'Língua Portuguesa' }, 'ENSINO FUNDAMENTAL ANOS FINAIS', 'Língua Portuguesa')?.exam
    ).toBe('SARESP');
    expect(
      analyzeLessonPriority({ habilidade: 'EF06CI13', disciplina: 'Ciências' }, 'ENSINO FUNDAMENTAL ANOS FINAIS', 'Ciências')?.exam
    ).toBe('SARESP');
    expect(
      analyzeLessonPriority({ habilidade: 'EM13LGG103', disciplina: 'Língua Portuguesa' }, 'ENSINO MÉDIO', 'Língua Portuguesa')?.exam
    ).toBe('Provão Paulista');
    expect(
      analyzeLessonPriority({ habilidade: 'EM13CNT101', disciplina: 'Biologia' }, 'ENSINO MÉDIO', 'Biologia')?.exam
    ).toBe('Provão Paulista');
    expect(
      analyzeLessonPriority({ habilidade: 'EM13CNT204', disciplina: 'Física' }, 'ENSINO MÉDIO', 'Física')?.exam
    ).toBe('Provão Paulista');
    expect(
      analyzeLessonPriority({ habilidade: 'EM13CNT201', disciplina: 'Química' }, 'ENSINO MÉDIO', 'Química')?.exam
    ).toBe('Provão Paulista');
    expect(
      analyzeLessonPriority({ habilidade: 'EM13CHS101', disciplina: 'História' }, 'ENSINO MÉDIO', 'História')?.exam
    ).toBe('Provão Paulista');
    expect(
      analyzeLessonPriority({ habilidade: 'EM13CHS201', disciplina: 'Geografia' }, 'ENSINO MÉDIO', 'Geografia')?.exam
    ).toBe('Provão Paulista');
  });

  it('strictly excludes computing codes and non-exam subjects without explicit mention', () => {
    expect(
      analyzeLessonPriority({ habilidade: 'EF06CO05', disciplina: 'Matemática' }, 'ENSINO FUNDAMENTAL ANOS FINAIS', 'Matemática')
    ).toBeNull();
    expect(
      analyzeLessonPriority({ habilidade: 'EM13CO01', disciplina: 'Física' }, 'ENSINO MÉDIO', 'Física')
    ).toBeNull();
    expect(
      analyzeLessonPriority(
        { habilidade: 'EF06MA02', disciplina: 'Projeto de Vida', titulo: 'Meus sonhos' },
        'ENSINO FUNDAMENTAL ANOS FINAIS',
        'Projeto de Vida'
      )
    ).toBeNull();
    expect(
      analyzeLessonPriority(
        { disciplina: 'Orientação de Estudos', titulo: 'Preparatório SARESP de Matemática' },
        'ENSINO FUNDAMENTAL ANOS FINAIS',
        'Orientação de Estudos'
      )?.exam
    ).toBe('SARESP');
  });

  it('strips BNCC skill codes without breaking plain text or HTML tags', () => {
    expect(stripSkillCodesFromText('EF06MA02 - Reconhecer representações decimais')).toBe(
      'Reconhecer representações decimais'
    );
    expect(stripSkillCodesFromText('<ul><li>EF06MA02, EF06MA03 - Resolver problemas (EF06MA01)</li></ul>')).toBe(
      '<ul><li>Resolver problemas</li></ul>'
    );
    expect(stripSkillCodesFromText('Compreender frações (EM13MAT103)')).toBe('Compreender frações');
  });

  it('summarizes priority lessons excluding computing codes', () => {
    const summary = summarizeLessonsPriority(
      sampleMathEFLessons,
      'ENSINO FUNDAMENTAL ANOS FINAIS',
      'Matemática'
    );
    expect(summary.exam).toBe('SARESP');
    expect(summary.totalPriorityLessons).toBe(4);
    expect(summary.items.map((i) => i.code)).not.toContain('EF06CO05');
  });
});

describe('generateBimesterPlan displayOptions', () => {
  const baseEFParams = {
    dataSource: 'oficial' as const,
    orderedSelectedLessons: sampleMathEFLessons.map((l) => `oficial|${l.id}`),
    planSubject: 'Matemática',
    planGrade: '6º Ano',
    planBimester: '1º Bimestre',
    planFormat: 'campinas-leste' as const,
    uploadedDb: {},
    weeklyCustomAllocations: {},
    items: sampleMathEFLessons,
    schoolName: 'E.E. Modelo',
    docenteName: 'Professor Teste',
    selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' as const,
    trabalhosDate: '17 a 21/05/2027',
    avaliacoesDate: '14 a 18/06/2027',
    sarespDate: 'A definir',
    academicYear: '2027' as const,
  };

  it('renders SARESP highlight box and badges when highlightPrioritySkills is true', () => {
    const { docHtml, fullWeeks } = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, highlightPrioritySkills: true },
    });
    expect(docHtml).toContain('HABILIDADES PRIORITÁRIAS PARA O SARESP');
    expect(docHtml).toContain('★ Prioritária SARESP');
    expect(fullWeeks.some((w) => w.prioritySummary && w.prioritySummary.exam === 'SARESP')).toBe(true);
  });

  it('renders Provão Paulista highlight box for Ensino Médio', () => {
    const { docHtml } = generateBimesterPlan({
      ...baseEFParams,
      orderedSelectedLessons: sampleMathEMLessons.map((l) => `oficial|${l.id}`),
      planGrade: '1ª Série',
      items: sampleMathEMLessons,
      selectedSegment: 'ENSINO MÉDIO',
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, highlightPrioritySkills: true },
    });
    expect(docHtml).toContain('HABILIDADES PRIORITÁRIAS PARA O PROVÃO PAULISTA');
    expect(docHtml).toContain('★ Prioritária Provão Paulista');
  });

  it('removes SARESP highlight box and badges when highlightPrioritySkills is false', () => {
    const { docHtml } = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, highlightPrioritySkills: false },
    });
    expect(docHtml).not.toContain('HABILIDADES PRIORITÁRIAS PARA O SARESP');
    expect(docHtml).not.toContain('★ Prioritária SARESP');
  });

  it('strips all skill codes from generated HTML when includeSkillCodes is false', () => {
    const { docHtml } = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, includeSkillCodes: false },
    });
    expect(docHtml).not.toMatch(/EF06MA02|EF06MA03|EF06MA07|EF06MA13|EF06CO05/);
  });

  it('omits automatic verification activities when includeVerificationActivities is false', () => {
    const { fullWeeks } = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, includeVerificationActivities: false },
    });
    const allLessons = fullWeeks.flatMap((w) => w.lessons || []);
    expect(allLessons.some((l: any) => l.num === 999)).toBe(false);
  });

  it('hides Bloom, Strategies, Calendar Dates, and References sections individually', () => {
    const noBloom = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, showBloomReference: false },
    });
    expect(noBloom.docHtml).not.toContain('1. Conhecimento/Memorizar: Verbos:');

    const noStrategies = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, showStrategiesLegend: false },
    });
    expect(noStrategies.docHtml).not.toContain('ESTRATÉGIA/METODOLOGIAS');

    const noDates = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, showCalendarDates: false },
    });
    expect(noDates.docHtml).not.toContain('FERIADOS E PONTO FACULTATIVO');
    expect(noDates.docHtml).not.toContain('<strong>Datas:</strong>');

    const noRefs = generateBimesterPlan({
      ...baseEFParams,
      displayOptions: { ...DEFAULT_PLAN_DISPLAY_OPTIONS, showReferences: false },
    });
    expect(noRefs.docHtml).not.toContain('REFERÊNCIAS');
  });
});

describe('DOCX adapter and template context builder respect displayOptions', () => {
  it('PlanningToDocumentAdapter omits dates row, inserts priority table, and strips codes', () => {
    const { fullWeeks } = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleMathEFLessons.map((l) => `oficial|${l.id}`),
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: sampleMathEFLessons,
      schoolName: 'E.E. Modelo',
      docenteName: 'Professor Teste',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'A definir',
      academicYear: '2027',
      displayOptions: DEFAULT_PLAN_DISPLAY_OPTIONS,
    });

    const adapter = new PlanningToDocumentAdapter();
    const model = adapter.adapt({
      escola: 'E.E. Modelo',
      docente: 'Professor Teste',
      segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      componente: 'Matemática',
      serie: '6º Ano',
      bimestre: '1º Bimestre',
      semanas: fullWeeks,
      format: 'campinas-leste',
      margins: { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 },
      academicYear: '2027',
      displayOptions: {
        ...DEFAULT_PLAN_DISPLAY_OPTIONS,
        showCalendarDates: false,
        includeSkillCodes: false,
        highlightPrioritySkills: true,
      },
    });

    const serialized = JSON.stringify(model.blocks);
    expect(serialized).toContain('HABILIDADES PRIORITÁRIAS PARA O SARESP');
    expect(serialized).not.toContain('Datas:');
    expect(serialized).not.toMatch(/EF06MA02|EF06MA03|EF06MA07|EF06MA13/);
  });

  it('buildTemplatePlanContext respects highlightPrioritySkills and includeSkillCodes', () => {
    const ctxOn = buildTemplatePlanContext({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleMathEFLessons.map((l) => `oficial|${l.id}`),
      availableLessons: sampleMathEFLessons,
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      uploadedDb: {},
      items: sampleMathEFLessons,
      schoolName: 'E.E. Modelo',
      docenteName: 'Professor Teste',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      subjectCategory: 'FGB',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'A definir',
      academicYear: '2027',
      options: {
        rowMode: 'semanal',
        includeSkillCodes: true,
        includeVerificationActivities: true,
        listStyle: 'bullets',
        highlightPrioritySkills: true,
      },
    });
    expect(ctxOn.aulas.some((a) => a.habilidades.includes('[Prioritária SARESP]'))).toBe(true);

    const ctxOff = buildTemplatePlanContext({
      dataSource: 'oficial',
      orderedSelectedLessons: sampleMathEFLessons.map((l) => `oficial|${l.id}`),
      availableLessons: sampleMathEFLessons,
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '1º Bimestre',
      uploadedDb: {},
      items: sampleMathEFLessons,
      schoolName: 'E.E. Modelo',
      docenteName: 'Professor Teste',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      subjectCategory: 'FGB',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'A definir',
      academicYear: '2027',
      options: {
        rowMode: 'semanal',
        includeSkillCodes: false,
        includeVerificationActivities: true,
        listStyle: 'bullets',
        highlightPrioritySkills: false,
      },
    });
    expect(ctxOff.aulas.some((a) => /Prioritária\s+SARESP/i.test(a.habilidades))).toBe(false);
    expect(ctxOff.aulas.some((a) => /EF06MA02/.test(a.habilidades))).toBe(false);
  });
});
