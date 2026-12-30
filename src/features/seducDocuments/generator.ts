import { LOGO_SP_BASE64 } from '../../data/logoSp';
import { getBimestreDateRange } from '../calendar/academicCalendar';
import {
  analyzeLessonPriority,
  stripSkillCodesFromText,
} from '../curriculum/prioritySkills';
import { getWeeksForBimestre } from '../../lib/documentGenerator';
import { DocBlock, DocTableRow, DocumentModel } from '../documents/model/DocumentModel';
import { NativeDocxRenderer } from '../documents/renderer/NativeDocxRenderer';
import { OFFICIAL_RECOVERY_DATA_2026 } from '../../data/recoveryData2026';
import { CurriculumItem, PriorityExam } from '../../types';
import { buildAlignmentDiagnosis, inferSegmentFromGrade } from './scopeCatalog';
import {
  ALL_SEDUC_DOCUMENT_TYPES,
  GeneratedSeducDocument,
  GeneratedSeducSection,
  SEDUC_DOCUMENT_META,
  ScopeAlignmentDiagnosis,
  SeducDocumentGenerationInput,
  SeducDocumentType,
  SeducGenerationBundle,
} from './types';

function escapeHtml(value: unknown): string {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanSkillText(raw: string, includeCodes: boolean): string {
  const txt = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!txt) return '';
  if (includeCodes) return txt;
  return stripSkillCodesFromText(txt);
}

function formatLessonSkill(
  lesson: CurriculumItem,
  segment: string,
  subject: string,
  includeCodes: boolean,
  highlightPriority: boolean,
  priorityExam: PriorityExam
): string {
  const hab = cleanSkillText(String(lesson.habilidade || ''), includeCodes);
  const apr = cleanSkillText(String(lesson.aprendizagem || ''), includeCodes);
  let combined = '';
  if (hab && apr && !apr.toLowerCase().includes(hab.toLowerCase())) {
    combined = `${hab} - ${apr}`;
  } else {
    combined = apr || hab || cleanSkillText(String(lesson.objetivos || ''), includeCodes);
  }
  if (!includeCodes) {
    combined = stripSkillCodesFromText(combined);
  }
  if (!combined) {
    combined = `Desenvolvimento curricular de ${lesson.titulo || subject}`;
  }
  if (highlightPriority) {
    const info = analyzeLessonPriority(lesson, segment, subject);
    if (info) {
      combined = `[Prioritária ${priorityExam}] ${combined}`;
    }
  }
  return combined;
}

function getSuggestedBarriersStrategy(barrier: string): { strategy: string; resource: string } {
  const lower = barrier
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  if (lower.includes('texto') || lower.includes('leitura') || lower.includes('extenso')) {
    return {
      strategy: 'Segmentar textos em parágrafos curtos, destacar palavras-chave e realizar leitura compartilhada guiada.',
      resource: 'Fonte ampliada, marca-texto, glossário visual e áudio de apoio.',
    };
  }
  if (lower.includes('comando') || lower.includes('enunciado') || lower.includes('multiplo')) {
    return {
      strategy: 'Dividir cada atividade em passos numerados de comando único com checagem rápida entre etapas.',
      resource: 'Roteiro passo a passo, checklist visual e exemplos resolvidos.',
    };
  }
  if (lower.includes('atencao') || lower.includes('foco') || lower.includes('tdah')) {
    return {
      strategy: 'Alternar explicações breves (até 10 min) com práticas curtas e metas visíveis de tempo.',
      resource: 'Cronômetro visual, carteira próxima à mediação e pausas planejadas.',
    };
  }
  if (lower.includes('visual') || lower.includes('visao') || lower.includes('enxerg')) {
    return {
      strategy: 'Assegurar alto contraste, descrição verbal de imagens/gráficos e leitura oral de registros na lousa.',
      resource: 'Material ampliado, esquemas táteis e leitor de tela.',
    };
  }
  if (lower.includes('calcul') || lower.includes('matematica') || lower.includes('numero')) {
    return {
      strategy: 'Apoiar abstrações com representações concretas, tabelas organizadoras e validação em etapas.',
      resource: 'Material manipulável, quadro de ordens e calculadora de apoio quando pertinente.',
    };
  }
  if (lower.includes('escrita') || lower.includes('motora') || lower.includes('copia')) {
    return {
      strategy: 'Reduzir cópia extensa e oferecer alternativas de registro (oral, esquemas, múltipla escolha ou digitação).',
      resource: 'Folha impressa estruturada, pauta ampliada e recursos digitais de digitação.',
    };
  }
  return {
    strategy: 'Aplicar flexibilização DUA com múltiplos meios de apresentação, engajamento e expressão da aprendizagem.',
    resource: 'Apoio visual, exemplos contextualizados, tutoria entre pares e mediação docente individualizada.',
  };
}

function parseBarriersList(rawBarreiras?: string, fallbackDetected: string[] = []): string[] {
  const fromInput = (rawBarreiras || '')
    .split(/[;\n|•]+/)
    .map((b) => b.trim())
    .filter((b) => b.length >= 3);
  if (fromInput.length > 0) return fromInput;
  if (fallbackDetected.length > 0) return fallbackDetected;
  return [
    'Textos extensos sem apoio visual ou segmentação',
    'Enunciados com múltiplos comandos simultâneos',
    'Tempo insuficiente para processamento e revisão das atividades',
  ];
}

function lookupOfficialRecoveryHint(subject: string, grade: string, bimester: string): {
  habilidade: string;
  conteudo: string;
  revisaoAulas: string[];
} | null {
  const norm = (s: string) =>
    s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const sKey = Object.keys(OFFICIAL_RECOVERY_DATA_2026).find(
    (k) => norm(k).includes(norm(subject)) || norm(subject).includes(norm(k))
  );
  if (!sKey) return null;
  const gMap = OFFICIAL_RECOVERY_DATA_2026[sKey];
  const gKey = Object.keys(gMap).find(
    (k) => norm(k).includes(norm(grade)) || norm(grade).includes(norm(k))
  );
  if (!gKey) return null;
  const bMap = gMap[gKey];
  const bimNum = bimester.match(/[1-4]/)?.[0] || '1';
  const bKey = Object.keys(bMap).find((k) => norm(k).includes(bimNum)) || Object.keys(bMap)[0];
  const list = bKey ? bMap[bKey] : [];
  if (!list || list.length === 0) return null;
  const first = list[0];
  return {
    habilidade: first.habilidade || '',
    conteudo: first.conteudo || '',
    revisaoAulas: Array.isArray(first.revisaoAulas) ? first.revisaoAulas : [],
  };
}

function buildLessonChunks(lessons: CurriculumItem[], count: number): CurriculumItem[][] {
  if (lessons.length === 0) return [];
  const safeCount = Math.max(1, Math.min(count, lessons.length));
  const chunks: CurriculumItem[][] = [];
  const base = Math.floor(lessons.length / safeCount);
  const extra = lessons.length % safeCount;
  let offset = 0;
  for (let i = 0; i < safeCount; i++) {
    const size = base + (i < extra ? 1 : 0);
    chunks.push(lessons.slice(offset, offset + size));
    offset += size;
  }
  return chunks;
}

function buildSectionsForType(
  type: SeducDocumentType,
  lessons: CurriculumItem[],
  diagnosis: ScopeAlignmentDiagnosis,
  input: SeducDocumentGenerationInput,
  periodRange: string,
  includeCodes: boolean,
  highlightPriority: boolean
): GeneratedSeducSection[] {
  const { subject, grade, bimester, segment, resolvedAcademicYear, priorityExam } = diagnosis;
  const escola = (input.escola || '').trim() || 'Unidade Escolar SEDUC-SP';
  const docente = (input.docente || '').trim() || 'Docente Responsável';
  const paee = (input.paee || '').trim() || 'Professor(a) Especialista PAEE';
  const extracted = input.extractedSource || null;
  const sourceExcerpt = extracted?.paragraphs
    .filter((p) => p.length > 35 && p.length < 320)
    .slice(0, 2)
    .join(' ');

  const priorityLessons = lessons.filter((l) => Boolean(analyzeLessonPriority(l, segment, subject)));
  const uniqueSkills = Array.from(
    new Set(
      lessons.map((l) => formatLessonSkill(l, segment, subject, includeCodes, highlightPriority, priorityExam))
    )
  ).filter(Boolean);

  const uniqueObjects = Array.from(
    new Set(
      lessons
        .map((l) => cleanSkillText(String(l.titulo || l.conteudo || ''), includeCodes))
        .filter(Boolean)
    )
  );

  const sections: GeneratedSeducSection[] = [];

  if (type === 'guia-aprendizagem-pei') {
    sections.push({
      heading: '1. Identificação do Guia de Aprendizagem (PEI)',
      table: {
        headers: ['Campo', 'Informação'],
        rows: [
          ['Unidade Escolar', escola],
          ['Professor(a)', docente],
          ['Componente / Ano / Bimestre', `${subject} | ${grade} | ${bimester} (${resolvedAcademicYear})`],
          ['Período Letivo', periodRange],
          ['Aulas mapeadas no Escopo-Sequência', `${lessons.length} aula(s) (${priorityLessons.length} prioritária(s) ${priorityExam})`],
        ],
        colWidthsPercent: [35, 65],
      },
    });

    sections.push({
      heading: '2. Justificativa da Unidade',
      body: sourceExcerpt
        ? `Este Guia de Aprendizagem adapta os conteúdos do material de referência (${extracted?.fileName}) ao Escopo-Sequência oficial de ${subject} (${grade} - ${bimester}): "${sourceExcerpt}" O percurso busca fortalecer a autonomia estudantil, a leitura crítica e o domínio das habilidades estruturantes do bimestre.`
        : `No ${bimester} de ${resolvedAcademicYear}, os estudos de ${subject} no ${grade} articulam os objetos de conhecimento do Currículo Priorizado SEDUC-SP com situações práticas do cotidiano, apoiando a aprendizagem ativa, o protagonismo juvenil e a preparação para as avaliações externas (${priorityExam}).`,
    });

    sections.push({
      heading: highlightPriority
        ? `3. Objetivos e Habilidades Essenciais (Destaque ${priorityExam})`
        : '3. Objetivos e Habilidades Essenciais',
      bullets:
        uniqueSkills.length > 0
          ? uniqueSkills.slice(0, 14)
          : [`Consolidar os objetos de conhecimento previstos para ${subject} (${grade} - ${bimester}).`],
    });

    const contentChunks = buildLessonChunks(lessons, 4);
    sections.push({
      heading: '4. Objetos de Conhecimento e Conteúdos do Bimestre',
      table: {
        headers: ['Etapa', 'Aulas', 'Conteúdos Principais', 'Habilidade / Foco'],
        rows:
          contentChunks.length > 0
            ? contentChunks.map((chunk, idx) => {
                const aulaRange = chunk.map((l) => l.aula).filter(Boolean).join(', ');
                const titles = Array.from(new Set(chunk.map((l) => l.titulo || l.conteudo || '').filter(Boolean))).slice(0, 4).join('; ');
                const skills = Array.from(
                  new Set(chunk.map((l) => formatLessonSkill(l, segment, subject, includeCodes, highlightPriority, priorityExam)))
                ).slice(0, 2).join(' | ');
                return [`Bloco ${idx + 1}`, aulaRange || `Bloco ${idx + 1}`, titles, skills];
              })
            : [['Bloco 1', 'A definir', uniqueObjects.join('; ') || subject, `Currículo Priorizado ${resolvedAcademicYear}`]],
        colWidthsPercent: [12, 14, 38, 36],
      },
    });

    sections.push({
      heading: '5. Atividades Prévias, Autodidáticas e Didático-Cooperativas',
      bullets: [
        'Atividades prévias: levantamento de conhecimentos anteriores, leitura rápida de títulos/imagens e pergunta disparadora sobre o tema do bloco.',
        'Atividades autodidáticas: estudo dirigido no Material Digital e no Livro do Estudante, registros organizados no caderno e resolução autônoma de exercícios essenciais.',
        'Atividades didático-cooperativas: discussão em duplas, rotação por estações, correção compartilhada de estratégias e tutoria entre pares.',
        'Atividades complementares: aprofundamento dos descritores de maior impacto nas avaliações externas e produção de síntese visual (mapa mental ou tabela-resumo).',
      ],
    });

    sections.push({
      heading: '6. Temas Transversais, Competências Socioemocionais e Avaliação',
      bullets: [
        'Competências socioemocionais: autonomia, organização de rotina de estudos, persistência, empatia e colaboração.',
        'Temas transversais: cidadania, ética, pensamento crítico, cultura digital e sustentabilidade articulados ao componente.',
        'Critérios e instrumentos de avaliação: participação nas práticas, devolutiva dos exercícios, atividades verificadoras, registros no caderno e Prova Paulista.',
      ],
    });
  } else if (type === 'recomposicao') {
    const recoveryHint = lookupOfficialRecoveryHint(subject, grade, bimester);
    sections.push({
      heading: '1. Ancoragem Legal e Identificação',
      body: 'Elaborado em conformidade com a Resolução SEDUC 42/2024 (recuperação e aprofundamento das aprendizagens) e Resolução SEDUC 140/2025, com registro pedagógico na SED e acompanhamento contínuo das habilidades em defasagem.',
      table: {
        headers: ['Campo', 'Informação'],
        rows: [
          ['Unidade Escolar', escola],
          ['Docente', docente],
          ['Componente / Ano / Bimestre', `${subject} | ${grade} | ${bimester} (${resolvedAcademicYear})`],
          ['Avaliação Externa de Referência', priorityExam],
          ['Diagnóstico de Alinhamento', `${diagnosis.alignmentScore}% (${diagnosis.coveredPriorityCodes.length}/${Math.max(1, diagnosis.officialPriorityCodes.length)} prioridades cobertas)`],
        ],
        colWidthsPercent: [35, 65],
      },
    });

    const gapBullets: string[] = [];
    if (diagnosis.missingPriorityCodes.length > 0 && includeCodes) {
      gapBullets.push(`Habilidades prioritárias ${priorityExam} a reforçar: ${diagnosis.missingPriorityCodes.join(', ')}.`);
    }
    if (recoveryHint?.habilidade) {
      gapBullets.push(
        `Referência oficial de recuperação: ${cleanSkillText(recoveryHint.habilidade, includeCodes)}.`
      );
    }
    if (priorityLessons.length > 0) {
      priorityLessons.slice(0, 6).forEach((l) => {
        gapBullets.push(
          `Aula ${l.aula} (${l.titulo}): ${formatLessonSkill(l, segment, subject, includeCodes, highlightPriority, priorityExam)}`
        );
      });
    } else {
      lessons.slice(0, 6).forEach((l) => {
        gapBullets.push(
          `Aula ${l.aula} (${l.titulo}): ${formatLessonSkill(l, segment, subject, includeCodes, highlightPriority, priorityExam)}`
        );
      });
    }

    sections.push({
      heading: '2. Diagnóstico de Defasagens e Habilidades Prioritárias',
      bullets: gapBullets.length > 0 ? gapBullets : [`Retomada estruturada das habilidades essenciais de ${subject}.`],
    });

    const topicA = uniqueObjects[0] || subject;
    const topicB = uniqueObjects[1] || topicA;
    sections.push({
      heading: '3. Matriz Cognitiva de Intervenção (3 Grupos)',
      table: {
        headers: ['Grupo Cognitivo', 'Foco de Recomposição', 'Estratégia Docente'],
        rows: [
          [
            'Grupo 1: Identificar',
            `Reconhecer conceitos, termos e representações básicas de ${topicA}.`,
            'Exemplos guiados em pequenos passos, apoio visual e verificação oral imediata.',
          ],
          [
            'Grupo 2: Aplicar',
            `Aplicar procedimentos e resolver exercícios graduais sobre ${topicA} e ${topicB}.`,
            'Prática orientada em duplas, comparação de erros frequentes e devolutiva imediata.',
          ],
          [
            'Grupo 3: Analisar / Resolver',
            `Interpretar situações-problema complexas no padrão ${priorityExam}.`,
            'Aprendizagem baseada em problemas, justificativa de respostas e desafio de aprofundamento.',
          ],
        ],
        colWidthsPercent: [22, 42, 36],
      },
    });

    const recLessons = lessons.slice(0, 8);
    sections.push({
      heading: '4. Cronograma Sugerido de Recomposição',
      table: {
        headers: ['Encontro', 'Tema de Retomada', 'Metodologia Ativa', 'Verificação'],
        rows:
          recLessons.length > 0
            ? recLessons.map((l, idx) => [
                `Aula ${idx + 1}`,
                l.titulo || l.conteudo || subject,
                idx < 3
                  ? 'Ancoragem prática com exemplos resolvidos e trabalho em duplas.'
                  : idx < 6
                  ? 'Estudo dirigido com estações graduadas (básico, intermediário e desafio).'
                  : 'Simulado formativo e devolutiva coletiva comentada.',
                idx % 2 === 0 ? 'Checagem oral / quadro' : 'Exit ticket (questão rápida)',
              ])
            : [
                ['Aula 1', recoveryHint?.conteudo || topicA, 'Retomada diagnóstica e levantamento de dúvidas.', 'Exit ticket'],
                ['Aula 2', topicB, 'Prática guiada com devolutiva imediata.', 'Correção comentada'],
              ],
        colWidthsPercent: [14, 34, 34, 18],
      },
    });

    sections.push({
      heading: '5. Avaliação Formativa e Devolutiva',
      bullets: [
        'Aplicar verificação rápida antes e depois da sequência de recomposição para medir evolução por habilidade.',
        'Registrar evidências de avanço, agrupamentos flexíveis e intervenções realizadas no acompanhamento da turma.',
        'Orientar retomada individualizada para estudantes que ainda apresentarem defasagem após a intervenção coletiva.',
      ],
    });
  } else if (type === 'pei-colaborativo') {
    const perfil =
      (input.perfilEstudante || '').trim() ||
      'Estudante com potencial para aprender por meio de recursos visuais organizados, mediação direta, exemplos concretos e tarefas segmentadas.';
    const barriers = parseBarriersList(input.barreiras, extracted?.detectedBarriers || []);

    sections.push({
      heading: '1. Identificação da Equipe Colaborativa',
      table: {
        headers: ['Campo', 'Informação'],
        rows: [
          ['Unidade Escolar', escola],
          ['Professor(a) Regente', docente],
          ['Professor(a) Especialista PAEE', paee],
          ['Componente / Ano / Bimestre', `${subject} | ${grade} | ${bimester} (${resolvedAcademicYear})`],
          ['Período de Vigência', periodRange],
        ],
        colWidthsPercent: [35, 65],
      },
    });

    sections.push({
      heading: '2. Perfil, Interesses e Potencialidades do Estudante',
      body: perfil,
      bullets: [
        'Priorizar o protagonismo do estudante partindo de seus interesses e canais preferenciais de compreensão.',
        'Planejar em parceria contínua entre docente regente, especialista PAEE e coordenação pedagógica.',
      ],
    });

    sections.push({
      heading: '3. Barreiras Identificadas e Estratégias de Remoção (DUA)',
      table: {
        headers: ['Barreira Identificada', 'Estratégia DUA / Flexibilização', 'Recurso de Apoio'],
        rows: barriers.map((barrier) => {
          const sug = getSuggestedBarriersStrategy(barrier);
          return [barrier, sug.strategy, sug.resource];
        }),
        colWidthsPercent: [28, 42, 30],
      },
    });

    const flexLessons = lessons.slice(0, 8);
    sections.push({
      heading: highlightPriority
        ? `4. Matriz de Flexibilização Curricular do Bimestre (Foco ${priorityExam})`
        : '4. Matriz de Flexibilização Curricular do Bimestre',
      table: {
        headers: ['Aula / Objeto', 'Habilidade de Referência', 'Adaptação de Acesso / Atividade', 'Atuação Regente e PAEE'],
        rows:
          flexLessons.length > 0
            ? flexLessons.map((l) => [
                `Aula ${l.aula}: ${l.titulo || l.conteudo || ''}`,
                formatLessonSkill(l, segment, subject, includeCodes, highlightPriority, priorityExam),
                'Fragmentar em passos curtos, incluir apoio visual/esquema e reduzir sobrecarga textual mantendo o objetivo central.',
                `Regente conduz o conceito central; ${paee} apoia antecipação vocabular, mediação de enunciados e registro adaptado.`,
              ])
            : [
                [
                  `Conteúdos essenciais de ${subject}`,
                  `Habilidades do ${bimester} (${grade})`,
                  'Apoio visual, exemplos concretos e enunciados objetivos.',
                  `Planejamento conjunto entre ${docente} e ${paee}.`,
                ],
              ],
        colWidthsPercent: [24, 28, 26, 22],
      },
    });

    sections.push({
      heading: '5. Metas Bimestrais, Avaliação Adaptada e Validação',
      bullets: [
        'Meta principal: ampliar a autonomia e a participação efetiva do estudante nas atividades essenciais do bimestre.',
        'Avaliação processual: valorizar múltiplas formas de expressão (oral, visual, prática e escrita estruturada), com tempo estendido e leitura mediada quando necessário.',
        'Validação colaborativa: acompanhamento mensal e assinatura conjunta de Professor(a) Regente, Especialista PAEE, Coordenação Pedagógica e Família/Responsável.',
      ],
    });
  } else {
    // plano-ensino-seduc
    const calendarWeeks = getWeeksForBimestre(bimester, resolvedAcademicYear);
    const contentChunks = buildLessonChunks(lessons, Math.max(1, Math.min(8, calendarWeeks.length)));

    sections.push({
      heading: '1. Identificação do Plano de Ensino',
      table: {
        headers: ['Campo', 'Informação'],
        rows: [
          ['Unidade Escolar', escola],
          ['Docente', docente],
          ['Segmento', segment],
          ['Componente / Ano / Bimestre', `${subject} | ${grade} | ${bimester} (${resolvedAcademicYear})`],
          ['Período Letivo', periodRange],
          ['Total de Semanas / Aulas', `${calendarWeeks.length} semanas | ${lessons.length} aula(s) oficiais`],
        ],
        colWidthsPercent: [35, 65],
      },
    });

    sections.push({
      heading: highlightPriority
        ? `2. Aprendizagens Essenciais e Prioridades ${priorityExam}`
        : '2. Aprendizagens Essenciais do Bimestre',
      bullets:
        uniqueSkills.length > 0
          ? uniqueSkills.slice(0, 14)
          : [`Habilidades oficiais de ${subject} para o ${grade} (${bimester}).`],
    });

    if (extracted) {
      sections.push({
        heading: '3. Diagnóstico de Alinhamento do Material Enviado',
        body: `Arquivo analisado: ${extracted.fileName} (${extracted.wordCount} palavras). Pontuação de alinhamento ao Escopo-Sequência ${resolvedAcademicYear}: ${diagnosis.alignmentScore}%.`,
        bullets: diagnosis.recommendations,
      });
    }

    const strategies = [
      'A - Aula expositiva dialogada com Material Digital',
      'C - Estudo dirigido em pequenos passos',
      'E - Aprendizagem baseada em problemas',
      'G - Mapa mental e sistematização visual',
      'J - Rotação por estações',
    ];

    sections.push({
      heading: extracted ? '4. Cronograma Semanal Estruturado' : '3. Cronograma Semanal Estruturado',
      table: {
        headers: ['Semana / Período', 'Aulas', 'Conteúdos', 'Habilidades / AE', 'Estratégia / Avaliação'],
        rows: calendarWeeks.map((week, idx) => {
          const chunk = contentChunks[idx] || [];
          if (chunk.length === 0) {
            return [
              `Sem. ${week.num}\n${week.period}`,
              '-',
              week.holiday || 'Síntese, avaliação bimestral e recuperação.',
              'Consolidação das aprendizagens essenciais do bimestre.',
              'Formativa / Prova Paulista / Devolutiva.',
            ];
          }
          const aulaNums = chunk.map((l) => l.aula).filter(Boolean).join(', ');
          const titulos = Array.from(new Set(chunk.map((l) => l.titulo || l.conteudo || '').filter(Boolean))).join('; ');
          const sk = Array.from(
            new Set(chunk.map((l) => formatLessonSkill(l, segment, subject, includeCodes, highlightPriority, priorityExam)))
          ).slice(0, 2).join(' | ');
          return [
            `Sem. ${week.num}\n${week.period}${week.holiday ? ` (${week.holiday})` : ''}`,
            aulaNums || '-',
            titulos,
            sk,
            `${strategies[idx % strategies.length]}. Avaliação contínua e devolutiva.`,
          ];
        }),
        colWidthsPercent: [18, 9, 25, 28, 20],
      },
    });
  }

  if ((input.customNotes || '').trim()) {
    sections.push({
      heading: 'Observações Personalizadas',
      body: input.customNotes!.trim(),
    });
  }

  sections.push({
    heading: 'Referências Oficiais',
    bullets: [
      `Currículo Priorizado e Escopo-Sequência SEDUC-SP (${resolvedAcademicYear}).`,
      SEDUC_DOCUMENT_META[type].legalBasis,
      'Base Nacional Comum Curricular (BNCC) e Currículo Paulista.',
    ],
  });

  return sections;
}

function renderSectionsToHtml(
  docTitle: string,
  subtitle: string,
  meta: GeneratedSeducDocument['metadata'],
  diagnosis: ScopeAlignmentDiagnosis,
  sections: GeneratedSeducSection[]
): string {
  const priorityBadgeBanner =
    meta.highlightPrioritySkills && diagnosis.officialPriorityCodes.length > 0
      ? `<div style="margin: 10pt 0 12pt 0; padding: 7pt 10pt; background-color: #FEF3C7; border: 1pt solid #D97706; border-left: 4pt solid #D97706; color: #78350F; font-size: 9.5pt;">
          <strong>★ Foco ${escapeHtml(meta.priorityExam)}:</strong> ${diagnosis.officialPriorityCodes.length} habilidade(s) prioritária(s) mapeada(s) neste bimestre${meta.includeSkillCodes ? ` (${escapeHtml(diagnosis.officialPriorityCodes.slice(0, 12).join(', '))})` : ''}.
        </div>`
      : '';

  const sectionBlocks = sections
    .map((sec) => {
      let inner = '';
      if (sec.body) {
        inner += `<p style="margin: 0 0 6pt 0; text-align: justify; line-height: 1.35;">${escapeHtml(sec.body)}</p>`;
      }
      if (sec.bullets && sec.bullets.length > 0) {
        inner += `<ul style="margin: 0 0 6pt 0; padding-left: 16pt;">${sec.bullets
          .map((b) => {
            const isPriority = /^\[Prioritária\s+(?:SARESP|Provão Paulista)\]/i.test(b);
            if (isPriority) {
              const cleaned = b.replace(/^\[Prioritária\s+([^\]]+)\]\s*/i, '');
              const label = b.match(/^\[Prioritária\s+([^\]]+)\]/i)?.[1] || meta.priorityExam;
              return `<li style="margin-bottom: 4pt; text-align: justify; background-color: #FFFBEB; border-left: 3px solid #D97706; padding: 2pt 6pt;"><span style="display: inline-block; background-color: #FEF3C7; color: #92400E; border: 1px solid #F59E0B; border-radius: 3px; padding: 0 4pt; font-size: 8.5pt; font-weight: bold; margin-right: 4pt;">★ Prioritária ${escapeHtml(label)}</span> ${escapeHtml(cleaned)}</li>`;
            }
            return `<li style="margin-bottom: 3pt; text-align: justify;">${escapeHtml(b)}</li>`;
          })
          .join('')}</ul>`;
      }
      if (sec.table) {
        const colWidths = sec.table.colWidthsPercent || sec.table.headers.map(() => 100 / sec.table!.headers.length);
        const thead = `<tr>${sec.table.headers
          .map(
            (h, i) =>
              `<th style="border: 1pt solid #1e3a8a; background-color: #1e3a8a; color: #ffffff; padding: 5pt 6pt; text-align: left; font-size: 9.5pt; width: ${colWidths[i]}%;">${escapeHtml(h)}</th>`
          )
          .join('')}</tr>`;
        const tbody = sec.table.rows
          .map((row, rIdx) => {
            const bg = rIdx % 2 === 1 ? '#f8fafc' : '#ffffff';
            return `<tr>${row
              .map(
                (cell) =>
                  `<td style="border: 1pt solid #94a3b8; background-color: ${bg}; padding: 5pt 6pt; vertical-align: top; font-size: 9.5pt; line-height: 1.3; word-wrap: break-word;">${escapeHtml(cell).replace(/\n/g, '<br />')}</td>`
              )
              .join('')}</tr>`;
          })
          .join('');
        inner += `<table border="1" style="width: 100%; border-collapse: collapse; table-layout: fixed; margin: 4pt 0 8pt 0; border: 1pt solid #94a3b8;"><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
      }

      return `
        <div style="margin-bottom: 12pt; page-break-inside: avoid;">
          <h3 style="margin: 0 0 6pt 0; padding: 4pt 8pt; background-color: #e0f2fe; border-left: 4pt solid #0284c7; color: #0c4a6e; font-size: 10.5pt; font-weight: bold;">${escapeHtml(sec.heading)}</h3>
          ${inner}
        </div>
      `;
    })
    .join('\n');

  return `
    <div style="font-family: Cambria, Georgia, serif; font-size: 10.5pt; color: #0f172a; line-height: 1.35; max-width: 21cm; margin: 0 auto; box-sizing: border-box;">
      <table style="width: 100%; border-collapse: collapse; border: none; margin-bottom: 8pt;">
        <tr>
          <td style="width: 135px; border: none; vertical-align: middle; padding: 0;">
            <img src="${LOGO_SP_BASE64}" alt="Logo Governo SP" style="width: 125px; height: auto; display: block;" />
          </td>
          <td style="border: none; vertical-align: middle; text-align: center; padding: 0;">
            <div style="font-size: 9.5pt; font-weight: bold; text-transform: uppercase; color: #0f172a;">
              Secretaria da Educação do Estado de São Paulo
            </div>
            <div style="font-size: 12.5pt; font-weight: bold; color: #1e3a8a; margin-top: 2pt;">
              ${escapeHtml(docTitle)}
            </div>
            <div style="font-size: 9pt; color: #475569; margin-top: 2pt;">
              ${escapeHtml(subtitle)}
            </div>
          </td>
        </tr>
      </table>
      <div style="border-bottom: 2.5pt solid #a31515; margin-bottom: 10pt;"></div>
      ${priorityBadgeBanner}
      ${sectionBlocks}
      <div style="margin-top: 14pt; padding-top: 6pt; border-top: 1pt dashed #cbd5e1; font-size: 8.5pt; color: #64748b; text-align: center;">
        Documento estruturado offline a partir do Escopo-Sequência SEDUC-SP (${escapeHtml(meta.resolvedAcademicYear)}) · Revise antes de entregar.
      </div>
    </div>
  `;
}

function renderSectionsToMarkdown(
  docTitle: string,
  subtitle: string,
  meta: GeneratedSeducDocument['metadata'],
  sections: GeneratedSeducSection[]
): string {
  const lines: string[] = [
    `# ${docTitle}`,
    '',
    `> ${subtitle}`,
    `> Escola: ${meta.escola} | Docente: ${meta.docente} | Ano Letivo: ${meta.resolvedAcademicYear}`,
    '',
  ];

  for (const sec of sections) {
    lines.push(`## ${sec.heading}`, '');
    if (sec.body) {
      lines.push(sec.body, '');
    }
    if (sec.bullets && sec.bullets.length > 0) {
      for (const b of sec.bullets) {
        lines.push(`- ${b}`);
      }
      lines.push('');
    }
    if (sec.table) {
      lines.push(`| ${sec.table.headers.join(' | ')} |`);
      lines.push(`| ${sec.table.headers.map(() => '---').join(' | ')} |`);
      for (const row of sec.table.rows) {
        lines.push(`| ${row.map((c) => c.replace(/\n/g, ' ').replace(/\|/g, '/')).join(' | ')} |`);
      }
      lines.push('');
    }
  }

  return lines.join('\n').trim() + '\n';
}

function buildDocModel(
  docTitle: string,
  subtitle: string,
  meta: GeneratedSeducDocument['metadata'],
  sections: GeneratedSeducSection[]
): DocumentModel {
  const blocks: DocBlock[] = [
    {
      type: 'heading',
      level: 1,
      text: docTitle,
      align: 'center',
      colorHex: '#1e3a8a',
      spaceAfterPt: 4,
    },
    {
      type: 'paragraph',
      text: subtitle,
      align: 'center',
      italic: true,
      colorHex: '#475569',
      spaceAfterPt: 10,
    },
  ];

  for (const sec of sections) {
    blocks.push({
      type: 'heading',
      level: 2,
      text: sec.heading,
      align: 'left',
      colorHex: '#0c4a6e',
      spaceBeforePt: 8,
      spaceAfterPt: 4,
    });
    if (sec.body) {
      blocks.push({
        type: 'paragraph',
        text: sec.body,
        align: 'justify',
        spaceAfterPt: 4,
      });
    }
    if (sec.bullets && sec.bullets.length > 0) {
      for (const b of sec.bullets) {
        blocks.push({
          type: 'paragraph',
          text: `• ${b}`,
          align: 'left',
          spaceAfterPt: 2,
        });
      }
    }
    if (sec.table) {
      const colCount = Math.max(1, sec.table.headers.length);
      const colWidths = sec.table.colWidthsPercent || sec.table.headers.map(() => 100 / colCount);
      const rows: DocTableRow[] = [
        {
          isHeader: true,
          cantSplit: true,
          cells: sec.table.headers.map((h) => ({
            text: h,
            bold: true,
            backgroundColorHex: '#1e3a8a',
            textColorHex: '#ffffff',
            fontSizePt: 9.5,
          })),
        },
        ...sec.table.rows.map((r, rIdx) => ({
          cantSplit: true,
          cells: r.map((cell) => ({
            text: cell,
            backgroundColorHex: rIdx % 2 === 1 ? '#f8fafc' : '#ffffff',
            fontSizePt: 9,
          })),
        })),
      ];
      blocks.push({
        type: 'table',
        colWidthsPercent: colWidths,
        rows,
      });
    }
  }

  return {
    metadata: {
      title: docTitle,
      docente: meta.docente,
      escola: meta.escola,
      componente: meta.subject,
      serie: meta.grade,
      bimestre: meta.bimester,
      format: 'campinas-leste',
      createdAt: meta.generatedAt,
    },
    page: {
      paperSize: 'A4',
      widthMm: 210,
      heightMm: 297,
      orientation: 'portrait',
      marginsMm: { top: 15, bottom: 15, left: 15, right: 15 },
    },
    header: {
      schoolName: meta.escola,
      regionalDirectorate: 'Secretaria da Educação do Estado de São Paulo',
      stateTitle: 'CURRÍCULO PRIORIZADO SEDUC-SP',
      showLogo: true,
    },
    footer: {
      showPageNumbers: true,
      leftText: `${docTitle} · ${meta.subject} · ${meta.grade}`,
      rightText: `Ano Letivo ${meta.resolvedAcademicYear}`,
    },
    styles: {
      fontFamily: 'Cambria',
      baseFontSizePt: 10.5,
      primaryColorHex: '#1e3a8a',
      lineSpacing: 1.2,
    },
    blocks,
  };
}

function buildPromptText(
  meta: GeneratedSeducDocument['metadata'],
  diagnosis: ScopeAlignmentDiagnosis,
  markdown: string
): string {
  return [
    `Atue como especialista pedagógico do Currículo Paulista (SEDUC-SP ${meta.resolvedAcademicYear}).`,
    `Revise e enriqueça o documento abaixo mantendo o alinhamento ao Escopo-Sequência de ${meta.subject} (${meta.grade} · ${meta.bimester}) e às prioridades do ${meta.priorityExam}.`,
    diagnosis.missingPriorityCodes.length > 0
      ? `Dê atenção especial às habilidades prioritárias ainda ausentes no material original: ${diagnosis.missingPriorityCodes.join(', ')}.`
      : 'Preserve todas as habilidades prioritárias já contempladas.',
    '',
    '--- DOCUMENTO BASE ---',
    markdown,
  ].join('\n');
}

export function generateSeducDocuments(input: SeducDocumentGenerationInput): SeducGenerationBundle {
  const extracted = input.extractedSource || null;
  const resolvedSegment =
    input.segment ||
    inferSegmentFromGrade(input.grade || extracted?.detectedGrade || '6º Ano');

  const { diagnosis, officialLessons } = buildAlignmentDiagnosis(extracted, {
    academicYear: input.academicYear,
    segment: resolvedSegment,
    subject: input.subject || extracted?.detectedSubject || 'Matemática',
    grade: input.grade || extracted?.detectedGrade || '6º Ano',
    bimester: input.bimester || extracted?.detectedBimester || '1º Bimestre',
  });

  const detectedType: SeducDocumentType = extracted?.detectedType || 'plano-ensino-seduc';
  const targetTypes: SeducDocumentType[] =
    input.targetType === 'todos'
      ? [...ALL_SEDUC_DOCUMENT_TYPES]
      : input.targetType === 'auto'
      ? [detectedType]
      : [input.targetType];

  const includeSkillCodes = input.includeSkillCodes !== false;
  const highlightPrioritySkills = input.highlightPrioritySkills !== false;
  const periodRange = getBimestreDateRange(diagnosis.bimester, diagnosis.resolvedAcademicYear);
  const generatedAt = new Date().toISOString();

  const documents: GeneratedSeducDocument[] = targetTypes.map((type) => {
    const metaDef = SEDUC_DOCUMENT_META[type];
    const metadata: GeneratedSeducDocument['metadata'] = {
      academicYear: input.academicYear,
      resolvedAcademicYear: diagnosis.resolvedAcademicYear,
      segment: diagnosis.segment,
      subject: diagnosis.subject,
      grade: diagnosis.grade,
      bimester: diagnosis.bimester,
      periodRange,
      escola: (input.escola || '').trim() || extracted?.detectedSchool || 'Unidade Escolar SEDUC-SP',
      docente: (input.docente || '').trim() || extracted?.detectedTeacher || 'Docente Responsável',
      paee: (input.paee || '').trim() || undefined,
      sourceFileName: extracted?.fileName,
      generatedAt,
      priorityExam: diagnosis.priorityExam,
      includeSkillCodes,
      highlightPrioritySkills,
    };

    const subtitle = `${metadata.subject} · ${metadata.grade} · ${metadata.bimester} · ${metadata.resolvedAcademicYear}`;
    const sections = buildSectionsForType(
      type,
      officialLessons,
      diagnosis,
      {
        ...input,
        escola: metadata.escola,
        docente: metadata.docente,
      },
      periodRange,
      includeSkillCodes,
      highlightPrioritySkills
    );

    const html = renderSectionsToHtml(metaDef.title, subtitle, metadata, diagnosis, sections);
    const markdown = renderSectionsToMarkdown(metaDef.title, subtitle, metadata, sections);
    const jsonData: Record<string, unknown> = {
      type,
      title: metaDef.title,
      subtitle,
      metadata,
      diagnosis,
      sections,
    };
    const promptText = buildPromptText(metadata, diagnosis, markdown);
    const docModel = buildDocModel(metaDef.title, subtitle, metadata, sections);

    return {
      type,
      title: metaDef.title,
      subtitle,
      slug: metaDef.fileSlug,
      metadata,
      diagnosis,
      sections,
      html,
      markdown,
      jsonData,
      promptText,
      docModel,
    };
  });

  return {
    detectedType,
    diagnosis,
    documents,
  };
}

export async function exportSeducDocumentDocxBlob(doc: GeneratedSeducDocument): Promise<Blob> {
  const renderer = new NativeDocxRenderer();
  return renderer.renderToBlob(doc.docModel);
}

export async function exportSeducDocumentDocxBuffer(doc: GeneratedSeducDocument): Promise<Buffer> {
  const renderer = new NativeDocxRenderer();
  return renderer.renderToBuffer(doc.docModel);
}

export function buildStandaloneSeducHtml(doc: GeneratedSeducDocument): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(doc.title)} - ${escapeHtml(doc.metadata.subject)}</title>
  <style>
    * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; padding: 24px; background: #f1f5f9; font-family: Cambria, Georgia, serif; }
    .page { max-width: 21cm; margin: 0 auto; background: #fff; padding: 1.5cm; box-shadow: 0 8px 24px rgba(15,23,42,0.1); }
    @page { size: A4 portrait; margin: 1.2cm; }
    @media print {
      body { background: #fff; padding: 0; }
      .page { box-shadow: none; padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="page">${doc.html}</div>
</body>
</html>`;
}
