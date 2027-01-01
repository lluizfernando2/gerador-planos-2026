import { getCurriculumDataByYear } from '../../data/curriculumData';
import { buildAvaEfapeDocumentHTML } from '../../data/subjectMappings';
import { buildDocumentHTML, getWeekPeriod } from '../../lib/documentGenerator';
import { buildSecuredPrompt } from '../../lib/geminiPrompt';
import {
  AcademicYear,
  CurriculumItem,
  DEFAULT_PLAN_DISPLAY_OPTIONS,
  PlanDisplayOptions,
  PlanFormat,
  WeekPlan,
  WeekPrioritySummary,
} from '../../types';
import { MEDIO_TECNICO_SUBJECTS, normalizeBimester, normalizeFilter } from '../curriculum/subjectCatalog';
import { allMappedDiversificada, allMappedTecnico, cleanItinerariosEMData } from '../curriculum/curriculumMappers';
import {
  analyzeLessonPriority,
  getPriorityExamForSegment,
  LessonPriorityInfo,
  stripSkillCodesFromText,
} from '../curriculum/prioritySkills';

export const sanitizeTextForAE = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/sistematização\s+e\s+checagem\s+de\s+retenção\s+(dos|de)?\s*conteúdos\.?/gi, '')
    .replace(/como\s+o\s+ensino\s+(está\s+sendo|é)\s+aplicado[^\.\n;]*/gi, '')
    .replace(/o\s+ensino\s+(está\s+sendo|é)\s+aplicado\s+(através|por\s+meio|com)[^\.\n;]*/gi, '')
    .replace(/aplicação\s+do\s+ensino\s+(através|por\s+meio|com)[^\.\n;]*/gi, '')
    .replace(/acompanhamento\s+do\s+aprendizado\s+para\s+garantir[^\.\n;]*/gi, '')
    .replace(/desenvolvimento\s+e\s+aplicação\s+prática\s+das\s+habilidades\s+essenciais[^\.\n;]*/gi, '')
    .replace(/acompanhar\s+a\s+absorção\s+do\s+conteúdo[^\.\n;]*/gi, '')
    .replace(/verificação\s+contínua/gi, '')
    .replace(/\bverificação\b/gi, 'Análise')
    .replace(/\bverificar\b/gi, 'Analisar')
    .replace(/\bconsolidação\b/gi, 'Síntese')
    .replace(/\bconsolidar\b/gi, 'Sintetizar')
    .replace(/\bdiagnosticar\b/gi, 'Identificar')
    .replace(/\bdiagnóstico\b/gi, 'Avaliação')
    .replace(/\bdiagnóstica\b/gi, 'Formativa')
    .replace(/\brevisão\s+e\s+preparatório\b/gi, 'Preparação e Síntese')
    .replace(/\brevisão\s+dos\s+conteúdos\b/gi, 'Síntese dos objetos de estudo')
    .replace(/\brevisão\s+geral\b/gi, 'Síntese curricular')
    .replace(/\brevisão\b/gi, 'Síntese')
    .replace(/\brevisar\b/gi, 'Sintetizar')
    .replace(/\brevisional\b/gi, 'Temático')
    .replace(/\s+/g, ' ')
    .trim();
};

export const sanitizeTextForBloom = (text: string): string => {
  if (!text) return '';
  return text
    .replace(/como\s+o\s+ensino\s+(está\s+sendo|é)\s+aplicado[^\.\n;]*/gi, '')
    .replace(/o\s+ensino\s+(está\s+sendo|é)\s+aplicado\s+(através|por\s+meio|com)[^\.\n;]*/gi, '')
    .replace(/aplicação\s+do\s+ensino\s+(através|por\s+meio|com)[^\.\n;]*/gi, '')
    .replace(/acompanhamento\s+do\s+aprendizado\s+para\s+garantir[^\.\n;]*/gi, '')
    .replace(/desenvolvimento\s+e\s+aplicação\s+prática\s+das\s+habilidades\s+essenciais[^\.\n;]*/gi, '')
    .replace(/acompanhar\s+a\s+absorção\s+do\s+conteúdo[^\.\n;]*/gi, '')
    .replace(/sistematização\s+e\s+checagem\s+de\s+retenção\s+(dos|de)?\s*conteúdos\.?/gi, '')
    .replace(/verificação\s+contínua/gi, '')
    .replace(/\bverificação\b/gi, 'Análise')
    .replace(/\bverificar\b/gi, 'Analisar')
    .replace(/\bconsolidação\b/gi, 'Síntese')
    .replace(/\bconsolidar\b/gi, 'Sintetizar')
    .replace(/\bdiagnosticar\b/gi, 'Identificar')
    .replace(/\bdiagnóstico\b/gi, 'Avaliação')
    .replace(/\bdiagnóstica\b/gi, 'Formativa')
    .replace(/\brevisão\s+e\s+preparatório\b/gi, 'Preparação e Análise')
    .replace(/\brevisão\s+dos\s+conteúdos\b/gi, 'Análise dos objetos de estudo')
    .replace(/\brevisão\s+geral\b/gi, 'Análise integrada')
    .replace(/\brevisão\b/gi, 'Análise')
    .replace(/\brevisar\b/gi, 'Analisar')
    .replace(/\brevisional\b/gi, 'Cognitivo')
    .replace(/\s+/g, ' ')
    .trim();
};

const STRATEGIES_LIST = [
  'A- Aula expositiva com discussão pautada no material digital;',
  'B- Aula de estudo dirigido pautada no recurso do material impresso;',
  'C- Estudo dirigido;',
  'D- Pesquisa de campo ou investigações em grupo;',
  'E- Aprendizagem baseada em problemas;',
  'F- Estudo de caso direcionado;',
  'G- Mapa mental;',
  'H- Debates estruturados e painéis integrados;',
  'I- Gamificação;',
  'J- Rotação por estações;',
  'K- Aula prática de laboratório ou simulações digitais;',
  'L- Sala de aula invertida;',
  'M- Seminários e apresentações dialogadas;',
  'N- Projetos interdisciplinares aplicados;',
  'O- Resolução de problemas complexos com modelagem;',
  'P- Produção de fanzines, murais ou infográficos ilustrativos;',
  'Q- Dimensão lúdica e cultural (danças, brincadeiras, lutas e adaptações dos esportes tradicionais.)',
];

function getPertinentEvaluation(weekContentLower: string, estrategiaSelected: string, weekIndex: number): string {
  const options: string[] = [];

  const hasExerciseOrPractice =
    weekContentLower.includes('exercício') ||
    weekContentLower.includes('prática') ||
    weekContentLower.includes('resolução') ||
    weekContentLower.includes('tarefa') ||
    weekContentLower.includes('questão') ||
    weekContentLower.includes('caderno') ||
    weekContentLower.includes('cálculo') ||
    weekContentLower.includes('equação') ||
    weekContentLower.includes('problema') ||
    weekContentLower.includes('produção') ||
    weekContentLower.includes('escrita') ||
    weekContentLower.includes('aplicação');

  if (hasExerciseOrPractice) {
    options.push('Devolutiva dos alunos dos exercícios');
  }

  const hasParticipationOrDiscussion =
    weekContentLower.includes('discussão') ||
    weekContentLower.includes('debate') ||
    weekContentLower.includes('diálogo') ||
    weekContentLower.includes('participação') ||
    weekContentLower.includes('roda') ||
    weekContentLower.includes('apresentação') ||
    weekContentLower.includes('leitura') ||
    weekContentLower.includes('exposição') ||
    weekContentLower.includes('conceito') ||
    weekContentLower.includes('interação') ||
    weekContentLower.includes('reflexão');

  if (hasParticipationOrDiscussion) {
    options.push('Participação em aula');
  }

  const hasGroupOrIndividualActivity =
    weekContentLower.includes('grupo') ||
    weekContentLower.includes('dupla') ||
    weekContentLower.includes('trio') ||
    weekContentLower.includes('estação') ||
    weekContentLower.includes('projeto') ||
    weekContentLower.includes('cooperação') ||
    weekContentLower.includes('oficina') ||
    weekContentLower.includes('pesquisa') ||
    weekContentLower.includes('individual') ||
    estrategiaSelected.includes('Aprendizagem baseada') ||
    estrategiaSelected.includes('Estudo dirigido') ||
    estrategiaSelected.includes('Rotação');

  if (hasGroupOrIndividualActivity) {
    options.push('Atividades em grupo e individuais');
  }

  if (options.length === 0) {
    if (weekIndex % 3 === 0) {
      options.push('Devolutiva dos alunos dos exercícios', 'Participação em aula');
    } else if (weekIndex % 3 === 1) {
      options.push('Participação em aula', 'Atividades em grupo e individuais');
    } else {
      options.push('Atividades em grupo e individuais', 'Devolutiva dos alunos dos exercícios');
    }
  }

  if (weekContentLower.includes('verificadora') || weekContentLower.includes('verificação')) {
    return `Atividade Verificadora de Aprendizagem com ${options.join(' e ').toLowerCase()}.`;
  }

  return options.join('; ') + '.';
}

export interface GeneratePlanParams {
  dataSource: 'oficial' | 'upload';
  orderedSelectedLessons: string[];
  planSubject: string;
  planGrade: string;
  planBimester: string;
  planFormat: PlanFormat;
  uploadedDb: Record<string, any[][]>;
  weeklyCustomAllocations: Record<number, { lessonKeys: string[]; projectDates: string; projectDescription: string }>;
  items: CurriculumItem[];
  regionalUnit?: string;
  schoolName: string;
  docenteName: string;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  trabalhosDate: string;
  avaliacoesDate: string;
  sarespDate: string;
  academicYear?: AcademicYear;
  displayOptions?: PlanDisplayOptions;
}

export interface GeneratedPlanResult {
  docHtml: string;
  fullWeeks: WeekPlan[];
}

function buildWeekPrioritySummary(
  weekLessons: any[],
  segment: string,
  subject: string
): WeekPrioritySummary | null {
  if (!weekLessons || weekLessons.length === 0) return null;
  const exam = getPriorityExamForSegment(segment);
  const codesSet = new Set<string>();
  const notesSet = new Set<string>();
  let lessonCount = 0;

  for (const l of weekLessons) {
    const info = analyzeLessonPriority(l, segment, subject);
    if (!info) continue;
    lessonCount++;
    for (const c of info.codes) codesSet.add(c);
    if (info.focus) notesSet.add(info.focus);
  }

  if (lessonCount === 0) return null;
  return {
    exam,
    codes: Array.from(codesSet),
    focusNotes: Array.from(notesSet),
    lessonCount,
  };
}

function renderAeListItem(
  text: string,
  priority: LessonPriorityInfo | null,
  opts: PlanDisplayOptions
): string {
  const safeText = opts.includeSkillCodes ? text : stripSkillCodesFromText(text);
  if (!safeText) return '';
  if (opts.highlightPrioritySkills && priority) {
    const badge = `<span style="display:inline-block;background-color:#FEF3C7;color:#92400E;border:1px solid #F59E0B;border-radius:3px;padding:1px 5px;font-size:8.5pt;font-weight:bold;margin-right:4px;">★ Prioritária ${priority.exam}</span> `;
    return `<li style="background-color:#FFFBEB;border-left:3px solid #D97706;padding:3px 6px;margin-bottom:4px;border-radius:2px;">${badge}${safeText}</li>`;
  }
  return `<li style="margin-bottom: 2pt;">${safeText}</li>`;
}

export function generateBimesterPlan(params: GeneratePlanParams): GeneratedPlanResult {
  const {
    dataSource,
    orderedSelectedLessons,
    planSubject,
    planGrade,
    planBimester,
    planFormat,
    uploadedDb,
    weeklyCustomAllocations,
    items,
    regionalUnit,
    schoolName,
    docenteName,
    selectedSegment,
    trabalhosDate,
    avaliacoesDate,
    sarespDate,
    academicYear = '2026',
    displayOptions,
  } = params;

  const opts: PlanDisplayOptions = {
    ...DEFAULT_PLAN_DISPLAY_OPTIONS,
    ...(displayOptions || {}),
  };

  const is2027 = academicYear === '2027';

  let selectedLessonsData: any[] = [];

  if (dataSource === 'oficial') {
    const activeKeys = orderedSelectedLessons.filter((k) => k.startsWith('oficial|'));
    const selectedLessons: any[] = [];
    const allOfficialItems = is2027
      ? [...items, ...getCurriculumDataByYear(academicYear)]
      : [
          ...items,
          ...getCurriculumDataByYear(academicYear),
          ...allMappedDiversificada,
          ...cleanItinerariosEMData,
          ...allMappedTecnico,
        ];

    activeKeys.forEach((k) => {
      const id = k.split('|')[1];
      const item = allOfficialItems.find((i) => String(i.id) === id);
      if (item) {
        const matchesFilter =
          normalizeFilter(item.disciplina) === normalizeFilter(planSubject) &&
          normalizeFilter(item.ano) === normalizeFilter(planGrade) &&
          normalizeBimester(item.bimestre) === normalizeBimester(planBimester);

        if (matchesFilter) {
          selectedLessons.push(item);
        }
      }
    });

    selectedLessonsData = selectedLessons.map((item) => ({
      num: parseInt(String(item.aula).replace(/\D/g, ''), 10) || 0,
      aula: item.aula,
      titulo: item.titulo,
      conteudo: item.conteudo,
      habilidade: item.habilidade,
      aprendizagem: item.aprendizagem,
      objetivos: item.objetivos,
      bimestre: item.bimestre,
      semana: item.semana,
      raw: item.raw,
    }));

    if (planFormat !== 'campinas-leste-custom' && planFormat !== 'ava-efape') {
      selectedLessonsData.sort((a, b) => a.num - b.num);
    }
  } else {
    const sheetData = uploadedDb[planSubject];
    if (!sheetData) {
      throw new Error('Carregue uma planilha válida primeiro.');
    }

    const headers = sheetData[0] || [];
    const getCol = (rowData: any[], keyword: string) => {
      const idx = headers.findIndex((h) => String(h || '').toLowerCase().includes(keyword.toLowerCase()));
      return idx !== -1 ? rowData[idx] : '';
    };

    const activeKeys = orderedSelectedLessons.filter((k) => k.startsWith(`upload|${planSubject}|`));
    const selectedLessonsWrappers: any[] = [];

    activeKeys.forEach((k) => {
      const rowIdx = parseInt(k.split('|')[2], 10) || 0;
      const row = sheetData[rowIdx];
      if (row) {
        const rowGrade = String(row[0] || '').trim();
        const rowBim = String(row[1] || '').trim();
        if (rowGrade === planGrade && rowBim === planBimester) {
          selectedLessonsWrappers.push({ rowIdx, row });
        }
      }
    });

    selectedLessonsData = selectedLessonsWrappers.map((w) => {
      const numVal = parseInt(String(w.row[2]).replace(/\D/g, ''), 10) || 0;
      const tVal = String(getCol(w.row, 'título') || getCol(w.row, 'tema') || w.row[3] || '').trim();
      const cVal = String(getCol(w.row, 'conteúdo') || w.row[4] || tVal).trim();
      const hVal = String(getCol(w.row, 'essencial') || getCol(w.row, 'ae') || getCol(w.row, 'habilidade') || w.row[5] || w.row[4] || '').trim();
      const oVal = String(getCol(w.row, 'objetivo') || getCol(w.row, 'aprendizagem') || w.row[6] || w.row[5] || '').trim();
      return {
        num: numVal,
        aula: String(w.row[2] || numVal),
        titulo: tVal,
        conteudo: cVal,
        habilidade: hVal,
        aprendizagem: hVal,
        objetivos: oVal,
        bimestre: String(w.row[1] || '').trim(),
        semana: String(w.row[2] || '').toLowerCase().includes('semana') ? String(w.row[2] || '').split('-')[0].trim() : '',
        raw: null,
      };
    });

    if (planFormat !== 'campinas-leste-custom' && planFormat !== 'ava-efape') {
      selectedLessonsData.sort((a, b) => a.num - b.num);
    }
  }

  if (selectedLessonsData.length === 0) {
    throw new Error('Selecione pelo menos uma aula para gerar o cronograma.');
  }

  // Insert learning verification activity every 20% of the classes (when enabled)
  const enrichedLessons: any[] = [];
  if (opts.includeVerificationActivities) {
    const L = selectedLessonsData.length;
    const interval = Math.max(1, Math.floor(L * 0.2));
    let activityCount = 1;
    const accumulatedNormal: any[] = [];

    for (let idx = 0; idx < selectedLessonsData.length; idx++) {
      const currentLesson = selectedLessonsData[idx];
      accumulatedNormal.push(currentLesson);
      enrichedLessons.push(currentLesson);
      if ((idx + 1) % interval === 0) {
        const prevSkills = Array.from(new Set(accumulatedNormal.map((l: any) => l.habilidade || l.aprendizagem).filter(Boolean)));
        const prevTopics = Array.from(new Set(accumulatedNormal.map((l: any) => l.titulo || l.conteudo).filter(Boolean)));
        const primarySkill = prevSkills[prevSkills.length - 1] || `${planSubject}: Aplicação das habilidades curriculares`;
        const topicsSummary = prevTopics.slice(-2).join(' e ') || planSubject;

        enrichedLessons.push({
          num: 999,
          aula: `Atividade Verificadora ${activityCount}`,
          titulo: `Atividade Verificadora de Aprendizagem ${activityCount}: ${topicsSummary}`,
          conteudo: `Aplicação prática e resolução de problemas sobre: ${topicsSummary}.`,
          habilidade: primarySkill,
          aprendizagem: primarySkill,
          objetivos: `Analisar, resolver questões e demonstrar domínio conceitual e procedimental sobre ${topicsSummary}.`,
          raw: null,
          previousLessons: [...accumulatedNormal],
        });
        activityCount++;
      }
    }
  } else {
    enrichedLessons.push(...selectedLessonsData);
  }

  const lessonsToDistribute = enrichedLessons;
  const numContentWeeks =
    planBimester === '3º Bimestre'
      ? 6
      : is2027 && (planBimester === '1º Bimestre' || planBimester === '2º Bimestre')
      ? 8
      : 7;
  const weeksLessons: any[][] = [];

  let isUsingCustomWeeks = false;
  if (planFormat === 'campinas-leste-custom') {
    for (let i = 0; i < numContentWeeks; i++) {
      if (
        (weeklyCustomAllocations[i]?.lessonKeys?.length || 0) > 0 ||
        weeklyCustomAllocations[i]?.projectDates ||
        weeklyCustomAllocations[i]?.projectDescription
      ) {
        isUsingCustomWeeks = true;
        break;
      }
    }
  }

  if (isUsingCustomWeeks) {
    for (let i = 0; i < numContentWeeks; i++) {
      const weekConf = weeklyCustomAllocations[i] || { lessonKeys: [], projectDates: '', projectDescription: '' };
      const weekKeys = weekConf.lessonKeys || [];
      const weekLessons: any[] = [];

      weekKeys.forEach((k) => {
        const found = lessonsToDistribute.find((l) => {
          const itemKey = l.id ? `oficial|${l.id}` : `upload|${planSubject}|${l.num}`;
          return itemKey === k || k.endsWith(`|${l.num}`) || k.endsWith(`|${l.id}`);
        });
        if (found) {
          weekLessons.push(found);
        }
      });

      if (weekConf.projectDates || weekConf.projectDescription) {
        const projectTitle = weekConf.projectDescription || `Investigação Prática e Modelagem em ${planSubject}`;
        weekLessons.push({
          num: 998,
          aula: `Atividade Diferenciada / Projeto (${weekConf.projectDates || 'Semana ' + (i + 1)})`,
          titulo: projectTitle,
          conteudo: projectTitle,
          habilidade: `${planSubject}: Investigação científica e aplicação prática dos conceitos curriculares`,
          aprendizagem: `${planSubject}: Investigação científica e aplicação prática dos conceitos curriculares`,
          objetivos: `Investigar, modelar e resolver situações-problema pertinentes a ${projectTitle}.`,
          raw: null,
        });
      }

      if (weekLessons.length === 0) {
        weekLessons.push({
          num: 0,
          aula: `Atividade Curricular / Semana ${i + 1}`,
          titulo: `Aprofundamento temático de ${planSubject}`,
          conteudo: `Estudo direcionado dos objetos de conhecimento de ${planSubject} (${planGrade} - ${planBimester}).`,
          habilidade: `${planSubject}: Habilidades curriculares prioritárias do período letivo`,
          aprendizagem: `${planSubject}: Habilidades curriculares prioritárias do período letivo`,
          objetivos: `Analisar e aplicar os conceitos fundamentais de ${planSubject}.`,
          raw: null,
        });
      }

      weeksLessons.push(weekLessons);
    }
  } else if (lessonsToDistribute.length >= numContentWeeks) {
    let currentIdx = 0;
    const N = lessonsToDistribute.length;
    const baseCount = Math.floor(N / numContentWeeks);
    const extraCount = N % numContentWeeks;
    for (let i = 0; i < numContentWeeks; i++) {
      const count = baseCount + (i < extraCount ? 1 : 0);
      weeksLessons.push(lessonsToDistribute.slice(currentIdx, currentIdx + count));
      currentIdx += count;
    }
  } else {
    for (let i = 0; i < numContentWeeks; i++) {
      if (i < lessonsToDistribute.length) {
        weeksLessons.push([lessonsToDistribute[i]]);
      } else {
        const cyclicItem = lessonsToDistribute[i % lessonsToDistribute.length];
        weeksLessons.push([
          {
            ...cyclicItem,
            aula: `Aula ${i + 1} (Aprofundamento)`,
          },
        ]);
      }
    }
  }

  const getAulasMaterialDigital = (weekLessonsData: any[], bimesterOverride?: string, weekIndexOverride?: number): string => {
    if (!weekLessonsData || weekLessonsData.length === 0) return 'Não se aplica';
    const isTech = MEDIO_TECNICO_SUBJECTS.some((s) => s.id === planSubject);

    if (isTech) {
      const formattedLessons: string[] = [];
      weekLessonsData.forEach((l) => {
        const aulaStr = String(l.aula || l.titulo || '').toLowerCase();
        const conteudoStr = String(l.conteudo || '').toLowerCase();
        const isVerificacao =
          aulaStr.includes('verificad') ||
          aulaStr.includes('verificac') ||
          conteudoStr.includes('atividade verificadora') ||
          conteudoStr.includes('verificação');
        const isFeriado = aulaStr.includes('feriado') || aulaStr.includes('recesso') || conteudoStr.includes('feriado');
        const isProvaOuSaresp = aulaStr.includes('prova paulista') || aulaStr.includes('saresp') || aulaStr.includes('conselho');

        if (!isVerificacao && !isFeriado && !isProvaOuSaresp) {
          const bimText = l.bimestre || bimesterOverride || planBimester || '1º Bimestre';
          const normBim = (() => {
            const match = String(bimText).match(/(\d+)/);
            return match ? `${match[1]}ºbimestre` : '1ºbimestre';
          })();
          const normSem = (() => {
            const semStr = l.semana || (l.raw && l.raw.semana) || '';
            const match = String(semStr).match(/(\d+)/);
            if (match) return `semana${match[1]}`;
            if (typeof weekIndexOverride === 'number') return `semana${weekIndexOverride}`;
            return 'semana1';
          })();
          const normAula = (() => {
            const matchAula = aulaStr.match(/aula\s*(\d+)/i);
            if (matchAula) return `aula ${matchAula[1]}`;
            const matchDigits = aulaStr.match(/(\d+)/);
            if (matchDigits) return `aula ${matchDigits[1]}`;
            if (typeof l.num === 'number' && l.num > 0 && l.num < 900) return `aula ${l.num}`;
            return 'aula 1';
          })();
          const formatted = `${normBim},${normSem},${normAula}`;
          if (!formattedLessons.includes(formatted)) {
            formattedLessons.push(formatted);
          }
        }
      });
      return formattedLessons.length > 0 ? formattedLessons.join(', ') : 'Não se aplica';
    }

    const validLessonNums: string[] = [];
    weekLessonsData.forEach((l) => {
      const aulaStr = String(l.aula || l.titulo || '').toLowerCase();
      const conteudoStr = String(l.conteudo || '').toLowerCase();
      const isVerificacao =
        aulaStr.includes('verificad') ||
        aulaStr.includes('verificac') ||
        conteudoStr.includes('atividade verificadora') ||
        conteudoStr.includes('verificação');
      const isFeriado = aulaStr.includes('feriado') || aulaStr.includes('recesso') || conteudoStr.includes('feriado');
      const isProvaOuSaresp = aulaStr.includes('prova paulista') || aulaStr.includes('saresp') || aulaStr.includes('conselho');

      if (!isVerificacao && !isFeriado && !isProvaOuSaresp) {
        const numOnly = String(l.aula || '').replace(/\D/g, '');
        const val = numOnly || (typeof l.num === 'number' && l.num < 900 ? String(l.num) : '');
        if (val && !validLessonNums.includes(val)) {
          validLessonNums.push(val);
        }
      }
    });
    return validLessonNums.length > 0 ? validLessonNums.join(', ') : 'Não se aplica';
  };

  const isTechnical = MEDIO_TECNICO_SUBJECTS.some((s) => s.id === planSubject);
  const getWeekNumber = (semanaStr: string) => {
    const match = semanaStr.match(/\d+/);
    return match ? parseInt(match[0], 10) : 999;
  };
  const isRecomposicaoOuVisitaLesson = (l: any) => {
    const s = String(l.semana || '').toLowerCase();
    const t = String(l.titulo || '').toLowerCase();
    const a = String(l.aula || '').toLowerCase();
    return (
      s.includes('recomposição') ||
      s.includes('visita') ||
      t.includes('recomposição') ||
      t.includes('visita') ||
      a.includes('recomposição') ||
      a.includes('visita') ||
      l.raw?.isRecomposicaoOuVisita === true
    );
  };

  const contentLessons = selectedLessonsData.filter((l) => !isRecomposicaoOuVisitaLesson(l));
  const recoLessons = selectedLessonsData.filter((l) => isRecomposicaoOuVisitaLesson(l));

  const contentWeeksMap: Record<number, any[]> = {};
  contentLessons.forEach((lesson) => {
    const wNum = getWeekNumber(lesson.raw?.semana || lesson.semana || '');
    if (!contentWeeksMap[wNum]) {
      contentWeeksMap[wNum] = [];
    }
    contentWeeksMap[wNum].push(lesson);
  });

  const sortedContentWeekNums = Object.keys(contentWeeksMap)
    .map(Number)
    .sort((a, b) => a - b);

  const groupedContentWeeks = sortedContentWeekNums.map((num) => ({
    weekNum: num,
    lessons: contentWeeksMap[num],
  }));

  const fullWeeks: WeekPlan[] = [];

  if (isTechnical) {
    const buildTechnicalWeekData = (weekLessons: any[], calendarIdx: number): WeekPlan => {
      if (!weekLessons || weekLessons.length === 0) {
        return {
          semana: calendarIdx + 1,
          periodo: getWeekPeriod(planBimester, calendarIdx, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Nenhum conteúdo selecionado para esta semana.',
          avaliacao: 'Não aplicável',
          ae: 'Nenhuma Aprendizagem Essencial',
          estrategia: 'Nenhuma estratégia selecionada',
          acoes_bloom: 'Nenhuma ação selecionada',
          lessons: [],
        };
      }

      const aulasEscopo = getAulasMaterialDigital(weekLessons, planBimester, calendarIdx + 1);
      const firstRaw = weekLessons[0]?.raw || {};
      const unidade = firstRaw.unidadeCurricular || '';
      const codUnidade = firstRaw.codigoUnidade ? ` [${firstRaw.codigoUnidade}]` : '';
      const componente = firstRaw.disciplina || planSubject;
      const ch = firstRaw.chTeoricaPratica === 'P' ? 'Prática' : 'Teórica';
      const temaSemana = firstRaw.temaSemana || '';

      const uniqueLessonItems: string[] = [];
      weekLessons.forEach((l) => {
        const raw = l.raw || {};
        const num = String(raw.aulaNumero || l.aula || '').trim();
        let tit = (raw.tituloAula || l.titulo || '')
          .replace(/atividade\s+verificadora(\s+de\s+aprendizagem)?/gi, '')
          .trim();
        let objConhecimento = (raw.objetoConhecimento || '')
          .replace(/atividade\s+verificadora(\s+de\s+aprendizagem)?/gi, '')
          .trim();

        tit = tit.replace(/\b(EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{3}\d{3})\b\s*[:\-]?\s*/gi, '').trim();
        objConhecimento = objConhecimento.replace(/\b(EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{3}\d{3})\b\s*[:\-]?\s*/gi, '').trim();

        if (tit.toLowerCase().startsWith(num.toLowerCase())) {
          tit = tit.slice(num.length).replace(/^[\s:\-]+/, '').trim();
        }

        const itemStr =
          objConhecimento &&
          objConhecimento.toLowerCase() !== tit.toLowerCase() &&
          !tit.toLowerCase().includes(objConhecimento.toLowerCase())
            ? `<strong>${num}</strong>: ${tit} <span style="color: #4b5563;">(${objConhecimento})</span>`
            : `<strong>${num}</strong>: ${tit}`;

        const normKey = itemStr.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]/g, '');
        if (tit && !uniqueLessonItems.some((it) => it.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]/g, '') === normKey)) {
          uniqueLessonItems.push(itemStr);
        }
      });

      let conteudosHtml = '';
      if (unidade) conteudosHtml += `<p style="margin: 0 0 4pt 0;"><strong>U.C.:</strong> ${unidade}${codUnidade}</p>`;
      if (componente) conteudosHtml += `<p style="margin: 0 0 4pt 0;"><strong>Componente:</strong> ${componente} (${ch})</p>`;
      if (temaSemana) conteudosHtml += `<p style="margin: 0 0 6pt 0;"><strong>Tema:</strong> ${temaSemana}</p>`;
      if (uniqueLessonItems.length > 0) {
        conteudosHtml +=
          `<strong style="color: #002060;">Aulas e Objetos de Conhecimento:</strong><ul style="margin: 2pt 0 0 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonItems.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
      } else {
        conteudosHtml = '<p>Nenhum conteúdo listado.</p>';
      }

      const competenciasTecnicas = Array.from(new Set(weekLessons.map((l) => l.raw?.competenciaTecnica || l.aprendizagem || '').filter(Boolean)));
      const habilidadesTecnicas = Array.from(new Set(weekLessons.map((l) => l.raw?.habilidadesTecnicas || '').filter(Boolean)));
      const habilidadesSocioemocionais = Array.from(new Set(weekLessons.map((l) => l.raw?.habilidadesSocioemocionais || '').filter(Boolean)));

      let aeHtml = '';
      if (competenciasTecnicas.length > 0) {
        aeHtml +=
          `<strong style="color: #002060;">Competências Técnicas:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          competenciasTecnicas.map((ct) => `<li style="margin-bottom: 2pt;">${ct}</li>`).join('') +
          `</ul>`;
      }
      if (habilidadesTecnicas.length > 0) {
        aeHtml +=
          `<strong style="color: #002060;">Habilidades Técnicas:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          habilidadesTecnicas.map((ht) => `<li style="margin-bottom: 2pt;">${ht}</li>`).join('') +
          `</ul>`;
      }
      if (habilidadesSocioemocionais.length > 0) {
        aeHtml +=
          `<strong style="color: #002060;">Habilidades Socioemocionais:</strong><ul style="margin: 2pt 0 0 0; padding-left: 14pt; list-style-type: disc;">` +
          habilidadesSocioemocionais.map((hs) => `<li style="margin-bottom: 2pt;">${hs}</li>`).join('') +
          `</ul>`;
      }
      if (!aeHtml) aeHtml = '<p>Nenhuma Aprendizagem Essencial selecionada.</p>';

      const objetivosAulas = Array.from(new Set(weekLessons.map((l) => l.raw?.objetivosAula || '').filter(Boolean)));
      const competenciasSocioemocionais = Array.from(new Set(weekLessons.map((l) => l.raw?.competenciaSocioemocional || '').filter(Boolean)));

      let acoesBloomHtml = '';
      if (objetivosAulas.length > 0) {
        acoesBloomHtml +=
          `<strong style="color: #002060;">Objetivos de Aprendizagem:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          objetivosAulas.map((obj) => `<li style="margin-bottom: 2pt;">${obj}</li>`).join('') +
          `</ul>`;
      }
      if (competenciasSocioemocionais.length > 0) {
        acoesBloomHtml +=
          `<strong style="color: #002060;">Mobilização Socioemocional:</strong><ul style="margin: 2pt 0 0 0; padding-left: 14pt; list-style-type: disc;">` +
          competenciasSocioemocionais.map((cs) => `<li style="margin-bottom: 2pt;">${cs}</li>`).join('') +
          `</ul>`;
      }
      if (!acoesBloomHtml) {
        const mainTopic = weekLessons[0]?.titulo || weekLessons[0]?.conteudo || componente;
        acoesBloomHtml = `<ul><li>Analisar procedimentos técnicos e resolver situações práticas referentes a ${mainTopic}</li><li>Aplicar os conhecimentos operacionais do componente</li></ul>`;
      }

      let estrategiaSelected = STRATEGIES_LIST[calendarIdx % STRATEGIES_LIST.length];
      const weekContentLower = (unidade + ' ' + temaSemana + ' ' + uniqueLessonItems.join(' ')).toLowerCase();
      if (weekContentLower.includes('visita')) {
        estrategiaSelected = 'D- Pesquisa de campo ou investigações em grupo; (Visita Técnica)';
      } else if (weekContentLower.includes('recomposição') || weekContentLower.includes('retomada')) {
        estrategiaSelected = 'C- Estudo dirigido; (Recomposição da Aprendizagem)';
      } else if (weekContentLower.includes('verificadora') || weekContentLower.includes('verificação')) {
        estrategiaSelected = 'C- Estudo dirigido; (Atividades de Verificação Contínua)';
      } else if (weekContentLower.includes('jogo') || weekContentLower.includes('desafio') || weekContentLower.includes('lúdica')) {
        estrategiaSelected = 'I- Gamificação;';
      } else if (weekContentLower.includes('problema') || weekContentLower.includes('equação') || weekContentLower.includes('situação')) {
        estrategiaSelected = 'E- Aprendizagem baseada em problemas;';
      } else if (weekContentLower.includes('gráfico') || weekContentLower.includes('tabela') || weekContentLower.includes('pesquisa')) {
        estrategiaSelected = 'C- Estudo dirigido;';
      } else if (weekContentLower.includes('laboratório') || weekContentLower.includes('experimento') || weekContentLower.includes('prática')) {
        estrategiaSelected = 'K- Aula prática;';
      }

      const finalTechAe = opts.includeSkillCodes ? aeHtml : stripSkillCodesFromText(aeHtml);
      const finalTechBloom = opts.includeSkillCodes ? acoesBloomHtml : stripSkillCodesFromText(acoesBloomHtml);
      return {
        semana: calendarIdx + 1,
        periodo: getWeekPeriod(planBimester, calendarIdx, academicYear),
        aulas_escopo: aulasEscopo,
        conteudos: conteudosHtml,
        avaliacao: getPertinentEvaluation(weekContentLower, estrategiaSelected, calendarIdx),
        ae: finalTechAe,
        estrategia: estrategiaSelected,
        acoes_bloom: finalTechBloom,
        lessons: weekLessons,
        prioritySummary: buildWeekPrioritySummary(weekLessons, selectedSegment, planSubject),
      };
    };

    const is3rdBimestre = planBimester === '3º Bimestre';
    const effectiveSarespDate =
      sarespDate || (is2027 ? 'Novembro/2027 (a confirmar SEDUC)' : '25/11/2026 e 26/11/2026');

    if (is3rdBimestre) {
      fullWeeks.push({
        semana: 1,
        periodo: getWeekPeriod(planBimester, 0, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos:
          '<ul><li>Recuperação Semestral: Aplicação dos planos de recuperação semestral focados na retomada de conteúdos e habilidades essenciais do 1º semestre letivo para sanar lacunas de aprendizagem identificadas.</li></ul>',
        avaliacao: 'Diagnóstica e formativa através de atividades práticas direcionadas e autoavaliação guiada.',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido;',
        acoes_bloom: 'Não se aplica',
        lessons: [],
      });

      for (let i = 1; i < 7; i++) {
        const weekLessons = groupedContentWeeks[i - 1]?.lessons || [];
        fullWeeks.push(buildTechnicalWeekData(weekLessons, i));
      }

      if (recoLessons.length > 0) {
        fullWeeks.push(buildTechnicalWeekData(recoLessons, 7));
      } else {
        fullWeeks.push({
          semana: 8,
          periodo: getWeekPeriod(planBimester, 7, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Síntese dos conteúdos essenciais e preparação para a Prova Paulista do 3º Bimestre',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      }

      fullWeeks.push({
        semana: 9,
        periodo: getWeekPeriod(planBimester, 8, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Aplicação da Prova Paulista do 3º Bimestre',
        avaliacao: 'Formativa / Prova Paulista',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido; (Aplicação de Avaliação Externa)',
        acoes_bloom: 'Não se aplica',
        lessons: [],
      });

      fullWeeks.push({
        semana: 10,
        periodo: getWeekPeriod(planBimester, 9, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Acompanhamento das aprendizagens e devolutiva pedagógica da Prova Paulista',
        avaliacao: 'Formativa / Devolutiva',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido; (Devolutiva da Prova Paulista)',
        acoes_bloom: 'Não se aplica',
        lessons: [],
      });

      if (is2027) {
        fullWeeks.push({
          semana: 11,
          periodo: getWeekPeriod(planBimester, 10, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Consolidação, fechamento de notas e conselho de classe do 3º Bimestre',
          avaliacao: 'Somativa / Final',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      }
    } else if (is2027 && (planBimester === '1º Bimestre' || planBimester === '2º Bimestre')) {
      for (let i = 0; i < 8; i++) {
        const weekLessons = groupedContentWeeks[i]?.lessons || [];
        fullWeeks.push(buildTechnicalWeekData(weekLessons, i));
      }

      if (recoLessons.length > 0) {
        fullWeeks.push(buildTechnicalWeekData(recoLessons, 8));
      } else {
        fullWeeks.push({
          semana: 9,
          periodo: getWeekPeriod(planBimester, 8, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos:
            planBimester === '1º Bimestre'
              ? 'Síntese de conteúdos e aplicação da Prova Paulista do 1º Bimestre'
              : 'Aplicação da Prova Paulista do 2º Bimestre',
          avaliacao: 'Formativa / Prova Paulista',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido; (Aplicação de Avaliação Externa)',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      }

      fullWeeks.push({
        semana: 10,
        periodo: getWeekPeriod(planBimester, 9, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Recuperação e apoio pedagógico personalizado',
        avaliacao: 'Formativa',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido;',
        acoes_bloom: 'Não se aplica',
        lessons: [],
      });

      fullWeeks.push({
        semana: 11,
        periodo: getWeekPeriod(planBimester, 10, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Consolidação e fechamento pedagógico do bimestre',
        avaliacao: 'Somativa / Final',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido;',
        acoes_bloom: 'Não se aplica',
        lessons: [],
      });
    } else {
      for (let i = 0; i < 7; i++) {
        const weekLessons = groupedContentWeeks[i]?.lessons || [];
        fullWeeks.push(buildTechnicalWeekData(weekLessons, i));
      }

      if (recoLessons.length > 0) {
        fullWeeks.push(buildTechnicalWeekData(recoLessons, 7));
      } else if (planBimester === '1º Bimestre') {
        fullWeeks.push({
          semana: 8,
          periodo: getWeekPeriod(planBimester, 7, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Síntese de conteúdos e preparação para a Prova Paulista',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      } else if (planBimester === '2º Bimestre') {
        fullWeeks.push({
          semana: 8,
          periodo: getWeekPeriod(planBimester, 7, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Aplicação da Prova Paulista do 2º Bimestre',
          avaliacao: 'Formativa / Prova Paulista',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido; (Aplicação de Avaliação Externa)',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      } else {
        fullWeeks.push({
          semana: 8,
          periodo: getWeekPeriod(planBimester, 7, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: `Previsão SARESP (${effectiveSarespDate})`,
          avaliacao: 'Externa / SARESP',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido; (Aplicação de Avaliação Externa)',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      }

      if (planBimester === '1º Bimestre') {
        fullWeeks.push({
          semana: 9,
          periodo: getWeekPeriod(planBimester, 8, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Feriado: Sexta-feira Santa; Recuperação de habilidades em defasagem',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido; (Nivelamento)',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      } else if (planBimester === '2º Bimestre') {
        fullWeeks.push({
          semana: 9,
          periodo: getWeekPeriod(planBimester, 8, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Recuperação e apoio pedagógico personalizado',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      } else {
        fullWeeks.push({
          semana: 9,
          periodo: getWeekPeriod(planBimester, 8, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: is2027
            ? 'Síntese de habilidades e devolutivas pedagógicas das avaliações externas'
            : 'Recuperação final e fechamento de conceitos pendentes',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      }

      if (planBimester === '4º Bimestre') {
        fullWeeks.push({
          semana: 10,
          periodo: getWeekPeriod(planBimester, 9, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Recuperação Semestral Intensiva SEDUC e fechamento de notas e frequência',
          avaliacao: 'Formativa / Recuperação Semestral',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
        if (is2027) {
          fullWeeks.push({
            semana: 11,
            periodo: getWeekPeriod(planBimester, 10, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Recuperação Final e fechamento de médias anuais',
            avaliacao: 'Formativa / Recuperação Final',
            ae: 'Não se aplica',
            estrategia: 'C- Estudo dirigido;',
            acoes_bloom: 'Não se aplica',
            lessons: [],
          });
          fullWeeks.push({
            semana: 12,
            periodo: getWeekPeriod(planBimester, 11, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Conselho de Classe Final, Devolutivas Pedagógicas e Encerramento do Ano Letivo (22/12/2027)',
            avaliacao: 'Formativa / Conselho Final',
            ae: 'Não se aplica',
            estrategia: 'C- Estudo dirigido; (Conselho de Classe)',
            acoes_bloom: 'Não se aplica',
            lessons: [],
          });
        } else {
          fullWeeks.push({
            semana: 11,
            periodo: getWeekPeriod(planBimester, 10, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Conselho de Classe Final, Devolutivas Pedagógicas e Encerramento do Ano Letivo',
            avaliacao: 'Formativa / Conselho Final',
            ae: 'Não se aplica',
            estrategia: 'C- Estudo dirigido; (Conselho de Classe)',
            acoes_bloom: 'Não se aplica',
            lessons: [],
          });
        }
      } else {
        fullWeeks.push({
          semana: 10,
          periodo: getWeekPeriod(planBimester, 9, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Fechamento pedagógico do bimestre',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
          lessons: [],
        });
      }
    }
  } else {
    const getFormattedSkillWithCodeAndText = (l: any): string => {
      const habCode = (l.habilidade || l.raw?.habilidade || l.raw?.habilidadeCodigo || '').trim();
      const aprText = (l.aprendizagem || l.raw?.aprendizagem || l.raw?.habilidadeTexto || '').trim();
      const cleanApr = aprText
        .replace(/sistematização\s+e\s+checagem\s+de\s+retenção\s+(dos|de)?\s*conteúdos\.?/gi, '')
        .replace(/como\s+o\s+ensino\s+(está\s+sendo|é)\s+aplicado[^\.\n;]*/gi, '')
        .trim();

      if (!habCode && !cleanApr) return '';

      let formatted = '';
      if (habCode && cleanApr) {
        if (cleanApr.toLowerCase().includes(habCode.toLowerCase()) && cleanApr.length > habCode.length + 5) {
          formatted = cleanApr;
        } else if (habCode.length > 25 && habCode.toLowerCase().includes(cleanApr.toLowerCase())) {
          formatted = habCode;
        } else if (cleanApr.toLowerCase() !== habCode.toLowerCase()) {
          formatted = opts.includeSkillCodes ? `${habCode} - ${cleanApr}` : cleanApr;
        }
      }

      if (!formatted) {
        const baseText = habCode || cleanApr;
        const matchCode = baseText.match(/^(EF\d{2}[A-Z]{2}\d{2}[A-Z]?|EM\d{2}[A-Z]{2,3}\d{3}[A-Z]?)/i);
        if (matchCode) {
          const code = matchCode[1].toUpperCase();
          const rest = baseText.replace(new RegExp(`^${code}\\s*[:\\-]?\\s*`, 'i'), '').trim();
          if (!rest || rest.length < 8) {
            const foundItem = items.find(
              (ci) =>
                ci.habilidade &&
                (ci.habilidade.toUpperCase().includes(code) || (ci.aprendizagem && ci.aprendizagem.toUpperCase().includes(code))) &&
                ((ci.aprendizagem && ci.aprendizagem.length > 20) || (ci.habilidade && ci.habilidade.length > 20))
            );
            if (foundItem) {
              const desc = (foundItem.aprendizagem || foundItem.habilidade || '')
                .replace(new RegExp(`^${code}\\s*[:\\-]?\\s*`, 'i'), '')
                .trim();
              if (desc && desc.length > 5) {
                formatted = opts.includeSkillCodes ? `${code} - ${desc}` : desc;
              }
            }
          } else {
            formatted = opts.includeSkillCodes ? `${code} - ${rest}` : rest;
          }
        }
        if (!formatted) {
          formatted = baseText;
        }
      }

      if (!opts.includeSkillCodes) {
        const stripped = stripSkillCodesFromText(formatted);
        return stripped || formatted;
      }
      return formatted;
    };

    const formatWeekDataForSubject = (
      weekLessons: any[],
      subjectName: string,
      defaultAe: string,
      defaultConteudos: string,
      defaultAcoes: string
    ) => {
      if (!weekLessons || weekLessons.length === 0) {
        return { ae: defaultAe, conteudos: defaultConteudos, acoes: defaultAcoes };
      }

      const subjectLower = subjectName.toLowerCase();

      const buildUniqueLessonEntries = (lessons: any[], label = 'Aula') => {
        const entries: string[] = [];
        lessons.forEach((l) => {
          const tit = (l.titulo || '').replace(/^Aula\s*\d+\s*[:\-]\s*/i, '').trim();
          const aulaNum = String(l.raw?.aula || l.raw?.aulaSala || l.aula || '').replace(/^Aula\s*/i, '').trim();
          if (!aulaNum && !tit) return;
          const entry = aulaNum ? `<strong>${label} ${aulaNum}</strong>: ${tit}` : `<strong>${tit}</strong>`;
          const normKey = entry.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]/g, '');
          if (!entries.some((e) => e.toLowerCase().replace(/<[^>]*>/g, '').replace(/[^a-z0-9]/g, '') === normKey)) {
            entries.push(entry);
          }
        });
        return entries;
      };

      const renderUl = (list: string[], emptyText = 'Não se aplica') =>
        list.length > 0 ? `<ul>` + list.map((v) => `<li style="margin-bottom: 2pt;">${v}</li>`).join('') + `</ul>` : emptyText;

      const renderAeUl = (lessons: any[], rawExtractor?: (l: any) => string) => {
        const entries: Array<{ text: string; priority: LessonPriorityInfo | null }> = [];
        const byText = new Map<string, number>();
        lessons.forEach((l) => {
          const raw = rawExtractor ? rawExtractor(l) : getFormattedSkillWithCodeAndText(l);
          const text = opts.includeSkillCodes ? raw : stripSkillCodesFromText(raw);
          if (!text) return;
          const priority = analyzeLessonPriority(l, selectedSegment, planSubject);
          const existingIdx = byText.get(text);
          if (existingIdx !== undefined) {
            if (priority && (!entries[existingIdx].priority || priority.tier < entries[existingIdx].priority!.tier)) {
              entries[existingIdx].priority = priority;
            }
          } else {
            byText.set(text, entries.length);
            entries.push({ text, priority });
          }
        });
        if (entries.length === 0) return 'Não se aplica';
        return `<ul>` + entries.map((e) => renderAeListItem(e.text, e.priority, opts)).join('') + `</ul>`;
      };

      if (subjectLower.includes('projeto de vida')) {
        const firstRaw = weekLessons[0]?.raw || {};
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        let conteudosHtml =
          `<strong style="color: #002060;">Aulas da Semana:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        if (firstRaw.dimensao) conteudosHtml += `<p style="margin: 4pt 0 2pt 0;"><strong>Dimensão:</strong> ${firstRaw.dimensao}</p>`;
        if (firstRaw.atitude) conteudosHtml += `<p style="margin: 2pt 0 2pt 0;"><strong>Atitude:</strong> ${firstRaw.atitude}</p>`;
        if (firstRaw.pratica) conteudosHtml += `<p style="margin: 2pt 0 0 0;"><strong>Prática:</strong> ${firstRaw.pratica}</p>`;

        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.raw?.compreensao || l.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      if (subjectLower.includes('tecnologia')) {
        const firstRaw = weekLessons[0]?.raw || {};
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        let conteudosHtml =
          `<strong style="color: #002060;">Aulas da Semana:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        if (firstRaw.unidade) conteudosHtml += `<p style="margin: 4pt 0 2pt 0;"><strong>Unidade Temática:</strong> ${firstRaw.unidade}</p>`;
        if (firstRaw.formato) conteudosHtml += `<p style="margin: 2pt 0 2pt 0;"><strong>Formato:</strong> ${firstRaw.formato}</p>`;
        if (firstRaw.entrega) conteudosHtml += `<p style="margin: 2pt 0 0 0;"><strong>Entrega Esperada:</strong> ${firstRaw.entrega}</p>`;

        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.raw?.objetivo || l.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      if (subjectLower.includes('orientação de estudos') || subjectLower.includes('estudos')) {
        const firstRaw = weekLessons[0]?.raw || {};
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        let conteudosHtml =
          `<strong style="color: #002060;">Aulas da Semana:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        if (firstRaw.genero) conteudosHtml += `<p style="margin: 4pt 0 2pt 0;"><strong>Gênero/Tema:</strong> ${firstRaw.genero}</p>`;
        if (firstRaw.eixo) conteudosHtml += `<p style="margin: 2pt 0 2pt 0;"><strong>Eixo Temático:</strong> ${firstRaw.eixo}</p>`;
        if (firstRaw.plataforma) conteudosHtml += `<p style="margin: 2pt 0 0 0;"><strong>Plataforma:</strong> ${firstRaw.plataforma}</p>`;

        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.raw?.objetivos || l.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      if (subjectLower.includes('finanças') || subjectLower.includes('financeira')) {
        const firstRaw = weekLessons[0]?.raw || {};
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        let conteudosHtml =
          `<strong style="color: #002060;">Aulas da Semana:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        if (firstRaw.unidadeTematica) conteudosHtml += `<p style="margin: 4pt 0 2pt 0;"><strong>Unidade Temática:</strong> ${firstRaw.unidadeTematica}</p>`;
        if (firstRaw.objetoConhecimento) conteudosHtml += `<p style="margin: 2pt 0 0 0;"><strong>Objeto de Conhecimento:</strong> ${firstRaw.objetoConhecimento}</p>`;

        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.raw?.objetivos || l.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      if (subjectLower.includes('redação') || subjectLower.includes('leitura')) {
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        const conteudosHtml =
          `<strong style="color: #002060;">Aulas da Semana:</strong><ul style="margin: 2pt 0 0 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      if (subjectLower.includes('aprofundamento') || subjectLower.includes('itinerario') || subjectLower.includes('itinerário')) {
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        const conteudosHtml =
          `<strong style="color: #002060;">Aulas do Aprofundamento:</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.objetivos || l.raw?.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      if (
        subjectLower.includes('empreendedorismo') ||
        subjectLower.includes('atualidades') ||
        subjectLower.includes('mídias digitais') ||
        subjectLower.includes('midias digitais')
      ) {
        const headerLabel = subjectLower.includes('empreendedorismo')
          ? 'Aulas de Empreendedorismo:'
          : subjectLower.includes('atualidades')
          ? 'Aulas de Atualidades:'
          : 'Aulas de Arte e Mídias Digitais:';
        const uniqueLessonsList = buildUniqueLessonEntries(weekLessons);
        const conteudosHtml =
          `<strong style="color: #002060;">${headerLabel}</strong><ul style="margin: 2pt 0 4pt 0; padding-left: 14pt; list-style-type: disc;">` +
          uniqueLessonsList.map((item) => `<li style="margin-bottom: 2pt;">${item}</li>`).join('') +
          `</ul>`;
        const uniqueObjectives = Array.from(new Set(weekLessons.map((l) => sanitizeTextForBloom(l.objetivos || '')).filter(Boolean)));
        return { ae: renderAeUl(weekLessons, (l) => l.aprendizagem || getFormattedSkillWithCodeAndText(l)), conteudos: conteudosHtml, acoes: renderUl(uniqueObjectives) };
      }

      return { ae: defaultAe, conteudos: defaultConteudos, acoes: defaultAcoes };
    };

    const buildStandardWeek = (weekLessons: any[], calendarIdx: number): WeekPlan => {
      if (weekLessons.length === 0) {
        return {
          semana: calendarIdx + 1,
          periodo: getWeekPeriod(planBimester, calendarIdx, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Nenhum conteúdo selecionado para esta semana.',
          avaliacao: 'Não aplicável',
          ae: 'Nenhuma Aprendizagem Essencial',
          estrategia: 'Nenhuma estratégia selecionada',
          acoes_bloom: 'Nenhuma ação selecionada',
          lessons: [],
        };
      }

      const aulasEscopo = getAulasMaterialDigital(weekLessons, planBimester, calendarIdx + 1);
      const aeEntries: Array<{ text: string; priority: LessonPriorityInfo | null }> = [];
      const aeIndexByText = new Map<string, number>();
      weekLessons.forEach((l) => {
        const text = getFormattedSkillWithCodeAndText(l);
        if (!text) return;
        const priority = analyzeLessonPriority(l, selectedSegment, planSubject);
        const lines = text.split('\n').map((line) => line.replace(/^[•\s\-\*]+/, '').trim()).filter(Boolean);
        lines.forEach((line) => {
          const existingIdx = aeIndexByText.get(line);
          if (existingIdx !== undefined) {
            if (priority && (!aeEntries[existingIdx].priority || priority.tier < aeEntries[existingIdx].priority!.tier)) {
              aeEntries[existingIdx].priority = priority;
            }
          } else {
            aeIndexByText.set(line, aeEntries.length);
            aeEntries.push({ text: line, priority });
          }
        });
      });

      const aeHtml =
        aeEntries.length > 0
          ? `<ul>` + aeEntries.map((entry) => renderAeListItem(entry.text, entry.priority, opts)).join('') + `</ul>`
          : '<p>Nenhuma Aprendizagem Essencial selecionada.</p>';

      const uniqueContents: string[] = [];
      weekLessons.forEach((l) => {
        let title = (l.titulo || '').trim();
        let content = (l.conteudo || '').trim();

        title = title.replace(/^Aula\s*\d+\s*[:\-]\s*/i, '').trim();
        content = content.replace(/^Aula\s*\d+\s*[:\-]\s*/i, '').trim();
        title = title.replace(/\b(EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{3}\d{3})\b\s*[:\-]?\s*/gi, '').trim();
        content = content.replace(/\b(EF\d{2}[A-Z]{2}\d{2}|EM\d{2}[A-Z]{3}\d{3})\b\s*[:\-]?\s*/gi, '').trim();

        let displayText = '';
        if (!title && !content) {
          return;
        } else if (!content || content.toLowerCase() === title.toLowerCase()) {
          displayText = title;
        } else if (!title) {
          displayText = content;
        } else {
          const contentLower = content.toLowerCase();
          const titleLower = title.toLowerCase();
          if (contentLower.includes(titleLower)) {
            displayText = content;
          } else if (titleLower.includes(contentLower)) {
            displayText = title;
          } else {
            displayText = `${title}: ${content}`;
          }
        }

        displayText = displayText
          .replace(/atividade\s+verificadora(\s+de\s+aprendizagem)?/gi, '')
          .replace(/^[\s:\-]+/, '')
          .replace(/:\s*$/, '')
          .trim();

        const normKey = displayText.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (displayText && !uniqueContents.some((c) => c.toLowerCase().replace(/[^a-z0-9]/g, '') === normKey)) {
          uniqueContents.push(displayText);
        }
      });

      const conteudosHtml =
        uniqueContents.length > 0
          ? `<ul>` + uniqueContents.map((c) => `<li>${c}</li>`).join('') + `</ul>`
          : '<p>Nenhum conteúdo listado.</p>';

      const uniqueObjectives: string[] = [];
      weekLessons.forEach((l) => {
        const text = (l.objetivos || '').trim();
        if (!text) return;
        const lines = text.split('\n').map((line) => line.replace(/^[•\s\-\*]+/, '').trim()).filter(Boolean);
        lines.forEach((line) => {
          const sanitized = sanitizeTextForBloom(line);
          if (sanitized && !uniqueObjectives.includes(sanitized)) {
            uniqueObjectives.push(sanitized);
          }
        });
      });

      const primaryTopic = (uniqueContents[0] || planSubject).replace(/^[^:]*:\s*/, '').replace(/<[^>]*>/g, '').trim();
      const acoesBloomHtml =
        uniqueObjectives.length > 0
          ? `<ul>` + uniqueObjectives.map((obj) => `<li>${obj}</li>`).join('') + `</ul>`
          : `<ul><li>Analisar conceitos e propriedades de ${primaryTopic}</li><li>Resolver situações-problema aplicando as habilidades do componente</li></ul>`;

      let estrategiaSelected = STRATEGIES_LIST[calendarIdx % STRATEGIES_LIST.length];
      const weekContentLower = uniqueContents.join(' ').toLowerCase();
      if (weekContentLower.includes('verificadora') || weekContentLower.includes('verificação')) {
        estrategiaSelected = 'C- Estudo dirigido; (Atividades de Verificação Contínua)';
      } else if (weekContentLower.includes('jogo') || weekContentLower.includes('desafio') || weekContentLower.includes('lúdica')) {
        estrategiaSelected = 'I- Gamificação;';
      } else if (weekContentLower.includes('problema') || weekContentLower.includes('equação') || weekContentLower.includes('situação')) {
        estrategiaSelected = 'E- Aprendizagem baseada em problemas;';
      } else if (weekContentLower.includes('gráfico') || weekContentLower.includes('tabela') || weekContentLower.includes('pesquisa')) {
        estrategiaSelected = 'C- Estudo dirigido;';
      } else if (weekContentLower.includes('laboratório') || weekContentLower.includes('experimento') || weekContentLower.includes('prática')) {
        estrategiaSelected = 'K- Aula prática;';
      }

      const formatted = formatWeekDataForSubject(weekLessons, planSubject, aeHtml, conteudosHtml, acoesBloomHtml);
      const finalAcoes = opts.includeSkillCodes ? formatted.acoes : stripSkillCodesFromText(formatted.acoes);
      return {
        semana: calendarIdx + 1,
        periodo: getWeekPeriod(planBimester, calendarIdx, academicYear),
        aulas_escopo: aulasEscopo,
        conteudos: formatted.conteudos,
        avaliacao: getPertinentEvaluation(weekContentLower, estrategiaSelected, calendarIdx),
        ae: formatted.ae,
        estrategia: estrategiaSelected,
        acoes_bloom: finalAcoes,
        lessons: weekLessons,
        prioritySummary: buildWeekPrioritySummary(weekLessons, selectedSegment, planSubject),
      };
    };

    const fullWeeksStandard: WeekPlan[] = [];
    const is4thBimestre = planBimester === '4º Bimestre';
    const is3rdBimestre = planBimester === '3º Bimestre';

    if (is3rdBimestre) {
      fullWeeksStandard.push({
        semana: 1,
        periodo: getWeekPeriod(planBimester, 0, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos:
          '<ul><li>Recuperação Semestral: Aplicação dos planos de recuperação semestral focados na retomada de conteúdos e habilidades essenciais do 1º semestre letivo para sanar lacunas de aprendizagem identificadas.</li></ul>',
        avaliacao: 'Formativa através de atividades práticas direcionadas e autoavaliação guiada.',
        ae: '<ul><li>Recuperação e síntese de habilidades críticas e conteúdos do primeiro semestre.</li></ul>',
        estrategia: 'C- Estudo dirigido;',
        acoes_bloom: '<ul><li>Identificar</li><li>Sintetizar</li><li>Compreender</li></ul>',
        lessons: [],
      });

      for (let i = 1; i < 7; i++) {
        fullWeeksStandard.push(buildStandardWeek(weeksLessons[i - 1] || [], i));
      }

      fullWeeksStandard.push({
        semana: 8,
        periodo: getWeekPeriod(planBimester, 7, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Síntese dos conteúdos essenciais e preparação para a Prova Paulista do 3º Bimestre',
        avaliacao: 'Formativa',
        ae: 'Não se aplica',
        estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
        acoes_bloom: 'Não se aplica',
      });
      fullWeeksStandard.push({
        semana: 9,
        periodo: getWeekPeriod(planBimester, 8, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: is2027
          ? 'Aplicação da Prova Paulista do 3º Bimestre (Período: 20 a 24/09/2027)'
          : 'Aplicação da Prova Paulista do 3º Bimestre (Período: 21 a 25/09/2026)',
        avaliacao: 'Formativa / Prova Paulista',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido; (Aplicação de Avaliação Externa)',
        acoes_bloom: 'Não se aplica',
      });
      if (is2027) {
        fullWeeksStandard.push({
          semana: 10,
          periodo: getWeekPeriod(planBimester, 9, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Recuperação de aprendizagens e devolutiva pedagógica da Prova Paulista',
          avaliacao: 'Formativa / Devolutiva',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
        });
        fullWeeksStandard.push({
          semana: 11,
          periodo: getWeekPeriod(planBimester, 10, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Fechamento de notas, conselho de classe e consolidação do 3º Bimestre (05/10/2027)',
          avaliacao: 'Somativa / Final',
          ae: 'Não se aplica',
          estrategia: 'J- Rotação por estações;',
          acoes_bloom: 'Não se aplica',
        });
      } else {
        fullWeeksStandard.push({
          semana: 10,
          periodo: getWeekPeriod(planBimester, 9, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Fechamento de notas, conselho de classe, devolutiva da Prova Paulista e acompanhamento das aprendizagens',
          avaliacao: 'Somativa / Final',
          ae: 'Não se aplica',
          estrategia: 'J- Rotação por estações;',
          acoes_bloom: 'Não se aplica',
        });
      }
    } else if (is2027 && !is4thBimestre) {
      for (let i = 0; i < 8; i++) {
        fullWeeksStandard.push(buildStandardWeek(weeksLessons[i] || [], i));
      }
      fullWeeksStandard.push({
        semana: 9,
        periodo: getWeekPeriod(planBimester, 8, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Síntese Geral e aplicação da Prova Paulista',
        avaliacao: 'Formativa / Prova Paulista',
        ae: 'Não se aplica',
        estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
        acoes_bloom: 'Não se aplica',
      });
      fullWeeksStandard.push({
        semana: 10,
        periodo: getWeekPeriod(planBimester, 9, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Retomada de habilidades e conceitos com maior defasagem pedagógica',
        avaliacao: 'Formativa',
        ae: 'Não se aplica',
        estrategia: 'C- Estudo dirigido;',
        acoes_bloom: 'Não se aplica',
      });
      fullWeeksStandard.push({
        semana: 11,
        periodo: getWeekPeriod(planBimester, 10, academicYear),
        aulas_escopo: 'Não se aplica',
        conteudos: 'Fechamento de notas, conselho de classe e acompanhamento das aprendizagens',
        avaliacao: 'Somativa / Final',
        ae: 'Não se aplica',
        estrategia: 'J- Rotação por estações;',
        acoes_bloom: 'Não se aplica',
      });
    } else {
      for (let i = 0; i < 7; i++) {
        fullWeeksStandard.push(buildStandardWeek(weeksLessons[i] || [], i));
      }

      if (is4thBimestre) {
        if (is2027) {
          fullWeeksStandard.push({
            semana: 8,
            periodo: getWeekPeriod(planBimester, 7, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Síntese Geral e aplicação das Avaliações Externas / SARESP e Provão Paulista (Previsão: 22 a 26/11/2027)',
            avaliacao: 'Formativa / SARESP',
            ae: 'Não se aplica',
            estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 9,
            periodo: getWeekPeriod(planBimester, 8, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Síntese de habilidades prioritárias e devolutivas pedagógicas das avaliações',
            avaliacao: 'Formativa / Devolutiva',
            ae: 'Não se aplica',
            estrategia: 'C- Estudo dirigido;',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 10,
            periodo: getWeekPeriod(planBimester, 9, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Recuperação Intensiva SEDUC (06 a 10/12/2027) e superação de defasagens pedagógicas',
            avaliacao: 'Formativa / Recuperação',
            ae: 'Não se aplica',
            estrategia: 'J- Rotação por estações; (Recuperação Intensiva)',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 11,
            periodo: getWeekPeriod(planBimester, 10, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Recuperação Final e fechamento de médias anuais (13 a 17/12/2027)',
            avaliacao: 'Somativa / Recuperação Final',
            ae: 'Não se aplica',
            estrategia: 'C- Estudo dirigido;',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 12,
            periodo: getWeekPeriod(planBimester, 11, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Conselho de Classe Final, Fechamento de Médias e Encerramento do Ano Letivo (22/12/2027)',
            avaliacao: 'Somativa / Final',
            ae: 'Não se aplica',
            estrategia: 'J- Rotação por estações; (Conselho Final e Encerramento)',
            acoes_bloom: 'Não se aplica',
          });
        } else {
          fullWeeksStandard.push({
            semana: 8,
            periodo: getWeekPeriod(planBimester, 7, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: `Síntese Geral e aplicação da Avaliação SARESP (Período: 23 a 27/11/2026)`,
            avaliacao: 'Formativa / SARESP',
            ae: 'Não se aplica',
            estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 9,
            periodo: getWeekPeriod(planBimester, 8, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Conclusão do SARESP Digital (8º ano) e Reposição do SARESP (02 e 03/12/2026)',
            avaliacao: 'Formativa / Reposição',
            ae: 'Não se aplica',
            estrategia: 'C- Estudo dirigido;',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 10,
            periodo: getWeekPeriod(planBimester, 9, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Recuperação Semestral Intensiva SEDUC (07, 08 e 09/12/2026) e superação de defasagens pedagógicas',
            avaliacao: 'Formativa / Recuperação',
            ae: 'Não se aplica',
            estrategia: 'J- Rotação por estações; (Recuperação Intensiva)',
            acoes_bloom: 'Não se aplica',
          });
          fullWeeksStandard.push({
            semana: 11,
            periodo: getWeekPeriod(planBimester, 10, academicYear),
            aulas_escopo: 'Não se aplica',
            conteudos: 'Conselho de Classe Final, Fechamento de Médias e Encerramento do Ano Letivo (18/12/2026)',
            avaliacao: 'Somativa / Final',
            ae: 'Não se aplica',
            estrategia: 'J- Rotação por estações; (Conselho Final e Encerramento)',
            acoes_bloom: 'Não se aplica',
          });
        }
      } else {
        fullWeeksStandard.push({
          semana: 8,
          periodo: getWeekPeriod(planBimester, 7, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Síntese Geral e aplicação da Prova Paulista',
          avaliacao: 'Formativa / Prova Paulista',
          ae: 'Não se aplica',
          estrategia: 'A- Aula expositiva com discussão pautada no material digital;',
          acoes_bloom: 'Não se aplica',
        });
        fullWeeksStandard.push({
          semana: 9,
          periodo: getWeekPeriod(planBimester, 8, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Retomada de habilidades e conceitos com maior defasagem pedagógica',
          avaliacao: 'Formativa',
          ae: 'Não se aplica',
          estrategia: 'C- Estudo dirigido;',
          acoes_bloom: 'Não se aplica',
        });
        fullWeeksStandard.push({
          semana: 10,
          periodo: getWeekPeriod(planBimester, 9, academicYear),
          aulas_escopo: 'Não se aplica',
          conteudos: 'Fechamento de notas, conselho de classe e acompanhamento das aprendizagens',
          avaliacao: 'Somativa / Final',
          ae: 'Não se aplica',
          estrategia: 'J- Rotação por estações;',
          acoes_bloom: 'Não se aplica',
        });
      }
    }

    fullWeeks.push(...fullWeeksStandard);
  }

  const docHtml =
    planFormat === 'ava-efape'
      ? buildAvaEfapeDocumentHTML(
          schoolName,
          docenteName,
          selectedSegment,
          planSubject,
          planGrade,
          planBimester,
          selectedLessonsData,
          fullWeeks,
          trabalhosDate,
          avaliacoesDate,
          academicYear,
          opts,
          regionalUnit
        )
      : buildDocumentHTML(
          schoolName,
          docenteName,
          selectedSegment,
          planSubject,
          planGrade,
          planBimester,
          fullWeeks,
          trabalhosDate,
          avaliacoesDate,
          academicYear,
          opts,
          regionalUnit
        );

  return { docHtml, fullWeeks };
}

export function buildGeminiVerificationPrompt(
  verificadoraLesson: any,
  planSubject: string,
  planGrade: string,
  planBimester: string
): string {
  const previous = verificadoraLesson?.previousLessons || [];
  const lessonsText =
    previous.length > 0
      ? previous
          .map((l: any, index: number) => `- Aula ${l.aula || index + 1}: ${l.titulo || ''}\n  Conteúdo: ${l.conteudo || ''}\n  Habilidade: ${l.habilidade || ''}`)
          .join('\n')
      : `Conteúdos curriculares de ${planSubject} (${planGrade} - ${planBimester}).`;

  const skillsText =
    Array.from(new Set(previous.map((l: any) => l.habilidade || '').filter(Boolean))).join('\n') ||
    `Habilidades oficiais de ${planSubject} (${planGrade} - ${planBimester}).`;

  const rawPromptText = `Atue como um Professor Mentor especialista do Currículo Paulista de 2026.
Preciso de uma Atividade Verificadora de Aprendizagem de alta qualidade e pronta para aplicação, focada nos conteúdos ministrados nas últimas aulas.

Aqui estão as informações do plano:
- Componente Curricular: ${planSubject}
- Ano/Série: ${planGrade}
- Bimestre: ${planBimester}

Aulas e Objetos de Conhecimento trabalhados:
${lessonsText}

Habilidades curriculares focais:
${skillsText}

DIRETRIZES OBRIGATÓRIAS DE ELABORAÇÃO:
1. NÃO faça referências a "revisão" nem inclua frases que expliquem como o ensino está sendo aplicado nos campos de Aprendizagem Essencial e Taxonomia de Bloom.
2. NÃO crie frases genéricas de modo algum. Todos os enunciados, alternativas, justificativas e habilidades devem ser específicos, técnicos e contextuais ao conteúdo.
3. Estrutura da Atividade:
   - 3 a 5 questões contextualizadas com a realidade dos alunos do ${planGrade}.
   - Questões de múltipla escolha (com 4 alternativas de A a D, justificando a alternativa correta e o erro conceitual das distratoras).
   - Questão dissertativa ou prática de resolução de problemas.
   - Roteiro de autoavaliação guiada com foco no protagonismo discente.
   - Gabarito detalhado com orientações para devolutiva pedagógica direta.

Gere o documento formatado em Markdown pronto para ser copiado e impresso.`;

  return buildSecuredPrompt(rawPromptText);
}
