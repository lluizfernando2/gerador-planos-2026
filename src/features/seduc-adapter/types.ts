import { AcademicYear, CurriculumItem, FarolPaulistaBimester } from '../../types';

export type SeducDocumentType =
  | 'guia-aprendizagem'
  | 'recomposicao'
  | 'guia-aprendizagem-pei'
  | 'pei-colaborativo';

export type SeducDocumentTypeOption = SeducDocumentType | 'todos' | 'auto';

export type SeducOutputFormat = 'json' | 'md' | 'html' | 'docx' | 'prompt';

export type SupportedInputExtension =
  | '.docx'
  | '.pdf'
  | '.xlsx'
  | '.xls'
  | '.csv'
  | '.html'
  | '.htm'
  | '.md'
  | '.txt'
  | '.json';

export interface ExtractedSkill {
  code: string;
  description: string;
  rawLine: string;
}

export interface ExtractedTable {
  index: number;
  title?: string;
  headers: string[];
  rows: string[][];
}

export interface ExtractedSection {
  heading: string;
  normalizedKey: string;
  content: string;
  items: string[];
}

export interface DetectedDocumentMetadata {
  escola?: string;
  diretoriaEnsino?: string;
  docente?: string;
  disciplina?: string;
  serie?: string;
  turma?: string;
  segmento?: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  bimestre?: string;
  anoLetivo?: AcademicYear;
  cargaHoraria?: string;
  tipoDetectado: SeducDocumentType;
  confiancaDeteccao: 'alta' | 'media' | 'padrao';
  evidenciasTipo: string[];
}

export interface ExtractedPedagogicalContent {
  justificativa: string[];
  objetivos: string[];
  conteudos: string[];
  habilidades: ExtractedSkill[];
  metodologias: string[];
  atividadesPrevias: string[];
  atividadesAutodidaticas: string[];
  atividadesCooperativas: string[];
  atividadesComplementares: string[];
  avaliacao: string[];
  recuperacao: string[];
  recursos: string[];
  referencias: string[];
  valoresETemasTransversais: string[];
  competenciasSocioemocionais: string[];
  premissasPei: string[];
  perfilEstudante: string[];
  barreirasIdentificadas: string[];
  adequacoesCurriculares: string[];
  tecnologiaAssistiva: string[];
  articulacaoColaborativa: string[];
}

export interface ExtractedDocumentInfo {
  sourcePath?: string;
  fileName: string;
  fileType: string;
  charCount: number;
  rawText: string;
  paragraphs: string[];
  tables: ExtractedTable[];
  sections: ExtractedSection[];
  placeholdersFound: string[];
  metadata: DetectedDocumentMetadata;
  pedagogical: ExtractedPedagogicalContent;
  warnings: string[];
}

export interface ScopeWeekGroup {
  semana: number;
  periodo: string;
  feriadoOuEvento: string;
  aulasRange: string;
  aulas: CurriculumItem[];
  titulos: string[];
  conteudos: string[];
  habilidades: string[];
  objetivos: string[];
  aprendizagensEssenciais: string[];
}

export interface ScopeAlignmentDiagnostics {
  matchedSkillCodes: string[];
  missingFromDocument: string[];
  extraInDocument: string[];
  coveragePercent: number;
  notes: string[];
}

export interface OfficialRecoverySnippet {
  bimestre: string;
  habilidade: string;
  conteudo: string;
  revisaoAulas: string[];
}

export interface ScopeSequenceMatch {
  disciplina: string;
  categoria: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO' | 'CUSTOM';
  segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  serie: string;
  bimestre: string;
  bimestresIncluidos: string[];
  anoLetivo: AcademicYear;
  anoLetivoFonte: AcademicYear;
  totalAulas: number;
  lessons: CurriculumItem[];
  weeks: ScopeWeekGroup[];
  uniqueSkills: string[];
  uniqueSkillCodes: string[];
  uniqueContents: string[];
  uniqueObjectives: string[];
  uniqueEssentialLearnings: string[];
  subjectMapping?: Record<string, any>;
  officialRecoveryItems: OfficialRecoverySnippet[];
  farolPaulista: FarolPaulistaBimester[];
  socioemocionalCompetencias: Array<{
    dimensao: string;
    descricao: string;
    habilidade: string;
    estrategias: string[];
  }>;
  alignment: ScopeAlignmentDiagnostics;
  warnings: string[];
}

export interface AdaptationOverrides {
  escola?: string;
  diretoriaEnsino?: string;
  docente?: string;
  disciplina?: string;
  serie?: string;
  turma?: string;
  bimestre?: string;
  anoLetivo?: AcademicYear;
  cargaHoraria?: string;
  perfilEstudante?: string;
  barreiras?: string;
  metasPrioritarias?: string;
  professorEspecialista?: string;
}

export interface AdaptedDocumentTable {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface AdaptedDocumentSection {
  id: string;
  title: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: AdaptedDocumentTable;
}

export interface AdaptedSeducDocument {
  documentType: SeducDocumentType;
  documentLabel: string;
  subtitle: string;
  legalBasis: string;
  generatedAt: string;
  identification: Record<string, string>;
  sections: AdaptedDocumentSection[];
  templateTags: Record<string, string>;
  geminiPrompt: string;
  alignmentSummary: ScopeAlignmentDiagnostics;
  sourceSummary: {
    fileName: string;
    detectedType?: SeducDocumentType;
    preservedSectionsCount: number;
    scopeLessonsCount: number;
  };
}

export interface FullAdaptationBundle {
  extraction: ExtractedDocumentInfo;
  scopeMatch: ScopeSequenceMatch;
  adaptedDocument: AdaptedSeducDocument;
}
