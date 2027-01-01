import {
  AnyTemplateRow,
  PeriodicityDetectionResult,
  PlanPeriodicity,
  TemplateAnalysisResult,
  TemplateColumnKey,
  TemplateFileType,
  TemplatePlanContext,
  TemplateRowMode,
  TemplateScalarKey,
} from './templateTypes';
import { detectAnyFieldFromLabel, getRowFieldValue, interpolateInlineTags } from './templateContextBuilder';
import { PLAN_PERIODICITY_META } from './planPeriodicityEngine';

export type VisualInsertMode = 'smart' | 'replace' | 'append';
export type MultiTagSeparator = 'newline' | 'dash' | 'pipe' | 'slash' | 'comma' | 'colon' | 'space';

export const ALL_MULTI_TAG_SEPARATORS: MultiTagSeparator[] = [
  'newline',
  'dash',
  'pipe',
  'slash',
  'comma',
  'colon',
  'space',
];

export interface VisualScalarBinding {
  fields: TemplateScalarKey[];
  separator: MultiTagSeparator;
  insertMode: VisualInsertMode;
  origin: 'auto' | 'manual' | 'saved';
  prefix?: string;
  suffix?: string;
  /** Legacy compatibility field (kept optional for v1 callers/tests) */
  fieldKey?: TemplateScalarKey;
}

export interface VisualColumnCellBinding {
  keys: TemplateColumnKey[];
  separator: MultiTagSeparator;
  prefix?: string;
  suffix?: string;
}

export interface VisualTableRowBinding {
  templateRowIndex: number;
  rowMode: TemplateRowMode;
  columnBindings: Record<number, VisualColumnCellBinding>;
  origin: 'auto' | 'manual' | 'saved';
  trimTrailingBlankRows?: boolean;
}

export interface VisualMappingState {
  scalarBindings: Record<string, VisualScalarBinding>;
  tableBindings: Record<string, VisualTableRowBinding>;
  /** Direct free-text or inline-{{tag}} overrides keyed by cell/paragraph address */
  textOverrides?: Record<string, string>;
}

export interface VisualDocxParagraph {
  kind: 'paragraph';
  address: string; // e.g. "docx:p:0" or "docx:hdr:0:p:0" or "docx:ftr:0:p:0"
  paragraphIndex: number;
  text: string;
  align: 'left' | 'center' | 'right' | 'justify';
  isBold: boolean;
}

export interface VisualDocxCell {
  address: string; // e.g. "docx:tbl:0:r:1:c:2" or "docx:hdr:0:tbl:0:r:0:c:1"
  tableId: string;
  tableIndex: number;
  rowIndex: number;
  colIndex: number;
  colSpan: number;
  rowSpan?: number;
  isMergedSlave?: boolean;
  text: string;
  fillHex?: string;
  isBold: boolean;
  align: 'left' | 'center' | 'right' | 'justify';
}

export interface VisualDocxRow {
  rowIndex: number;
  cells: VisualDocxCell[];
}

export interface VisualDocxTable {
  kind: 'table';
  tableId: string; // e.g. "docx-table-0" or "docx-hdr-0-table-0"
  tableIndex: number;
  rows: VisualDocxRow[];
  /** Grid column widths in points (from `w:tblGrid`), when available. */
  colWidthsPt?: number[];
}

/** Physical page geometry of a Word document, in points (1pt = 1/72in). */
export interface VisualDocxPageLayout {
  widthPt: number;
  heightPt: number;
  marginTopPt: number;
  marginRightPt: number;
  marginBottomPt: number;
  marginLeftPt: number;
}


export type VisualDocxBlock = VisualDocxParagraph | VisualDocxTable;

export interface VisualDocxSection {
  partPath: string;
  partIndex: number;
  kind: 'header' | 'footer';
  label: string;
  blocks: VisualDocxBlock[];
}

export interface VisualXlsxCell {
  address: string; // e.g. "xlsx:s:0:r:2:c:3"
  sheetIndex: number;
  row: number; // 1-based
  col: number; // 1-based
  colLetter: string;
  text: string;
  rowSpan: number;
  colSpan: number;
  isMergedSlave: boolean;
  fillHex?: string;
  isBold: boolean;
  align: 'left' | 'center' | 'right';
}

export interface VisualXlsxSheet {
  tableId: string; // e.g. "xlsx-sheet-0"
  sheetIndex: number;
  sheetName: string;
  rowCount: number;
  colCount: number;
  rows: VisualXlsxCell[][];
  /** Excel column character widths, 0-based index corresponding to columns 1..colCount. */
  colWidths?: number[];
}

export interface VisualTemplateModel {
  fileName: string;
  fileType: TemplateFileType;
  fileSize: number;
  fingerprint: string;
  analysis: TemplateAnalysisResult;
  periodicityDetection: PeriodicityDetectionResult;
  docxHeaders?: VisualDocxSection[];
  docxBlocks?: VisualDocxBlock[];
  docxFooters?: VisualDocxSection[];
  docxPageLayout?: VisualDocxPageLayout;
  xlsxSheets?: VisualXlsxSheet[];
  initialAutoMapping: VisualMappingState;
}

export type BlockCategory = 'identificacao' | PlanPeriodicity;

export interface DraggableBlockDef {
  id: string;
  kind: 'scalar' | 'column';
  key: TemplateScalarKey | TemplateColumnKey;
  label: string;
  shortLabel: string;
  category: BlockCategory;
  description: string;
  recommendedRowMode?: PlanPeriodicity;
}

export const DRAGGABLE_BLOCKS: DraggableBlockDef[] = [
  // Identificação Geral (Ardósia Neutra — funciona em todo tipo de plano)
  { id: 'scalar:escola', kind: 'scalar', key: 'escola', label: 'Escola / U.E.', shortLabel: 'Escola', category: 'identificacao', description: 'Nome da Unidade Escolar' },
  { id: 'scalar:docente', kind: 'scalar', key: 'docente', label: 'Professor(a)', shortLabel: 'Docente', category: 'identificacao', description: 'Nome do docente responsável' },
  { id: 'scalar:disciplina', kind: 'scalar', key: 'disciplina', label: 'Disciplina', shortLabel: 'Disciplina', category: 'identificacao', description: 'Componente curricular selecionado' },
  { id: 'scalar:serie', kind: 'scalar', key: 'serie', label: 'Ano / Série', shortLabel: 'Série', category: 'identificacao', description: 'Ano ou série do plano' },
  { id: 'scalar:segmento', kind: 'scalar', key: 'segmento', label: 'Segmento', shortLabel: 'Segmento', category: 'identificacao', description: 'Fundamental II ou Ensino Médio' },
  { id: 'scalar:categoria', kind: 'scalar', key: 'categoria', label: 'Categoria', shortLabel: 'Categoria', category: 'identificacao', description: 'FGB, Diversificada, Itinerários ou Técnico' },
  { id: 'scalar:ano_letivo', kind: 'scalar', key: 'ano_letivo', label: 'Ano Letivo', shortLabel: 'Ano Letivo', category: 'identificacao', description: 'Ano letivo selecionado (2026 ou 2027)' },
  { id: 'scalar:periodo_letivo', kind: 'scalar', key: 'periodo_letivo', label: 'Período Letivo', shortLabel: 'Período Letivo', category: 'identificacao', description: 'Intervalo total de datas do plano' },
  { id: 'scalar:data_geracao', kind: 'scalar', key: 'data_geracao', label: 'Data Atual', shortLabel: 'Data', category: 'identificacao', description: 'Data de emissão do documento' },

  // SEMESTRAL (Violeta Real)
  { id: 'scalar:semestre', kind: 'scalar', key: 'semestre', label: 'Semestre', shortLabel: 'Semestre', category: 'semestral', description: 'Identificação do semestre selecionado' },
  { id: 'scalar:bimestres_incluidos', kind: 'scalar', key: 'bimestres_incluidos', label: 'Bimestres Marcados', shortLabel: 'Bimestres', category: 'semestral', description: 'Lista dos bimestres que compõem o semestre' },
  { id: 'scalar:total_bimestres', kind: 'scalar', key: 'total_bimestres', label: 'Qtd. de Bimestres', shortLabel: 'Qtd. Bimestres', category: 'semestral', description: 'Número de bimestres no semestre' },
  { id: 'scalar:resumo_semestral', kind: 'scalar', key: 'resumo_semestral', label: 'Síntese Semestral', shortLabel: 'Sínt. Semestral', category: 'semestral', description: 'Resumo consolidado dos bimestres marcados' },
  { id: 'col:semestral:bimestre_col', kind: 'column', key: 'bimestre_col', label: 'Bimestre (Linha)', shortLabel: 'Bimestre', category: 'semestral', description: 'Repete a tabela por cada bimestre selecionado', recommendedRowMode: 'semestral' },
  { id: 'col:semestral:periodo', kind: 'column', key: 'periodo', label: 'Período do Bimestre', shortLabel: 'Período', category: 'semestral', description: 'Datas de início e término de cada bimestre', recommendedRowMode: 'semestral' },
  { id: 'col:semestral:conteudos', kind: 'column', key: 'conteudos', label: 'Conteúdos Semestrais', shortLabel: 'Conteúdos', category: 'semestral', description: 'Conteúdos consolidados por bimestre', recommendedRowMode: 'semestral' },
  { id: 'col:semestral:habilidades', kind: 'column', key: 'habilidades', label: 'Habilidades Semestrais', shortLabel: 'Habilidades', category: 'semestral', description: 'Habilidades essenciais de cada bimestre', recommendedRowMode: 'semestral' },
  { id: 'col:semestral:objetivos', kind: 'column', key: 'objetivos', label: 'Objetivos Semestrais', shortLabel: 'Objetivos', category: 'semestral', description: 'Objetivos consolidados por bimestre', recommendedRowMode: 'semestral' },
  { id: 'col:semestral:avaliacao', kind: 'column', key: 'avaliacao', label: 'Avaliação Semestral', shortLabel: 'Avaliação', category: 'semestral', description: 'Instrumentos avaliativos por bimestre', recommendedRowMode: 'semestral' },

  // BIMESTRAL (Azul Cobalto)
  { id: 'scalar:bimestre', kind: 'scalar', key: 'bimestre', label: 'Bimestre', shortLabel: 'Bimestre', category: 'bimestral', description: 'Bimestre letivo selecionado (1º ao 4º)' },
  { id: 'scalar:resumo_bimestral', kind: 'scalar', key: 'resumo_bimestral', label: 'Síntese Bimestral', shortLabel: 'Sínt. Bimestral', category: 'bimestral', description: 'Visão geral do bimestre (semanas e aulas)' },
  { id: 'scalar:resumo_conteudos', kind: 'scalar', key: 'resumo_conteudos', label: 'Conteúdos do Bimestre', shortLabel: 'Res. Conteúdos', category: 'bimestral', description: 'Lista consolidada dos conteúdos do bimestre' },
  { id: 'scalar:resumo_habilidades', kind: 'scalar', key: 'resumo_habilidades', label: 'Habilidades do Bimestre', shortLabel: 'Res. Habilidades', category: 'bimestral', description: 'Todas as habilidades únicas do bimestre' },
  { id: 'scalar:resumo_objetivos', kind: 'scalar', key: 'resumo_objetivos', label: 'Objetivos do Bimestre', shortLabel: 'Res. Objetivos', category: 'bimestral', description: 'Objetivos de aprendizagem consolidados' },
  { id: 'scalar:resumo_estrategias', kind: 'scalar', key: 'resumo_estrategias', label: 'Estratégias do Bimestre', shortLabel: 'Res. Estratégias', category: 'bimestral', description: 'Metodologias ativas do bimestre' },
  { id: 'scalar:resumo_avaliacoes', kind: 'scalar', key: 'resumo_avaliacoes', label: 'Avaliações do Bimestre', shortLabel: 'Res. Avaliações', category: 'bimestral', description: 'Critérios e instrumentos avaliativos' },
  { id: 'scalar:data_trabalhos', kind: 'scalar', key: 'data_trabalhos', label: 'Data de Trabalhos', shortLabel: 'Trabalhos', category: 'bimestral', description: 'Período previsto de entrega de trabalhos' },
  { id: 'scalar:data_avaliacoes', kind: 'scalar', key: 'data_avaliacoes', label: 'Data de Avaliações', shortLabel: 'Avaliações', category: 'bimestral', description: 'Período previsto de provas bimestrais' },
  { id: 'scalar:data_saresp', kind: 'scalar', key: 'data_saresp', label: 'Data SARESP', shortLabel: 'SARESP', category: 'bimestral', description: 'Previsão de aplicação SARESP' },

  // MENSAL (Verde-Petróleo / Teal)
  { id: 'scalar:total_meses', kind: 'scalar', key: 'total_meses', label: 'Total de Meses', shortLabel: 'Qtd. Meses', category: 'mensal', description: 'Quantidade de meses do planejamento' },
  { id: 'col:mensal:mes', kind: 'column', key: 'mes', label: 'Mês (Linha)', shortLabel: 'Mês', category: 'mensal', description: 'Repete a tabela por mês do calendário', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:periodo', kind: 'column', key: 'periodo', label: 'Datas do Mês', shortLabel: 'Período', category: 'mensal', description: 'Intervalo letivo de datas no mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:semanas_grupo', kind: 'column', key: 'semanas_grupo', label: 'Semanas do Mês', shortLabel: 'Semanas', category: 'mensal', description: 'Faixa de semanas incluídas no mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:aulas', kind: 'column', key: 'aulas', label: 'Aulas do Mês', shortLabel: 'Aulas', category: 'mensal', description: 'Aulas previstas no mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:conteudos', kind: 'column', key: 'conteudos', label: 'Conteúdos Mensais', shortLabel: 'Conteúdos', category: 'mensal', description: 'Conteúdos consolidados do mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:habilidades', kind: 'column', key: 'habilidades', label: 'Habilidades Mensais', shortLabel: 'Habilidades', category: 'mensal', description: 'Habilidades essenciais do mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:objetivos', kind: 'column', key: 'objetivos', label: 'Objetivos Mensais', shortLabel: 'Objetivos', category: 'mensal', description: 'Objetivos cognitivos do mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:estrategia', kind: 'column', key: 'estrategia', label: 'Estratégias Mensais', shortLabel: 'Estratégias', category: 'mensal', description: 'Metodologias ativas do mês', recommendedRowMode: 'mensal' },
  { id: 'col:mensal:avaliacao', kind: 'column', key: 'avaliacao', label: 'Avaliação Mensal', shortLabel: 'Avaliação', category: 'mensal', description: 'Avaliação prevista no mês', recommendedRowMode: 'mensal' },

  // QUINZENAL (Âmbar Ocre)
  { id: 'scalar:total_quinzenas', kind: 'scalar', key: 'total_quinzenas', label: 'Total de Quinzenas', shortLabel: 'Qtd. Quinzenas', category: 'quinzenal', description: 'Quantidade de quinzenas no período' },
  { id: 'col:quinzenal:quinzena', kind: 'column', key: 'quinzena', label: 'Quinzena (1ª..6ª)', shortLabel: 'Quinzena', category: 'quinzenal', description: 'Repete a tabela em quinzenas consecutivas', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:periodo', kind: 'column', key: 'periodo', label: 'Datas da Quinzena', shortLabel: 'Período', category: 'quinzenal', description: 'Intervalo de datas da quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:semanas_grupo', kind: 'column', key: 'semanas_grupo', label: 'Semanas da Quinzena', shortLabel: 'Semanas', category: 'quinzenal', description: 'Par de semanas de cada quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:aulas', kind: 'column', key: 'aulas', label: 'Aulas da Quinzena', shortLabel: 'Aulas', category: 'quinzenal', description: 'Aulas agrupadas na quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:conteudos', kind: 'column', key: 'conteudos', label: 'Conteúdos Quinzenais', shortLabel: 'Conteúdos', category: 'quinzenal', description: 'Conteúdos previstos na quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:habilidades', kind: 'column', key: 'habilidades', label: 'Habilidades Quinzenais', shortLabel: 'Habilidades', category: 'quinzenal', description: 'Habilidades essenciais da quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:objetivos', kind: 'column', key: 'objetivos', label: 'Objetivos Quinzenais', shortLabel: 'Objetivos', category: 'quinzenal', description: 'Objetivos da quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:estrategia', kind: 'column', key: 'estrategia', label: 'Estratégias Quinzenais', shortLabel: 'Estratégias', category: 'quinzenal', description: 'Estratégias didáticas da quinzena', recommendedRowMode: 'quinzenal' },
  { id: 'col:quinzenal:avaliacao', kind: 'column', key: 'avaliacao', label: 'Avaliação Quinzenal', shortLabel: 'Avaliação', category: 'quinzenal', description: 'Avaliação da quinzena', recommendedRowMode: 'quinzenal' },

  // SEMANAL (Esmeralda Floresta)
  { id: 'scalar:total_semanas', kind: 'scalar', key: 'total_semanas', label: 'Total de Semanas', shortLabel: 'Qtd. Semanas', category: 'semanal', description: 'Número de semanas oficiais do bimestre' },
  { id: 'col:semanal:semana', kind: 'column', key: 'semana', label: 'Semana (1..11)', shortLabel: 'Semana', category: 'semanal', description: 'Número da semana na linha repetível', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:periodo', kind: 'column', key: 'periodo', label: 'Período / Datas', shortLabel: 'Período', category: 'semanal', description: 'Datas oficiais da semana SEDUC-SP', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:aulas', kind: 'column', key: 'aulas', label: 'Aulas da Semana', shortLabel: 'Aulas', category: 'semanal', description: 'Números das aulas do Material Digital', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:conteudos', kind: 'column', key: 'conteudos', label: 'Conteúdos / Objetos', shortLabel: 'Conteúdos', category: 'semanal', description: 'Conteúdos semanais compilados', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:habilidades', kind: 'column', key: 'habilidades', label: 'Habilidades / AE', shortLabel: 'Habilidades', category: 'semanal', description: 'Aprendizagens Essenciais e códigos', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:objetivos', kind: 'column', key: 'objetivos', label: 'Objetivos (Bloom)', shortLabel: 'Objetivos', category: 'semanal', description: 'Ações cognitivas e objetivos da semana', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:estrategia', kind: 'column', key: 'estrategia', label: 'Estratégias', shortLabel: 'Estratégias', category: 'semanal', description: 'Metodologia ativa selecionada', recommendedRowMode: 'semanal' },
  { id: 'col:semanal:avaliacao', kind: 'column', key: 'avaliacao', label: 'Avaliação', shortLabel: 'Avaliação', category: 'semanal', description: 'Instrumentos e critérios avaliativos', recommendedRowMode: 'semanal' },

  // POR AULA (Carmim Terracota)
  { id: 'scalar:total_aulas', kind: 'scalar', key: 'total_aulas', label: 'Total de Aulas', shortLabel: 'Qtd. Aulas', category: 'por-aula', description: 'Contagem de aulas selecionadas' },
  { id: 'col:aula:numero', kind: 'column', key: 'numero', label: 'Nº da Aula', shortLabel: 'Nº Aula', category: 'por-aula', description: 'Número sequencial da aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:aula', kind: 'column', key: 'aula', label: 'Identificação (Aula 1)', shortLabel: 'Aula', category: 'por-aula', description: 'Rótulo completo da aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:titulo', kind: 'column', key: 'titulo', label: 'Título / Tema', shortLabel: 'Título', category: 'por-aula', description: 'Tema oficial de cada aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:semana', kind: 'column', key: 'semana', label: 'Semana da Aula', shortLabel: 'Semana', category: 'por-aula', description: 'Semana correspondente à aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:conteudos', kind: 'column', key: 'conteudos', label: 'Conteúdo da Aula', shortLabel: 'Conteúdo', category: 'por-aula', description: 'Objeto de conhecimento da aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:habilidades', kind: 'column', key: 'habilidades', label: 'Habilidade da Aula', shortLabel: 'Habilidade', category: 'por-aula', description: 'Habilidade específica da aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:objetivos', kind: 'column', key: 'objetivos', label: 'Objetivo da Aula', shortLabel: 'Objetivo', category: 'por-aula', description: 'Objetivo específico da aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:estrategia', kind: 'column', key: 'estrategia', label: 'Estratégia da Aula', shortLabel: 'Estratégia', category: 'por-aula', description: 'Encaminhamento metodológico da aula', recommendedRowMode: 'por-aula' },
  { id: 'col:aula:avaliacao', kind: 'column', key: 'avaliacao', label: 'Avaliação da Aula', shortLabel: 'Avaliação', category: 'por-aula', description: 'Verificação da aprendizagem da aula', recommendedRowMode: 'por-aula' },
];

export function getBlockColorClasses(category: BlockCategory): {
  chip: string;
  chipBorder: string;
  dot: string;
  ring: string;
} {
  if (category === 'identificacao') {
    return {
      chip: 'bg-[var(--bg-inset)] text-[var(--ink-primary)]',
      chipBorder: 'border-[var(--border-strong)]',
      dot: 'bg-[var(--ink-secondary)]',
      ring: 'ring-[var(--ink-secondary)]',
    };
  }
  const meta = PLAN_PERIODICITY_META[category];
  return {
    chip: meta.chip,
    chipBorder: meta.chipBorder,
    dot: meta.dot,
    ring: meta.ring,
  };
}

export function findScalarBlockDef(fieldKey: TemplateScalarKey): DraggableBlockDef {
  return (
    DRAGGABLE_BLOCKS.find((b) => b.kind === 'scalar' && b.key === fieldKey) || {
      id: `scalar:${fieldKey}`,
      kind: 'scalar',
      key: fieldKey,
      label: fieldKey,
      shortLabel: fieldKey,
      category: 'identificacao',
      description: '',
    }
  );
}

export function findColumnBlockDef(colKey: TemplateColumnKey, rowMode?: PlanPeriodicity): DraggableBlockDef {
  if (rowMode) {
    const exact = DRAGGABLE_BLOCKS.find((b) => b.kind === 'column' && b.key === colKey && b.category === rowMode);
    if (exact) return exact;
  }
  return (
    DRAGGABLE_BLOCKS.find((b) => b.kind === 'column' && b.key === colKey) || {
      id: `col:${colKey}`,
      kind: 'column',
      key: colKey,
      label: colKey,
      shortLabel: colKey,
      category: rowMode || 'semanal',
      description: '',
    }
  );
}

export function isValidMultiTagSeparator(val: unknown): val is MultiTagSeparator {
  return typeof val === 'string' && (ALL_MULTI_TAG_SEPARATORS as string[]).includes(val);
}

export function getSeparatorString(sep: MultiTagSeparator): string {
  switch (sep) {
    case 'dash':
      return ' — ';
    case 'pipe':
      return ' | ';
    case 'slash':
      return ' / ';
    case 'comma':
      return ', ';
    case 'colon':
      return ': ';
    case 'space':
      return ' ';
    case 'newline':
    default:
      return '\n';
  }
}

export function getSeparatorShortLabel(sep: MultiTagSeparator): string {
  switch (sep) {
    case 'dash':
      return '—';
    case 'pipe':
      return '|';
    case 'slash':
      return '/';
    case 'comma':
      return ',';
    case 'colon':
      return ':';
    case 'space':
      return '␣';
    case 'newline':
    default:
      return '↵';
  }
}

export function getSeparatorFullLabel(sep: MultiTagSeparator): string {
  switch (sep) {
    case 'dash':
      return 'Traço ( — )';
    case 'pipe':
      return 'Barra vertical ( | )';
    case 'slash':
      return 'Barra diagonal ( / )';
    case 'comma':
      return 'Vírgula ( , )';
    case 'colon':
      return 'Dois-pontos ( : )';
    case 'space':
      return 'Espaço ( ␣ )';
    case 'newline':
    default:
      return 'Quebra de linha ( ↵ )';
  }
}

export function cycleMultiTagSeparator(sep: MultiTagSeparator): MultiTagSeparator {
  const idx = ALL_MULTI_TAG_SEPARATORS.indexOf(sep);
  if (idx < 0) return 'newline';
  return ALL_MULTI_TAG_SEPARATORS[(idx + 1) % ALL_MULTI_TAG_SEPARATORS.length];
}

export function reorderBindingItems<T>(items: T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return items;
  }
  const copy = [...items];
  const [moved] = copy.splice(fromIndex, 1);
  copy.splice(toIndex, 0, moved);
  return copy;
}

export function getScalarBindingFields(binding: VisualScalarBinding): TemplateScalarKey[] {
  if (Array.isArray(binding.fields) && binding.fields.length > 0) {
    return binding.fields;
  }
  if (binding.fieldKey) {
    return [binding.fieldKey];
  }
  return [];
}

export function resolveScalarBindingValue(
  binding: VisualScalarBinding,
  context: TemplatePlanContext
): string {
  const fields = getScalarBindingFields(binding);
  const sep = getSeparatorString(binding.separator || 'dash');
  const core = fields
    .map((key) => context.scalars[key])
    .filter((v): v is string => Boolean(v && v.trim()))
    .join(sep);
  if (!core) return '';
  return `${binding.prefix || ''}${core}${binding.suffix || ''}`;
}

export function resolveColumnCellBindingValue(
  cellBinding: VisualColumnCellBinding | TemplateColumnKey | undefined,
  row: AnyTemplateRow
): string {
  if (!cellBinding) return '';
  if (typeof cellBinding === 'string') {
    return cellBinding === 'ignore' ? '' : getRowFieldValue(row, cellBinding);
  }
  const sep = getSeparatorString(cellBinding.separator || 'newline');
  const core = cellBinding.keys
    .filter((k) => k !== 'ignore')
    .map((k) => getRowFieldValue(row, k))
    .filter((v) => Boolean(v && v.trim()))
    .join(sep);
  if (!core) return '';
  return `${cellBinding.prefix || ''}${core}${cellBinding.suffix || ''}`;
}

export function isPlaceholderOrBlank(text: string): boolean {
  const trimmed = String(text || '').trim();
  if (!trimmed) return true;
  return /^[_\-.…\s/:()\[\]]+$/.test(trimmed);
}

/**
 * Smart insertion rule for dropping 1 or more scalar tag blocks onto a cell or paragraph:
 * - 'replace': always replaces the entire cell text.
 * - 'append': keeps existing text and appends the new value.
 * - 'smart': replaces empty/placeholder/tag-only cells, and intelligently completes after labels like "Escola:" or "Professor(a): ____".
 */
export function applySmartTextInsertion(
  originalText: string,
  newValue: string,
  mode: VisualInsertMode = 'smart'
): string {
  const orig = String(originalText || '');
  const trimmed = orig.trim();

  if (mode === 'replace') {
    return newValue;
  }

  if (mode === 'append') {
    return trimmed ? `${trimmed} ${newValue}` : newValue;
  }

  // Smart mode
  if (isPlaceholderOrBlank(trimmed)) {
    return newValue;
  }

  // If cell contains explicit `{{...}}` tag(s), replace them cleanly in-place
  if (/\{\{\s*[^}]+\s*\}\}/.test(orig)) {
    return orig.replace(/\{\{\s*[^}]+\s*\}\}/g, newValue);
  }

  // If cell has a label followed by a colon (e.g. "Escola:" or "Escola: _______")
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 48) {
    const labelPart = trimmed.slice(0, colonIdx).trim();
    const afterColon = trimmed.slice(colonIdx + 1).trim();
    if (isPlaceholderOrBlank(afterColon) || detectAnyFieldFromLabel(labelPart) !== null) {
      return `${labelPart}: ${newValue}`;
    }
  }

  // If the entire cell is a known short label without colon (e.g. "Escola" or "Habilidades")
  if (trimmed.length <= 36 && detectAnyFieldFromLabel(trimmed) !== null) {
    return `${trimmed}: ${newValue}`;
  }

  // Otherwise replace cleanly
  return newValue;
}

/**
 * Resolves the final display/output text for a scalar-bound cell or paragraph.
 * Multi-tag auto-detected cells (e.g. "{{total_aulas}} aulas | SARESP: {{data_saresp}}")
 * are interpolated directly so values are not duplicated across every placeholder.
 */
export function resolveScalarCellText(
  baseText: string,
  binding: VisualScalarBinding,
  context: TemplatePlanContext
): string {
  const tagMatches = baseText.match(/\{\{\s*[^}]+\s*\}\}/g) || [];
  if (
    binding.insertMode === 'smart' &&
    binding.origin === 'auto' &&
    !binding.prefix &&
    !binding.suffix &&
    tagMatches.length > 1
  ) {
    return interpolateInlineTags(baseText, context);
  }
  const scalarValue = resolveScalarBindingValue(binding, context);
  if (!scalarValue) {
    return interpolateInlineTags(baseText, context);
  }
  return interpolateInlineTags(applySmartTextInsertion(baseText, scalarValue, binding.insertMode), context);
}

export function computeTemplateFingerprint(fileType: TemplateFileType, signatureParts: string[]): string {
  const raw = `${fileType}::${signatureParts.join('|')}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${fileType}_${(hash >>> 0).toString(36)}`;
}

export function numberToExcelColLetter(colNumber: number): string {
  let n = colNumber;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result || 'A';
}

export function createEmptyVisualMapping(): VisualMappingState {
  return {
    scalarBindings: {},
    tableBindings: {},
    textOverrides: {},
  };
}

/**
 * Normalizes both v1 (single fieldKey / single colKey string), v2 (multi-tag arrays),
 * and v3 (prefix/suffix + direct textOverrides + extended separators) safely.
 */
export function normalizeVisualMappingState(raw: unknown): VisualMappingState {
  const result = createEmptyVisualMapping();
  if (!raw || typeof raw !== 'object') return result;
  const obj = raw as Record<string, unknown>;

  if (obj.scalarBindings && typeof obj.scalarBindings === 'object') {
    Object.entries(obj.scalarBindings as Record<string, unknown>).forEach(([addr, val]) => {
      if (!val || typeof val !== 'object') return;
      const b = val as Record<string, unknown>;
      const fields: TemplateScalarKey[] = Array.isArray(b.fields)
        ? (b.fields.filter((f): f is TemplateScalarKey => typeof f === 'string') as TemplateScalarKey[])
        : typeof b.fieldKey === 'string'
        ? [b.fieldKey as TemplateScalarKey]
        : [];
      if (fields.length === 0) return;

      const separator: MultiTagSeparator = isValidMultiTagSeparator(b.separator)
        ? b.separator
        : 'dash';
      const insertMode: VisualInsertMode =
        b.insertMode === 'replace' || b.insertMode === 'append' || b.insertMode === 'smart'
          ? b.insertMode
          : 'smart';
      const origin: 'auto' | 'manual' | 'saved' =
        b.origin === 'auto' || b.origin === 'manual' || b.origin === 'saved' ? b.origin : 'manual';

      result.scalarBindings[addr] = {
        fields,
        fieldKey: fields[0],
        separator,
        insertMode,
        origin,
        ...(typeof b.prefix === 'string' && b.prefix.length > 0 ? { prefix: b.prefix } : {}),
        ...(typeof b.suffix === 'string' && b.suffix.length > 0 ? { suffix: b.suffix } : {}),
      };
    });
  }

  if (obj.tableBindings && typeof obj.tableBindings === 'object') {
    Object.entries(obj.tableBindings as Record<string, unknown>).forEach(([tableId, val]) => {
      if (!val || typeof val !== 'object') return;
      const tb = val as Record<string, unknown>;
      const rawCols = tb.columnBindings;
      if (!rawCols || typeof rawCols !== 'object') return;

      const normalizedCols: Record<number, VisualColumnCellBinding> = {};
      Object.entries(rawCols as Record<string, unknown>).forEach(([colIdxStr, colVal]) => {
        const colIdx = Number(colIdxStr);
        if (!Number.isFinite(colIdx)) return;
        if (typeof colVal === 'string') {
          if (colVal !== 'ignore') {
            normalizedCols[colIdx] = {
              keys: [colVal as TemplateColumnKey],
              separator: 'newline',
            };
          }
        } else if (colVal && typeof colVal === 'object') {
          const cv = colVal as Record<string, unknown>;
          const keys = Array.isArray(cv.keys)
            ? (cv.keys.filter((k): k is TemplateColumnKey => typeof k === 'string' && k !== 'ignore') as TemplateColumnKey[])
            : [];
          if (keys.length > 0) {
            normalizedCols[colIdx] = {
              keys,
              separator: isValidMultiTagSeparator(cv.separator) ? cv.separator : 'newline',
              ...(typeof cv.prefix === 'string' && cv.prefix.length > 0 ? { prefix: cv.prefix } : {}),
              ...(typeof cv.suffix === 'string' && cv.suffix.length > 0 ? { suffix: cv.suffix } : {}),
            };
          }
        }
      });

      if (Object.keys(normalizedCols).length > 0) {
        const validModes: PlanPeriodicity[] = ['semestral', 'bimestral', 'mensal', 'quinzenal', 'semanal', 'por-aula'];
        const rowMode: PlanPeriodicity = validModes.includes(tb.rowMode as PlanPeriodicity)
          ? (tb.rowMode as PlanPeriodicity)
          : 'semanal';
        result.tableBindings[tableId] = {
          templateRowIndex: typeof tb.templateRowIndex === 'number' ? tb.templateRowIndex : 1,
          rowMode,
          columnBindings: normalizedCols,
          origin: tb.origin === 'auto' || tb.origin === 'manual' || tb.origin === 'saved' ? tb.origin : 'manual',
          trimTrailingBlankRows:
            typeof tb.trimTrailingBlankRows === 'boolean' ? tb.trimTrailingBlankRows : true,
        };
      }
    });
  }

  if (obj.textOverrides && typeof obj.textOverrides === 'object') {
    const cleanOverrides: Record<string, string> = {};
    Object.entries(obj.textOverrides as Record<string, unknown>).forEach(([addr, text]) => {
      if (typeof text === 'string') {
        cleanOverrides[addr] = text;
      }
    });
    result.textOverrides = cleanOverrides;
  }

  return result;
}

export function cloneVisualMapping(state: VisualMappingState): VisualMappingState {
  return {
    scalarBindings: Object.fromEntries(
      Object.entries(state.scalarBindings).map(([k, v]) => [
        k,
        {
          ...v,
          fields: [...getScalarBindingFields(v)],
        },
      ])
    ),
    tableBindings: Object.fromEntries(
      Object.entries(state.tableBindings).map(([k, v]) => [
        k,
        {
          ...v,
          columnBindings: Object.fromEntries(
            Object.entries(v.columnBindings).map(([colIdx, colBinding]) => [
              colIdx,
              {
                ...colBinding,
                keys: [...colBinding.keys],
              },
            ])
          ),
        },
      ])
    ),
    textOverrides: state.textOverrides ? { ...state.textOverrides } : {},
  };
}

export function countVisualBindings(state: VisualMappingState): {
  scalarCount: number;
  columnCount: number;
  tableCount: number;
  textOverrideCount: number;
  total: number;
  editableTotal: number;
} {
  const scalarCount = Object.values(state.scalarBindings).reduce(
    (sum, b) => sum + getScalarBindingFields(b).length,
    0
  );
  const tableEntries = Object.values(state.tableBindings).filter((tb) =>
    Object.values(tb.columnBindings).some((cb) => cb.keys.some((k) => k !== 'ignore'))
  );
  const columnCount = tableEntries.reduce(
    (sum, tb) =>
      sum +
      Object.values(tb.columnBindings).reduce(
        (colSum, cb) => colSum + cb.keys.filter((k) => k !== 'ignore').length,
        0
      ),
    0
  );
  const textOverrideCount = state.textOverrides ? Object.keys(state.textOverrides).length : 0;
  const total = scalarCount + columnCount;
  return {
    scalarCount,
    columnCount,
    tableCount: tableEntries.length,
    textOverrideCount,
    total,
    editableTotal: total + textOverrideCount,
  };
}
