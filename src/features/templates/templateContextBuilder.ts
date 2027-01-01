import { AcademicYear, CurriculumItem } from '../../types';
import { analyzeLessonPriority } from '../curriculum/prioritySkills';
import { normalizeBimester, normalizeFilter } from '../curriculum/subjectCatalog';
import { generateBimesterPlan } from '../planning/planGenerator';
import {
  buildBimesterSummaryRow,
  getDefaultSemesterBimesters,
  groupWeeksIntoMonths,
  groupWeeksIntoQuinzenas,
} from './planPeriodicityEngine';
import {
  AnyTemplateRow,
  PlanPeriodicity,
  TemplateColumnKey,
  TemplateFileType,
  TemplateFillOptions,
  TemplateLessonRow,
  TemplatePeriodRow,
  TemplatePlanContext,
  TemplateScalarKey,
  TemplateWeekRow,
  TagGuideEntry,
} from './templateTypes';

export const MAX_TEMPLATE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04];

export function validateTemplateFile(
  fileName: string,
  fileSize: number,
  buffer: ArrayBuffer
): { fileType: TemplateFileType } {
  const cleanName = (fileName || '').trim().toLowerCase();
  let fileType: TemplateFileType;

  if (cleanName.endsWith('.docx')) {
    fileType = 'docx';
  } else if (cleanName.endsWith('.xlsx')) {
    fileType = 'xlsx';
  } else {
    throw new Error('Formato não suportado. Envie um arquivo Word (.docx) ou Planilha (.xlsx).');
  }

  if (fileSize <= 0 || buffer.byteLength <= 0) {
    throw new Error('O arquivo enviado está vazio.');
  }

  if (fileSize > MAX_TEMPLATE_FILE_BYTES || buffer.byteLength > MAX_TEMPLATE_FILE_BYTES) {
    throw new Error('O template excede o limite de 10 MB. Reduza o tamanho de imagens internas e tente novamente.');
  }

  const bytes = new Uint8Array(buffer.slice(0, 4));
  const hasZipHeader =
    bytes.length >= 4 &&
    bytes[0] === ZIP_SIGNATURE[0] &&
    bytes[1] === ZIP_SIGNATURE[1] &&
    bytes[2] === ZIP_SIGNATURE[2] &&
    bytes[3] === ZIP_SIGNATURE[3];

  if (!hasZipHeader) {
    throw new Error(
      `O arquivo "${fileName}" não é um documento ${fileType.toUpperCase()} válido (assinatura ZIP ausente). Salve-o novamente como .${fileType}.`
    );
  }

  return { fileType };
}

export function normalizeLookupText(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeTagName(rawTag: string): string {
  return String(rawTag || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '_');
}

const SCALAR_TAG_ALIASES: Record<string, TemplateScalarKey> = {
  escola: 'escola',
  unidade_escolar: 'escola',
  ue: 'escola',
  nome_escola: 'escola',
  instituicao: 'escola',
  docente: 'docente',
  professor: 'docente',
  professora: 'docente',
  professor_a: 'docente',
  nome_professor: 'docente',
  segmento: 'segmento',
  etapa: 'segmento',
  nivel: 'segmento',
  modalidade: 'segmento',
  categoria: 'categoria',
  area: 'categoria',
  parte_curricular: 'categoria',
  disciplina: 'disciplina',
  componente: 'disciplina',
  componente_curricular: 'disciplina',
  materia: 'disciplina',
  serie: 'serie',
  ano: 'serie',
  ano_serie: 'serie',
  turma: 'serie',
  bimestre: 'bimestre',
  semestre: 'semestre',
  periodo_semestral: 'semestre',
  bimestres_incluidos: 'bimestres_incluidos',
  bimestres_semestre: 'bimestres_incluidos',
  periodo_letivo: 'periodo_letivo',
  ano_letivo: 'ano_letivo',
  total_aulas: 'total_aulas',
  qtd_aulas: 'total_aulas',
  quantidade_aulas: 'total_aulas',
  total_semanas: 'total_semanas',
  qtd_semanas: 'total_semanas',
  total_quinzenas: 'total_quinzenas',
  qtd_quinzenas: 'total_quinzenas',
  total_meses: 'total_meses',
  qtd_meses: 'total_meses',
  total_bimestres: 'total_bimestres',
  qtd_bimestres: 'total_bimestres',
  data_trabalhos: 'data_trabalhos',
  trabalhos: 'data_trabalhos',
  data_avaliacoes: 'data_avaliacoes',
  avaliacoes: 'data_avaliacoes',
  data_saresp: 'data_saresp',
  saresp: 'data_saresp',
  data_geracao: 'data_geracao',
  data: 'data_geracao',
  data_atual: 'data_geracao',
  resumo_conteudos: 'resumo_conteudos',
  conteudos_gerais: 'resumo_conteudos',
  objetos_conhecimento: 'resumo_conteudos',
  resumo_habilidades: 'resumo_habilidades',
  habilidades_gerais: 'resumo_habilidades',
  habilidades_essenciais: 'resumo_habilidades',
  resumo_objetivos: 'resumo_objetivos',
  objetivos_gerais: 'resumo_objetivos',
  resumo_estrategias: 'resumo_estrategias',
  metodologias_gerais: 'resumo_estrategias',
  resumo_avaliacoes: 'resumo_avaliacoes',
  criterios_gerais: 'resumo_avaliacoes',
  resumo_semestral: 'resumo_semestral',
  sintese_semestral: 'resumo_semestral',
  resumo_bimestral: 'resumo_bimestral',
  sintese_bimestral: 'resumo_bimestral',
};

const ROW_TAG_ALIASES: Record<string, TemplateColumnKey> = {
  bimestre_col: 'bimestre_col',
  bimestre_linha: 'bimestre_col',
  mes: 'mes',
  mes_ref: 'mes',
  quinzena: 'quinzena',
  num_quinzena: 'quinzena',
  semana: 'semana',
  num_semana: 'semana',
  semanas_grupo: 'semanas_grupo',
  semanas_periodo: 'semanas_grupo',
  periodo: 'periodo',
  datas: 'periodo',
  data_semana: 'periodo',
  aulas: 'aulas',
  aulas_escopo: 'aulas',
  aulas_material_digital: 'aulas',
  numero: 'numero',
  num: 'numero',
  aula: 'aula',
  titulo: 'titulo',
  tema: 'titulo',
  conteudos: 'conteudos',
  conteudo: 'conteudos',
  objetos: 'conteudos',
  objeto_conhecimento: 'conteudos',
  habilidades: 'habilidades',
  habilidade: 'habilidades',
  ae: 'habilidades',
  aprendizagem: 'habilidades',
  aprendizagem_essencial: 'habilidades',
  aprendizagens_essenciais: 'habilidades',
  objetivos: 'objetivos',
  objetivo: 'objetivos',
  acoes_bloom: 'objetivos',
  bloom: 'objetivos',
  acoes: 'objetivos',
  estrategia: 'estrategia',
  estrategias: 'estrategia',
  metodologia: 'estrategia',
  metodologias: 'estrategia',
  avaliacao: 'avaliacao',
  avaliacoes: 'avaliacao',
  criterios_avaliacao: 'avaliacao',
};

export const LOOP_TAG_NAMES = new Set([
  '#semestres',
  '/semestres',
  '#bimestres',
  '/bimestres',
  '#meses',
  '/meses',
  '#quinzenas',
  '/quinzenas',
  '#semanas',
  '/semanas',
  '#aulas',
  '/aulas',
]);

export function resolveScalarTagAlias(rawTag: string): TemplateScalarKey | null {
  const norm = normalizeTagName(rawTag);
  return Object.prototype.hasOwnProperty.call(SCALAR_TAG_ALIASES, norm) ? SCALAR_TAG_ALIASES[norm] : null;
}

export function resolveRowTagAlias(rawTag: string): TemplateColumnKey | null {
  const norm = normalizeTagName(rawTag);
  return Object.prototype.hasOwnProperty.call(ROW_TAG_ALIASES, norm) ? ROW_TAG_ALIASES[norm] : null;
}

export function isKnownTemplateTag(rawTag: string): boolean {
  const trimmed = rawTag.trim();
  if (LOOP_TAG_NAMES.has(trimmed.toLowerCase())) return true;
  return resolveScalarTagAlias(trimmed) !== null || resolveRowTagAlias(trimmed) !== null;
}

export function detectScalarFieldFromLabel(rawText: string): TemplateScalarKey | null {
  const norm = normalizeLookupText(rawText);
  if (!norm || norm.length > 60) return null;

  if (/\b(unidade escolar|escola|instituicao|nome da escola|u e)\b/.test(norm)) return 'escola';
  if (/\b(docente|professor|professora|prof|educador)\b/.test(norm)) return 'docente';
  if (/\b(componente curricular|componente|disciplina|materia)\b/.test(norm)) return 'disciplina';
  if (/\b(ano serie|serie ano|serie|turma|ano escolar)\b/.test(norm) || norm === 'ano') return 'serie';
  if (/\b(semestre)\b/.test(norm)) return 'semestre';
  if (/\b(bimestre|trimestre)\b/.test(norm)) return 'bimestre';
  if (/\b(periodo letivo)\b/.test(norm)) return 'periodo_letivo';
  if (/\b(segmento|etapa|modalidade|nivel de ensino)\b/.test(norm)) return 'segmento';
  if (/\b(ano letivo)\b/.test(norm)) return 'ano_letivo';
  if (/\b(saresp)\b/.test(norm)) return 'data_saresp';
  if (/\b(total de aulas|qtd de aulas|quantidade de aulas)\b/.test(norm)) return 'total_aulas';
  if (/\b(total de semanas|qtd de semanas)\b/.test(norm)) return 'total_semanas';
  if (/\b(total de quinzenas|qtd de quinzenas)\b/.test(norm)) return 'total_quinzenas';
  if (/\b(total de meses|qtd de meses)\b/.test(norm)) return 'total_meses';
  if (/\b(data de entrega|data de geracao|data emissao)\b/.test(norm)) return 'data_geracao';

  return null;
}

/**
 * Detects form-style labels that should receive a consolidated curriculum summary
 * (e.g. "Habilidades:" or "Objetos de conhecimento") when they appear outside a
 * repeating schedule table. Used by the visual page view auto-detection.
 */
export function detectSummaryFieldFromLabel(rawText: string): TemplateScalarKey | null {
  const raw = String(rawText || '').trim();
  if (!raw || raw.includes('{{')) return null;
  const norm = normalizeLookupText(raw.replace(/:\s*$/, ''));
  if (!norm || norm.length > 48) return null;

  if (/\b(conteudo|conteudos|objeto de conhecimento|objetos de conhecimento|conteudos programaticos)\b/.test(norm)) {
    return 'resumo_conteudos';
  }
  if (
    /\b(habilidade|habilidades|aprendizagem essencial|aprendizagens essenciais|competencia|competencias)\b/.test(norm)
  ) {
    return 'resumo_habilidades';
  }
  if (/\b(objetivo|objetivos|objetivos de aprendizagem|objetivos gerais)\b/.test(norm)) return 'resumo_objetivos';
  if (/\b(estrategia|estrategias|metodologia|metodologias|procedimento|procedimentos|recursos didaticos)\b/.test(norm)) {
    return 'resumo_estrategias';
  }
  if (/\b(avaliacao|avaliacoes|instrumentos de avaliacao|criterios de avaliacao)\b/.test(norm)) {
    return 'resumo_avaliacoes';
  }
  return null;
}

/** Combined label detector: identification fields first, then curriculum summaries. */
export function detectAnyFieldFromLabel(rawText: string): TemplateScalarKey | null {
  return detectScalarFieldFromLabel(rawText) || detectSummaryFieldFromLabel(rawText);
}

export function detectColumnKeyFromHeader(rawHeader: string): TemplateColumnKey | null {
  const raw = String(rawHeader || '').trim();
  if (!raw || raw.includes('{{') || raw.includes(':')) return null;

  const norm = normalizeLookupText(raw);
  if (!norm || norm.length > 90) return null;
  if (/\b(total de|qtd de|quantidade de)\b/.test(norm)) return null;

  if (/\b(quinzena|quinzenas)\b/.test(norm)) return 'quinzena';
  if (/\b(mes|meses)\b/.test(norm) && !norm.includes('bimestre') && !norm.includes('semestre')) return 'mes';
  if (/\b(bimestre|bimestres)\b/.test(norm)) return 'bimestre_col';
  if (/\b(periodo|datas|data|cronograma)\b/.test(norm) && !norm.includes('semana')) return 'periodo';
  if (/\b(semana|sem)\b/.test(norm)) {
    if (norm.includes('data') || norm.includes('periodo')) return 'periodo';
    return 'semana';
  }
  if (/\b(aulas escopo|material digital|n aulas|num aulas|aulas previstas|escopo)\b/.test(norm) || norm === 'aulas') {
    return 'aulas';
  }
  if (/\b(aula|numero|n aula)\b/.test(norm) && !norm.includes('conteudo') && !norm.includes('objetivo')) {
    return 'aula';
  }
  if (/\b(titulo|tema da aula|tema)\b/.test(norm) && !norm.includes('conteudo')) return 'titulo';
  if (/\b(conteudo|conteudos|objeto de conhecimento|objetos de conhecimento|assunto|topico|saberes)\b/.test(norm)) {
    return 'conteudos';
  }
  if (
    /\b(habilidade|habilidades|aprendizagem essencial|aprendizagens essenciais|competencia|competencias|bncc)\b/.test(
      norm
    ) ||
    norm === 'ae' ||
    norm.startsWith('ae ')
  ) {
    return 'habilidades';
  }
  if (/\b(objetivo|objetivos|bloom|acoes cognitivas|acoes de aprendizagem|expectativa)\b/.test(norm)) {
    return 'objetivos';
  }
  if (/\b(estrategia|estrategias|metodologia|metodologias|procedimento|procedimentos|recurso|recursos|encaminhamento)\b/.test(norm)) {
    return 'estrategia';
  }
  if (/\b(avaliacao|avaliacoes|instrumento|instrumentos|criterio|criterios|verificacao)\b/.test(norm)) {
    return 'avaliacao';
  }

  return null;
}

export const SCALAR_FIELD_LABELS: Record<TemplateScalarKey, string> = {
  escola: 'Escola / Unidade Escolar',
  docente: 'Docente / Professor(a)',
  segmento: 'Segmento de Ensino',
  categoria: 'Categoria Curricular',
  disciplina: 'Componente Curricular',
  serie: 'Ano / Série',
  bimestre: 'Bimestre',
  semestre: 'Semestre',
  bimestres_incluidos: 'Bimestres do Semestre',
  periodo_letivo: 'Período Letivo (Datas)',
  ano_letivo: 'Ano Letivo',
  total_aulas: 'Total de Aulas',
  total_semanas: 'Total de Semanas',
  total_quinzenas: 'Total de Quinzenas',
  total_meses: 'Total de Meses',
  total_bimestres: 'Total de Bimestres',
  data_trabalhos: 'Período de Trabalhos',
  data_avaliacoes: 'Período de Avaliações',
  data_saresp: 'Previsão SARESP',
  data_geracao: 'Data de Geração',
  resumo_conteudos: 'Resumo de Conteúdos',
  resumo_habilidades: 'Resumo de Habilidades / AE',
  resumo_objetivos: 'Resumo de Objetivos',
  resumo_estrategias: 'Resumo de Estratégias',
  resumo_avaliacoes: 'Resumo de Avaliações',
  resumo_semestral: 'Síntese Semestral',
  resumo_bimestral: 'Síntese Bimestral',
};

export const COLUMN_FIELD_LABELS: Record<TemplateColumnKey, string> = {
  bimestre_col: 'Bimestre (Linha)',
  mes: 'Mês',
  quinzena: 'Quinzena',
  semana: 'Semana',
  semanas_grupo: 'Faixa de Semanas',
  periodo: 'Período / Datas',
  aulas: 'Aulas (Material Digital)',
  numero: 'Nº da Aula',
  aula: 'Identificação da Aula',
  titulo: 'Título / Tema da Aula',
  conteudos: 'Conteúdos / Objetos',
  habilidades: 'Habilidades / AE',
  objetivos: 'Objetivos / Bloom',
  estrategia: 'Estratégias / Metodologia',
  avaliacao: 'Avaliação',
  ignore: 'Ignorar coluna',
};

export const TEMPLATE_TAG_CATALOG: TagGuideEntry[] = [
  // Identificação
  { tag: '{{escola}}', label: 'Escola', description: 'Nome da Unidade Escolar informada nos filtros.', category: 'identificacao', example: 'Nome da Escola informada pelo docente' },
  { tag: '{{docente}}', label: 'Docente', description: 'Nome completo do(a) professor(a).', category: 'identificacao', example: 'Prof. Maria Oliveira' },
  { tag: '{{disciplina}}', label: 'Disciplina', description: 'Componente curricular selecionado.', category: 'identificacao', example: 'Matemática' },
  { tag: '{{serie}}', label: 'Ano / Série', description: 'Ano do Fundamental ou Série do Ensino Médio.', category: 'identificacao', example: '6º Ano' },
  { tag: '{{segmento}}', label: 'Segmento', description: 'Ensino Fundamental Anos Finais ou Ensino Médio.', category: 'identificacao', example: 'ENSINO FUNDAMENTAL ANOS FINAIS' },
  { tag: '{{categoria}}', label: 'Categoria', description: 'FGB, Parte Diversificada, Itinerários ou Técnico.', category: 'identificacao', example: 'FGB' },
  { tag: '{{ano_letivo}}', label: 'Ano Letivo', description: 'Ano letivo selecionado (2026 ou 2027).', category: 'identificacao', example: '2027' },
  { tag: '{{periodo_letivo}}', label: 'Período Letivo', description: 'Intervalo total de datas do período selecionado.', category: 'identificacao', example: '05/10 a 18/12' },
  { tag: '{{data_geracao}}', label: 'Data de Geração', description: 'Data atual em formato brasileiro (DD/MM/AAAA).', category: 'identificacao', example: '20/12/2026' },

  // Semestral
  { tag: '{{semestre}}', label: 'Semestre', description: 'Identificação do semestre e bimestres combinados.', category: 'semestral', example: '2º Semestre (3º e 4º Bimestres)' },
  { tag: '{{bimestres_incluidos}}', label: 'Bimestres Incluídos', description: 'Lista dos bimestres marcados para o plano semestral.', category: 'semestral', example: '3º Bimestre, 4º Bimestre' },
  { tag: '{{resumo_semestral}}', label: 'Síntese Semestral', description: 'Panorama consolidado dos bimestres do semestre.', category: 'semestral', example: '3º Bimestre: ... / 4º Bimestre: ...' },
  { tag: '{{#semestres}}', label: 'Linha por Bimestre (Semestral)', description: 'Repete a linha da tabela para cada bimestre marcado.', category: 'semestral', example: '{{#semestres}}{{bimestre_col}}' },

  // Bimestral
  { tag: '{{bimestre}}', label: 'Bimestre', description: 'Bimestre letivo selecionado.', category: 'bimestral', example: '4º Bimestre' },
  { tag: '{{resumo_bimestral}}', label: 'Síntese Bimestral', description: 'Visão geral do bimestre com carga e temas.', category: 'bimestral', example: '4º Bimestre (11 semanas · 14 aulas)' },
  { tag: '{{data_trabalhos}}', label: 'Período de Trabalhos', description: 'Janela prevista para entrega de trabalhos.', category: 'bimestral', example: '18 a 22/05/2026' },
  { tag: '{{data_avaliacoes}}', label: 'Período de Avaliações', description: 'Janela prevista para avaliações bimestrais.', category: 'bimestral', example: '15 a 19/06/2026' },
  { tag: '{{data_saresp}}', label: 'Data SARESP', description: 'Data configurada para o SARESP no 4º Bimestre.', category: 'bimestral', example: '25/11/2026 e 26/11/2026' },

  // Mensal
  { tag: '{{total_meses}}', label: 'Total de Meses', description: 'Quantidade de meses abrangidos pelo cronograma.', category: 'mensal', example: '3' },
  { tag: '{{mes}}', label: 'Mês (Coluna)', description: 'Nome do mês (ex: Outubro, Novembro, Dezembro).', category: 'mensal', example: 'Outubro' },
  { tag: '{{#meses}}', label: 'Início de Linha Mensal', description: 'Repete a linha agrupando semanas por mês.', category: 'mensal', example: '{{#meses}}{{mes}}' },

  // Quinzenal
  { tag: '{{total_quinzenas}}', label: 'Total de Quinzenas', description: 'Quantidade de quinzenas do período.', category: 'quinzenal', example: '6' },
  { tag: '{{quinzena}}', label: 'Quinzena (Coluna)', description: 'Identificação da quinzena (1ª Quinzena, 2ª...).', category: 'quinzenal', example: '1ª Quinzena' },
  { tag: '{{#quinzenas}}', label: 'Início de Linha Quinzenal', description: 'Repete a linha agrupando semanas em quinzenas.', category: 'quinzenal', example: '{{#quinzenas}}{{quinzena}}' },

  // Tabela Semanal
  { tag: '{{#semanas}}', label: 'Início de Linha Semanal', description: 'Coloque na 1ª célula da linha modelo semanal.', category: 'semanas', example: '{{#semanas}}{{semana}}' },
  { tag: '{{semana}}', label: 'Semana', description: 'Número da semana (ex: Semana 1).', category: 'semanas', example: 'Semana 1' },
  { tag: '{{periodo}}', label: 'Período', description: 'Datas oficiais SEDUC-SP daquela semana.', category: 'semanas', example: '05/10 a 09/10' },
  { tag: '{{aulas}}', label: 'Aulas da Semana', description: 'Números das aulas do Material Digital da semana.', category: 'semanas', example: '1, 2' },
  { tag: '{{conteudos}}', label: 'Conteúdos', description: 'Conteúdos e objetos de conhecimento.', category: 'semanas', example: '• Polígonos regulares...' },
  { tag: '{{habilidades}}', label: 'Habilidades / AE', description: 'Aprendizagens Essenciais e habilidades.', category: 'semanas', example: '• EF06MA18 - Reconhecer...' },
  { tag: '{{objetivos}}', label: 'Objetivos / Bloom', description: 'Objetivos de aprendizagem e ações cognitivas.', category: 'semanas', example: '• Analisar propriedades...' },
  { tag: '{{estrategia}}', label: 'Estratégia', description: 'Estratégia metodológica ativa selecionada.', category: 'semanas', example: 'A- Aula expositiva...' },
  { tag: '{{avaliacao}}', label: 'Avaliação', description: 'Critério e instrumento avaliativo.', category: 'semanas', example: 'Participação em aula.' },

  // Tabela por Aula
  { tag: '{{#aulas}}', label: 'Início de Linha por Aula', description: 'Repete a linha aula a aula.', category: 'aulas', example: '{{#aulas}}{{aula}}' },
  { tag: '{{aula}}', label: 'Aula', description: 'Identificação da aula (ex: Aula 1).', category: 'aulas', example: 'Aula 1' },
  { tag: '{{titulo}}', label: 'Título da Aula', description: 'Tema ou título oficial da aula.', category: 'aulas', example: 'Ângulos e polígonos' },

  // Resumos
  { tag: '{{resumo_conteudos}}', label: 'Resumo de Conteúdos', description: 'Lista consolidada dos conteúdos.', category: 'resumo', example: '• Frações equivalentes...' },
  { tag: '{{resumo_habilidades}}', label: 'Resumo de Habilidades', description: 'Lista única das habilidades / AE.', category: 'resumo', example: '• (EF06MA07) Compreender...' },
  { tag: '{{resumo_objetivos}}', label: 'Resumo de Objetivos', description: 'Lista única dos objetivos de aprendizagem.', category: 'resumo', example: '• Resolver problemas...' },
  { tag: '{{resumo_estrategias}}', label: 'Resumo de Estratégias', description: 'Síntese das metodologias ativas utilizadas.', category: 'resumo', example: '• Aula expositiva dialogada...' },
  { tag: '{{resumo_avaliacoes}}', label: 'Resumo de Avaliações', description: 'Síntese dos instrumentos avaliativos e datas.', category: 'resumo', example: '• Avaliação formativa e bimestral...' },
];

function decodeBasicHtmlEntities(text: string): string {
  return text
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
}

export function htmlToStructuredPlainText(html: string, listStyle: 'bullets' | 'plain' = 'bullets'): string {
  if (!html) return '';
  let text = String(html);

  const bulletPrefix = listStyle === 'bullets' ? '• ' : '';
  text = text
    .replace(/<li[^>]*>/gi, `\n${bulletPrefix}`)
    .replace(/<\/li>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<p[^>]*>/gi, '')
    .replace(/<\/div>/gi, '\n')
    .replace(/<[^>]+>/g, '');

  text = decodeBasicHtmlEntities(text);

  const lines = text
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  return lines.join('\n');
}

export function stripSkillCodes(text: string): string {
  if (!text) return '';
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/\(?(EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{3}\d{3})\)?\s*[:\-–]?\s*/gi, '')
        .replace(/^•\s*[:\-–]\s*/, '• ')
        .trim()
    )
    .filter(Boolean)
    .join('\n');
}

/**
 * Neutralizes spreadsheet formula injection (CSV/Excel Injection)
 * on free-text fields while preserving normal numbers and safe strings.
 */
export function sanitizeSpreadsheetText(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export interface BuildTemplateContextParams {
  dataSource: 'oficial' | 'upload';
  orderedSelectedLessons: string[];
  availableLessons: CurriculumItem[];
  planSubject: string;
  planGrade: string;
  planBimester: string;
  uploadedDb: Record<string, any[][]>;
  items: CurriculumItem[];
  schoolName: string;
  docenteName: string;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  subjectCategory: string;
  trabalhosDate: string;
  avaliacoesDate: string;
  sarespDate: string;
  options: TemplateFillOptions;
  academicYear?: AcademicYear;
}

function buildLessonRows(
  selectedLessonItems: CurriculumItem[],
  weeks: TemplateWeekRow[],
  includeSkillCodes: boolean,
  segment: string,
  subject: string,
  highlightPrioritySkills = true
): TemplateLessonRow[] {
  const weeksCount = weeks.length;
  return selectedLessonItems.map((lesson, idx) => {
    const rawAula = String(lesson.aula || '').trim();
    const rawNum = parseInt(rawAula.replace(/\D/g, ''), 10);
    const numero = Number.isFinite(rawNum) && rawNum > 0 ? String(rawNum) : String(idx + 1);
    const aulaLabel = rawAula
      ? /^aula\b/i.test(rawAula)
        ? rawAula
        : `Aula ${rawAula}`
      : `Aula ${numero}`;
    const titulo = String(lesson.titulo || lesson.conteudo || `Aula ${numero}`).trim();
    const conteudos = String(lesson.conteudo || lesson.titulo || '').trim();
    const rawSkill = [lesson.habilidade, lesson.aprendizagem]
      .filter((v): v is string => Boolean(v && String(v).trim()))
      .reduce<string[]>((acc, curr) => {
        const clean = String(curr).trim();
        if (!acc.some((existing) => existing.toLowerCase().includes(clean.toLowerCase()))) {
          acc.push(clean);
        }
        return acc;
      }, [])
      .join(' - ');

    let habilidades = includeSkillCodes ? rawSkill : stripSkillCodes(rawSkill);
    if (highlightPrioritySkills) {
      const priority = analyzeLessonPriority(lesson, segment, subject);
      if (priority && !/priorit[aá]ria\s+(?:saresp|prov[aã]o\s+paulista)/i.test(habilidades)) {
        habilidades = `[Prioritária ${priority.exam}] ${habilidades}`.trim();
      }
    }
    const objetivos = String(lesson.objetivos || '').trim() || `Compreender e aplicar os conceitos de ${titulo}.`;
    const resolvedWeekIdx = Math.min(
      Math.max(0, weeksCount - 1),
      Math.floor((idx * 7) / Math.max(1, selectedLessonItems.length))
    );
    const matchedWeek = weeks[resolvedWeekIdx];
    const semanaLabel =
      String(lesson.semana || '').trim() ||
      matchedWeek?.semana ||
      `Semana ${resolvedWeekIdx + 1}`;

    return {
      numero,
      aula: aulaLabel,
      semana: semanaLabel,
      titulo,
      conteudos: conteudos || titulo,
      habilidades: habilidades || 'Habilidades curriculares do bimestre',
      objetivos,
      estrategia:
        matchedWeek && matchedWeek.estrategia && matchedWeek.estrategia.toLowerCase() !== 'não se aplica'
          ? matchedWeek.estrategia
          : 'Aula expositiva dialogada com material digital',
      avaliacao:
        matchedWeek && matchedWeek.avaliacao && matchedWeek.avaliacao.toLowerCase() !== 'não se aplica'
          ? matchedWeek.avaliacao
          : 'Participação e resolução de atividades propostas',
    };
  });
}

function mapGeneratedWeeks(
  fullWeeks: Array<{
    semana: number;
    periodo: string;
    aulas_escopo: string;
    conteudos: string;
    ae: string;
    acoes_bloom: string;
    estrategia: string;
    avaliacao: string;
    prioritySummary?: { exam: string; codes: string[]; lessonCount: number } | null;
  }>,
  options: TemplateFillOptions
): TemplateWeekRow[] {
  const formatField = (htmlOrText: string, maybeStripCodes = false): string => {
    let clean = htmlToStructuredPlainText(htmlOrText, options.listStyle);
    if (maybeStripCodes && !options.includeSkillCodes) {
      clean = stripSkillCodes(clean);
    }
    return clean || 'Não se aplica';
  };

  const highlightEnabled = options.highlightPrioritySkills !== false;

  return fullWeeks.map((week) => {
    let conteudosText = formatField(week.conteudos, false);
    if (!options.includeVerificationActivities) {
      conteudosText =
        conteudosText
          .split('\n')
          .filter((line) => !/atividade verificadora/i.test(line))
          .join('\n') || 'Conteúdos curriculares da semana';
    }

    let avaliacaoText = htmlToStructuredPlainText(week.avaliacao, 'plain');
    if (!options.includeVerificationActivities) {
      avaliacaoText = avaliacaoText.replace(/Atividade Verificadora de Aprendizagem com /i, 'Avaliação formativa com ');
    }

    let habilidadesText = formatField(week.ae, true);
    if (!highlightEnabled) {
      habilidadesText = habilidadesText.replace(/★\s*Prioritária\s+(?:SARESP|Provão Paulista)\s*/gi, '');
    } else if (
      week.prioritySummary &&
      week.prioritySummary.lessonCount > 0 &&
      !/priorit[aá]ria\s+(?:saresp|prov[aã]o\s+paulista)/i.test(habilidadesText)
    ) {
      habilidadesText = `[Prioritária ${week.prioritySummary.exam}] ${habilidadesText}`;
    }

    return {
      semana: `Semana ${week.semana}`,
      periodo: week.periodo || '',
      aulas: week.aulas_escopo || 'Não se aplica',
      conteudos: conteudosText,
      habilidades: habilidadesText,
      objetivos: formatField(week.acoes_bloom, false),
      estrategia: htmlToStructuredPlainText(week.estrategia, 'plain') || 'Não se aplica',
      avaliacao: avaliacaoText || 'Formativa',
    };
  });
}

function compileSingleBimesterData(params: BuildTemplateContextParams, targetBimester: string): {
  weeks: TemplateWeekRow[];
  aulas: TemplateLessonRow[];
} | null {
  const isCurrentBimester = targetBimester === params.planBimester;
  let lessonItems: CurriculumItem[];
  let lessonKeys: string[];

  if (isCurrentBimester) {
    const selectedKeySet = new Set(params.orderedSelectedLessons);
    lessonItems = params.availableLessons.filter((lesson) => {
      const key =
        params.dataSource === 'oficial'
          ? `oficial|${lesson.id}`
          : `upload|${params.planSubject}|${lesson.rowIdx}`;
      return selectedKeySet.has(key);
    });
    lessonKeys = params.orderedSelectedLessons;
  } else {
    // Pull matching lessons for other checked bimesters from local DB using canonical normalizers
    const normSubj = normalizeFilter(params.planSubject);
    const normGrade = normalizeFilter(params.planGrade);
    const normBim = normalizeBimester(targetBimester);
    lessonItems = params.items.filter(
      (item) =>
        normalizeFilter(item.disciplina) === normSubj &&
        normalizeFilter(item.ano) === normGrade &&
        normalizeBimester(item.bimestre) === normBim
    );
    lessonKeys = lessonItems.map((l) => `oficial|${l.id}`);
  }

  if (lessonItems.length === 0) return null;

  const { fullWeeks } = generateBimesterPlan({
    dataSource: isCurrentBimester ? params.dataSource : 'oficial',
    orderedSelectedLessons: lessonKeys,
    planSubject: params.planSubject,
    planGrade: params.planGrade,
    planBimester: targetBimester,
    planFormat: 'campinas-leste',
    uploadedDb: params.uploadedDb,
    weeklyCustomAllocations: {},
    items: params.items,
    schoolName: params.schoolName,
    docenteName: params.docenteName,
    selectedSegment: params.selectedSegment,
    trabalhosDate: params.trabalhosDate,
    avaliacoesDate: params.avaliacoesDate,
    sarespDate: params.sarespDate,
    academicYear: params.academicYear || '2026',
    displayOptions: {
      highlightPrioritySkills: params.options.highlightPrioritySkills !== false,
      includeSkillCodes: params.options.includeSkillCodes,
      useTopicMarkersAndNumbering: false,
      includeVerificationActivities: params.options.includeVerificationActivities,
      showBloomReference: false,
      showStrategiesLegend: false,
      showCalendarDates: false,
      showReferences: false,
      showProvaPaulistaFarol: false,
    },
  });

  const weeks = mapGeneratedWeeks(fullWeeks, params.options);
  const aulas = buildLessonRows(
    lessonItems,
    weeks,
    params.options.includeSkillCodes,
    params.selectedSegment,
    params.planSubject,
    params.options.highlightPrioritySkills !== false
  );
  return { weeks, aulas };
}

export function buildTemplatePlanContext(params: BuildTemplateContextParams): TemplatePlanContext {
  const {
    dataSource,
    orderedSelectedLessons,
    availableLessons,
    planSubject,
    planGrade,
    planBimester,
    schoolName,
    docenteName,
    selectedSegment,
    subjectCategory,
    trabalhosDate,
    avaliacoesDate,
    sarespDate,
    options,
    academicYear = '2026',
  } = params;

  const selectedKeySet = new Set(orderedSelectedLessons);
  const selectedLessonItems = availableLessons.filter((lesson) => {
    const key = dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
    return selectedKeySet.has(key);
  });

  if (selectedLessonItems.length === 0) {
    throw new Error('Selecione pelo menos uma aula do banco curricular para preencher o template.');
  }

  const activeBimData = compileSingleBimesterData(params, planBimester);
  if (!activeBimData) {
    throw new Error('Não foi possível compilar as aulas selecionadas para este bimestre.');
  }

  const semanas = activeBimData.weeks;
  const aulas = activeBimData.aulas;
  const meses = groupWeeksIntoMonths(semanas, planBimester);
  const quinzenas = groupWeeksIntoQuinzenas(semanas, planBimester);
  const currentBimSummaryRow = buildBimesterSummaryRow(planBimester, semanas, aulas);
  const bimestres: TemplatePeriodRow[] = [currentBimSummaryRow];

  // Build Semestral multi-bimester dataset from checked bimesters (or smart default)
  const chosenSemesterBims =
    options.semesterBimesters && options.semesterBimesters.length > 0
      ? options.semesterBimesters
      : getDefaultSemesterBimesters(planBimester);

  const bimesterOrder = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];
  const orderedSemesterBims = bimesterOrder.filter((b) => chosenSemesterBims.includes(b));

  const semestres: TemplatePeriodRow[] = [];
  let semesterTotalLessons = 0;
  let semesterTotalWeeks = 0;

  orderedSemesterBims.forEach((bimLabel) => {
    const compiled = bimLabel === planBimester ? activeBimData : compileSingleBimesterData(params, bimLabel);
    if (compiled) {
      semestres.push(buildBimesterSummaryRow(bimLabel, compiled.weeks, compiled.aulas));
      semesterTotalLessons += compiled.aulas.length;
      semesterTotalWeeks += compiled.weeks.length;
    } else {
      semestres.push({
        rotulo: bimLabel,
        bimestre: bimLabel,
        mes: bimLabel,
        quinzena: '—',
        semana: '—',
        semanasGrupo: '—',
        periodo: 'Calendário oficial SEDUC-SP',
        aulas: 'Aulas conforme escopo bimestral',
        conteudos: `Conteúdos previstos para o ${bimLabel} (${planSubject} · ${planGrade})`,
        habilidades: 'Habilidades essenciais do Currículo Paulista',
        objetivos: 'Desenvolvimento progressivo das aprendizagens essenciais',
        estrategia: 'Metodologias ativas e Material Digital',
        avaliacao: 'Avaliação contínua, formativa e bimestral',
      });
    }
  });

  if (semestres.length === 0) {
    semestres.push(currentBimSummaryRow);
    semesterTotalLessons = aulas.length;
    semesterTotalWeeks = semanas.length;
  }

  const isSemestralMode = options.rowMode === 'semestral';
  const effectiveAulasCount = isSemestralMode ? Math.max(aulas.length, semesterTotalLessons) : aulas.length;
  const effectiveWeeksCount = isSemestralMode ? Math.max(semanas.length, semesterTotalWeeks) : semanas.length;

  const semesterLabel = (() => {
    const has1 = orderedSemesterBims.includes('1º Bimestre');
    const has2 = orderedSemesterBims.includes('2º Bimestre');
    const has3 = orderedSemesterBims.includes('3º Bimestre');
    const has4 = orderedSemesterBims.includes('4º Bimestre');
    if (orderedSemesterBims.length === 2 && has1 && has2) return '1º Semestre (1º e 2º Bimestres)';
    if (orderedSemesterBims.length === 2 && has3 && has4) return '2º Semestre (3º e 4º Bimestres)';
    if (orderedSemesterBims.length === 4) return 'Ano Letivo Completo (1º ao 4º Bimestre)';
    return orderedSemesterBims.join(' + ') || planBimester;
  })();

  const prefix = options.listStyle === 'bullets' ? '• ' : '';
  const normalizeSummaryItem = (raw: string): string => {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    if (!prefix) return trimmed;
    const withoutLeadingBullet = trimmed.replace(/^(?:[•\u2022*]\s*)+/, '').trim();
    return withoutLeadingBullet ? `${prefix}${withoutLeadingBullet}` : '';
  };

  const uniqueSummaryContents = Array.from(
    new Set(aulas.map((a) => normalizeSummaryItem(a.titulo)).filter(Boolean))
  );
  const uniqueSummarySkills = Array.from(
    new Set(aulas.map((a) => normalizeSummaryItem(a.habilidades)).filter(Boolean))
  );
  const uniqueSummaryObjectives = Array.from(
    new Set(aulas.map((a) => normalizeSummaryItem(a.objetivos)).filter(Boolean))
  );
  const uniqueSummaryStrategies = Array.from(
    new Set(
      semanas
        .map((w) => w.estrategia)
        .filter((e) => e && e.toLowerCase() !== 'não se aplica')
        .map((e) => normalizeSummaryItem(e))
        .filter(Boolean)
    )
  );
  const uniqueSummaryEvaluations = Array.from(
    new Set(
      semanas
        .map((w) => w.avaliacao)
        .filter((e) => e && e.toLowerCase() !== 'não se aplica')
        .map((e) => normalizeSummaryItem(e))
        .filter(Boolean)
    )
  );

  const resumoSemestral = semestres
    .map((row) => `${row.bimestre} (${row.periodo || row.semana}): ${row.aulas}`)
    .join('\n');

  const resumoBimestral = `${planBimester} · ${currentBimSummaryRow.periodo || `${semanas.length} semanas`} · ${aulas.length} aula(s) selecionada(s).`;

  const periodoLetivo = isSemestralMode
    ? semestres
        .map((r) => r.periodo)
        .filter(Boolean)
        .join(' | ') || currentBimSummaryRow.periodo
    : currentBimSummaryRow.periodo;

  const formattedDate = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date());

  const categoryLabel =
    subjectCategory === 'FGB'
      ? 'Formação Geral Básica (FGB)'
      : subjectCategory === 'DIVERSIFICADA'
      ? 'Parte Diversificada'
      : subjectCategory === 'ITINERARIOS'
      ? 'Itinerários Formativos'
      : 'Ensino Técnico Profissional';

  const scalars: Record<TemplateScalarKey, string> = {
    escola: (schoolName || '').trim(),
    docente: (docenteName || '').trim() || 'Docente Responsável',
    segmento: selectedSegment || 'ENSINO FUNDAMENTAL ANOS FINAIS',
    categoria: categoryLabel,
    disciplina: planSubject || 'Componente Curricular',
    serie: planGrade || 'Ano/Série',
    bimestre: planBimester || '4º Bimestre',
    semestre: semesterLabel,
    bimestres_incluidos: orderedSemesterBims.join(', ') || planBimester,
    periodo_letivo: periodoLetivo || academicYear,
    ano_letivo: academicYear,
    total_aulas: String(effectiveAulasCount),
    total_semanas: String(effectiveWeeksCount),
    total_quinzenas: String(quinzenas.length),
    total_meses: String(meses.length),
    total_bimestres: String(semestres.length),
    data_trabalhos: trabalhosDate || (academicYear === '2027' ? '17 a 21/05/2027' : '18 a 22/05/2026'),
    data_avaliacoes: avaliacoesDate || (academicYear === '2027' ? '21 a 25/06/2027' : '15 a 19/06/2026'),
    data_saresp: (sarespDate || '').trim() || (academicYear === '2027' ? 'Novembro/2027 (a confirmar SEDUC)' : '25/11/2026 e 26/11/2026'),
    data_geracao: formattedDate,
    resumo_conteudos: uniqueSummaryContents.join('\n') || 'Conteúdos curriculares do bimestre',
    resumo_habilidades: uniqueSummarySkills.join('\n') || 'Habilidades curriculares do bimestre',
    resumo_objetivos: uniqueSummaryObjectives.join('\n') || 'Objetivos de aprendizagem do bimestre',
    resumo_estrategias: uniqueSummaryStrategies.join('\n') || 'Estratégias metodológicas ativas',
    resumo_avaliacoes: uniqueSummaryEvaluations.join('\n') || 'Avaliação diagnóstica, formativa e somativa',
    resumo_semestral: resumoSemestral || resumoBimestral,
    resumo_bimestral: resumoBimestral,
  };

  // Build strict literal dictionary covering canonical keys + aliases
  const tagLookup: Record<string, string> = Object.create(null);
  for (const [alias, canonicalKey] of Object.entries(SCALAR_TAG_ALIASES)) {
    tagLookup[alias] = scalars[canonicalKey];
  }

  return {
    scalars,
    tagLookup,
    semestres,
    bimestres,
    meses,
    quinzenas,
    semanas,
    aulas,
  };
}

export function getDatasetForPeriodicity(
  context: TemplatePlanContext,
  periodicity: PlanPeriodicity
): AnyTemplateRow[] {
  switch (periodicity) {
    case 'semestral':
      return context.semestres;
    case 'bimestral':
      return context.bimestres;
    case 'mensal':
      return context.meses;
    case 'quinzenal':
      return context.quinzenas;
    case 'por-aula':
      return context.aulas;
    case 'semanal':
    default:
      return context.semanas;
  }
}

export function getRowFieldValue(row: AnyTemplateRow, colKey: TemplateColumnKey): string {
  if (colKey === 'ignore') return '';

  // TemplatePeriodRow (semestral, bimestral, mensal, quinzenal)
  if ('quinzena' in row && 'semanasGrupo' in row) {
    const p = row as TemplatePeriodRow;
    switch (colKey) {
      case 'bimestre_col':
        return p.bimestre;
      case 'mes':
        return p.mes;
      case 'quinzena':
        return p.quinzena;
      case 'semana':
        return p.semana;
      case 'semanas_grupo':
        return p.semanasGrupo;
      case 'periodo':
        return p.periodo;
      case 'aulas':
      case 'aula':
      case 'numero':
        return p.aulas;
      case 'titulo':
      case 'conteudos':
        return p.conteudos;
      case 'habilidades':
        return p.habilidades;
      case 'objetivos':
        return p.objetivos;
      case 'estrategia':
        return p.estrategia;
      case 'avaliacao':
        return p.avaliacao;
      default:
        return '';
    }
  }

  // TemplateWeekRow (semanal)
  if ('periodo' in row) {
    const w = row as TemplateWeekRow;
    switch (colKey) {
      case 'bimestre_col':
      case 'mes':
      case 'quinzena':
      case 'semanas_grupo':
      case 'semana':
        return w.semana;
      case 'periodo':
        return w.periodo;
      case 'aulas':
      case 'aula':
      case 'numero':
        return w.aulas;
      case 'titulo':
      case 'conteudos':
        return w.conteudos;
      case 'habilidades':
        return w.habilidades;
      case 'objetivos':
        return w.objetivos;
      case 'estrategia':
        return w.estrategia;
      case 'avaliacao':
        return w.avaliacao;
      default:
        return '';
    }
  }

  // TemplateLessonRow (por-aula)
  const l = row as TemplateLessonRow;
  switch (colKey) {
    case 'bimestre_col':
    case 'mes':
    case 'quinzena':
    case 'semanas_grupo':
    case 'semana':
    case 'periodo':
      return l.semana;
    case 'numero':
      return l.numero;
    case 'aula':
    case 'aulas':
      return l.aula;
    case 'titulo':
      return l.titulo;
    case 'conteudos':
      return l.conteudos;
    case 'habilidades':
      return l.habilidades;
    case 'objetivos':
      return l.objetivos;
    case 'estrategia':
      return l.estrategia || 'Aula expositiva dialogada com material digital';
    case 'avaliacao':
      return l.avaliacao || 'Participação e resolução de atividades propostas';
    default:
      return '';
  }
}

export function interpolateInlineTags(text: string, context: TemplatePlanContext): string {
  if (!text || !text.includes('{{')) return text;
  return text.replace(/\{\{\s*([#/]?[a-zA-Z0-9_\u00C0-\u017F\s-]+?)\s*\}\}/g, (fullMatch, rawTag: string) => {
    const normTag = normalizeTagName(rawTag);
    if (Object.prototype.hasOwnProperty.call(context.tagLookup, normTag)) {
      return context.tagLookup[normTag];
    }
    return fullMatch;
  });
}

export function resolveLoopTagPeriodicity(rawTag: string): PlanPeriodicity | null {
  const lower = String(rawTag || '').trim().toLowerCase();
  if (lower === '#semestres') return 'semestral';
  if (lower === '#bimestres') return 'bimestral';
  if (lower === '#meses') return 'mensal';
  if (lower === '#quinzenas') return 'quinzenal';
  if (lower === '#semanas') return 'semanal';
  if (lower === '#aulas') return 'por-aula';
  return null;
}

export function buildAllRowFieldsRecord(item: AnyTemplateRow): Record<TemplateColumnKey, string> {
  return {
    bimestre_col: getRowFieldValue(item, 'bimestre_col'),
    mes: getRowFieldValue(item, 'mes'),
    quinzena: getRowFieldValue(item, 'quinzena'),
    semana: getRowFieldValue(item, 'semana'),
    semanas_grupo: getRowFieldValue(item, 'semanas_grupo'),
    periodo: getRowFieldValue(item, 'periodo'),
    aulas: getRowFieldValue(item, 'aulas'),
    numero: getRowFieldValue(item, 'numero'),
    aula: getRowFieldValue(item, 'aula'),
    titulo: getRowFieldValue(item, 'titulo'),
    conteudos: getRowFieldValue(item, 'conteudos'),
    habilidades: getRowFieldValue(item, 'habilidades'),
    objetivos: getRowFieldValue(item, 'objetivos'),
    estrategia: getRowFieldValue(item, 'estrategia'),
    avaliacao: getRowFieldValue(item, 'avaliacao'),
    ignore: '',
  };
}

export function buildFilledFileName(
  originalFileName: string,
  fileType: TemplateFileType,
  disciplina: string,
  serie: string,
  bimestre: string,
  academicYear: AcademicYear = '2026'
): string {
  const safePart = (val: string) =>
    val
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);

  const base = originalFileName.replace(/\.(docx|xlsx)$/i, '');
  const safeBase = safePart(base) || 'Plano_Template';
  const safeDisc = safePart(disciplina) || 'Curriculo';
  const safeSerie = safePart(serie) || academicYear;
  const safeBim = safePart(bimestre) || 'Bimestre';

  return `${safeBase}_${safeDisc}_${safeSerie}_${safeBim}_${academicYear}_Preenchido.${fileType}`;
}
