import {
  PeriodicityDetectionResult,
  PlanPeriodicity,
  TemplateLessonRow,
  TemplatePeriodRow,
  TemplateWeekRow,
} from './templateTypes';

export interface PlanPeriodicityMeta {
  id: PlanPeriodicity;
  label: string;
  shortLabel: string;
  description: string;
  unitLabel: string;
  /** Distinct semantic color tokens (always paired with explicit text labels) */
  chip: string;
  chipBorder: string;
  activeTab: string;
  subtleSurface: string;
  accentText: string;
  ring: string;
  dot: string;
}

export const ALL_PLAN_PERIODICITIES: PlanPeriodicity[] = [
  'semestral',
  'bimestral',
  'mensal',
  'quinzenal',
  'semanal',
  'por-aula',
];

export const PLAN_PERIODICITY_META: Record<PlanPeriodicity, PlanPeriodicityMeta> = {
  semestral: {
    id: 'semestral',
    label: 'Semestral',
    shortLabel: 'Semestral',
    description: 'Consolida os bimestres selecionados em visão semestral',
    unitLabel: 'bimestre(s)',
    chip: 'bg-violet-50 dark:bg-violet-950/60 text-violet-900 dark:text-violet-200',
    chipBorder: 'border-violet-300 dark:border-violet-700',
    activeTab: 'bg-violet-700 text-white border-violet-700',
    subtleSurface: 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200 dark:border-violet-800',
    accentText: 'text-violet-700 dark:text-violet-300',
    ring: 'ring-violet-500',
    dot: 'bg-violet-600',
  },
  bimestral: {
    id: 'bimestral',
    label: 'Bimestral',
    shortLabel: 'Bimestral',
    description: 'Síntese estruturada, marcos e avaliação do bimestre',
    unitLabel: 'bloco(s) bimestrais',
    chip: 'bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200',
    chipBorder: 'border-blue-300 dark:border-blue-700',
    activeTab: 'bg-blue-700 text-white border-blue-700',
    subtleSurface: 'bg-blue-50/70 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800',
    accentText: 'text-blue-700 dark:text-blue-300',
    ring: 'ring-blue-500',
    dot: 'bg-blue-600',
  },
  mensal: {
    id: 'mensal',
    label: 'Mensal',
    shortLabel: 'Mensal',
    description: 'Agrupa semanas e habilidades por mês do calendário',
    unitLabel: 'mês(es)',
    chip: 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200',
    chipBorder: 'border-teal-300 dark:border-teal-700',
    activeTab: 'bg-teal-700 text-white border-teal-700',
    subtleSurface: 'bg-teal-50/70 dark:bg-teal-950/30 border-teal-200 dark:border-teal-800',
    accentText: 'text-teal-700 dark:text-teal-300',
    ring: 'ring-teal-500',
    dot: 'bg-teal-600',
  },
  quinzenal: {
    id: 'quinzenal',
    label: 'Quinzenal',
    shortLabel: 'Quinzenal',
    description: 'Organiza o cronograma em quinzenas consecutivas',
    unitLabel: 'quinzena(s)',
    chip: 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200',
    chipBorder: 'border-amber-300 dark:border-amber-700',
    activeTab: 'bg-amber-700 text-white border-amber-700',
    subtleSurface: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800',
    accentText: 'text-amber-800 dark:text-amber-300',
    ring: 'ring-amber-500',
    dot: 'bg-amber-600',
  },
  semanal: {
    id: 'semanal',
    label: 'Semanal',
    shortLabel: 'Semanal',
    description: 'Distribuição semanal oficial do calendário SEDUC-SP',
    unitLabel: 'semana(s)',
    chip: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200',
    chipBorder: 'border-emerald-300 dark:border-emerald-700',
    activeTab: 'bg-emerald-700 text-white border-emerald-700',
    subtleSurface: 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    ring: 'ring-emerald-500',
    dot: 'bg-emerald-600',
  },
  'por-aula': {
    id: 'por-aula',
    label: 'Por Aula',
    shortLabel: 'Por Aula',
    description: 'Detalhamento aula a aula com tema, conteúdo e objetivo',
    unitLabel: 'aula(s)',
    chip: 'bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200',
    chipBorder: 'border-rose-300 dark:border-rose-700',
    activeTab: 'bg-rose-700 text-white border-rose-700',
    subtleSurface: 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800',
    accentText: 'text-rose-700 dark:text-rose-300',
    ring: 'ring-rose-500',
    dot: 'bg-rose-600',
  },
};

function normText(value: string): string {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9#\s/_-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Automatically detects whether an uploaded template is Semestral, Bimestral,
 * Mensal, Quinzenal, Semanal, or Por Aula using filename, headings, tags, and table headers.
 */
export function detectPlanPeriodicity(params: {
  fileName: string;
  fullText: string;
  tableHeaders: string[];
  tagsFound: string[];
}): PeriodicityDetectionResult {
  const scores: Record<PlanPeriodicity, number> = {
    semestral: 0,
    bimestral: 0,
    mensal: 0,
    quinzenal: 0,
    semanal: 0,
    'por-aula': 0,
  };
  const reasons: Record<PlanPeriodicity, string[]> = {
    semestral: [],
    bimestral: [],
    mensal: [],
    quinzenal: [],
    semanal: [],
    'por-aula': [],
  };

  const add = (p: PlanPeriodicity, pts: number, why: string) => {
    scores[p] += pts;
    if (why && !reasons[p].includes(why)) {
      reasons[p].push(why);
    }
  };

  const normFile = normText(params.fileName);
  const normBody = normText(params.fullText);
  const normHeaders = params.tableHeaders.map((h) => normText(h)).filter(Boolean);
  const normTags = params.tagsFound.map((t) => normText(t));

  // 1. Explicit loop or cadence tags (highest signal)
  if (normTags.some((t) => t === '#semestres' || t === 'semestre' || t === 'resumo_semestral')) {
    add('semestral', 8, 'Tag semestral encontrada no documento');
  }
  if (normTags.some((t) => t === '#bimestres' || t === 'resumo_bimestral')) {
    add('bimestral', 7, 'Tag bimestral encontrada no documento');
  }
  if (normTags.some((t) => t === '#meses' || t === 'mes')) {
    add('mensal', 8, 'Tag mensal encontrada no documento');
  }
  if (normTags.some((t) => t === '#quinzenas' || t === 'quinzena')) {
    add('quinzenal', 8, 'Tag quinzenal encontrada no documento');
  }
  if (normTags.some((t) => t === '#semanas' || t === 'semana')) {
    add('semanal', 7, 'Tag semanal encontrada no documento');
  }
  if (normTags.some((t) => t === '#aulas' || t === 'titulo' || t === 'aula')) {
    add('por-aula', 7, 'Tag de plano por aula encontrada no documento');
  }

  // 2. Table column headers (very strong structural signal of repeating cadence)
  const hasSemanaCol = normHeaders.some((h) => /\b(semana|semanas|sem)\b/.test(h));
  const hasQuinzenaCol = normHeaders.some((h) => /\b(quinzena|quinzenas|quinzenal)\b/.test(h));
  const hasMesCol = normHeaders.some((h) => /\b(mes|meses|mensal)\b/.test(h));
  const hasBimestreCol = normHeaders.some((h) => /\b(bimestre|bimestres)\b/.test(h));
  const hasAulaCol = normHeaders.some((h) => /\b(aula|n aula|numero da aula|num aula)\b/.test(h));
  const hasTituloCol = normHeaders.some((h) => /\b(titulo|tema da aula|tema)\b/.test(h));

  if (hasQuinzenaCol) add('quinzenal', 7, 'Coluna "Quinzena" identificada na tabela');
  if (hasMesCol) add('mensal', 7, 'Coluna "Mês" identificada na tabela');
  if (hasBimestreCol) add('semestral', 6, 'Coluna "Bimestre" identificada na tabela (estrutura semestral)');
  if (hasSemanaCol) add('semanal', 6, 'Coluna "Semana" identificada na tabela');
  if (hasAulaCol && (hasTituloCol || !hasSemanaCol)) {
    add('por-aula', hasTituloCol ? 7 : 5, 'Colunas de detalhamento por aula identificadas');
  }

  // 3. Explicit phrases in filename or document text
  const combined = `${normFile} ${normBody}`;
  if (/\b(plano semestral|planejamento semestral|cronograma semestral|semestral|1 semestre|2 semestre|1o semestre|2o semestre)\b/.test(combined)) {
    add('semestral', 6, 'Referência explícita a plano semestral');
  }
  if (/\b(plano quinzenal|planejamento quinzenal|cronograma quinzenal|quinzenal|1a quinzena|2a quinzena|quinzena)\b/.test(combined)) {
    add('quinzenal', 6, 'Referência explícita a plano quinzenal');
  }
  if (/\b(plano mensal|planejamento mensal|cronograma mensal|mensal)\b/.test(combined)) {
    add('mensal', 6, 'Referência explícita a plano mensal');
  }
  if (/\b(plano semanal|planejamento semanal|cronograma semanal|semanal|semana 1|semana 01)\b/.test(combined)) {
    add('semanal', 5, 'Referência explícita a cronograma semanal');
  }
  if (/\b(plano de aula|roteiro de aula|sequencia de aulas|por aula|plano diario|plano por aula)\b/.test(combined)) {
    add('por-aula', 6, 'Referência explícita a plano de aula');
  }
  if (/\b(plano bimestral|planejamento bimestral|plano de ensino bimestral|bimestral)\b/.test(combined)) {
    // Only outscore weekly if there is no weekly/monthly/fortnightly repeating column
    const weight = !hasSemanaCol && !hasQuinzenaCol && !hasMesCol ? 6 : 3;
    add('bimestral', weight, 'Referência explícita a plano bimestral');
  }

  // 4. Secondary hints: months mentioned repeatedly in body (e.g. Fevereiro, Março, Abril)
  const monthNames = [
    'janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
  ];
  const matchedMonths = monthNames.filter((m) => new RegExp(`\\b${m}\\b`).test(normBody));
  if (matchedMonths.length >= 2 && !hasSemanaCol) {
    add('mensal', 4, `Meses listados no documento (${matchedMonths.slice(0, 3).join(', ')})`);
  }

  // Pick winning periodicity with clear precedence on ties
  const tieOrder: PlanPeriodicity[] = ['semestral', 'quinzenal', 'mensal', 'por-aula', 'semanal', 'bimestral'];
  let best: PlanPeriodicity = 'semanal';
  let bestScore = -1;

  for (const candidate of tieOrder) {
    if (scores[candidate] > bestScore) {
      bestScore = scores[candidate];
      best = candidate;
    }
  }

  if (bestScore <= 0) {
    return {
      detected: 'semanal',
      confidence: 'padrao',
      reason: 'Periodicidade padrão (Semanal) aplicada — altere em um clique se preferir outro formato.',
      scores,
    };
  }

  return {
    detected: best,
    confidence: bestScore >= 6 ? 'alta' : 'media',
    reason: reasons[best][0] || `Estrutura compatível com plano ${PLAN_PERIODICITY_META[best].label}`,
    scores,
  };
}

const MONTH_NAMES_PT: Record<number, string> = {
  1: 'Janeiro',
  2: 'Fevereiro',
  3: 'Março',
  4: 'Abril',
  5: 'Maio',
  6: 'Junho',
  7: 'Julho',
  8: 'Agosto',
  9: 'Setembro',
  10: 'Outubro',
  11: 'Novembro',
  12: 'Dezembro',
};

function dedupeMultiline(parts: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  parts.forEach((chunk) => {
    String(chunk || '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && line.toLowerCase() !== 'não se aplica')
      .forEach((line) => {
        const key = line.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(line);
        }
      });
  });
  return out.join('\n') || 'Não se aplica';
}

function combineDateRanges(periods: string[]): string {
  const clean = periods.map((p) => p.trim()).filter(Boolean);
  if (clean.length === 0) return '';
  if (clean.length === 1) return clean[0];

  const firstMatch = clean[0].match(/(\d{2}\/\d{2})/);
  const lastAll = clean[clean.length - 1].match(/\d{2}\/\d{2}/g);
  const lastDate = lastAll && lastAll.length > 0 ? lastAll[lastAll.length - 1] : null;
  if (firstMatch && lastDate) {
    return `${firstMatch[1]} a ${lastDate}`;
  }
  return `${clean[0]} — ${clean[clean.length - 1]}`;
}

function combineAulasList(aulasChunks: string[]): string {
  const tokens: string[] = [];
  const seen = new Set<string>();
  aulasChunks.forEach((chunk) => {
    if (!chunk || chunk.toLowerCase() === 'não se aplica') return;
    chunk
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((t) => {
        if (!seen.has(t)) {
          seen.add(t);
          tokens.push(t);
        }
      });
  });
  return tokens.join(', ') || 'Não se aplica';
}

function extractMonthNumberFromPeriodo(periodo: string): number | null {
  const match = String(periodo || '').match(/\d{2}\/(\d{2})/);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return num >= 1 && num <= 12 ? num : null;
}

export function groupWeeksIntoMonths(
  weeks: TemplateWeekRow[],
  bimesterLabel: string
): TemplatePeriodRow[] {
  if (weeks.length === 0) return [];

  const buckets = new Map<string, { monthLabel: string; weeks: TemplateWeekRow[] }>();

  weeks.forEach((w, idx) => {
    const monthNum = extractMonthNumberFromPeriodo(w.periodo);
    const key = monthNum ? `m-${monthNum}` : `m-fallback-${Math.floor(idx / 4) + 1}`;
    const label = monthNum ? MONTH_NAMES_PT[monthNum] : `Mês ${Math.floor(idx / 4) + 1}`;
    const bucket = buckets.get(key) || { monthLabel: label, weeks: [] };
    bucket.weeks.push(w);
    buckets.set(key, bucket);
  });

  return Array.from(buckets.values()).map((bucket, idx) => {
    const firstWeek = bucket.weeks[0]?.semana || `Semana ${idx + 1}`;
    const lastWeek = bucket.weeks[bucket.weeks.length - 1]?.semana || firstWeek;
    const semanasGrupo = firstWeek === lastWeek ? firstWeek : `${firstWeek} a ${lastWeek}`;

    return {
      rotulo: bucket.monthLabel,
      bimestre: bimesterLabel,
      mes: bucket.monthLabel,
      quinzena: `${idx * 2 + 1}ª e ${idx * 2 + 2}ª Quinzena`,
      semana: semanasGrupo,
      semanasGrupo,
      periodo: combineDateRanges(bucket.weeks.map((w) => w.periodo)),
      aulas: combineAulasList(bucket.weeks.map((w) => w.aulas)),
      conteudos: dedupeMultiline(bucket.weeks.map((w) => w.conteudos)),
      habilidades: dedupeMultiline(bucket.weeks.map((w) => w.habilidades)),
      objetivos: dedupeMultiline(bucket.weeks.map((w) => w.objetivos)),
      estrategia: dedupeMultiline(bucket.weeks.map((w) => w.estrategia)),
      avaliacao: dedupeMultiline(bucket.weeks.map((w) => w.avaliacao)),
    };
  });
}

export function groupWeeksIntoQuinzenas(
  weeks: TemplateWeekRow[],
  bimesterLabel: string
): TemplatePeriodRow[] {
  if (weeks.length === 0) return [];

  const results: TemplatePeriodRow[] = [];
  for (let i = 0; i < weeks.length; i += 2) {
    const pair = weeks.slice(i, i + 2);
    const qIdx = Math.floor(i / 2) + 1;
    const qLabel = `${qIdx}ª Quinzena`;
    const firstWeek = pair[0]?.semana || `Semana ${i + 1}`;
    const lastWeek = pair[pair.length - 1]?.semana || firstWeek;
    const semanasGrupo = firstWeek === lastWeek ? firstWeek : `${firstWeek} e ${lastWeek}`;
    const monthNum = extractMonthNumberFromPeriodo(pair[0]?.periodo || '');
    const mes = monthNum ? MONTH_NAMES_PT[monthNum] : bimesterLabel;

    results.push({
      rotulo: qLabel,
      bimestre: bimesterLabel,
      mes,
      quinzena: qLabel,
      semana: semanasGrupo,
      semanasGrupo,
      periodo: combineDateRanges(pair.map((w) => w.periodo)),
      aulas: combineAulasList(pair.map((w) => w.aulas)),
      conteudos: dedupeMultiline(pair.map((w) => w.conteudos)),
      habilidades: dedupeMultiline(pair.map((w) => w.habilidades)),
      objetivos: dedupeMultiline(pair.map((w) => w.objetivos)),
      estrategia: dedupeMultiline(pair.map((w) => w.estrategia)),
      avaliacao: dedupeMultiline(pair.map((w) => w.avaliacao)),
    });
  }

  return results;
}

export function buildBimesterSummaryRow(
  bimesterLabel: string,
  weeks: TemplateWeekRow[],
  aulas: TemplateLessonRow[]
): TemplatePeriodRow {
  const firstWeek = weeks[0]?.semana || 'Semana 1';
  const lastWeek = weeks[weeks.length - 1]?.semana || firstWeek;
  const semanasGrupo = weeks.length > 1 ? `${firstWeek} a ${lastWeek}` : firstWeek;
  const monthNums = Array.from(
    new Set(
      weeks
        .map((w) => extractMonthNumberFromPeriodo(w.periodo))
        .filter((m): m is number => m !== null)
    )
  );
  const mes = monthNums.map((m) => MONTH_NAMES_PT[m]).join(', ') || bimesterLabel;

  return {
    rotulo: bimesterLabel,
    bimestre: bimesterLabel,
    mes,
    quinzena: `${Math.ceil(weeks.length / 2)} quinzenas`,
    semana: `${weeks.length} semanas`,
    semanasGrupo,
    periodo: combineDateRanges(weeks.map((w) => w.periodo)),
    aulas: aulas.length > 0 ? `${aulas.length} aula(s)` : combineAulasList(weeks.map((w) => w.aulas)),
    conteudos: dedupeMultiline(weeks.map((w) => w.conteudos)),
    habilidades: dedupeMultiline(weeks.map((w) => w.habilidades)),
    objetivos: dedupeMultiline(weeks.map((w) => w.objetivos)),
    estrategia: dedupeMultiline(weeks.map((w) => w.estrategia)),
    avaliacao: dedupeMultiline(weeks.map((w) => w.avaliacao)),
  };
}

export function getDefaultSemesterBimesters(currentBimester: string): string[] {
  if (currentBimester === '1º Bimestre' || currentBimester === '2º Bimestre') {
    return ['1º Bimestre', '2º Bimestre'];
  }
  return ['3º Bimestre', '4º Bimestre'];
}
