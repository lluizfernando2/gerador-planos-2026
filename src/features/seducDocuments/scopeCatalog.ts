import { getCombinedCurriculumDataByYear } from '../curriculum/curriculumMappers';
import {
  analyzeLessonPriority,
  extractSkillCodes,
  getPriorityExamForSegment,
} from '../curriculum/prioritySkills';
import { normalizeBimester, normalizeFilter } from '../curriculum/subjectCatalog';
import { AcademicYear, CurriculumItem } from '../../types';
import {
  ExtractedSourceDocument,
  ScopeAlignmentDiagnosis,
  ScopeCatalogEntry,
} from './types';

const GRADE_ORDER = ['6º Ano', '7º Ano', '8º Ano', '9º Ano', '1ª Série', '2ª Série', '3ª Série'];
const BIMESTER_ORDER = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];

export function inferSegmentFromGrade(
  grade?: string
): 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO' {
  const norm = (grade || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (
    norm.includes('serie') ||
    norm.includes('medio') ||
    /\b[123]\s*[aª]?\s*(?:em|s\b|serie)/i.test(norm)
  ) {
    return 'ENSINO MÉDIO';
  }
  return 'ENSINO FUNDAMENTAL ANOS FINAIS';
}

export function normalizeGradeInput(raw?: string): string {
  if (!raw) return '6º Ano';
  const norm = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (/\b6\b|6[oº°]/.test(norm)) return '6º Ano';
  if (/\b7\b|7[oº°]/.test(norm)) return '7º Ano';
  if (/\b8\b|8[oº°]/.test(norm)) return '8º Ano';
  if (/\b9\b|9[oº°]/.test(norm)) return '9º Ano';
  if (/1\s*[aª°]?\s*(?:serie|em)/.test(norm) || norm === '1' || norm === '1a') return '1ª Série';
  if (/2\s*[aª°]?\s*(?:serie|em)/.test(norm) || norm === '2' || norm === '2a') return '2ª Série';
  if (/3\s*[aª°]?\s*(?:serie|em)/.test(norm) || norm === '3' || norm === '3a') return '3ª Série';
  return raw.trim();
}

export function normalizeBimesterInput(raw?: string): string {
  if (!raw) return '1º Bimestre';
  const match = raw.match(/([1-4])/);
  if (match) {
    return `${match[1]}º Bimestre`;
  }
  return raw.trim();
}

function inferCategoryFromLesson(item: CurriculumItem): string {
  const disc = normalizeFilter(item.disciplina || '');
  if (
    disc.includes('projeto de vida') ||
    disc.includes('tecnologia') ||
    disc.includes('orientacao de estudo') ||
    disc.includes('financeira') ||
    disc.includes('redacao') ||
    disc.includes('empreendedorismo') ||
    disc.includes('atualidades') ||
    disc.includes('midias digitais')
  ) {
    return 'DIVERSIFICADA';
  }
  if (disc.includes('aprofundamento') || disc.includes('itinerario')) {
    return 'ITINERARIOS';
  }
  if (disc.includes('introducao') || disc.includes('administracao') || disc.includes('gestao') || disc.includes('tecnico')) {
    return 'TECNICO';
  }
  return 'FGB';
}

export function listScopeCatalog(yearFilter?: AcademicYear): ScopeCatalogEntry[] {
  const years: AcademicYear[] = yearFilter ? [yearFilter] : ['2027', '2026'];
  const entries = new Map<string, {
    academicYear: AcademicYear;
    segment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
    category: string;
    subject: string;
    grades: Set<string>;
    bimesters: Set<string>;
    totalLessons: number;
  }>();

  for (const year of years) {
    const items = getCombinedCurriculumDataByYear(year);
    for (const item of items) {
      const subject = String(item.disciplina || '').trim();
      const grade = String(item.ano || '').trim();
      const bimester = String(item.bimestre || '').trim();
      if (!subject || !grade) continue;

      const segment = inferSegmentFromGrade(grade);
      const key = `${year}::${segment}::${normalizeFilter(subject)}`;
      let bucket = entries.get(key);
      if (!bucket) {
        bucket = {
          academicYear: year,
          segment,
          category: inferCategoryFromLesson(item),
          subject,
          grades: new Set(),
          bimesters: new Set(),
          totalLessons: 0,
        };
        entries.set(key, bucket);
      }
      bucket.grades.add(grade);
      if (bimester) bucket.bimesters.add(bimester);
      bucket.totalLessons++;
    }
  }

  return Array.from(entries.values())
    .map((entry) => ({
      academicYear: entry.academicYear,
      segment: entry.segment,
      category: entry.category,
      subject: entry.subject,
      grades: Array.from(entry.grades).sort(
        (a, b) => (GRADE_ORDER.indexOf(a) === -1 ? 99 : GRADE_ORDER.indexOf(a)) - (GRADE_ORDER.indexOf(b) === -1 ? 99 : GRADE_ORDER.indexOf(b))
      ),
      bimesters: Array.from(entry.bimesters).sort(
        (a, b) => (BIMESTER_ORDER.indexOf(a) === -1 ? 99 : BIMESTER_ORDER.indexOf(a)) - (BIMESTER_ORDER.indexOf(b) === -1 ? 99 : BIMESTER_ORDER.indexOf(b))
      ),
      totalLessons: entry.totalLessons,
    }))
    .sort((a, b) => {
      if (a.academicYear !== b.academicYear) return b.academicYear.localeCompare(a.academicYear);
      if (a.segment !== b.segment) return a.segment.localeCompare(b.segment);
      return a.subject.localeCompare(b.subject, 'pt-BR');
    });
}

export function findOfficialScopeLessons(params: {
  subject: string;
  grade: string;
  bimester: string;
  academicYear: AcademicYear;
}): {
  lessons: CurriculumItem[];
  resolvedAcademicYear: AcademicYear;
  canonicalSubject: string;
  canonicalGrade: string;
  canonicalBimester: string;
} {
  const canonicalGrade = normalizeGradeInput(params.grade);
  const canonicalBimester = normalizeBimesterInput(params.bimester);
  const normSubj = normalizeFilter(params.subject);
  const normGrade = normalizeFilter(canonicalGrade);
  const normBim = normalizeBimester(canonicalBimester);

  const searchInYear = (year: AcademicYear): CurriculumItem[] => {
    const data = getCombinedCurriculumDataByYear(year);
    const exact = data.filter(
      (item) =>
        normalizeFilter(item.disciplina || '') === normSubj &&
        normalizeFilter(item.ano || '') === normGrade &&
        normalizeBimester(item.bimestre || '') === normBim
    );
    if (exact.length > 0) return exact;

    return data.filter(
      (item) =>
        (normalizeFilter(item.disciplina || '').includes(normSubj) ||
          normSubj.includes(normalizeFilter(item.disciplina || ''))) &&
        normalizeFilter(item.ano || '') === normGrade &&
        normalizeBimester(item.bimestre || '') === normBim
    );
  };

  let lessons = searchInYear(params.academicYear);
  let resolvedAcademicYear: AcademicYear = params.academicYear;

  if (lessons.length === 0 && params.academicYear === '2027') {
    const fallback2026 = searchInYear('2026');
    if (fallback2026.length > 0) {
      lessons = fallback2026;
      resolvedAcademicYear = '2026';
    }
  }

  const sorted = [...lessons].sort((a, b) => {
    const na = parseInt(String(a.aula || '').replace(/\D/g, ''), 10) || 0;
    const nb = parseInt(String(b.aula || '').replace(/\D/g, ''), 10) || 0;
    return na - nb;
  });

  const canonicalSubject = sorted[0]?.disciplina || params.subject.trim();
  return {
    lessons: sorted,
    resolvedAcademicYear,
    canonicalSubject,
    canonicalGrade,
    canonicalBimester,
  };
}

function tokenizeKeywords(text: string): Set<string> {
  const stopWords = new Set([
    'para', 'como', 'sobre', 'entre', 'com', 'sem', 'pela', 'pelo', 'dos', 'das',
    'nos', 'nas', 'uma', 'uns', 'umas', 'que', 'por', 'mais', 'menos', 'aula',
    'tema', 'conteudo', 'objetivo', 'habilidade', 'aprendizagem', 'bimestre',
  ]);
  return new Set(
    (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !stopWords.has(w))
  );
}

export function buildAlignmentDiagnosis(
  extracted: ExtractedSourceDocument | null,
  params: {
    academicYear: AcademicYear;
    segment?: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
    subject: string;
    grade: string;
    bimester: string;
  }
): {
  diagnosis: ScopeAlignmentDiagnosis;
  officialLessons: CurriculumItem[];
} {
  const scope = findOfficialScopeLessons({
    subject: params.subject,
    grade: params.grade,
    bimester: params.bimester,
    academicYear: params.academicYear,
  });

  const segment = params.segment || inferSegmentFromGrade(scope.canonicalGrade);
  const priorityExam = getPriorityExamForSegment(segment);

  const officialSkillSet = new Set<string>();
  const officialPrioritySet = new Set<string>();
  const sampleOfficialLessons: ScopeAlignmentDiagnosis['sampleOfficialLessons'] = [];

  for (const lesson of scope.lessons) {
    const codes = extractSkillCodes(`${lesson.habilidade || ''} ${lesson.aprendizagem || ''}`);
    codes.forEach((c) => officialSkillSet.add(c));
    const priority = analyzeLessonPriority(lesson, segment, scope.canonicalSubject);
    if (priority) {
      priority.codes.forEach((c) => officialPrioritySet.add(c));
    }
    sampleOfficialLessons.push({
      aula: String(lesson.aula || ''),
      titulo: String(lesson.titulo || lesson.conteudo || ''),
      habilidade: String(lesson.habilidade || ''),
      isPriority: Boolean(priority),
    });
  }

  const officialSkillCodes = Array.from(officialSkillSet).sort();
  const officialPriorityCodes = Array.from(officialPrioritySet).sort();

  const sourceCodeSet = new Set(extracted?.detectedSkillCodes || []);
  const sourceKeywords = extracted ? tokenizeKeywords(extracted.rawText) : new Set<string>();

  let matchedLessonsCount = 0;
  if (!extracted) {
    matchedLessonsCount = scope.lessons.length;
  } else {
    for (const lesson of scope.lessons) {
      const lessonCodes = extractSkillCodes(`${lesson.habilidade || ''} ${lesson.aprendizagem || ''}`);
      const hasCodeMatch = lessonCodes.some((c) => sourceCodeSet.has(c));
      if (hasCodeMatch) {
        matchedLessonsCount++;
        continue;
      }
      const lessonWords = tokenizeKeywords(`${lesson.titulo || ''} ${lesson.conteudo || ''}`);
      let overlap = 0;
      lessonWords.forEach((w) => {
        if (sourceKeywords.has(w)) overlap++;
      });
      if (overlap >= 2) {
        matchedLessonsCount++;
      }
    }
  }

  const matchedSkillCodes = extracted
    ? officialSkillCodes.filter((c) => sourceCodeSet.has(c))
    : [...officialSkillCodes];
  const missingOfficialSkillCodes = extracted
    ? officialSkillCodes.filter((c) => !sourceCodeSet.has(c))
    : [];

  const coveredPriorityCodes = extracted
    ? officialPriorityCodes.filter((c) => sourceCodeSet.has(c))
    : [...officialPriorityCodes];
  const missingPriorityCodes = extracted
    ? officialPriorityCodes.filter((c) => !sourceCodeSet.has(c))
    : [];

  let alignmentScore = 100;
  if (scope.lessons.length === 0) {
    alignmentScore = 0;
  } else if (extracted) {
    const lessonRatio = matchedLessonsCount / Math.max(1, scope.lessons.length);
    const skillRatio =
      officialSkillCodes.length > 0
        ? matchedSkillCodes.length / officialSkillCodes.length
        : lessonRatio;
    alignmentScore = Math.min(100, Math.round((lessonRatio * 0.5 + skillRatio * 0.5) * 100));
  }

  const recommendations: string[] = [];
  if (scope.resolvedAcademicYear !== params.academicYear) {
    recommendations.push(
      `A disciplina "${scope.canonicalSubject}" ainda não possui base oficial ${params.academicYear}; foi usada automaticamente a base ${scope.resolvedAcademicYear} do Escopo-Sequência.`
    );
  }
  if (scope.lessons.length === 0) {
    recommendations.push(
      `Nenhuma aula oficial encontrada para ${scope.canonicalSubject} · ${scope.canonicalGrade} · ${scope.canonicalBimester}. Verifique o catálogo com --listar-disciplinas.`
    );
  } else if (extracted) {
    if (missingPriorityCodes.length > 0) {
      recommendations.push(
        `Incluir as ${missingPriorityCodes.length} habilidade(s) prioritária(s) do ${priorityExam} ainda ausente(s): ${missingPriorityCodes.slice(0, 8).join(', ')}.`
      );
    }
    if (missingOfficialSkillCodes.length > 0 && missingPriorityCodes.length === 0) {
      recommendations.push(
        `Complementar o documento com as habilidades do Escopo-Sequência ainda não citadas: ${missingOfficialSkillCodes.slice(0, 8).join(', ')}.`
      );
    }
    if (alignmentScore < 50) {
      recommendations.push(
        'O documento enviado possui baixa cobertura da matriz oficial; recomenda-se gerar a adaptação completa com os objetos de conhecimento do bimestre.'
      );
    }
    if (recommendations.length === 0) {
      recommendations.push(
        `Ótimo alinhamento ao Escopo-Sequência ${scope.resolvedAcademicYear} e às habilidades prioritárias do ${priorityExam}.`
      );
    }
  } else {
    recommendations.push(
      `Documento estruturado diretamente a partir de ${scope.lessons.length} aula(s) oficiais do Escopo-Sequência ${scope.resolvedAcademicYear}.`
    );
    if (officialPriorityCodes.length > 0) {
      recommendations.push(
        `Prioridades ${priorityExam} mapeadas neste bimestre: ${officialPriorityCodes.slice(0, 10).join(', ')}.`
      );
    }
  }

  return {
    officialLessons: scope.lessons,
    diagnosis: {
      academicYear: params.academicYear,
      resolvedAcademicYear: scope.resolvedAcademicYear,
      segment,
      subject: scope.canonicalSubject,
      grade: scope.canonicalGrade,
      bimester: scope.canonicalBimester,
      totalOfficialLessons: scope.lessons.length,
      matchedLessonsCount,
      officialSkillCodes,
      matchedSkillCodes,
      missingOfficialSkillCodes,
      priorityExam,
      officialPriorityCodes,
      coveredPriorityCodes,
      missingPriorityCodes,
      alignmentScore,
      recommendations,
      sampleOfficialLessons: sampleOfficialLessons.slice(0, 12),
    },
  };
}
