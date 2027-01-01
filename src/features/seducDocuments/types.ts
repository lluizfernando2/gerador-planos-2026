import { AcademicYear, CurriculumItem, PriorityExam } from '../../types';
import type { DocumentModel } from '../documents/model/DocumentModel';

export type SeducDocumentType =
  | 'guia-aprendizagem-pei'
  | 'recomposicao'
  | 'pei-colaborativo'
  | 'plano-ensino-seduc';

export type SeducTargetMode = SeducDocumentType | 'todos' | 'auto';

export type SeducExportFormat = 'json' | 'md' | 'html' | 'docx' | 'prompt';

export const ALL_SEDUC_DOCUMENT_TYPES: ReadonlyArray<SeducDocumentType> = [
  'guia-aprendizagem-pei',
  'recomposicao',
  'pei-colaborativo',
  'plano-ensino-seduc',
];

export const ALL_SEDUC_EXPORT_FORMATS: ReadonlyArray<SeducExportFormat> = [
  'json',
  'md',
  'html',
  'docx',
  'prompt',
];

export const SUPPORTED_SEDUC_EXTENSIONS: ReadonlyArray<string> = [
  '.docx',
  '.pdf',
  '.xlsx',
  '.html',
  '.htm',
  '.md',
  '.txt',
];

export interface SeducDocumentMeta {
  id: SeducDocumentType;
  title: string;
  shortLabel: string;
  description: string;
  legalBasis: string;
  fileSlug: string;
}

export const SEDUC_DOCUMENT_META: Record<SeducDocumentType, SeducDocumentMeta> = {
  'guia-aprendizagem-pei': {
    id: 'guia-aprendizagem-pei',
    title: 'Guia de Aprendizagem (PEI)',
    shortLabel: 'Guia PEI',
    description:
      'Unidade bimestral com justificativa, habilidades priorizadas, atividades autodidáticas e didático-cooperativas.',
    legalBasis: 'Diretrizes do Programa Ensino Integral (PEI) e Currículo Paulista SEDUC-SP',
    fileSlug: 'guia-aprendizagem-pei',
  },
  recomposicao: {
    id: 'recomposicao',
    title: 'Plano de Recomposição da Aprendizagem',
    shortLabel: 'Recomposição',
    description:
      'Diagnóstico de defasagens, matriz cognitiva em 3 grupos e cronograma de retomada de habilidades prioritárias.',
    legalBasis: 'Resolução SEDUC 42/2024 e Resolução SEDUC 140/2025',
    fileSlug: 'recomposicao',
  },
  'pei-colaborativo': {
    id: 'pei-colaborativo',
    title: 'PEI Colaborativo (Educação Especial / PAEE)',
    shortLabel: 'PEI Colaborativo',
    description:
      'Flexibilização curricular com perfil do estudante, remoção de barreiras (DUA) e atuação conjunta Regente e PAEE.',
    legalBasis: 'Educação Inclusiva SEDUC-SP, Desenho Universal para a Aprendizagem (DUA) e LBI',
    fileSlug: 'pei-colaborativo',
  },
  'plano-ensino-seduc': {
    id: 'plano-ensino-seduc',
    title: 'Plano de Ensino Estruturado (SEDUC-SP)',
    shortLabel: 'Plano de Ensino',
    description:
      'Cronograma semanal completo com aprendizagens essenciais, destaque SARESP/Provão Paulista, estratégias e avaliação.',
    legalBasis: 'Currículo Priorizado e Escopo-Sequência Oficial SEDUC-SP',
    fileSlug: 'plano-ensino-seduc',
  },
};

export function resolveSeducTargetMode(raw?: string): SeducTargetMode {
  const norm = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (!norm || norm === 'auto') return 'auto';
  if (norm === 'todos' || norm === 'all') return 'todos';
  if (
    norm === 'guia-aprendizagem-pei' ||
    norm === 'guia-pei' ||
    norm === 'guia' ||
    norm === 'guia-aprendizagem'
  ) {
    return 'guia-aprendizagem-pei';
  }
  if (
    norm === 'recomposicao' ||
    norm === 'recuperacao' ||
    norm === 'plano-recomposicao' ||
    norm === 'recomposicao-aprendizagem'
  ) {
    return 'recomposicao';
  }
  if (
    norm === 'pei-colaborativo' ||
    norm === 'pei' ||
    norm === 'paee' ||
    norm === 'aee' ||
    norm === 'educacao-especial'
  ) {
    return 'pei-colaborativo';
  }
  if (
    norm === 'plano-ensino-seduc' ||
    norm === 'plano-ensino' ||
    norm === 'plano-aula' ||
    norm === 'plano'
  ) {
    return 'plano-ensino-seduc';
  }

  throw new Error(
    `Tipo de documento inválido: "${raw}". Use: auto, todos, guia-aprendizagem-pei, recomposicao, pei-colaborativo ou plano-ensino-seduc.`
  );
}

export interface ExtractedSourceDocument {
  fileName: string;
  extension: string;
  rawText: string;
  paragraphs: string[];
  tables: string[][][];
  wordCount: number;
  detectedType: SeducDocumentType;
  detectedTypeConfidence: 'alta' | 'media' | 'baixa';
  detectedSubject: string | null;
  detectedGrade: string | null;
  detectedBimester: string | null;
  detectedYear: AcademicYear | null;
  detectedSchool: string | null;
  detectedTeacher: string | null;
  detectedSkillCodes: string[];
  detectedPriorityCodes: string[];
  detectedBarriers: string[];
}

export interface ScopeCatalogEntry {
  academicYear: AcademicYear;
  segment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  category: string;
  subject: string;
  grades: string[];
  bimesters: string[];
  totalLessons: number;
}

export interface ScopeAlignmentDiagnosis {
  academicYear: AcademicYear;
  resolvedAcademicYear: AcademicYear;
  segment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  subject: string;
  grade: string;
  bimester: string;
  totalOfficialLessons: number;
  matchedLessonsCount: number;
  officialSkillCodes: string[];
  matchedSkillCodes: string[];
  missingOfficialSkillCodes: string[];
  priorityExam: PriorityExam;
  officialPriorityCodes: string[];
  coveredPriorityCodes: string[];
  missingPriorityCodes: string[];
  alignmentScore: number;
  recommendations: string[];
  sampleOfficialLessons: Array<{
    aula: string;
    titulo: string;
    habilidade: string;
    isPriority: boolean;
  }>;
}

export interface SeducDocumentGenerationInput {
  targetType: SeducTargetMode;
  academicYear: AcademicYear;
  segment?: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  subject: string;
  grade: string;
  bimester: string;
  escola?: string;
  docente?: string;
  perfilEstudante?: string;
  barreiras?: string;
  paee?: string;
  includeSkillCodes?: boolean;
  highlightPrioritySkills?: boolean;
  extractedSource?: ExtractedSourceDocument | null;
  customNotes?: string;
}

export interface GeneratedSeducTable {
  headers: string[];
  rows: string[][];
  colWidthsPercent?: number[];
}

export interface GeneratedSeducSection {
  heading: string;
  body?: string;
  bullets?: string[];
  table?: GeneratedSeducTable;
}

export interface GeneratedSeducDocument {
  type: SeducDocumentType;
  title: string;
  subtitle: string;
  slug: string;
  metadata: {
    academicYear: AcademicYear;
    resolvedAcademicYear: AcademicYear;
    segment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
    subject: string;
    grade: string;
    bimester: string;
    periodRange: string;
    escola: string;
    docente: string;
    paee?: string;
    sourceFileName?: string;
    generatedAt: string;
    priorityExam: PriorityExam;
    includeSkillCodes: boolean;
    highlightPrioritySkills: boolean;
  };
  diagnosis: ScopeAlignmentDiagnosis;
  sections: GeneratedSeducSection[];
  html: string;
  markdown: string;
  jsonData: Record<string, unknown>;
  promptText: string;
  docModel: DocumentModel;
}

export interface SeducGenerationBundle {
  detectedType: SeducDocumentType;
  diagnosis: ScopeAlignmentDiagnosis;
  documents: GeneratedSeducDocument[];
}
