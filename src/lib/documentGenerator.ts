import { LOGO_SP_BASE64 } from '../data/logoSp';
import {
  getBimestreDateRange as getCalendarBimestreDateRange,
  getWeeksForBimestre as getCalendarWeeksForBimestre,
} from '../features/calendar/academicCalendar';
import { AcademicYear, PlanDisplayOptions, PriorityExam } from '../types';
import {
  analyzeLessonPriority,
  getPriorityExamForSegment,
  stripSkillCodesFromText,
} from '../features/curriculum/prioritySkills';
import { sanitizePreviewHtml } from './sanitizePreviewHtml';
import {
  applyTopicFormattingToCellHtml,
  formatTopicListHtml,
} from '../features/documents/topicFormatting';
import {
  getFarolSummaryForWeek,
  getProvaPaulistaFarol,
} from '../features/curriculum/provaPaulistaFarol';

export const CAMPINAS_BLOOM_ITEMS: ReadonlyArray<{ title: string; verbs: string }> = [
  {
    title: '1. Conhecimento/Memorizar: Verbos:',
    verbs: 'enumerar, definir, descrever, identificar, denominar, listar, nomear, combinar, realçar, apontar, relembrar, recordar, relacionar, reproduzir, solucionar, declarar, distinguir, rotular, memorizar, ordenar e reconhecer.',
  },
  {
    title: '2. Compreensão: Verbos:',
    verbs: 'alterar, construir, converter, decodificar, defender, definir, descrever, distinguir, discriminar, estimar, explicar, generalizar, dar exemplos, ilustrar, inferir, reformular, prever, reescrever, resolver, resumir, classificar, discutir, identificar, interpretar, reconhecer, redefinir, selecionar, situar e traduzir.',
  },
  {
    title: '3. Aplicação: Verbos:',
    verbs: 'aplicar, alterar, programar, demonstrar, desenvolver, descobrir, dramatizar, empregar, ilustrar, interpretar, manipular, modificar, operacionalizar, organizar, prever, preparar, produzir, relatar, resolver, transferir, usar, construir, esboçar, escolher, escrever, operar e praticar.',
  },
  {
    title: '4. Análise: Verbos:',
    verbs: 'analisar, reduzir, classificar, comparar, contrastar, determinar, deduzir, diagramar, distinguir, diferenciar, identificar, ilustrar, apontar, inferir, relacionar, selecionar, separar, subdividir, calcular, discriminar, examinar, experimentar, testar, esquematizar e questionar.',
  },
  {
    title: '5. Criar/Síntese: Verbos:',
    verbs: 'categorizar, combinar, compilar, compor, conceber, construir, criar, desenhar, elaborar, estabelecer, explicar, formular, generalizar, inventar, modificar, organizar, originar, planejar, propor, reorganizar, relacionar, revisar, reescrever, resumir, sistematizar, escrever, desenvolver, estruturar, montar e projetar.',
  },
  {
    title: '6. Avaliação: Verbos:',
    verbs: 'Avaliar, averiguar, escolher, comparar, concluir, contrastar, criticar, decidir, defender, discriminar, explicar, interpretar, justificar, relatar, resolver, resumir, apoiar, validar, escrever um review sobre, detectar, estimar, julgar e selecionar.',
  },
];

export const CAMPINAS_STRATEGIES_LEFT: ReadonlyArray<{ code: string; text: string }> = [
  { code: 'A-', text: 'Aula expositiva com discussão pautada no material digital;' },
  { code: 'B-', text: 'Aula de estudo dirigido pautada no recurso do material impresso;' },
  { code: 'C-', text: 'Estudo dirigido;' },
  { code: 'D-', text: 'Estudo de caso (análise criteriosa e minuciosa de uma situação)' },
  { code: 'E-', text: 'Aprendizagem baseada em problemas;' },
  { code: 'F-', text: 'Brainstorm (chuva de ideias)' },
  { code: 'G-', text: 'Mapa mental;' },
  { code: 'H-', text: 'Mapa conceitual;' },
  { code: 'I-', text: 'Gamificação;' },
];

export const CAMPINAS_STRATEGIES_RIGHT: ReadonlyArray<{ code: string; text: string }> = [
  { code: 'J-', text: 'Rotação por estações;' },
  { code: 'K-', text: 'Aula prática;' },
  { code: 'L-', text: 'Sala de aula invertida;' },
  { code: 'M-', text: 'Philips 66 (análise e discussão em grupo);' },
  { code: 'N-', text: 'Estudo do meio;' },
  { code: 'O-', text: 'Seminário;' },
  { code: 'P-', text: 'Construção de painel;' },
  { code: 'Q-', text: 'Dimensão lúdica e cultural (danças, brincadeiras, lutas e adaptações dos esportes tradicionais.)' },
  { code: 'R-', text: 'Outros (Especificar)' },
];

export const CAMPINAS_REFERENCES: ReadonlyArray<{ prefix: string; bold: string; suffix: string }> = [
  {
    prefix: 'BLOOM, B. S. et al. ',
    bold: 'Taxonomy of educational objectives',
    suffix: '. New York: David Mckay, 1956. 262 p.',
  },
  {
    prefix: 'FERRAZ, Ana Paula do C. M. e BELHOT, Renato V.. ',
    bold: 'Taxonomia de Bloom: revisão teórica e apresentação das adequações do instrumento para definição de objetivos instrucionais',
    suffix: '. Gest. Prod., São Carlos, v. 17, n. 2, p. 421-431, 2010.',
  },
];

export function getCampinasBimestreDateRange(bimestre: string, academicYear: AcademicYear = '2026'): string {
  if (academicYear === '2027') {
    return getCalendarBimestreDateRange(bimestre, '2027');
  }
  if (bimestre === '1º Bimestre') return '1º (02/02 a 10/04/2026)';
  if (bimestre === '2º Bimestre') return '2º (23/04 a 08/07/2026)';
  if (bimestre === '3º Bimestre') return '3º (24/07 a 02/10/2026)';
  return '4º (05/10 a 18/12/2026)';
}

export function getCampinasCalendarDatesLines(
  bimestre: string,
  academicYear: AcademicYear = '2026'
): { weeksLabel: string; lines: string[] } {
  const weeksLabel =
    academicYear === '2027'
      ? bimestre === '4º Bimestre'
        ? '12 semanas'
        : '11 semanas'
      : bimestre === '4º Bimestre'
      ? '11 semanas'
      : '10 semanas';

  if (academicYear === '2027') {
    if (bimestre === '1º Bimestre') {
      return {
        weeksLabel,
        lines: [
          '11 semanas (11/02/2027 a 23/04/2027)',
          'FERIADOS E PONTO FACULTATIVO: 26/03/2027 (Sexta-feira Santa); 21/04/2027 (Tiradentes)',
          'PROVA PAULISTA 1º BIMESTRE (Previsão): 05 a 09/04/2027',
          'RECUPERAÇÃO E CONSOLIDAÇÃO: 12 a 23/04/2027',
        ],
      };
    }
    if (bimestre === '2º Bimestre') {
      return {
        weeksLabel,
        lines: [
          '11 semanas (26/04/2027 a 06/07/2027)',
          'FERIADOS E PONTO FACULTATIVO: 01/05/2027 (Dia do Trabalho); 27/05/2027 (Corpus Christi)',
          'PROVA PAULISTA 2º BIMESTRE (Previsão): 21 a 25/06/2027',
          'RECUPERAÇÃO E FECHAMENTO: 28/06 a 06/07/2027',
        ],
      };
    }
    if (bimestre === '4º Bimestre') {
      return {
        weeksLabel,
        lines: [
          '12 semanas (06/10/2027 a 22/12/2027)',
          '12/10/2027 = Feriado Nacional (N. Sra. Aparecida)',
          '15/10/2027 = Feriado Escolar (Dia do Professor)',
          '02/11/2027 = Feriado Nacional (Finados)',
          '15/11/2027 = Feriado Nacional (Proclamação da República)',
          '22 a 26/11/2027 = Avaliações Externas / SARESP e Provão Paulista (Previsão)',
          '06 a 17/12/2027 = Recuperação Intensiva e Recuperação Final SEDUC',
          '20 a 22/12/2027 = Conselho de Classe Final e Encerramento do Ano Letivo (22/12/2027)',
        ],
      };
    }
    return {
      weeksLabel,
      lines: [
        '11 semanas (26/07/2027 a 05/10/2027)',
        'FERIADOS E PONTO FACULTATIVO: 07/09/2027 (Independência do Brasil)',
        'RECUPERAÇÃO E APROFUNDAMENTO: 26 a 30/07/2027',
        'PROVA PAULISTA 3º BIMESTRE (Previsão): 20 a 24/09/2027',
        'DEVOLUTIVA E FECHAMENTO: 27/09 a 05/10/2027',
      ],
    };
  }

  if (bimestre === '1º Bimestre') {
    return {
      weeksLabel,
      lines: [
        'FERIADOS E PONTO FACULTATIVO: 17/02/2026; 03/04/2026',
        'OMASP: 09 a 13/03/2026',
        'PROVA PAULISTA 1º BIMESTRE: 23 a 27/03/2026',
      ],
    };
  }
  if (bimestre === '2º Bimestre') {
    return {
      weeksLabel,
      lines: [
        'FERIADOS E PONTO FACULTATIVO: 01/05/2026; 04 e 05/06/2026; 09/07/2026',
        'OMASP: 18 a 22/05/2026',
        'PROVA PAULISTA 2º BIMESTRE: 15 a 19/06/2026',
      ],
    };
  }
  if (bimestre === '4º Bimestre') {
    return {
      weeksLabel,
      lines: [
        '11 semanas',
        'Datas:',
        '12/10 = Feriado Nacional',
        '13/10 = Catavento e Museu da Lingua Portuguesa (?) – Anos Finais',
        '15/10 = Feriado Escolar',
        '20/10 = Simulado Provão Paulista e ENEM (Para o Ensino Médio)',
        '23/10 = Jardim do Conhecimento/Feira',
        '29 (Linguagens e CN) e 30/10/2026 (Matemática e CH) = SARESP 9º ano (Impresso)',
        '02/11 = Feriado Nacional',
        '04 e 05/11/2026 = Provão Paulista Seriado 3ª serie',
        '10 e 11/11/2026 = Provão Paulista Seriado 2ª serie',
        '12 e 13/11/2026 = Provão Paulista Seriado 1ª serie',
        '18 (Linguagens e CN) e 19/11/2026 (Matemática e CH) = SARESP 6º ano (Digital)',
        '20/11 = Feriado Nacional',
        '26 (Linguagens e CN) e 27/11/2026 (Matemática e CH) = SARESP 7º ano (Digital)',
        '28/11 = Feriado Escolar Dia do Servidor Publico',
        '30/11 (Linguagens e CN) e 01/12/2026 (Matemática e CH) = SARESP 8º ano (Digital)',
        '02/12 e (Linguagens e CN) 03/12/2026 = Reposição SARESP',
        '07, 08 e 09/12 = Recuperação Semestral da SEDUC',
        '08/12 = Feriado Municipal',
      ],
    };
  }
  return {
    weeksLabel,
    lines: [
      'FERIADOS E PONTO FACULTATIVO: 07/09/2026',
      'RECUPERAÇÃO E APROFUNDAMENTO: 27 a 30/07/2026',
      'PROVA DE RECUPERAÇÃO: 03 a 07/08/2026',
      'OLISP: 24 a 28/08/2026',
      'PROVA PAULISTA 3º BIMESTRE: 21 a 25/09/2026',
    ],
  };
}

export function extractCampinasGlobalAndPriorityAEs(
  semanas: any[],
  segmento: string,
  componente: string,
  options: {
    hasDisplayOptions: boolean;
    showPriorityHighlights: boolean;
    includeSkillCodes: boolean;
  }
): {
  globalAEs: string[];
  priorityGlobalAEs: Set<string>;
  prioritySummaryMap: Map<string, { code: string; description: string; focus?: string }>;
  priorityWeeksCount: number;
} {
  const { hasDisplayOptions, showPriorityHighlights, includeSkillCodes } = options;
  const globalAEs: string[] = [];
  const priorityGlobalAEs = new Set<string>();
  const prioritySummaryMap = new Map<string, { code: string; description: string; focus?: string }>();
  let priorityWeeksCount = 0;

  semanas.forEach((s) => {
    if (hasDisplayOptions && s.prioritySummary && s.prioritySummary.lessonCount > 0) {
      priorityWeeksCount++;
    }
    if (s.ae) {
      const matches = String(s.ae).matchAll(/<li[^>]*>([\s\S]*?)<\/li>/g);
      for (const match of matches) {
        const rawInner = match[1];
        const isMarkedPriority = /Prioritária\s+(?:SARESP|Provão Paulista)/i.test(rawInner);
        const withoutBadge = hasDisplayOptions
          ? rawInner.replace(/<span[^>]*>★\s*Prioritária\s+(?:SARESP|Provão Paulista)<\/span>/gi, '')
          : rawInner;
        let text = withoutBadge
          .replace(/<[^>]*>/g, '')
          .replace(/sistematização\s+e\s+checagem\s+de\s+retenção\s+(dos|de)?\s*conteúdos\.?/gi, '')
          .replace(/como\s+o\s+ensino\s+(está\s+sendo|é)\s+aplicado[^\.\n;]*/gi, '')
          .replace(/\brevisão\b/gi, 'Síntese')
          .trim();
        if (hasDisplayOptions && !includeSkillCodes) {
          text = stripSkillCodesFromText(text);
        }
        if (
          text &&
          !globalAEs.includes(text) &&
          text !== 'Não se aplica' &&
          !text.toLowerCase().includes('nenhuma aprendizagem') &&
          !text.toLowerCase().includes('lembrar') &&
          !text.toLowerCase().includes('conforme detalhado')
        ) {
          globalAEs.push(text);
          if (hasDisplayOptions && isMarkedPriority) {
            priorityGlobalAEs.add(text);
          }
        } else if (hasDisplayOptions && text && isMarkedPriority) {
          priorityGlobalAEs.add(text);
        }
      }
    }
    if (s.lessons && Array.isArray(s.lessons)) {
      s.lessons.forEach((l: any) => {
        let text = (l.aprendizagem || l.habilidade || l.raw?.habilidadeTexto || '').trim();
        const priorityInfo = hasDisplayOptions ? analyzeLessonPriority(l, segmento, componente) : null;
        if (hasDisplayOptions && !includeSkillCodes) {
          text = stripSkillCodesFromText(text);
        }
        if (
          text &&
          !globalAEs.includes(text) &&
          text !== 'Não se aplica' &&
          !text.toLowerCase().includes('desenvolvimento e aplicação prática das habilidades essenciais') &&
          !text.toLowerCase().includes('nenhuma aprendizagem')
        ) {
          globalAEs.push(text);
        }
        if (hasDisplayOptions && priorityInfo) {
          if (text) priorityGlobalAEs.add(text);
          const desc = stripSkillCodesFromText(String(l.aprendizagem || l.titulo || '').trim());
          if (priorityInfo.codes.length > 0) {
            priorityInfo.codes.forEach((code) => {
              if (!prioritySummaryMap.has(code)) {
                prioritySummaryMap.set(code, { code, description: desc, focus: priorityInfo.focus });
              }
            });
          } else if (desc) {
            const key = desc.slice(0, 60).toLowerCase();
            if (!prioritySummaryMap.has(key)) {
              prioritySummaryMap.set(key, { code: '', description: desc, focus: priorityInfo.focus });
            }
          }
        }
      });
    }
  });

  if (hasDisplayOptions && showPriorityHighlights && prioritySummaryMap.size === 0) {
    priorityGlobalAEs.forEach((aeText) => {
      const key = aeText.slice(0, 60).toLowerCase();
      if (!prioritySummaryMap.has(key)) {
        prioritySummaryMap.set(key, { code: '', description: aeText });
      }
    });
  }

  return { globalAEs, priorityGlobalAEs, prioritySummaryMap, priorityWeeksCount };
}

function escapeHtml(value: unknown): string {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function getWeeksForBimestre(bimestre: string, year: AcademicYear = '2026') {
  if (year === '2027') {
    return getCalendarWeeksForBimestre(bimestre, '2027').map((w) => ({
      num: w.num,
      period: w.period,
      holiday: w.holiday || '',
    }));
  }
  if (bimestre === '1º Bimestre') {
    return [
      { num: 1, period: "02 a 06/02/2026", holiday: "" },
      { num: 2, period: "09 a 13/02/2026", holiday: "" },
      { num: 3, period: "16 a 20/02/2026", holiday: "Feriado: 17/02 - Carnaval" },
      { num: 4, period: "23 a 27/02/2026", holiday: "" },
      { num: 5, period: "02 a 06/03/2026", holiday: "" },
      { num: 6, period: "09 a 13/03/2026", holiday: "" },
      { num: 7, period: "16 a 20/03/2026", holiday: "" },
      { num: 8, period: "23 a 27/03/2026", holiday: "Revisão / Prova Paulista" },
      { num: 9, period: "30/03 a 03/04/2026", holiday: "Feriado: 03/04 - Sexta-feira Santa; Recuperação" },
      { num: 10, period: "06 a 10/04/2026", holiday: "Consolidação" }
    ];
  }
  if (bimestre === '2º Bimestre') {
    return [
      { num: 1, period: "22 a 30/04/2026", holiday: "Dia do Trabalho (01/05)" },
      { num: 2, period: "04 a 08/05/2026", holiday: "" },
      { num: 3, period: "11 a 15/05/2026", holiday: "" },
      { num: 4, period: "18 a 22/05/2026", holiday: "" },
      { num: 5, period: "25 a 29/05/2026", holiday: "" },
      { num: 6, period: "01 a 05/06/2026", holiday: "Feriado: 04/06 - Corpus Christi" },
      { num: 7, period: "08 a 12/06/2026", holiday: "" },
      { num: 8, period: "15 a 19/06/2026", holiday: "Prova Paulista" },
      { num: 9, period: "22 a 26/06/2026", holiday: "Recuperação" },
      { num: 10, period: "29/06 a 03/07/2026", holiday: "Consolidação" }
    ];
  }
  if (bimestre === '3º Bimestre') {
    return [
      { num: 1, period: "24 a 31/07/2026", holiday: "" },
      { num: 2, period: "03 a 07/08/2026", holiday: "" },
      { num: 3, period: "10 a 14/08/2026", holiday: "" },
      { num: 4, period: "17 a 21/08/2026", holiday: "" },
      { num: 5, period: "24 a 28/08/2026", holiday: "" },
      { num: 6, period: "31/08 a 04/09/2026", holiday: "" },
      { num: 7, period: "07 a 11/09/2026", holiday: "Feriado: 07/09 - Independência do Brasil" },
      { num: 8, period: "14 a 18/09/2026", holiday: "Revisão e Preparatório" },
      { num: 9, period: "21 a 25/09/2026", holiday: "PROVA PAULISTA 3º BIMESTRE" },
      { num: 10, period: "28/09 a 02/10/2026", holiday: "Consolidação e Devolutiva" }
    ];
  }
  // 4º Bimestre (Detalhamento oficial 2026 - 11 semanas)
  return [
    { num: 1, period: "05/10 a 09/10/2026", holiday: "" },
    { num: 2, period: "12/10 a 16/10/2026", holiday: "12/10 = Feriado Nacional | 13/10 = Catavento e Museu da Lingua Portuguesa (?) – Anos Finais | 15/10 = Feriado Escolar" },
    { num: 3, period: "19/10 a 23/10/2026", holiday: "20/10 = Simulado Provão Paulista e ENEM (Para o Ensino Médio) | 23/10 = Jardim do Conhecimento/Feira" },
    { num: 4, period: "26/10 a 30/10/2026", holiday: "29 (Linguagens e CN) e 30/10/2026 (Matemática e CH) = SARESP 9º ano (Impresso)" },
    { num: 5, period: "02/11 a 06/11/2026", holiday: "02/11 = Feriado Nacional | 04 e 05/11/2026 = Provão Paulista Seriado 3ª serie" },
    { num: 6, period: "09/11 a 13/11/2026", holiday: "10 e 11/11/2026 = Provão Paulista Seriado 2ª serie | 12 e 13/11/2026 = Provão Paulista Seriado 1ª serie" },
    { num: 7, period: "16/11 a 20/11/2026", holiday: "18 (Linguagens e CN) e 19/11/2026 (Matemática e CH) = SARESP 6º ano (Digital) | 20/11 = Feriado Nacional" },
    { num: 8, period: "23/11 a 27/11/2026", holiday: "26 (Linguagens e CN) e 27/11/2026 (Matemática e CH) = SARESP 7º ano (Digital) | 28/11 = Feriado Escolar Dia do Servidor Publico" },
    { num: 9, period: "30/11 a 04/12/2026", holiday: "30/11 (Linguagens e CN) e 01/12/2026 (Matemática e CH) = SARESP 8º ano (Digital) | 02/12 e (Linguagens e CN) 03/12/2026 = Reposição SARESP" },
    { num: 10, period: "07/12 a 11/12/2026", holiday: "07, 08 e 09/12 = Recuperação Semestral da SEDUC | 08/12 = Feriado Municipal" },
    { num: 11, period: "14/12 a 18/12/2026", holiday: "Conselho de Classe Final e Encerramento do Ano Letivo (18/12/2026)" }
  ];
}

export function getWeekPeriod(bimestre: string, weekIndex: number, year: AcademicYear = '2026') {
  const weeks = getWeeksForBimestre(bimestre, year);
  const w = weeks[weekIndex];
  if (!w) return '';
  if (w.holiday) {
    return `${w.period} | ${w.holiday}`;
  }
  return w.period;
}

export const getVerificationStrategy = (weekContentLower: string, estrategiaSelected: string, weekIndex: number): string => {
  if (weekContentLower.includes('exercício') || weekContentLower.includes('cálculo') || weekContentLower.includes('equação') || weekContentLower.includes('resolução') || weekContentLower.includes('problema') || weekContentLower.includes('quadro') || weekContentLower.includes('matemática') || weekContentLower.includes('fórmula')) {
    const list = [
      "Pedir que estudantes demonstrem procedimentos no quadro.",
      "Solicitar que os estudantes identifiquem e corrijam um erro proposital no exemplo.",
      "Promover checagem em duplas onde um estudante explica a resolução do problema ao outro."
    ];
    return list[weekIndex % list.length];
  }

  if (weekContentLower.includes('discussão') || weekContentLower.includes('debate') || weekContentLower.includes('conceito') || weekContentLower.includes('leitura') || weekContentLower.includes('texto') || weekContentLower.includes('análise') || weekContentLower.includes('teoria')) {
    const list = [
      "Fazer perguntas abertas que exijam explicação do raciocínio pelo estudante.",
      "Propor sínteses rápidas do que foi aprendido, por escrito ou oralmente.",
      "Pedir aos estudantes que formulem uma pergunta sobre a principal dúvida do tema abordado."
    ];
    return list[weekIndex % list.length];
  }

  if (weekContentLower.includes('grupo') || weekContentLower.includes('dupla') || weekContentLower.includes('prática') || weekContentLower.includes('oficina') || weekContentLower.includes('projeto') || weekContentLower.includes('estação') || estrategiaSelected.includes('Rotação') || estrategiaSelected.includes('grupo')) {
    const list = [
      "Circular pela sala observando produções e conversas.",
      "Promover checagem em duplas onde um estudante explica a resolução do problema ao outro.",
      "Aplicar um teste rápido de resposta única (exit ticket) para verificar a compreensão imediata."
    ];
    return list[weekIndex % list.length];
  }

  const defaultList = [
    "Fazer perguntas abertas que exijam explicação do raciocínio pelo estudante.",
    "Pedir que estudantes demonstrem procedimentos no quadro.",
    "Circular pela sala observando produções e conversas.",
    "Propor sínteses rápidas do que foi aprendido, por escrito ou oralmente.",
    "Solicitar que os estudantes identifiquem e corrijam um erro proposital no exemplo.",
    "Promover checagem em duplas onde um estudante explica a resolução do problema ao outro.",
    "Aplicar um teste rápido de resposta única (exit ticket) para verificar a compreensão imediata."
  ];

  return defaultList[weekIndex % defaultList.length];
};

export function sanitizeHtmlForExport(html: string): string {
  if (!html) return '';
  const safeHtml = sanitizePreviewHtml(html);
  return safeHtml
    .replace(/<button[^>]*class="[^"]*gemini-prompt-trigger[^"]*"[^>]*>[\s\S]*?<\/button>/gi, '<span style="float: right; font-size: 8.5pt; font-weight: bold; color: #166534; background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 2px 6px; border-radius: 4px;">🎁 Bônus: Prompt Gemini Incluído</span>')
    .replace(/<button[^>]*data-week-idx="[^"]*"[^>]*>[\s\S]*?<\/button>/gi, '<span style="float: right; font-size: 8.5pt; font-weight: bold; color: #166534; background-color: #f0fdf4; border: 1px solid #bbf7d0; padding: 2px 6px; border-radius: 4px;">🎁 Bônus: Prompt Gemini Incluído</span>');
}

/**
 * Standardized document builder for both "Modelo Oficial 1" and "Modelo Oficial 1 (Sequência Customizável)".
 * Ensures 100% exact parity in table structure, rows, columns, styles, borders and layout.
 */
export function buildDocumentHTML(
  escola: string,
  docente: string,
  segmento: string,
  componente: string,
  serie: string,
  bimestre: string,
  semanas: any[],
  _trabalhosDate?: string,
  _avaliacoesDate?: string,
  academicYear: AcademicYear = '2026',
  displayOptions?: PlanDisplayOptions,
  diretoria?: string
) {
  const hasDisplayOptions = displayOptions !== undefined;
  const showPriorityHighlights = hasDisplayOptions ? displayOptions.highlightPrioritySkills !== false : false;
  const includeSkillCodes = hasDisplayOptions ? displayOptions.includeSkillCodes !== false : true;
  const useTopicMarkers = hasDisplayOptions ? displayOptions.useTopicMarkersAndNumbering !== false : false;
  const showBloomReference = hasDisplayOptions ? displayOptions.showBloomReference !== false : true;
  const showStrategiesLegend = hasDisplayOptions ? displayOptions.showStrategiesLegend !== false : true;
  const showCalendarDates = hasDisplayOptions ? displayOptions.showCalendarDates !== false : true;
  const showReferences = hasDisplayOptions ? displayOptions.showReferences !== false : true;
  const showProvaPaulistaFarol = hasDisplayOptions ? displayOptions.showProvaPaulistaFarol !== false : false;

  const examName: PriorityExam = getPriorityExamForSegment(segmento);
  const farol = showProvaPaulistaFarol
    ? getProvaPaulistaFarol(componente, serie, bimestre, academicYear)
    : null;

  // Extract unique AEs for the global AEs block from week list and lessons
  const { globalAEs, priorityGlobalAEs, prioritySummaryMap, priorityWeeksCount } =
    extractCampinasGlobalAndPriorityAEs(semanas, segmento, componente, {
      hasDisplayOptions,
      showPriorityHighlights,
      includeSkillCodes,
    });

  const safeDiretoriaUpper = escapeHtml(String(diretoria || '').trim().toUpperCase());
  const safeEscolaUpper = escapeHtml(String(escola || '').trim().toUpperCase());
  const safeDocenteUpper = escapeHtml(String(docente || '').trim().toUpperCase());
  const safeSegmentoUpper = escapeHtml(String(segmento || '').toUpperCase());
  const safeComponenteUpper = escapeHtml(String(componente || '').toUpperCase());
  const safeSerieUpper = escapeHtml(String(serie || '').toUpperCase());
  const safeBimestreRange = escapeHtml(getCampinasBimestreDateRange(bimestre, academicYear));
  const safeAcademicYear = escapeHtml(academicYear);

  const tableRows = semanas.map((s, idx) => {
    const cleanConteudos = String(s.conteudos || '')
      .replace(/atividade\s+verificadora(\s+de\s+aprendizagem)?/gi, '')
      .replace(/Atividade\s+Verificadora(\s+de\s+Aprendizagem)?/gi, '')
      .replace(/<li[^>]*>\s*(?::\s*)?<\/li>/gi, '')
      .trim();

    const estrategiaVerificacaoTexto = s.estrategia_verificacao || getVerificationStrategy(cleanConteudos ? cleanConteudos.toLowerCase() : '', s.estrategia || '', idx);
    const safePeriodo = escapeHtml(s.periodo || '');
    const safeAulasEscopo = escapeHtml(s.aulas_escopo || '');
    const formatCell = (html: string, splitSemi = false) => {
      const sanitized = sanitizePreviewHtml(html);
      return hasDisplayOptions
        ? applyTopicFormattingToCellHtml(sanitized, useTopicMarkers, splitSemi)
        : sanitized;
    };
    const safeAeHtml = formatCell(
      hasDisplayOptions && !includeSkillCodes ? stripSkillCodesFromText(String(s.ae || '')) : String(s.ae || ''),
      true
    );
    const safeBloomHtml = formatCell(
      hasDisplayOptions && !includeSkillCodes
        ? stripSkillCodesFromText(String(s.acoes_bloom || ''))
        : String(s.acoes_bloom || ''),
      true
    );
    const safeConteudosHtml = formatCell(cleanConteudos || '', true);
    const safeEstrategiaHtml = formatCell(String(s.estrategia || ''), false);
    const safeVerificacao = escapeHtml(estrategiaVerificacaoTexto);
    const weekFarol = farol ? getFarolSummaryForWeek(farol, s.lessons) : null;
    const farolFooterHtml = weekFarol
      ? `<div style="margin-top: 4pt; padding: 3pt 4pt; background-color: #EFF6FF; border-left: 2.5px solid #1D4ED8; font-size: 9pt; color: #1E3A8A; line-height: 1.2;"><strong>Farol Prova Paulista:</strong> ${escapeHtml(weekFarol.shortText)}</div>`
      : '';
    const safeAvaliacaoHtml = formatCell(String(s.avaliacao || ''), false) + farolFooterHtml;

    // Standard official 2-column table template
    return `
      <!-- Week Table -->
      <table border="1" width="100%" style="width: 100%; border-collapse: collapse; margin-top: 12pt; margin-bottom: 12pt; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; color: black; border: 1pt solid black; table-layout: fixed; mso-table-layout-alt: fixed; mso-table-lspace: 0pt; mso-table-rspace: 0pt; page-break-inside: avoid; line-height: 1.2;">
        <colgroup>
          <col width="50%" style="width: 50%;">
          <col width="50%" style="width: 50%;">
        </colgroup>
        <tbody>
          <!-- Row 1: Plano de Aula -->
          <tr>
            <td colspan="2" width="100%" style="border: 1pt solid black; padding: 5pt 8pt; background-color: #00b0f0; color: black; font-weight: bold; font-size: 11pt; line-height: 1.15; text-align: center; width: 100%;">
              <strong>Plano de Aula</strong>
            </td>
          </tr>
          <!-- Row 2: Período e Aula(s) material digital (fundo branco) -->
          <tr>
            <td width="50%" style="border: 1pt solid black; padding: 5pt 8pt; background-color: #ffffff; color: black; font-weight: bold; font-size: 11pt; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Período: ${safePeriodo}</strong>
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 5pt 8pt; background-color: #ffffff; color: black; font-weight: bold; font-size: 11pt; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Aula(s) material digital: ${safeAulasEscopo}</strong>
            </td>
          </tr>
          <!-- Black divider row -->
          <tr>
            <td width="50%" style="border: 1pt solid black; padding: 2pt; background-color: #000000; color: #000000; font-size: 1pt; line-height: 1pt; width: 50%;">&nbsp;</td>
            <td width="50%" style="border: 1pt solid black; padding: 2pt; background-color: #000000; color: #000000; font-size: 1pt; line-height: 1pt; width: 50%;">&nbsp;</td>
          </tr>
          <!-- Row 3 Headers: Aprendizagem Essencial (AE) & Ações Tax. Bloom -->
          <tr style="background-color: white;">
            <td width="50%" style="border: 1pt solid black; padding: 5pt; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Aprendizagem Essencial (AE)</strong> <span style="font-size: 11pt; margin-left: 2px;">⬇️</span>
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 5pt; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Ações Tax. Bloom / Habilidades priorizadas</strong> <span style="font-size: 11pt; margin-left: 2px;">⬇️</span>
            </td>
          </tr>
          <!-- Row 3 Content -->
          <tr>
            <td width="50%" style="border: 1pt solid black; padding: 6pt; vertical-align: top; text-align: justify; font-size: 11pt; line-height: 1.2; width: 50%; word-wrap: break-word;">
              ${safeAeHtml}
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 6pt; vertical-align: top; text-align: justify; font-size: 11pt; line-height: 1.2; width: 50%; word-wrap: break-word;">
              ${safeBloomHtml}
            </td>
          </tr>

          <!-- Row 4 Headers: Conteúdo & Metodologia/Estratégia -->
          <tr style="background-color: white;">
            <td width="50%" style="border: 1pt solid black; padding: 5pt; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Conteúdo</strong> <span style="font-size: 11pt; margin-left: 2px;">⬇️</span>
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 5pt; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Metodologia/Estratégia</strong> <span style="font-size: 11pt; margin-left: 2px;">⬇️</span>
            </td>
          </tr>
          <!-- Row 4 Content -->
          <tr>
            <td width="50%" style="border: 1pt solid black; padding: 6pt; vertical-align: top; text-align: justify; font-size: 11pt; line-height: 1.2; width: 50%; word-wrap: break-word;">
              ${safeConteudosHtml}
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 6pt; vertical-align: top; text-align: justify; font-size: 11pt; line-height: 1.2; width: 50%; word-wrap: break-word;">
              ${safeEstrategiaHtml}
            </td>
          </tr>

          <!-- Row 5 Headers: Estratégia de verificação / Parada Intencional & Avaliação -->
          <tr style="background-color: white;">
            <td width="50%" style="border: 1pt solid black; padding: 5pt; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Estratégia de verificação / Parada Intencional</strong> <span style="font-size: 11pt; margin-left: 2px;">⬇️</span>
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 5pt; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; width: 50%; word-wrap: break-word;">
              <strong>Avaliação</strong> <span style="font-size: 11pt; margin-left: 2px;">⬇️</span>
            </td>
          </tr>
          <!-- Row 5 Content -->
          <tr>
            <td width="50%" style="border: 1pt solid black; padding: 6pt; vertical-align: top; text-align: justify; font-size: 11pt; line-height: 1.2; width: 50%; word-wrap: break-word;">
              ${safeVerificacao}
            </td>
            <td width="50%" style="border: 1pt solid black; padding: 6pt; vertical-align: top; text-align: justify; font-size: 11pt; line-height: 1.2; width: 50%; word-wrap: break-word;">
              ${safeAvaliacaoHtml}
            </td>
          </tr>
        </tbody>
      </table>
    `;
  }).join('\n<p style="margin: 6pt 0 6pt 0; font-size: 1pt; line-height: 1pt; display: block; mso-line-height-rule: exactly;">&nbsp;</p>\n');

  return `
    <div style="font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; color: black; line-height: 1.2; max-width: 21cm; margin: 0 auto; box-sizing: border-box; text-align: justify;">
        <!-- Header Logo Block -->
        <table style="width: 100%; border-collapse: collapse; margin-bottom: 8pt; font-family: Cambria, Georgia, serif; border: none; font-size: 11pt; line-height: 1.15;">
          <tr>
            <td style="width: 160px; vertical-align: middle; border: none; padding: 0;">
              <div style="display: flex; align-items: center; gap: 8px;">
                <img src="${LOGO_SP_BASE64}" alt="Logo Governo SP" style="width: 150px; height: auto; display: block;" />
              </div>
            </td>
            <td style="vertical-align: middle; border: none; padding: 0; text-align: center;">
              <div style="font-size: 10pt; font-weight: bold; line-height: 1.15; text-transform: uppercase; color: black; font-family: Cambria, Georgia, serif;">
                SECRETARIA DE ESTADO DA EDUCAÇÃO DE SÃO PAULO
              </div>
              ${safeDiretoriaUpper ? `<div style="font-size: 8.5pt; color: black; line-height: 1.15; margin-top: 2pt; text-transform: uppercase; font-family: Cambria, Georgia, serif;">
                ${safeDiretoriaUpper}
              </div>` : ''}
              ${safeEscolaUpper ? `<div style="font-size: 10.5pt; font-weight: bold; line-height: 1.15; margin-top: 2pt; text-transform: uppercase; color: black; font-family: Cambria, Georgia, serif;">
                ${safeEscolaUpper}
              </div>` : ''}
            </td>
          </tr>
        </table>
        
        <!-- SP State Identity Accent Line (Dark Red) -->
        <div style="border-bottom: 2.5px solid #a31515; margin-bottom: 12pt; width: 100%;"></div>

        <!-- Identification Block (Yellow Theme #ffc000) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; font-family: Cambria, 'Cambria Math', Georgia, serif; font-size: 11pt; color: black; border: 1.5pt solid black; table-layout: fixed; background-color: #ffc000; line-height: 1.15;">
          <tbody>
            <tr>
              <td colspan="3" style="border: 1pt solid black; padding: 5pt; text-align: center; font-weight: bold; font-size: 11pt; background-color: #ffc000; color: black; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                ${safeEscolaUpper || '<strong>Unidade Escolar:</strong> &nbsp;'}
              </td>
            </tr>
            <tr>
              <td colspan="3" style="border: 1pt solid black; padding: 5pt; text-align: center; font-weight: bold; font-size: 11pt; background-color: #ffc000; color: black; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                PLANO DE ENSINO COM DESENVOLVIMENTO DO PLANO DE AULA
              </td>
            </tr>
            <tr>
              <td style="border: 1pt solid black; padding: 5pt; text-align: left; width: 50%; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                <strong>Curso:</strong> ${safeSegmentoUpper}
              </td>
              <td style="border: 1pt solid black; padding: 5pt; text-align: left; width: 50%; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;" colspan="2">
                <strong>Componente Curricular:</strong> ${safeComponenteUpper}
              </td>
            </tr>
            <tr>
              <td style="border: 1pt solid black; padding: 5pt; text-align: left; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                <strong>Docente:</strong> ${safeDocenteUpper || (hasDisplayOptions ? '&nbsp;' : 'DOCENTE RESPONSÁVEL')}
              </td>
              <td style="border: 1pt solid black; padding: 5pt; text-align: left; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                <strong>Ano Letivo:</strong> ${safeAcademicYear}
              </td>
              <td style="border: 1pt solid black; padding: 5pt; text-align: left; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                <strong>Bimestre:</strong> ${safeBimestreRange}
              </td>
            </tr>
            <tr>
              <td colspan="2" style="border: 1pt solid black; padding: 5pt; text-align: left; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                <strong>Ano/Série:</strong> ${safeSerieUpper}
              </td>
              <td style="border: 1pt solid black; padding: 5pt; text-align: left; background-color: #ffc000; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              </td>
            </tr>
            <tr>
              <td colspan="3" style="border: 1pt solid black; padding: 5pt; text-align: left; background-color: #ffc000; color: black; line-height: 1.25; font-size: 11pt; font-family: Cambria, 'Cambria Math', Georgia, serif;">
                ${hasDisplayOptions && !showCalendarDates ? (
                  `<strong>${escapeHtml(academicYear === '2027' ? (bimestre === '4º Bimestre' ? '12 semanas' : '11 semanas') : (bimestre === '4º Bimestre' ? '11 semanas' : '10 semanas'))}</strong>`
                ) : `<strong>Datas:</strong><br />
                ${academicYear === '2027' ? (
                  bimestre === '1º Bimestre' ? `
                  11 semanas (11/02/2027 a 23/04/2027)<br />
                  FERIADOS E PONTO FACULTATIVO: 26/03/2027 (Sexta-feira Santa); 21/04/2027 (Tiradentes)<br />
                  PROVA PAULISTA 1º BIMESTRE (Previsão): 05 a 09/04/2027<br />
                  RECUPERAÇÃO E CONSOLIDAÇÃO: 12 a 23/04/2027
                ` : bimestre === '2º Bimestre' ? `
                  11 semanas (26/04/2027 a 06/07/2027)<br />
                  FERIADOS E PONTO FACULTATIVO: 01/05/2027 (Dia do Trabalho); 27/05/2027 (Corpus Christi)<br />
                  PROVA PAULISTA 2º BIMESTRE (Previsão): 21 a 25/06/2027<br />
                  RECUPERAÇÃO E FECHAMENTO: 28/06 a 06/07/2027
                ` : bimestre === '4º Bimestre' ? `
                  12 semanas (06/10/2027 a 22/12/2027)<br />
                  12/10/2027 = Feriado Nacional (N. Sra. Aparecida)<br />
                  15/10/2027 = Feriado Escolar (Dia do Professor)<br />
                  02/11/2027 = Feriado Nacional (Finados)<br />
                  15/11/2027 = Feriado Nacional (Proclamação da República)<br />
                  22 a 26/11/2027 = Avaliações Externas / SARESP e Provão Paulista (Previsão)<br />
                  06 a 17/12/2027 = Recuperação Intensiva e Recuperação Final SEDUC<br />
                  20 a 22/12/2027 = Conselho de Classe Final e Encerramento do Ano Letivo (22/12/2027)
                ` : `
                  11 semanas (26/07/2027 a 05/10/2027)<br />
                  FERIADOS E PONTO FACULTATIVO: 07/09/2027 (Independência do Brasil)<br />
                  RECUPERAÇÃO E APROFUNDAMENTO: 26 a 30/07/2027<br />
                  PROVA PAULISTA 3º BIMESTRE (Previsão): 20 a 24/09/2027<br />
                  DEVOLUTIVA E FECHAMENTO: 27/09 a 05/10/2027
                `
                ) : (bimestre === '1º Bimestre' ? `
                  FERIADOS E PONTO FACULTATIVO: 17/02/2026; 03/04/2026<br />
                  OMASP: 09 a 13/03/2026<br />
                  PROVA PAULISTA 1º BIMESTRE: 23 a 27/03/2026
                ` : bimestre === '2º Bimestre' ? `
                  FERIADOS E PONTO FACULTATIVO: 01/05/2026; 04 e 05/06/2026; 09/07/2026<br />
                  OMASP: 18 a 22/05/2026<br />
                  PROVA PAULISTA 2º BIMESTRE: 15 a 19/06/2026
                ` : bimestre === '4º Bimestre' ? `
                  11 semanas<br />
                  <strong>Datas:</strong><br />
                  12/10 = Feriado Nacional<br />
                  13/10 = Catavento e Museu da Lingua Portuguesa (?) – Anos Finais<br />
                  15/10 = Feriado Escolar<br />
                  20/10 = Simulado Provão Paulista e ENEM (Para o Ensino Médio)<br />
                  23/10 = Jardim do Conhecimento/Feira<br />
                  29 (Linguagens e CN) e 30/10/2026 (Matemática e CH) = SARESP 9º ano (Impresso)<br />
                  02/11 = Feriado Nacional<br />
                  04 e 05/11/2026 = Provão Paulista Seriado 3ª serie<br />
                  10 e 11/11/2026 = Provão Paulista Seriado 2ª serie<br />
                  12 e 13/11/2026 = Provão Paulista Seriado 1ª serie<br />
                  18 (Linguagens e CN) e 19/11/2026 (Matemática e CH) = SARESP 6º ano (Digital)<br />
                  20/11 = Feriado Nacional<br />
                  26 (Linguagens e CN) e 27/11/2026 (Matemática e CH) = SARESP 7º ano (Digital)<br />
                  28/11 = Feriado Escolar Dia do Servidor Publico<br />
                  30/11 (Linguagens e CN) e 01/12/2026 (Matemática e CH) = SARESP 8º ano (Digital)<br />
                  02/12 e (Linguagens e CN) 03/12/2026 = Reposição SARESP<br />
                  07, 08 e 09/12 = Recuperação Semestral da SEDUC<br />
                  08/12 = Feriado Municipal
                ` : `
                  FERIADOS E PONTO FACULTATIVO: 07/09/2026<br />
                  RECUPERAÇÃO E APROFUNDAMENTO: 27 a 30/07/2026<br />
                  PROVA DE RECUPERAÇÃO: 03 a 07/08/2026<br />
                  OLISP: 24 a 28/08/2026<br />
                  PROVA PAULISTA 3º BIMESTRE: 21 a 25/09/2026
                `)}`}
              </td>
            </tr>
          </tbody>
        </table>

        <!-- Section 1: PLANO DE ENSINO (Cyan #00b0f0) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-top: 12pt; margin-bottom: 6pt; border: 1pt solid black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #00b0f0; border: 1pt solid black; padding: 5pt; text-align: center; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              PLANO DE ENSINO – BASE GUIA PRIORIZADO
            </td>
          </tr>
        </table>

        <!-- Global Aprendizagens Essenciais Block -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; border: 1pt solid black; font-size: 11pt; line-height: 1.2; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="border: 1pt solid black; padding: 6pt; vertical-align: top;">
              <strong style="color: #002060; font-size: 11pt; display: block; margin-bottom: 4pt;">APRENDIZAGENS ESSENCIAIS (AE) DO BIMESTRE:</strong>
              ${globalAEs.length > 0 ? (hasDisplayOptions ? formatTopicListHtml(
                globalAEs.map((ae) => {
                  const isPriority = showPriorityHighlights && priorityGlobalAEs.has(ae);
                  const badgeLabel = examName === 'Provão Paulista' ? '★ Provão Paulista' : '★ SARESP';
                  return {
                    html: escapeHtml(ae),
                    isPriority,
                    priorityBadgeHtml: isPriority
                      ? `<span style="display: inline-block; background-color: #FEF3C7; color: #92400E; border: 1px solid #F59E0B; border-radius: 3px; padding: 0 4pt; font-size: 8.5pt; font-weight: bold; margin-right: 4pt;">${badgeLabel}</span> `
                      : undefined,
                  };
                }),
                useTopicMarkers,
                { listMargin: '0', itemMarginBottomPt: 4 }
              ) : `<ul style="margin: 0; padding-left: 15pt;">` + globalAEs.map(ae => `<li style="margin-bottom: 3pt; text-align: justify;">${escapeHtml(ae)}</li>`).join('') + `</ul>`) : '<p style="margin: 0;">Conforme detalhado no cronograma semanal.</p>'}
            </td>
          </tr>
        </table>
${hasDisplayOptions && showPriorityHighlights && prioritySummaryMap.size > 0 ? `
        <!-- Priority Skills Summary Box (SARESP / Provão Paulista) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-top: 8pt; margin-bottom: 0pt; border: 1pt solid #D97706; font-size: 10.5pt; line-height: 1.2; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #FEF3C7; border: 1pt solid #D97706; padding: 5pt 8pt; text-align: left; font-weight: bold; font-size: 10.5pt; color: #78350F; text-transform: uppercase;">
              ★ ${examName === 'Provão Paulista'
                ? 'HABILIDADES PRIORITÁRIAS PARA O PROVÃO PAULISTA / ENEM (ENSINO MÉDIO)'
                : 'HABILIDADES PRIORITÁRIAS PARA O SARESP (ANOS FINAIS)'}
            </td>
          </tr>
        </table>
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; border: 1pt solid #D97706; border-top: none; font-size: 10pt; line-height: 1.25; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="border: 1pt solid #D97706; padding: 6pt 8pt; background-color: #FFFBEB; color: #1F2937; vertical-align: top;">
              <p style="margin: 0 0 5pt 0; color: #78350F; font-size: 9.5pt;"><strong>Resumo do bimestre:</strong> ${prioritySummaryMap.size} habilidade(s) prioritária(s) identificada(s) nos planos oficiais${priorityWeeksCount > 0 ? ` · presente(s) em ${priorityWeeksCount} semana(s)` : ''}.</p>
              ${formatTopicListHtml(
                Array.from(prioritySummaryMap.values()).map((item) => {
                  const codePrefix = includeSkillCodes && item.code ? `<strong>${escapeHtml(item.code)}</strong>: ` : '';
                  const text = escapeHtml(item.description || item.focus || '');
                  const focusSuffix = item.focus && item.description && item.description !== item.focus
                    ? ` <span style="color: #92400E;">(${escapeHtml(item.focus)})</span>`
                    : '';
                  return { html: `${codePrefix}${text}${focusSuffix}` };
                }),
                useTopicMarkers,
                { listMargin: '0', itemMarginBottomPt: 3 }
              )}
            </td>
          </tr>
        </table>
` : ''}${farol ? `
        <!-- Farol da Prova Paulista (Official SEDUC-SP) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-top: 8pt; margin-bottom: 0pt; border: 1pt solid #1E3A8A; font-size: 10.5pt; line-height: 1.2; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #1E3A8A; border: 1pt solid #1E3A8A; padding: 5pt 8pt; text-align: left; font-weight: bold; font-size: 10.5pt; color: #FFFFFF; text-transform: uppercase;">
              FAROL DA PROVA PAULISTA – ${escapeHtml(farol.disciplina.toUpperCase())} · ${escapeHtml(farol.serie.toUpperCase())} · ${escapeHtml(farol.bimestre.toUpperCase())} (${farol.totalQuestoes} QUESTÕES)
            </td>
          </tr>
        </table>
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; border: 1pt solid #1D4ED8; border-top: none; font-size: 9.5pt; line-height: 1.25; font-family: Cambria, 'Cambria Math', Georgia, serif; table-layout: fixed;">
          <colgroup>
            <col width="15%" style="width: 15%;">
            <col width="35%" style="width: 35%;">
            <col width="50%" style="width: 50%;">
          </colgroup>
          <thead>
            <tr>
              <td colspan="3" style="background-color: #EFF6FF; border: 1pt solid #1D4ED8; padding: 4pt 6pt; color: #1E3A8A; font-size: 9pt;">
                <strong>Alinhamento:</strong> ${escapeHtml(farol.alinhamentoExame)}. Priorize as Aprendizagens Essenciais com maior número de questões e verifique as aulas indicadas antes da aplicação${academicYear !== '2027' ? ' (Referência: Guia Oficial SEDUC-SP 2027)' : ''}.
              </td>
            </tr>
            <tr style="background-color: #DBEAFE;">
              <th style="border: 1pt solid #1D4ED8; padding: 4pt 6pt; text-align: center; font-weight: bold; color: #1E3A8A; font-size: 9pt;">AE / Peso</th>
              <th style="border: 1pt solid #1D4ED8; padding: 4pt 6pt; text-align: left; font-weight: bold; color: #1E3A8A; font-size: 9pt;">Aprendizagem Essencial e Descritores</th>
              <th style="border: 1pt solid #1D4ED8; padding: 4pt 6pt; text-align: left; font-weight: bold; color: #1E3A8A; font-size: 9pt;">Conteúdos Avaliados e Aulas</th>
            </tr>
          </thead>
          <tbody>
            ${farol.blocos.map((bloco) => {
              const qLabel = bloco.questoes === 1 ? '1 questão' : `${bloco.questoes} questões`;
              const descritoresHtml = includeSkillCodes && bloco.descritores.length > 0
                ? `<div style="margin-top: 4pt;">${bloco.descritores.map((d) => `<span style="display: inline-block; background-color: #DBEAFE; color: #1E3A8A; border: 1px solid #93C5FD; border-radius: 2px; padding: 0 3pt; font-size: 8pt; font-weight: bold; margin-right: 3pt;">${escapeHtml(d)}</span>`).join('')}</div>`
                : '';
              const conteudosHtml = formatTopicListHtml(
                bloco.conteudos.map((c) => {
                  const aulaPrefix = c.lessonNums.length === 1 ? 'Aula' : 'Aulas';
                  return {
                    html: `${escapeHtml(c.conteudoAvaliado)} <strong>(${aulaPrefix} ${escapeHtml(c.aulas)})</strong>`,
                  };
                }),
                useTopicMarkers,
                { listMargin: '0', itemMarginBottomPt: 2 }
              );
              return `<tr>
              <td style="border: 1pt solid #1D4ED8; padding: 5pt; text-align: center; vertical-align: top; background-color: #EFF6FF; color: #1E3A8A; font-size: 9.5pt;">
                <strong>${escapeHtml(bloco.aeCode)}</strong><br />
                <span style="font-size: 8.5pt;">${qLabel}</span>
              </td>
              <td style="border: 1pt solid #1D4ED8; padding: 5pt 6pt; vertical-align: top; text-align: justify; color: #1F2937; font-size: 9pt;">
                ${escapeHtml(bloco.descricao)}${descritoresHtml}
              </td>
              <td style="border: 1pt solid #1D4ED8; padding: 5pt 6pt; vertical-align: top; text-align: justify; color: #1F2937; font-size: 9pt;">
                ${conteudosHtml}
              </td>
            </tr>`;
            }).join('')}
          </tbody>
        </table>
` : ''}${showBloomReference ? `
        <!-- Section: Taxonomia de Bloom (Cyan #00b0f0) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-top: 12pt; margin-bottom: 0pt; border: 1pt solid black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #00b0f0; border: 1pt solid black; padding: 5pt; text-align: left; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              Taxonomia de Bloom
            </td>
          </tr>
        </table>
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; border: 1pt solid black; border-top: none; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="border: 1pt solid black; padding: 8pt 6pt; text-align: justify; background-color: white; font-size: 11pt; line-height: 1.15; color: black; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              <p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>1. Conhecimento/Memorizar: Verbos:</strong> enumerar, definir, descrever, identificar, denominar, listar, nomear, combinar, realçar, apontar, relembrar, recordar, relacionar, reproduzir, solucionar, declarar, distinguir, rotular, memorizar, ordenar e reconhecer.</p>
              <p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>2. Compreensão: Verbos:</strong> alterar, construir, converter, decodificar, defender, definir, descrever, distinguir, discriminar, estimar, explicar, generalizar, dar exemplos, ilustrar, inferir, reformular, prever, reescrever, resolver, resumir, classificar, discutir, identificar, interpretar, reconhecer, redefinir, selecionar, situar e traduzir.</p>
              <p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>3. Aplicação: Verbos:</strong> aplicar, alterar, programar, demonstrar, desenvolver, descobrir, dramatizar, empregar, ilustrar, interpretar, manipular, modificar, operacionalizar, organizar, prever, preparar, produzir, relatar, resolver, transferir, usar, construir, esboçar, escolher, escrever, operar e praticar.</p>
              <p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>4. Análise: Verbos:</strong> analisar, reduzir, classificar, comparar, contrastar, determinar, deduzir, diagramar, distinguir, diferenciar, identificar, ilustrar, apontar, inferir, relacionar, selecionar, separar, subdividir, calcular, discriminar, examinar, experimentar, testar, esquematizar e questionar.</p>
              <p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>5. Criar/Síntese: Verbos:</strong> categorizar, combinar, compilar, compor, conceber, construir, criar, desenhar, elaborar, estabelecer, explicar, formular, generalizar, inventar, modificar, organizar, originar, planejar, propor, reorganizar, relacionar, revisar, reescrever, resumir, sistematizar, escrever, desenvolver, estruturar, montar e projetar.</p>
              <p style="margin: 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>6. Avaliação: Verbos:</strong> Avaliar, averiguar, escolher, comparar, concluir, contrastar, criticar, decidir, defender, discriminar, explicar, interpretar, justificar, relatar, resolver, resumir, apoiar, validar, escrever um review sobre, detectar, estimar, julgar e selecionar.</p>
            </td>
          </tr>
        </table>
` : ''}${showStrategiesLegend ? `
        <!-- Section: ESTRATÉGIA/METODOLOGIAS (Cyan #00b0f0) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 0pt; border: 1pt solid black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #00b0f0; border: 1pt solid black; padding: 5pt; text-align: left; font-weight: bold; font-size: 11pt; color: black; text-transform: uppercase; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              ESTRATÉGIA/METODOLOGIAS
            </td>
          </tr>
        </table>
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; border: 1pt solid black; border-top: none; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="width: 50%; border: 1pt solid black; padding: 8pt 6pt; vertical-align: top; text-align: justify; background-color: white; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>A-</strong> Aula expositiva com discussão pautada no material digital;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>B-</strong> Aula de estudo dirigido pautada no recurso do material impresso;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>C-</strong> Estudo dirigido;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>D-</strong> Estudo de caso (análise criteriosa e minuciosa de uma situação)</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>E-</strong> Aprendizagem baseada em problemas;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>F-</strong> Brainstorm (chuva de ideias)</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>G-</strong> Mapa mental;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>H-</strong> Mapa conceitual;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>I-</strong> Gamificação;</p>
            </td>
            <td style="width: 50%; border: 1pt solid black; padding: 8pt 6pt; vertical-align: top; text-align: justify; background-color: white; color: black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>J-</strong> Rotação por estações;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>K-</strong> Aula prática;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>L-</strong> Sala de aula invertida;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>M-</strong> Philips 66 (análise e discussão em grupo);</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>N-</strong> Estudo do meio;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>O-</strong> Seminário;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>P-</strong> Construção de painel;</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>Q-</strong> Dimensão lúdica e cultural (danças, brincadeiras, lutas e adaptações dos esportes tradicionais.)</p>
              <p style="margin: 0 0 4pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;"><strong>R-</strong> Outros (Especificar)</p>
            </td>
          </tr>
        </table>
` : ''}
        <!-- Section 2: PLANO DE AULA SEMANAL (Cyan #00b0f0) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-top: 12pt; margin-bottom: 12pt; border: 1pt solid black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #00b0f0; border: 1pt solid black; padding: 5pt; text-align: center; font-weight: bold; font-size: 11pt; color: black; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              PLANO DE AULA SEMANAL
            </td>
          </tr>
        </table>

        <!-- Weekly Tables List -->
        ${tableRows}
${showReferences ? `
        <!-- Section 5: Referências (Yellow #ffc000) -->
        <table border="1" style="width: 100%; border-collapse: collapse; margin-top: 12pt; margin-bottom: 0pt; border: 1pt solid black; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="background-color: #ffc000; border: 1pt solid black; padding: 5pt; text-align: left; font-weight: bold; font-size: 11pt; color: black; text-transform: uppercase; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              REFERÊNCIAS
            </td>
          </tr>
        </table>
        <table border="1" style="width: 100%; border-collapse: collapse; margin-bottom: 12pt; border: 1pt solid black; border-top: none; font-size: 11pt; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">
          <tr>
            <td style="border: 1pt solid black; padding: 8pt 6pt; text-align: justify; background-color: white; font-size: 11pt; line-height: 1.15; color: black; font-family: Cambria, 'Cambria Math', Georgia, serif;">
              <p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">BLOOM, B. S. et al. <strong>Taxonomy of educational objectives</strong>. New York: David Mckay, 1956. 262 p.</p>
              <p style="margin: 0; text-align: justify; line-height: 1.15; font-family: Cambria, 'Cambria Math', Georgia, serif;">FERRAZ, Ana Paula do C. M. e BELHOT, Renato V.. <strong>Taxonomia de Bloom: revisão teórica e apresentação das adequações do instrumento para definição de objetivos instrucionais</strong>. Gest. Prod., São Carlos, v. 17, n. 2, p. 421-431, 2010.</p>
            </td>
          </tr>
        </table>` : ''}
    </div>
  `;
}

export { buildAvaEfapeDocumentHTML } from '../data/subjectMappings';
