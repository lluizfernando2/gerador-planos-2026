import {
  PROVA_PAULISTA_FAROL_DATA,
  type FarolAeBlock,
  type FarolContentRow,
  type ProvaPaulistaFarol,
} from '../../data/provaPaulistaFarolData';
import type { AcademicYear } from '../../types';

export type { FarolAeBlock, FarolContentRow, ProvaPaulistaFarol };

export interface FarolLessonMatch {
  aeCode: string;
  questoes: number;
  conteudoAvaliado: string;
  descritores: string[];
}

export interface FarolWeekAeSummary {
  aeCode: string;
  questoes: number;
  descricao: string;
  descritores: string[];
  lessonNums: number[];
  conteudos: Array<{
    conteudoAvaliado: string;
    aulas: string;
    matchedLessonNums: number[];
  }>;
}

export interface FarolWeekSummary {
  alinhamentoExame: string;
  totalQuestoes: number;
  items: FarolWeekAeSummary[];
  shortText: string;
}

function normalizeToken(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/°/g, 'o')
    .replace(/º/g, 'o')
    .replace(/ª/g, 'a')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Resolves the official SEDUC-SP Farol da Prova Paulista for a given subject, grade and bimester.
 * Returns null when no official Farol exists (e.g. 4º Bimestre, 3ª Série, or other subjects).
 */
export function getProvaPaulistaFarol(
  componente: string,
  serie: string,
  bimestre: string,
  _academicYear?: AcademicYear
): ProvaPaulistaFarol | null {
  const normDisc = normalizeToken(componente);
  const normSerie = normalizeToken(serie);
  const normBim = normalizeToken(bimestre);
  if (!normDisc || !normSerie || !normBim) return null;

  return (
    PROVA_PAULISTA_FAROL_DATA.find((item) => {
      return (
        normalizeToken(item.disciplina) === normDisc &&
        normalizeToken(item.serie) === normSerie &&
        normalizeToken(item.bimestre) === normBim
      );
    }) ?? null
  );
}

/**
 * Extracts a positive integer lesson number from a CurriculumItem or week lesson entry.
 * Ignores internal sentinel 999 (Atividade Verificadora).
 */
export function parseLessonNumber(lesson: unknown): number | null {
  if (lesson === null || lesson === undefined) return null;
  if (typeof lesson === 'number') {
    return Number.isInteger(lesson) && lesson > 0 && lesson !== 999 ? lesson : null;
  }
  if (typeof lesson === 'object') {
    const obj = lesson as Record<string, unknown>;
    const raw = obj.num ?? obj.aula ?? obj.numero;
    if (raw === null || raw === undefined) return null;
    if (typeof raw === 'number') {
      return Number.isInteger(raw) && raw > 0 && raw !== 999 ? raw : null;
    }
    const str = String(raw).trim();
    if (/verificadora|revisao|revisão|avaliacao|avaliação/i.test(str) && !/\d+/.test(str)) {
      return null;
    }
    const m = str.match(/(\d+)/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return Number.isInteger(n) && n > 0 && n !== 999 ? n : null;
  }
  if (typeof lesson === 'string') {
    const m = lesson.match(/(\d+)/);
    if (!m) return null;
    const n = parseInt(m[1], 10);
    return Number.isInteger(n) && n > 0 && n !== 999 ? n : null;
  }
  return null;
}

/**
 * Returns all Farol entries matching a specific lesson number.
 */
export function getFarolMatchesForLesson(
  farol: ProvaPaulistaFarol | null,
  lessonNum: number | null
): FarolLessonMatch[] {
  if (!farol || !lessonNum || lessonNum === 999) return [];
  const matches: FarolLessonMatch[] = [];
  for (const bloco of farol.blocos) {
    for (const row of bloco.conteudos) {
      if (row.lessonNums.includes(lessonNum)) {
        matches.push({
          aeCode: bloco.aeCode,
          questoes: bloco.questoes,
          conteudoAvaliado: row.conteudoAvaliado,
          descritores: bloco.descritores,
        });
      }
    }
  }
  return matches;
}

/**
 * Formats a sorted numeric array as natural Portuguese list: "2, 3 e 4".
 */
export function formatLessonNumListPt(nums: number[]): string {
  const unique = Array.from(new Set(nums)).sort((a, b) => a - b);
  if (unique.length === 0) return '';
  if (unique.length === 1) return `Aula ${unique[0]}`;
  const head = unique.slice(0, -1).join(', ');
  const tail = unique[unique.length - 1];
  return `Aulas ${head} e ${tail}`;
}

/**
 * Summarizes the Farol da Prova Paulista AEs/contents covered by the lessons in a single week.
 * Returns null if none of the week's lessons appear in the Farol.
 */
export function getFarolSummaryForWeek(
  farol: ProvaPaulistaFarol | null,
  lessons: unknown[] | undefined
): FarolWeekSummary | null {
  if (!farol || !Array.isArray(lessons) || lessons.length === 0) return null;

  const weekLessonNums = new Set<number>();
  for (const lesson of lessons) {
    const n = parseLessonNumber(lesson);
    if (n !== null) weekLessonNums.add(n);
  }
  if (weekLessonNums.size === 0) return null;

  const items: FarolWeekAeSummary[] = [];

  for (const bloco of farol.blocos) {
    const matchedRows: Array<{
      conteudoAvaliado: string;
      aulas: string;
      matchedLessonNums: number[];
    }> = [];
    const aeMatchedNums = new Set<number>();
    const seenContent = new Set<string>();

    for (const row of bloco.conteudos) {
      const overlap = row.lessonNums.filter((n) => weekLessonNums.has(n));
      if (overlap.length > 0) {
        for (const n of overlap) aeMatchedNums.add(n);
        const key = `${bloco.aeCode}::${row.conteudoAvaliado}`;
        if (!seenContent.has(key)) {
          seenContent.add(key);
          matchedRows.push({
            conteudoAvaliado: row.conteudoAvaliado,
            aulas: row.aulas,
            matchedLessonNums: overlap.sort((a, b) => a - b),
          });
        }
      }
    }

    if (matchedRows.length > 0) {
      items.push({
        aeCode: bloco.aeCode,
        questoes: bloco.questoes,
        descricao: bloco.descricao,
        descritores: bloco.descritores,
        lessonNums: Array.from(aeMatchedNums).sort((a, b) => a - b),
        conteudos: matchedRows,
      });
    }
  }

  if (items.length === 0) return null;

  const shortText = items
    .map((it) => {
      const qLabel = it.questoes === 1 ? '1 questão' : `${it.questoes} questões`;
      const lessonsLabel = formatLessonNumListPt(it.lessonNums);
      return `${it.aeCode} (${qLabel}) · ${lessonsLabel}`;
    })
    .join(' | ');

  return {
    alinhamentoExame: farol.alinhamentoExame,
    totalQuestoes: farol.totalQuestoes,
    items,
    shortText,
  };
}
