export type TemplateFileType = 'docx' | 'xlsx';

export type PlanPeriodicity =
  | 'semestral'
  | 'bimestral'
  | 'mensal'
  | 'quinzenal'
  | 'semanal'
  | 'por-aula';

export type TemplateRowMode = PlanPeriodicity;

export interface PeriodicityDetectionResult {
  detected: PlanPeriodicity;
  confidence: 'alta' | 'media' | 'padrao';
  reason: string;
  scores: Record<PlanPeriodicity, number>;
}

export type TemplateScalarKey =
  | 'escola'
  | 'docente'
  | 'segmento'
  | 'categoria'
  | 'disciplina'
  | 'serie'
  | 'bimestre'
  | 'semestre'
  | 'bimestres_incluidos'
  | 'periodo_letivo'
  | 'ano_letivo'
  | 'total_aulas'
  | 'total_semanas'
  | 'total_quinzenas'
  | 'total_meses'
  | 'total_bimestres'
  | 'data_trabalhos'
  | 'data_avaliacoes'
  | 'data_saresp'
  | 'data_geracao'
  | 'resumo_conteudos'
  | 'resumo_habilidades'
  | 'resumo_objetivos'
  | 'resumo_estrategias'
  | 'resumo_avaliacoes'
  | 'resumo_semestral'
  | 'resumo_bimestral';

export type TemplateColumnKey =
  | 'bimestre_col'
  | 'mes'
  | 'quinzena'
  | 'semana'
  | 'semanas_grupo'
  | 'periodo'
  | 'aulas'
  | 'numero'
  | 'aula'
  | 'titulo'
  | 'conteudos'
  | 'habilidades'
  | 'objetivos'
  | 'estrategia'
  | 'avaliacao'
  | 'ignore';

export interface TemplateFillOptions {
  rowMode: TemplateRowMode;
  includeSkillCodes: boolean;
  includeVerificationActivities: boolean;
  listStyle: 'bullets' | 'plain';
  semesterBimesters?: string[];
  highlightPrioritySkills?: boolean;
}

export interface TemplatePeriodRow {
  rotulo: string;
  bimestre: string;
  mes: string;
  quinzena: string;
  semana: string;
  semanasGrupo: string;
  periodo: string;
  aulas: string;
  conteudos: string;
  habilidades: string;
  objetivos: string;
  estrategia: string;
  avaliacao: string;
}

export interface TemplateWeekRow {
  semana: string;
  periodo: string;
  aulas: string;
  conteudos: string;
  habilidades: string;
  objetivos: string;
  estrategia: string;
  avaliacao: string;
}

export interface TemplateLessonRow {
  numero: string;
  aula: string;
  semana: string;
  titulo: string;
  conteudos: string;
  habilidades: string;
  objetivos: string;
  estrategia?: string;
  avaliacao?: string;
}

export type AnyTemplateRow = TemplatePeriodRow | TemplateWeekRow | TemplateLessonRow;

export interface TemplatePlanContext {
  scalars: Record<TemplateScalarKey, string>;
  tagLookup: Record<string, string>;
  semestres: TemplatePeriodRow[];
  bimestres: TemplatePeriodRow[];
  meses: TemplatePeriodRow[];
  quinzenas: TemplatePeriodRow[];
  semanas: TemplateWeekRow[];
  aulas: TemplateLessonRow[];
}

export interface DetectedHeaderField {
  id: string;
  label: string;
  matchedKey: TemplateScalarKey;
  source: 'tag' | 'auto-label';
  location: string;
}

export interface DetectedTableColumn {
  colIndex: number;
  headerText: string;
  suggestedKey: TemplateColumnKey;
  isTagColumn: boolean;
  tagName?: string;
}

export interface DetectedTableInfo {
  id: string;
  name: string;
  sheetName?: string;
  tableIndex: number;
  headerRowIndex: number;
  templateRowIndex: number;
  existingDataRows: number;
  hasLoopTags: boolean;
  loopType?: PlanPeriodicity | 'semanas' | 'aulas';
  columns: DetectedTableColumn[];
}

export interface TemplateAnalysisResult {
  fileName: string;
  fileType: TemplateFileType;
  fileSize: number;
  tagsFound: string[];
  recognizedTags: string[];
  unknownTags: string[];
  hasLoopTags: boolean;
  headerFields: DetectedHeaderField[];
  tables: DetectedTableInfo[];
  warnings: string[];
  periodicityDetection?: PeriodicityDetectionResult;
}

export type ColumnMappingOverrides = Record<string, Record<number, TemplateColumnKey>>;

export interface TemplateFillStats {
  tagsReplaced: number;
  headerFieldsFilled: number;
  tablesFilled: number;
  rowsInserted: number;
}

export interface TemplateFillResult {
  blob: Blob;
  fileName: string;
  stats: TemplateFillStats;
}

export interface TagGuideEntry {
  tag: string;
  label: string;
  description: string;
  category: 'identificacao' | 'semestral' | 'bimestral' | 'mensal' | 'quinzenal' | 'semanas' | 'aulas' | 'resumo';
  example: string;
}
