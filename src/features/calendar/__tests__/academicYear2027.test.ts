import { describe, it, expect } from 'vitest';
import {
  getBimestreDateRange,
  getCalendarConfig,
  getWeekPeriod,
  getWeeksForBimestre,
} from '../academicCalendar';
import {
  getCombinedCurriculumDataByYear,
  getOfficialCurriculumData,
} from '../../curriculum/curriculumMappers';
import { generateBimesterPlan } from '../../planning/planGenerator';
import { buildTemplatePlanContext } from '../../templates/templateContextBuilder';
import { normalizeBimester, normalizeFilter } from '../../curriculum/subjectCatalog';

describe('2026 vs 2027 Academic Calendar and Curriculum Isolation', () => {
  it('returns the exact 2027 bimester date ranges and week counts', () => {
    expect(getBimestreDateRange('1º Bimestre', '2027')).toBe('1º (11/02 a 23/04/2027)');
    expect(getBimestreDateRange('2º Bimestre', '2027')).toBe('2º (26/04 a 06/07/2027)');
    expect(getBimestreDateRange('3º Bimestre', '2027')).toBe('3º (26/07 a 05/10/2027)');
    expect(getBimestreDateRange('4º Bimestre', '2027')).toBe('4º (06/10 a 22/12/2027)');

    expect(getWeeksForBimestre('1º Bimestre', '2027')).toHaveLength(11);
    expect(getWeeksForBimestre('2º Bimestre', '2027')).toHaveLength(11);
    expect(getWeeksForBimestre('3º Bimestre', '2027')).toHaveLength(11);
    expect(getWeeksForBimestre('4º Bimestre', '2027')).toHaveLength(12);

    expect(getWeekPeriod('1º Bimestre', 0, '2027')).toBe('11/02 a 12/02/2027');
    expect(getWeekPeriod('1º Bimestre', 10, '2027')).toContain('19/04 a 23/04/2027');
    expect(getWeekPeriod('2º Bimestre', 0, '2027')).toBe('26/04 a 30/04/2027');
    expect(getWeekPeriod('2º Bimestre', 10, '2027')).toContain('05/07 a 06/07/2027');
    expect(getWeekPeriod('3º Bimestre', 0, '2027')).toBe('26/07 a 30/07/2027');
    expect(getWeekPeriod('3º Bimestre', 10, '2027')).toContain('04/10 a 05/10/2027');
    expect(getWeekPeriod('4º Bimestre', 0, '2027')).toBe('06/10 a 08/10/2027');
    expect(getWeekPeriod('4º Bimestre', 11, '2027')).toContain('20/12 a 22/12/2027');
  });

  it('preserves 2026 calendar defaults when year is omitted or set to 2026', () => {
    expect(getCalendarConfig().year).toBe(2026);
    expect(getCalendarConfig('2027').year).toBe(2027);
    expect(getBimestreDateRange('1º Bimestre')).toBe('1º (02/02 a 10/04/2026)');
    expect(getWeeksForBimestre('1º Bimestre')).toHaveLength(10);
    expect(getWeeksForBimestre('4º Bimestre')).toHaveLength(11);
  });

  it('keeps 2026 and 2027 Matemática curriculum datasets cleanly separated with zero ID overlap', () => {
    const ef2026 = getOfficialCurriculumData('ENSINO FUNDAMENTAL ANOS FINAIS', 'FGB', '2026').filter(
      (i) => normalizeFilter(i.disciplina) === normalizeFilter('Matemática')
    );
    const ef2027 = getOfficialCurriculumData('ENSINO FUNDAMENTAL ANOS FINAIS', 'FGB', '2027').filter(
      (i) => normalizeFilter(i.disciplina) === normalizeFilter('Matemática')
    );
    const em2026 = getOfficialCurriculumData('ENSINO MÉDIO', 'FGB', '2026').filter(
      (i) => normalizeFilter(i.disciplina) === normalizeFilter('Matemática')
    );
    const em2027 = getOfficialCurriculumData('ENSINO MÉDIO', 'FGB', '2027').filter(
      (i) => normalizeFilter(i.disciplina) === normalizeFilter('Matemática')
    );

    expect(ef2026.length).toBe(520);
    expect(em2026.length).toBe(312);
    expect(ef2027.length).toBe(460);
    expect(em2027.length).toBe(280);

    const ids2026 = new Set([...ef2026, ...em2026].map((i) => i.id));
    const ids2027 = new Set([...ef2027, ...em2027].map((i) => i.id));
    const overlap = Array.from(ids2026).filter((id) => ids2027.has(id));
    expect(overlap).toHaveLength(0);
  });

  it('generates a 2027 bimester plan with 2027 calendar ranges, 11/12 weeks, and Ano Letivo 2027', () => {
    const items2027 = getCombinedCurriculumDataByYear('2027');
    const math1B = getOfficialCurriculumData('ENSINO MÉDIO', 'FGB', '2027').filter(
      (i) =>
        normalizeFilter(i.disciplina) === normalizeFilter('Matemática') &&
        normalizeFilter(i.ano) === normalizeFilter('1ª Série') &&
        normalizeBimester(i.bimestre) === normalizeBimester('1º Bimestre')
    );

    expect(math1B.length).toBe(24);
    const selectedKeys = math1B.map((l) => `oficial|${l.id}`);

    const result1B = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: selectedKeys,
      planSubject: 'Matemática',
      planGrade: '1ª Série',
      planBimester: '1º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: items2027,
      schoolName: 'E.E. Teste 2027',
      docenteName: 'Prof. Teste',
      selectedSegment: 'ENSINO MÉDIO',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'A definir',
      academicYear: '2027',
    });

    expect(result1B.fullWeeks).toHaveLength(11);
    expect(result1B.fullWeeks[0].periodo).toBe('11/02 a 12/02/2027');
    expect(result1B.fullWeeks[10].periodo).toContain('19/04 a 23/04/2027');
    expect(result1B.docHtml).toContain('<strong>Ano Letivo:</strong> 2027');
    expect(result1B.docHtml).toContain('11/02 a 23/04/2027');

    const math4B = getOfficialCurriculumData('ENSINO MÉDIO', 'FGB', '2027').filter(
      (i) =>
        normalizeFilter(i.disciplina) === normalizeFilter('Matemática') &&
        normalizeFilter(i.ano) === normalizeFilter('1ª Série') &&
        normalizeBimester(i.bimestre) === normalizeBimester('4º Bimestre')
    );
    const result4B = generateBimesterPlan({
      dataSource: 'oficial',
      orderedSelectedLessons: math4B.map((l) => `oficial|${l.id}`),
      planSubject: 'Matemática',
      planGrade: '1ª Série',
      planBimester: '4º Bimestre',
      planFormat: 'campinas-leste',
      uploadedDb: {},
      weeklyCustomAllocations: {},
      items: items2027,
      schoolName: 'E.E. Teste 2027',
      docenteName: 'Prof. Teste',
      selectedSegment: 'ENSINO MÉDIO',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'Novembro/2027',
      academicYear: '2027',
    });

    expect(result4B.fullWeeks).toHaveLength(12);
    expect(result4B.fullWeeks[0].periodo).toBe('06/10 a 08/10/2027');
    expect(result4B.fullWeeks[11].periodo).toContain('20/12 a 22/12/2027');
  });

  it('builds template plan context for 2027 with ano_letivo=2027 and exact 2027 date range', () => {
    const items2027 = getCombinedCurriculumDataByYear('2027');
    const math2B = getOfficialCurriculumData('ENSINO FUNDAMENTAL ANOS FINAIS', 'FGB', '2027').filter(
      (i) =>
        normalizeFilter(i.disciplina) === normalizeFilter('Matemática') &&
        normalizeFilter(i.ano) === normalizeFilter('6º Ano') &&
        normalizeBimester(i.bimestre) === normalizeBimester('2º Bimestre')
    );

    const ctx = buildTemplatePlanContext({
      dataSource: 'oficial',
      orderedSelectedLessons: math2B.map((l) => `oficial|${l.id}`),
      availableLessons: math2B,
      planSubject: 'Matemática',
      planGrade: '6º Ano',
      planBimester: '2º Bimestre',
      uploadedDb: {},
      items: items2027,
      schoolName: 'E.E. Modelo',
      docenteName: 'Docente Modelo',
      selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS',
      subjectCategory: 'FGB',
      trabalhosDate: '17 a 21/05/2027',
      avaliacoesDate: '14 a 18/06/2027',
      sarespDate: 'Novembro/2027',
      academicYear: '2027',
      options: {
        rowMode: 'semanal',
        includeSkillCodes: true,
        includeVerificationActivities: true,
        listStyle: 'bullets',
      },
    });

    expect(ctx.scalars.ano_letivo).toBe('2027');
    expect(ctx.semanas).toHaveLength(11);
    expect(ctx.scalars.periodo_letivo).toContain('26/04');
    expect(ctx.scalars.periodo_letivo).toContain('06/07');
  });
});
