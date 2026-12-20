import { SearchCurriculumQuery } from '../schemas/curriculumSchema';
import { sanitizeInput } from '../../src/lib/securityPrompt';

export const OFFICIAL_SUBJECTS = [
  'Matemática',
  'Língua Portuguesa',
  'Física',
  'Química',
  'Biologia',
  'História',
  'Geografia',
  'Sociologia',
  'Filosofia',
  'Inglês',
  'Educação Física',
  'Arte',
  'Projeto de Vida',
  'Tecnologia e Inovação',
  'Orientação de Estudos - Matemática',
  'Orientação de Estudos - Português',
  'Educação Financeira',
  'Redação e Leitura',
] as const;

export const SUPPORTED_STANDARDS = [
  'campinas-leste',
  'campinas-leste-custom',
  'ava-efape',
] as const;

export function getCurriculumCatalog() {
  return {
    count: OFFICIAL_SUBJECTS.length,
    subjects: [...OFFICIAL_SUBJECTS],
    standards: [...SUPPORTED_STANDARDS],
  };
}

export function normalizeCurriculumSearch(query: SearchCurriculumQuery) {
  return {
    filtersApplied: {
      query: sanitizeInput(query.q).toLowerCase(),
      subject: sanitizeInput(query.subject),
      grade: sanitizeInput(query.grade),
      bimester: sanitizeInput(query.bimester),
    },
    message: 'Busca de currículo efetuada no backend de domínio.',
  };
}
