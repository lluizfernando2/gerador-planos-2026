export interface SubjectOption {
  id: string;
  label: string;
  ready: boolean;
}

export const FUNDAMENTAL_FGB_SUBJECTS: SubjectOption[] = [
  { id: 'Língua Portuguesa', label: 'Língua Portuguesa', ready: true },
  { id: 'Matemática', label: 'Matemática', ready: true },
  { id: 'Ciências', label: 'Ciências', ready: true },
  { id: 'Geografia', label: 'Geografia', ready: true },
  { id: 'História', label: 'História', ready: true },
  { id: 'Língua Inglesa', label: 'Língua Inglesa', ready: true },
  { id: 'Educação Física', label: 'Educação Física', ready: true },
  { id: 'Arte', label: 'Arte', ready: true },
];

export const FUNDAMENTAL_DIVERSIFICADA_SUBJECTS: SubjectOption[] = [
  { id: 'Projeto de Vida', label: 'Projeto de Vida', ready: true },
  { id: 'Tecnologia e Inovação', label: 'Tecnologia e Inovação', ready: true },
  { id: 'Orientação de Estudos - Matemática', label: 'Orientação de Estudos - Matemática', ready: true },
  { id: 'Orientação de Estudos - Português', label: 'Orientação de Estudos - Português', ready: true },
  { id: 'Educação Financeira', label: 'Educação Financeira', ready: true },
  { id: 'Redação e leitura', label: 'Redação e Leitura', ready: true },
];

export const MEDIO_FGB_SUBJECTS: SubjectOption[] = [
  { id: 'Língua Portuguesa', label: 'Língua Portuguesa', ready: true },
  { id: 'Matemática', label: 'Matemática', ready: true },
  { id: 'Física', label: 'Física', ready: true },
  { id: 'Química', label: 'Química', ready: true },
  { id: 'Biologia', label: 'Biologia', ready: true },
  { id: 'História', label: 'História', ready: true },
  { id: 'Geografia', label: 'Geografia', ready: true },
  { id: 'Filosofia', label: 'Filosofia', ready: true },
  { id: 'Sociologia', label: 'Sociologia', ready: true },
  { id: 'Língua Inglesa', label: 'Língua Inglesa', ready: true },
  { id: 'Arte', label: 'Arte', ready: true },
  { id: 'Educação Física', label: 'Educação Física', ready: true },
];

export const MEDIO_DIVERSIFICADA_SUBJECTS: SubjectOption[] = [
  { id: 'Projeto de Vida', label: 'Projeto de Vida', ready: true },
  { id: 'Educação Financeira', label: 'Educação Financeira', ready: true },
  { id: 'Redação e leitura', label: 'Redação e Leitura', ready: true },
];

export const MEDIO_ITINERARIOS_SUBJECTS: SubjectOption[] = [
  { id: 'Aprofundamento em Biologia', label: 'Aprofundamento em Biologia', ready: true },
  { id: 'Aprofundamento em Filosofia', label: 'Aprofundamento em Filosofia', ready: true },
  { id: 'Aprofundamento em Geografia', label: 'Aprofundamento em Geografia', ready: true },
  { id: 'Aprofundamento em Química', label: 'Aprofundamento em Química', ready: true },
  { id: 'Aprofundamento em Sociologia', label: 'Aprofundamento em Sociologia', ready: true },
  { id: 'Arte e Mídias Digitais', label: 'Arte e Mídias Digitais', ready: true },
  { id: 'Atualidades', label: 'Atualidades', ready: true },
  { id: 'Empreendedorismo', label: 'Empreendedorismo', ready: true },
  { id: 'Liderança e Oratória', label: 'Liderança e Oratória', ready: true },
  { id: 'Língua Inglesa (Aprofundamento)', label: 'Língua Inglesa (Aprofundamento)', ready: true },
  { id: 'Programação', label: 'Programação', ready: false },
];

export const MEDIO_TECNICO_SUBJECTS: SubjectOption[] = [
  { id: 'Introdução à Administração, Legislação e Pessoas', label: 'Introdução à Administração, Legislação e Pessoas', ready: true },
  { id: 'Matemática Aplicada à Administração', label: 'Matemática Aplicada à Administração', ready: true },
  { id: 'Marketing Estratégico', label: 'Marketing Estratégico', ready: true },
  { id: 'Gestão Financeira e Contabilidade', label: 'Gestão Financeira e Contabilidade', ready: true },
  { id: 'Gestão de Operações', label: 'Gestão de Operações', ready: true },
  { id: 'Inovação e Desenvolvimento de Negócios', label: 'Inovação e Desenvolvimento de Negócios', ready: true },
  { id: 'Comunicação Empresarial', label: 'Comunicação Empresarial', ready: true },
];

export const normalizeFilter = (s: unknown): string =>
  String(s || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '');

export const normalizeBimester = (b: string): string => {
  const s = normalizeFilter(b).replace('bimestre', '');
  return s
    .replace('quarto', '4')
    .replace('terceiro', '3')
    .replace('segundo', '2')
    .replace('primeiro', '1')
    .replace('º', '');
};
