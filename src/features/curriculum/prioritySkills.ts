import { CurriculumItem, PriorityExam } from '../../types';

export interface PrioritySkillEntry {
  exam: PriorityExam;
  tier: 1 | 2;
  focus?: string;
}

export interface LessonPriorityInfo {
  exam: PriorityExam;
  tier: 1 | 2;
  codes: string[];
  focus?: string;
  isExplicit: boolean;
}

export interface PrioritySummaryItem {
  code: string;
  aeText: string;
  focus?: string;
  tier: 1 | 2;
}

export interface LessonsPrioritySummary {
  exam: PriorityExam;
  totalPriorityLessons: number;
  items: PrioritySummaryItem[];
}

const BNCC_CODE_REGEX = /(?:EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM13[A-Z]{2,3}\d{3}[A-Z]?)/gi;
const COMPUTING_CODE_REGEX = /^(?:EF\d{2}CO\d{2}|EM13CO\d{2})/i;
const EXPLICIT_EXAM_MENTION_REGEX = /\b(saresp|prov[aã]o\s+paulista)\b/i;

/**
 * Catálogo oficial 2027 de Matemática - Anos Finais (SARESP / SAEB),
 * extraído diretamente das páginas de Aprendizagem Essencial ("Habilidade priorizada"
 * e "De olho no SAEB e SARESP") de Matema_tica_-_Anos_Finais_-_2027_4b3d31fb.pdf.
 */
const SARESP_MATH_EF: Record<string, PrioritySkillEntry> = {
  // 6º Ano
  EF06MA01: { exam: 'SARESP', tier: 1, focus: 'Comparação e ordenação de números racionais na reta numérica.' },
  EF06MA02: { exam: 'SARESP', tier: 1, focus: 'Sistema de numeração decimal e representações decimais dos racionais.' },
  EF06MA03: { exam: 'SARESP', tier: 1, focus: 'Cálculos e problemas com as quatro operações com números naturais.' },
  EF06MA07: { exam: 'SARESP', tier: 1, focus: 'Frações: equivalência, comparação e ordenação.' },
  EF06MA08: { exam: 'SARESP', tier: 1, focus: 'Relação entre representações fracionária e decimal dos racionais.' },
  EF06MA09: { exam: 'SARESP', tier: 1, focus: 'Fração de uma quantidade e cálculo de partes de um inteiro.' },
  EF06MA10: { exam: 'SARESP', tier: 1, focus: 'Adição e subtração com frações em situações-problema.' },
  EF06MA11: { exam: 'SARESP', tier: 1, focus: 'Operações com números racionais em forma decimal.' },
  EF06MA13: { exam: 'SARESP', tier: 1, focus: 'Porcentagens (10%, 25%, 50%, 75%, 100%) em problemas cotidianos.' },
  EF06MA17: { exam: 'SARESP', tier: 2, focus: 'Sólidos geométricos, prismas, pirâmides e suas planificações.' },
  EF06MA18: { exam: 'SARESP', tier: 2, focus: 'Propriedades e classificação de polígonos.' },
  EF06MA28: { exam: 'SARESP', tier: 2, focus: 'Localização, deslocamento e leitura de mapas/plantas.' },
  // 7º Ano
  EF07MA03: { exam: 'SARESP', tier: 1, focus: 'Números inteiros: ordenação e localização na reta numérica.' },
  EF07MA04: { exam: 'SARESP', tier: 1, focus: 'Operações com números inteiros em situações-problema.' },
  EF07MA08: { exam: 'SARESP', tier: 1, focus: 'Diferentes representações de números racionais e significados de fração.' },
  EF07MA10: { exam: 'SARESP', tier: 1, focus: 'Comparação, ordenação e operações com números racionais.' },
  EF07MA12: { exam: 'SARESP', tier: 1, focus: 'Operações com racionais e localização na reta numérica.' },
  EF07MA13: { exam: 'SARESP', tier: 2, focus: 'Ideia de variável e expressões algébricas.' },
  EF07MA17: { exam: 'SARESP', tier: 1, focus: 'Problemas de variação proporcional direta e inversa.' },
  EF07MA18: { exam: 'SARESP', tier: 1, focus: 'Identificação e resolução de equações do 1º grau.' },
  EF07MA32: { exam: 'SARESP', tier: 1, focus: 'Cálculo de áreas de figuras planas por decomposição.' },
  // 8º Ano
  EF08MA01: { exam: 'SARESP', tier: 1, focus: 'Notação científica e operações com números racionais.' },
  EF08MA02: { exam: 'SARESP', tier: 1, focus: 'Potenciação e radiciação com números racionais.' },
  EF08MA04: { exam: 'SARESP', tier: 1, focus: 'Cálculo e resolução de problemas com porcentagens.' },
  EF08MA06: { exam: 'SARESP', tier: 1, focus: 'Valor numérico de expressões algébricas.' },
  EF08MA08: { exam: 'SARESP', tier: 1, focus: 'Sistemas de equações do 1º grau.' },
  EF08MA13: { exam: 'SARESP', tier: 1, focus: 'Proporcionalidade direta e inversa em problemas.' },
  EF08MA19: { exam: 'SARESP', tier: 1, focus: 'Área de figuras planas e leitura de coordenadas cartesianas.' },
  EF08MA20: { exam: 'SARESP', tier: 1, focus: 'Planificações e problemas envolvendo volume.' },
  EF08MA25: { exam: 'SARESP', tier: 1, focus: 'Associação entre listas, tabelas simples e gráficos.' },
  // 9º Ano
  EF09MA08: { exam: 'SARESP', tier: 1, focus: 'Variação proporcional direta e inversa entre grandezas.' },
  EF09MA16: { exam: 'SARESP', tier: 2, focus: 'Relações angulares, giros e localização espacial.' },
  EF09MA21: { exam: 'SARESP', tier: 1, focus: 'Análise e interpretação de informações em tabelas e gráficos.' },
};

/**
 * Catálogo oficial 2027 de Matemática - Ensino Médio (Provão Paulista / ENEM),
 * extraído diretamente das páginas de Aprendizagem Essencial ("Habilidade priorizada"
 * e "De olho no ENEM e Provão Paulista") de Matema_tica_-_Ensino_M_dio_-_2027_a6596158.pdf.
 */
const PROVAO_MATH_EM: Record<string, PrioritySkillEntry> = {
  EF07MA18: { exam: 'Provão Paulista', tier: 1, focus: 'Modelagem algébrica e equações do 1º grau.' },
  EF08MA10: { exam: 'Provão Paulista', tier: 2, focus: 'Regularidades e representações algébricas entre grandezas.' },
  EF09MA08: { exam: 'Provão Paulista', tier: 1, focus: 'Escalas e variação proporcional direta ou inversa.' },
  EF09MA09: { exam: 'Provão Paulista', tier: 1, focus: 'Fatoração e equações do 2º grau em problemas.' },
  EM13MAT101: { exam: 'Provão Paulista', tier: 1, focus: 'Relação de dependência entre grandezas e funções.' },
  EM13MAT102: { exam: 'Provão Paulista', tier: 1, focus: 'Análise de dados em tabelas e gráficos para argumentação.' },
  EM13MAT103: { exam: 'Provão Paulista', tier: 1, focus: 'Números racionais, grandezas, medidas e proporcionalidade.' },
  EM13MAT104: { exam: 'Provão Paulista', tier: 1, focus: 'Taxas, índices e variações percentuais/proporcionais.' },
  EM13MAT304: { exam: 'Provão Paulista', tier: 1, focus: 'Funções exponenciais e variação de grandezas.' },
  EM13MAT305: { exam: 'Provão Paulista', tier: 2, focus: 'Logaritmos e resolução de problemas com medidas.' },
  EM13MAT307: { exam: 'Provão Paulista', tier: 1, focus: 'Geometria plana e espacial: áreas, volumes e medidas.' },
  EM13MAT308: { exam: 'Provão Paulista', tier: 1, focus: 'Relações métricas, trigonometria e espaço e forma.' },
  EM13MAT309: { exam: 'Provão Paulista', tier: 1, focus: 'Geometria espacial, projeções e volume de sólidos.' },
  EM13MAT310: { exam: 'Provão Paulista', tier: 1, focus: 'Análise combinatória e problemas numéricos de contagem.' },
  EM13MAT311: { exam: 'Provão Paulista', tier: 1, focus: 'Probabilidade e argumentação baseada em dados.' },
  EM13MAT313: { exam: 'Provão Paulista', tier: 2, focus: 'Notação científica, algarismos significativos e medidas.' },
  EM13MAT314: { exam: 'Provão Paulista', tier: 1, focus: 'Grandezas diretamente e inversamente proporcionais.' },
  EM13MAT316: { exam: 'Provão Paulista', tier: 1, focus: 'Medidas de tendência central e dispersão em gráficos/tabelas.' },
  EM13MAT401: { exam: 'Provão Paulista', tier: 1, focus: 'Funções afins e modelagem algébrica de problemas.' },
  EM13MAT402: { exam: 'Provão Paulista', tier: 1, focus: 'Funções quadráticas e interpretação de gráficos cartesianos.' },
  EM13MAT503: { exam: 'Provão Paulista', tier: 2, focus: 'Vértice, máximo/mínimo e gráficos de funções.' },
  EM13MAT507: { exam: 'Provão Paulista', tier: 2, focus: 'Sequências, progressões e leitura de gráficos/tabelas.' },
  EM13MAT508: { exam: 'Provão Paulista', tier: 2, focus: 'Padrões numéricos e princípios de contagem.' },
};

const SARESP_LP_EF_CODES = [
  'EF69LP03', 'EF69LP05', 'EF69LP16', 'EF69LP44', 'EF69LP47',
  'EF67LP03', 'EF67LP04', 'EF67LP05', 'EF67LP08', 'EF67LP28', 'EF67LP32', 'EF67LP33',
  'EF89LP03', 'EF89LP04', 'EF89LP06', 'EF89LP14', 'EF89LP16', 'EF89LP33',
  'EF06LP04', 'EF06LP11', 'EF07LP04', 'EF07LP06', 'EF07LP10',
  'EF08LP04', 'EF08LP06', 'EF08LP14', 'EF09LP04', 'EF09LP08', 'EF09LP11',
];

const SARESP_CI_EF_CODES = [
  'EF06CI01', 'EF06CI02', 'EF06CI05', 'EF06CI06', 'EF06CI11', 'EF06CI13',
  'EF07CI01', 'EF07CI02', 'EF07CI04', 'EF07CI07', 'EF07CI09', 'EF07CI12',
  'EF08CI01', 'EF08CI02', 'EF08CI05', 'EF08CI07', 'EF08CI13',
  'EF09CI01', 'EF09CI02', 'EF09CI03', 'EF09CI08', 'EF09CI09', 'EF09CI14',
];

const SARESP_HI_EF_CODES = [
  'EF06HI01', 'EF06HI02', 'EF06HI07', 'EF06HI10',
  'EF07HI01', 'EF07HI04', 'EF07HI09', 'EF07HI14',
  'EF08HI01', 'EF08HI03', 'EF08HI07', 'EF08HI14', 'EF08HI19',
  'EF09HI01', 'EF09HI02', 'EF09HI10', 'EF09HI15', 'EF09HI19', 'EF09HI23',
];

const SARESP_GE_EF_CODES = [
  'EF06GE01', 'EF06GE04', 'EF06GE06', 'EF06GE08', 'EF06GE11',
  'EF07GE01', 'EF07GE04', 'EF07GE06', 'EF07GE09',
  'EF08GE01', 'EF08GE05', 'EF08GE08', 'EF08GE15',
  'EF09GE01', 'EF09GE04', 'EF09GE05', 'EF09GE10', 'EF09GE14',
];

const PROVAO_LGG_LP_EM_CODES = [
  'EM13LGG101', 'EM13LGG102', 'EM13LGG103', 'EM13LGG104', 'EM13LGG201',
  'EM13LGG301', 'EM13LGG302', 'EM13LGG303', 'EM13LGG401', 'EM13LGG403', 'EM13LGG601',
  'EM13LP01', 'EM13LP02', 'EM13LP05', 'EM13LP06', 'EM13LP07', 'EM13LP08',
  'EM13LP45', 'EM13LP48', 'EM13LP49',
];

const PROVAO_CNT_EM_CODES = [
  'EM13CNT101', 'EM13CNT102', 'EM13CNT103', 'EM13CNT104', 'EM13CNT105',
  'EM13CNT106', 'EM13CNT107', 'EM13CNT201', 'EM13CNT202', 'EM13CNT204',
  'EM13CNT205', 'EM13CNT209', 'EM13CNT301', 'EM13CNT302', 'EM13CNT303', 'EM13CNT306',
];

const PROVAO_CHS_EM_CODES = [
  'EM13CHS101', 'EM13CHS102', 'EM13CHS103', 'EM13CHS104', 'EM13CHS105',
  'EM13CHS201', 'EM13CHS203', 'EM13CHS204', 'EM13CHS205', 'EM13CHS301',
  'EM13CHS302', 'EM13CHS401', 'EM13CHS402', 'EM13CHS501', 'EM13CHS502',
  'EM13CHS503', 'EM13CHS601', 'EM13CHS603',
];

function buildAreaCatalog(
  codes: string[],
  exam: PriorityExam,
  tier: 1 | 2,
  focus: string
): Record<string, PrioritySkillEntry> {
  const map: Record<string, PrioritySkillEntry> = {};
  for (const code of codes) {
    map[code] = { exam, tier, focus };
  }
  return map;
}

const SARESP_EF_CATALOG: Record<string, PrioritySkillEntry> = {
  ...SARESP_MATH_EF,
  ...buildAreaCatalog(
    SARESP_LP_EF_CODES,
    'SARESP',
    1,
    'Leitura, inferência, efeitos de sentido, argumentação e norma-padrão.'
  ),
  ...buildAreaCatalog(
    SARESP_CI_EF_CODES,
    'SARESP',
    2,
    'Matéria e energia, vida e evolução, Terra e universo.'
  ),
  ...buildAreaCatalog(
    SARESP_HI_EF_CODES,
    'SARESP',
    2,
    'Fontes históricas, temporalidade, permanências e rupturas.'
  ),
  ...buildAreaCatalog(
    SARESP_GE_EF_CODES,
    'SARESP',
    2,
    'Cartografia, espaço geográfico e dinâmicas socioambientais.'
  ),
};

const PROVAO_EM_CATALOG: Record<string, PrioritySkillEntry> = {
  ...PROVAO_MATH_EM,
  ...buildAreaCatalog(
    PROVAO_LGG_LP_EM_CODES,
    'Provão Paulista',
    1,
    'Linguagens, leitura crítica, efeitos de sentido e práticas discursivas.'
  ),
  ...buildAreaCatalog(
    PROVAO_CNT_EM_CODES,
    'Provão Paulista',
    1,
    'Ciências da Natureza: energia, matéria, sistemas vivos e investigação.'
  ),
  ...buildAreaCatalog(
    PROVAO_CHS_EM_CODES,
    'Provão Paulista',
    2,
    'Ciências Humanas: análise de fontes, sociedade, espaço e cidadania.'
  ),
};

function normalizeBaseCode(code: string): string {
  const upper = code.trim().toUpperCase();
  if (upper.length >= 9 && /[A-Z]$/.test(upper)) {
    return upper.slice(0, -1);
  }
  return upper;
}

export function getPriorityExamForSegment(segment?: string): PriorityExam {
  const normalized = (segment || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (normalized.includes('MEDIO') || normalized.includes('EM')) {
    return 'Provão Paulista';
  }
  return 'SARESP';
}

export function extractSkillCodes(text: string): string[] {
  if (!text) return [];
  const matches = String(text).match(BNCC_CODE_REGEX);
  if (!matches) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of matches) {
    const upper = raw.toUpperCase();
    if (!seen.has(upper)) {
      seen.add(upper);
      result.push(upper);
    }
  }
  return result;
}

function stripCodesFromPlainSegment(segment: string): string {
  if (!segment) return '';
  let out = segment;

  // Remove parenthesized groups that only contain BNCC codes / separators, e.g. "(EF06MA02, EF06MA03)"
  out = out.replace(
    /\(\s*(?:(?:EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM13[A-Z]{2,3}\d{3}[A-Z]?)(?:\s*[,;/eE\-–]\s*)?)+\s*\)/gi,
    ''
  );

  // Remove standalone BNCC codes with adjacent trailing separators without consuming the next code's boundary
  out = out.replace(
    /(?<![A-Z0-9])(?:EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM13[A-Z]{2,3}\d{3}[A-Z]?)(?![A-Z0-9])(?:\s*[,;/:–\-]+\s*)?/gi,
    ' '
  );

  // Clean up orphan separators and extra spaces
  out = out
    .replace(/\(\s*\)/g, '')
    .replace(/\[\s*\]/g, '')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,;:])\s*([,;:])+/g, '$1')
    .replace(/^[\s\-–—,:;/•]+/, '')
    .replace(/[\s\-–—,:;/]+$/, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (out && /^[a-zà-öø-ÿ]/.test(out)) {
    out = out.charAt(0).toUpperCase() + out.slice(1);
  }
  return out;
}

/**
 * Remove códigos BNCC/Currículo Paulista (EFxxXXxx, EM13XXXxxx) mantendo a frase legível.
 * Quando recebe HTML, preserva as tags intactas e limpa apenas os nós de texto.
 */
export function stripSkillCodesFromText(text: string): string {
  if (!text) return '';
  const source = String(text);
  if (!source.includes('<')) {
    return stripCodesFromPlainSegment(source);
  }

  return source
    .split(/(<[^>]*>)/g)
    .map((part) => {
      if (part.startsWith('<') && part.endsWith('>')) {
        return part;
      }
      if (!BNCC_CODE_REGEX.test(part)) {
        BNCC_CODE_REGEX.lastIndex = 0;
        return part;
      }
      BNCC_CODE_REGEX.lastIndex = 0;
      return stripCodesFromPlainSegment(part);
    })
    .join('')
    .replace(/<li([^>]*)>\s*<\/li>/gi, '');
}

const NON_EXTERNAL_EXAM_SUBJECTS = [
  'projeto de vida',
  'eletiva',
  'tecnologia',
  'educacao fisica',
  'arte',
  'praticas experimentais',
];

function isNonExamSubject(subject?: string, segment?: string): boolean {
  if (!subject) return false;
  const exam = getPriorityExamForSegment(segment);
  const normSubj = subject
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  // No Ensino Médio, Arte e Educação Física fazem parte da área de Linguagens do Provão Paulista.
  if (exam === 'Provão Paulista' && (normSubj.includes('arte') || normSubj.includes('educacao fisica'))) {
    return false;
  }

  return NON_EXTERNAL_EXAM_SUBJECTS.some((s) => normSubj.includes(s));
}

function lookupCatalogEntry(code: string, exam: PriorityExam): PrioritySkillEntry | null {
  if (COMPUTING_CODE_REGEX.test(code)) return null;
  const catalog = exam === 'Provão Paulista' ? PROVAO_EM_CATALOG : SARESP_EF_CATALOG;
  const upper = code.toUpperCase();
  const base = normalizeBaseCode(upper);
  return catalog[upper] || catalog[base] || null;
}

export function analyzeLessonPriority(
  lesson: Partial<CurriculumItem> | null | undefined,
  segment?: string,
  subject?: string
): LessonPriorityInfo | null {
  if (!lesson) return null;

  const exam = getPriorityExamForSegment(segment);
  const skillSource = [
    lesson.habilidade,
    lesson.habilidadeCodigo,
    lesson.aprendizagem,
    lesson.raw?.habilidade,
    lesson.raw?.habilidadeCodigo,
  ]
    .filter(Boolean)
    .join(' ');

  const allCodes = extractSkillCodes(skillSource);
  const nonCoCodes = allCodes.filter((code) => !COMPUTING_CODE_REGEX.test(code));

  const explicitSource = [
    lesson.titulo,
    lesson.conteudo,
    lesson.aprendizagem,
    lesson.habilidade,
  ]
    .filter(Boolean)
    .join(' ');

  const hasExplicitMention = EXPLICIT_EXAM_MENTION_REGEX.test(explicitSource);

  // Disciplinas fora da matriz de provas externas só ganham selo por menção explícita
  if (isNonExamSubject(subject || lesson.disciplina, segment)) {
    if (!hasExplicitMention) return null;
    return {
      exam,
      tier: 1,
      codes: nonCoCodes,
      focus: 'Foco explícito no plano original',
      isExplicit: true,
    };
  }

  const matchedCodes: string[] = [];
  let bestTier: 1 | 2 = 2;
  let focus: string | undefined;

  for (const code of nonCoCodes) {
    const entry = lookupCatalogEntry(code, exam);
    if (entry) {
      matchedCodes.push(code);
      if (entry.tier < bestTier || !focus) {
        bestTier = entry.tier;
        focus = entry.focus;
      }
    }
  }

  if (matchedCodes.length > 0) {
    return {
      exam,
      tier: bestTier,
      codes: matchedCodes,
      focus,
      isExplicit: false,
    };
  }

  if (hasExplicitMention) {
    return {
      exam,
      tier: 1,
      codes: nonCoCodes,
      focus: 'Foco explícito no plano original',
      isExplicit: true,
    };
  }

  return null;
}

export function summarizeLessonsPriority(
  lessons: CurriculumItem[],
  segment?: string,
  subject?: string
): LessonsPrioritySummary {
  const exam = getPriorityExamForSegment(segment);
  const byKey = new Map<string, PrioritySummaryItem>();
  let totalPriorityLessons = 0;

  for (const lesson of lessons || []) {
    const info = analyzeLessonPriority(lesson, segment, subject);
    if (!info) continue;
    totalPriorityLessons++;

    const aeText = stripSkillCodesFromText(
      String(lesson.aprendizagem || lesson.habilidade || lesson.titulo || '').trim()
    );

    if (info.codes.length > 0) {
      for (const code of info.codes) {
        if (!byKey.has(code)) {
          byKey.set(code, {
            code,
            aeText,
            focus: info.focus,
            tier: info.tier,
          });
        }
      }
    } else if (aeText) {
      const key = aeText.slice(0, 60).toLowerCase();
      if (!byKey.has(key)) {
        byKey.set(key, {
          code: '',
          aeText,
          focus: info.focus,
          tier: info.tier,
        });
      }
    }
  }

  return {
    exam,
    totalPriorityLessons,
    items: Array.from(byKey.values()).sort((a, b) => a.tier - b.tier || a.code.localeCompare(b.code)),
  };
}
