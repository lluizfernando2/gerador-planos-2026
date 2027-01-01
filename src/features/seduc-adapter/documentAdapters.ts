import {
  AdaptationOverrides,
  AdaptedDocumentSection,
  AdaptedSeducDocument,
  ExtractedDocumentInfo,
  ScopeSequenceMatch,
  SeducDocumentType,
} from './types';

export const SEDUC_DOCUMENT_LABELS: Record<SeducDocumentType, string> = {
  'guia-aprendizagem': 'Guia de Aprendizagem (SEDUC-SP)',
  recomposicao: 'Plano de Recomposição / Recuperação Contínua (SEDUC-SP)',
  'guia-aprendizagem-pei': 'Guia de Aprendizagem — Programa Ensino Integral (PEI)',
  'pei-colaborativo': 'Plano de Educação Individualizado / Colaborativo (PEI / PAEE)',
};

function pickFirstNonEmpty(...candidates: Array<string | undefined>): string {
  for (const c of candidates) {
    if (c && c.trim().length > 0) return c.trim();
  }
  return '';
}

function mergeLists(primary: string[], fallback: string[], max = 14): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of [...primary, ...fallback]) {
    const clean = String(item || '').replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function formatBulletSummary(items: string[], max = 10): string {
  const slice = items.slice(0, max);
  if (slice.length === 0) return 'Conforme Escopo-Sequência oficial da SEDUC-SP.';
  return slice.map((item) => `• ${item}`).join('\n');
}

function getKnowledgeArea(disciplina: string): string {
  const d = disciplina.toLowerCase();
  if (/portugu|ingl|arte|educa[cç][aã]o f[ií]sica|reda[cç][aã]o/.test(d)) {
    return 'Linguagens e suas Tecnologias';
  }
  if (/matem[aá]tica|financeira/.test(d)) {
    return 'Matemática e suas Tecnologias';
  }
  if (/ci[eê]ncias|f[ií]sica|qu[ií]mica|biologia/.test(d)) {
    return 'Ciências da Natureza e suas Tecnologias';
  }
  if (/hist[oó]ria|geografia|filosofia|sociologia|atualidades/.test(d)) {
    return 'Ciências Humanas e Sociais Aplicadas';
  }
  if (/administra|marketing|opera[cç]|neg[oó]cios|empresarial|contabilidade/.test(d)) {
    return 'Formação Técnica e Profissional (Ensino Técnico)';
  }
  return 'Parte Diversificada / Itinerários Formativos';
}

function buildCommonIdentification(
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides
): Record<string, string> {
  return {
    'Unidade Escolar': pickFirstNonEmpty(
      overrides.escola,
      extraction.metadata.escola,
      'E.E. [Preencher Unidade Escolar]'
    ),
    'Diretoria de Ensino': pickFirstNonEmpty(
      overrides.diretoriaEnsino,
      extraction.metadata.diretoriaEnsino,
      '[Preencher Diretoria de Ensino]'
    ),
    'Docente Responsável': pickFirstNonEmpty(
      overrides.docente,
      extraction.metadata.docente,
      'Prof.(a) [Preencher Nome]'
    ),
    'Área do Conhecimento': getKnowledgeArea(scope.disciplina),
    'Componente Curricular': scope.disciplina,
    'Segmento / Etapa': scope.segmento,
    'Ano / Série': scope.serie,
    Turma: pickFirstNonEmpty(overrides.turma, extraction.metadata.turma, '[Preencher Turmas]'),
    Período: `${scope.bimestre} — Ano Letivo ${scope.anoLetivo}`,
    'Carga Horária / Aulas do Escopo': pickFirstNonEmpty(
      overrides.cargaHoraria,
      extraction.metadata.cargaHoraria,
      scope.totalAulas > 0 ? `${scope.totalAulas} aulas previstas no Escopo-Sequência` : 'Conforme Matriz Curricular SEDUC-SP'
    ),
  };
}

function isEngagementEvaluatedSubject(disciplina: string): boolean {
  const norm = disciplina
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /\b(projeto de vida|orientacao de estudos|tecnologia e inovacao|eletivas?|clubes? juvenis?|praticas? experimentais?)\b/.test(
    norm
  );
}

function getStageShortLabel(segmento: ScopeSequenceMatch['segmento']): string {
  return segmento === 'ENSINO MÉDIO' ? 'Ensino Médio' : 'Ensino Fundamental';
}

function buildFarolPaulistaSummaryText(scope: ScopeSequenceMatch): string {
  if (!scope.farolPaulista || scope.farolPaulista.length === 0) return '';
  const lines: string[] = [];
  for (const farol of scope.farolPaulista) {
    lines.push(`${farol.bimestre} — ${farol.totalQuestoes} questão(ões) previstas na Prova Paulista:`);
    for (const ae of farol.aprendizagens) {
      const habs = ae.habilidadesPrioritarias?.length
        ? ` [${ae.habilidadesPrioritarias.join(', ')}]`
        : '';
      const aulasList = ae.conteudosAvaliados
        .map((c) => `${c.descricao}${c.aulas ? ` (Aulas: ${c.aulas})` : ''}`)
        .join('; ');
      lines.push(`  • ${ae.codigo} (${ae.questoes} q.)${habs}: ${aulasList}`);
    }
  }
  return lines.join('\n');
}

function buildFarolPaulistaSection(
  scope: ScopeSequenceMatch,
  id: string,
  title: string,
  introText?: string
): AdaptedDocumentSection | null {
  if (!scope.farolPaulista || scope.farolPaulista.length === 0) return null;
  const rows: string[][] = [];
  let totalQ = 0;

  for (const farol of scope.farolPaulista) {
    totalQ += farol.totalQuestoes;
    for (const ae of farol.aprendizagens) {
      const habs = ae.habilidadesPrioritarias?.length
        ? ae.habilidadesPrioritarias.join(', ')
        : '—';
      if (ae.conteudosAvaliados.length === 0) {
        rows.push([
          `${farol.bimestre} (${farol.totalQuestoes} q.)`,
          `${ae.codigo} — ${ae.questoes} quest.\n${ae.descricao}`,
          habs,
          'Conforme Escopo-Sequência da AE',
          '—',
        ]);
      } else {
        for (const cont of ae.conteudosAvaliados) {
          rows.push([
            `${farol.bimestre} (${farol.totalQuestoes} q.)`,
            `${ae.codigo} — ${ae.questoes} quest.\n${ae.descricao}`,
            habs,
            cont.descricao,
            cont.aulas || '—',
          ]);
        }
      }
    }
  }

  return {
    id,
    title,
    paragraphs: [
      introText ||
        `Priorização oficial do Farol da Prova Paulista (${scope.anoLetivo}) para ${scope.disciplina} (${scope.serie}), totalizando ${totalQ} questão(ões) mapeadas por Aprendizagem Essencial (AE), habilidades prioritárias ENEM/Provão Paulista e aulas do Escopo-Sequência.`,
    ],
    table: {
      title: `Farol da Prova Paulista — ${scope.disciplina} (${scope.serie} / ${scope.bimestre})`,
      headers: [
        'Bimestre / Total',
        'Aprendizagem Essencial (AE)',
        'Habilidades Prioritárias',
        'Conteúdos Avaliados',
        'Aulas do Escopo',
      ],
      rows,
    },
  };
}

function buildOfficialEscopoGuiaRows(
  scope: ScopeSequenceMatch,
  extraction: ExtractedDocumentInfo
): string[][] {
  if (scope.lessons.length > 0) {
    return scope.lessons.map((l) => [
      `Aula ${l.aula}: ${l.titulo || 'Tema da aula'}`,
      l.conteudo || l.objetoConhecimento || 'Conforme Material Digital SEDUC-SP',
      l.objetivos || l.aprendizagem || l.habilidade || 'Conforme Escopo-Sequência',
      [l.habilidade, l.aprendizagem].filter(Boolean).join('\n') || '—',
    ]);
  }
  if (scope.weeks.length > 0) {
    return scope.weeks.map((w) => [
      `Semana ${w.semana} (${w.aulasRange})\n${w.titulos.slice(0, 3).join('; ')}`,
      w.conteudos.slice(0, 3).join('; ') || 'Conforme Material Digital SEDUC-SP',
      w.objetivos.slice(0, 3).join('; ') || 'Conforme Escopo-Sequência',
      w.habilidades.slice(0, 2).join(' | ') || '—',
    ]);
  }
  return [
    [
      `Aulas do ${scope.bimestre}`,
      extraction.pedagogical.conteudos.slice(0, 4).join('; ') || 'Objetos de conhecimento da disciplina',
      extraction.pedagogical.objetivos.slice(0, 4).join('; ') || 'Objetivos previstos no Escopo-Sequência',
      extraction.pedagogical.habilidades.map((h) => h.code).join(', ') || 'Habilidades do Currículo Paulista',
    ],
  ];
}

function buildGuiaAvaliacaoSection(
  scope: ScopeSequenceMatch,
  avaliacaoBullets: string[],
  id: string,
  title: string
): AdaptedDocumentSection {
  if (isEngagementEvaluatedSubject(scope.disciplina)) {
    return {
      id,
      title,
      paragraphs: [
        `Conforme a Resolução SEDUC nº 104/2024, o componente curricular ${scope.disciplina} é avaliado por engajamento ao longo do bimestre, traduzido em rubricas observáveis compartilhadas previamente com os estudantes:`,
      ],
      table: {
        title: 'Rubricas de Avaliação por Engajamento (Resolução SEDUC nº 104/2024)',
        headers: ['Conceito / Rubrica', 'Critérios Observáveis ao Longo do Bimestre'],
        rows: [
          [
            'ET — Engajamento Total',
            'Participa ativamente das propostas, cumpre entregas e registros no prazo, demonstra protagonismo, colaboração e autorregulação consistente.',
          ],
          [
            'ES — Engajamento Satisfatório',
            'Participa da maior parte das atividades e entregas, colabora com o grupo e avança com mediação pontual do docente.',
          ],
          [
            'EP — Engajamento Parcial',
            'Participa de forma intermitente ou necessita de mediação frequente para concluir registros e propostas; recebe plano de apoio e acompanhamento em Tutoria.',
          ],
        ],
      },
      bullets: avaliacaoBullets.slice(0, 4),
    };
  }

  return {
    id,
    title,
    paragraphs: [
      'Conforme a Resolução SEDUC nº 104/2024, os critérios de avaliação contemplam múltiplos instrumentos aplicados em ordem ao longo do bimestre, com pesos/notas inteiras de 0 a 10 compondo o resultado final (totalizando 10 pontos):',
    ],
    table: {
      title: 'Instrumentos Avaliativos em Ordem de Aplicação (Soma: 10 pontos)',
      headers: ['Ordem', 'Instrumento Avaliativo', 'Peso / Nota (inteiro 0–10)', 'Foco da Avaliação'],
      rows: [
        [
          '1º',
          'Avaliação Diagnóstica',
          'Diagnóstica (sem peso / replanejamento)',
          'Levantamento de conhecimentos prévios e identificação de habilidades que exigem retomada.',
        ],
        [
          '2º',
          'Atividades em Sala e Tarefas Digitais (CMSP / Sala do Futuro)',
          '2 pontos',
          'Engajamento, registros no caderno, tarefas digitais e participação nas práticas guiadas.',
        ],
        [
          '3º',
          'Trabalho em Grupo / Seminário / Resumo / Rubricas',
          '2 pontos',
          'Aplicação colaborativa dos objetos de conhecimento, argumentação e clareza na síntese.',
        ],
        [
          '4º',
          'Prova Bimestral / Avaliações Dissertativas e Práticas',
          '3 pontos',
          'Domínio conceitual e resolução de problemas das habilidades do Escopo-Sequência.',
        ],
        [
          '5º',
          'Prova Paulista',
          '3 pontos',
          'Avaliação externa oficial alinhada às Aprendizagens Essenciais (AEs) do Farol da Prova Paulista.',
        ],
      ],
    },
    bullets: avaliacaoBullets,
  };
}

function buildAmbientesAprendizagem(disciplina: string): string[] {
  const d = disciplina.toLowerCase();
  const base = ['Sala de aula', 'Sala de leitura', 'Sala Maker', 'Pátio escolar', 'Museus', 'Universidades / Espaços culturais'];
  if (/ci[eê]ncias|f[ií]sica|qu[ií]mica|biologia|tecnologia/.test(d)) {
    return ['Laboratórios de Ciências / Física / Química / Informática', ...base];
  }
  if (/educa[cç][aã]o f[ií]sica/.test(d)) {
    return ['Quadra poliesportiva', ...base];
  }
  if (/arte/.test(d)) {
    return ['Ateliê / Sala de Arte', ...base];
  }
  return ['Laboratório / Sala de Informática', ...base];
}

function buildValidacaoGuiaSection(id: string, title: string): AdaptedDocumentSection {
  return {
    id,
    title,
    bullets: [
      'Elaboração e validação inicial: elaborado a partir da semana de planejamento escolar e validado pelo CGPG e CGPAC antes da publicação.',
      'Validação pelos Líderes de Turma: analisado e validado nas reuniões de fluxo com o Diretor Escolar, com pauta enviada previamente para coleta de sugestões dos estudantes.',
      'Linguagem acessível: redigido de forma clara, simples e objetiva para apoiar a autogestão dos estudantes e a corresponsabilidade das famílias.',
      'Divulgação ampla: disponibilizado no formato online e/ou impresso para toda a comunidade escolar, permitindo o monitoramento do currículo dado e aprendido no bimestre.',
    ],
  };
}

function buildBaseTemplateTags(
  id: Record<string, string>,
  scope: ScopeSequenceMatch,
  documentType: SeducDocumentType
): Record<string, string> {
  return {
    escola: id['Unidade Escolar'],
    diretoria_ensino: id['Diretoria de Ensino'],
    docente: id['Docente Responsável'],
    area_conhecimento: id['Área do Conhecimento'],
    disciplina: scope.disciplina,
    segmento: scope.segmento,
    etapa_ensino: getStageShortLabel(scope.segmento),
    categoria: scope.categoria,
    serie: scope.serie,
    turma: id['Turma'],
    bimestre: scope.bimestre,
    ano_letivo: scope.anoLetivo,
    tipo_documento: SEDUC_DOCUMENT_LABELS[documentType],
    total_aulas: String(scope.totalAulas),
    total_semanas: String(scope.weeks.length),
    data_geracao: new Date().toLocaleDateString('pt-BR'),
    resumo_conteudos: formatBulletSummary(scope.uniqueContents, 12),
    resumo_habilidades: formatBulletSummary(scope.uniqueSkills, 12),
    resumo_objetivos: formatBulletSummary(scope.uniqueObjectives, 10),
    farol_prova_paulista: buildFarolPaulistaSummaryText(scope),
  };
}

function buildGeminiRefinementPrompt(
  docType: SeducDocumentType,
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides
): string {
  const skillsBlock = scope.uniqueSkills.slice(0, 12).map((s) => `- ${s}`).join('\n');
  const contentsBlock = scope.uniqueContents.slice(0, 12).map((c) => `- ${c}`).join('\n');
  const farolText = buildFarolPaulistaSummaryText(scope);
  const farolBlock = farolText
    ? `\nFarol da Prova Paulista (${scope.anoLetivo}):\n${farolText}\n`
    : '';
  const extractedNotes =
    extraction.charCount > 0
      ? `\nContexto preservado do documento original (${extraction.fileName}):\n- Habilidades detectadas: ${
          extraction.pedagogical.habilidades.map((h) => h.code).join(', ') || 'nenhuma'
        }\n- Cobertura do Escopo-Sequência: ${scope.alignment.coveragePercent}%\n- Observações do diagnóstico: ${scope.alignment.notes.join(' ')}`
      : '';

  const specificInstructions: Record<SeducDocumentType, string> = {
    'guia-aprendizagem':
      'Elabore um Guia de Aprendizagem claro, simples e acessível aos estudantes e famílias (com espaço para símbolo da escola no canto superior direito), contendo: Justificativa, Aproximação com a realidade do estudante, tabela Título/Conteúdos/Objetivos alinhada ao Escopo-Sequência, Metodologias, Ambientes de Aprendizagem, Critérios de Avaliação conforme Resolução SEDUC nº 104/2024 (múltiplos instrumentos em ordem com pesos inteiros 0–10 somando 10, ou rubricas ET/ES/EP para componentes de engajamento), Fontes de pesquisa para o estudante e validação pelo CGPG/CGPAC e Líderes de Turma.',
    recomposicao:
      'Elabore um Plano de Recomposição / Recuperação Contínua fundamentado na Resolução SEDUC 42/2024 e 140/2025, com diagnóstico de defasagens (Prova Paulista / Farol da Prova Paulista / SARESP), habilidades prévias de suporte, Matriz Cognitiva em 3 níveis (Identificar, Aplicar, Analisar), reagrupamento produtivo, sequência de aulas de intervenção e 2 itens avaliativos com gabarito e análise de distratores.',
    'guia-aprendizagem-pei':
      'Elabore um Guia de Aprendizagem específico para o Programa Ensino Integral (PEI — SEDUC-SP), articulando explicitamente Pedagogia da Presença, Protagonismo, Quatro Pilares da Educação e Educação Interdimensional, Aproximação com a realidade do estudante, tabela Título/Conteúdos/Objetivos alinhada ao Escopo-Sequência, Metodologias e Ambientes de Aprendizagem, Atividades Prévias/Autodidáticas/Didático-Cooperativas/Complementares, Critérios de Avaliação (Resolução SEDUC nº 104/2024 — pesos inteiros 0–10 ou ET/ES/EP), Fontes de Pesquisa (CMSP WEB https://cmspweb.ip.tv/), Parte Diversificada e validação pelo CGPG/CGPAC e Líderes de Turma.',
    'pei-colaborativo':
      `Elabore um Plano de Educação Individualizado / Colaborativo (PEI / PAEE — SEDUC-SP) fundamentado na LBI (Lei 13.146/2015) e no Desenho Universal para a Aprendizagem (DUA). Mapeie barreiras (${
        overrides.barreiras || extraction.pedagogical.barreirasIdentificadas.join('; ') || 'pedagógicas, comunicacionais e de acesso ao currículo'
      }), transforme cada habilidade do Escopo-Sequência em objetivos funcionais acessíveis (curto, médio e longo prazo), especifique Tecnologia Assistiva, adequações de materiais/avaliação e o plano de atuação conjunta entre Professor Regente, Professor Especialista (PAEE) e Família.`,
  };

  return `Você é um especialista em currículo e documentação pedagógica oficial da SEDUC-SP (Currículo Paulista ${scope.anoLetivo}).

Tarefa: Adaptar o conteúdo para o documento **${SEDUC_DOCUMENT_LABELS[docType]}** rigorosamente alinhado ao Escopo-Sequência oficial.

Dados Curriculares:
- Componente Curricular: ${scope.disciplina} (${scope.categoria})
- Etapa / Ano-Série: ${getStageShortLabel(scope.segmento)} (${scope.segmento}) — ${scope.serie}
- Período: ${scope.bimestre} (${scope.anoLetivo})
- Total de Aulas no Escopo-Sequência: ${scope.totalAulas}

Habilidades Oficiais do Escopo-Sequência:
${skillsBlock || '- Utilizar habilidades oficiais do Currículo Paulista vigentes.'}

Objetos de Conhecimento / Conteúdos do Escopo-Sequência:
${contentsBlock || '- Utilizar conteúdos previstos no Material Digital SEDUC-SP.'}
${farolBlock}${extractedNotes}

Diretrizes Obrigatórias:
1. ${specificInstructions[docType]}
2. Sempre que citar um código de habilidade (ex.: EF09MA01, EM13LP01), apresente obrigatoriamente o código seguido da descrição completa da habilidade.
3. Não utilize frases genéricas vazias; vincule todas as metodologias, atividades e avaliações diretamente aos objetos de conhecimento listados acima.
4. Estruture a resposta com títulos numerados e tabelas prontas para colar no Word ou Google Docs.`;
}

// ============================================================================
// 1. GUIA DE APRENDIZAGEM (REGULAR — SEDUC-SP)
// ============================================================================
function adaptGuiaAprendizagem(
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides
): AdaptedSeducDocument {
  const etapaCurta = getStageShortLabel(scope.segmento);
  const id: Record<string, string> = {
    'Símbolo Institucional (Canto Superior Direito)': 'Inserir o símbolo da unidade de ensino no canto superior direito',
    ...buildCommonIdentification(extraction, scope, overrides),
    'Etapa de Ensino': etapaCurta,
  };
  const mapping = scope.subjectMapping;

  const justificativa = mergeLists(
    extraction.pedagogical.justificativa,
    [
      `Este Guia de Aprendizagem (${etapaCurta}) visa desenvolver as competências e habilidades do Currículo Paulista em ${scope.disciplina} (${scope.serie} — ${scope.bimestre}/${scope.anoLetivo}), em total consonância com o Escopo-Sequência e o Material Digital da SEDUC-SP.`,
      scope.uniqueContents.length > 0
        ? `Ao longo das ${scope.totalAulas || 'previstas'} aulas, os estudantes aprofundarão: ${scope.uniqueContents.slice(0, 5).join('; ')}, articulando teoria, prática contextualizada e resolução de problemas do cotidiano.`
        : `As atividades propostas promovem o desenvolvimento integral das competências da área de ${id['Área do Conhecimento']} com foco em protagonismo, leitura crítica e aplicação prática.`,
    ],
    4
  );

  const aproximacaoRealidade = [
    `Os conteúdos de ${scope.disciplina} (${scope.uniqueContents.slice(0, 3).join(', ') || scope.bimestre}) são conectados intencionalmente ao contexto vivido pelos estudantes, exemplificando situações cotidianas, profissões e transformações sociais/tecnológicas nas quais possam assumir postura ativa, crítica e criativa.`,
    mapping?.investigacao?.aplicacao ||
      'Problematizações iniciais partem de situações reais da comunidade escolar, da cultura juvenil e do mundo do trabalho para dar sentido prático às aprendizagens.',
  ];

  const objetivos = mergeLists(
    scope.uniqueObjectives,
    extraction.pedagogical.objetivos.length > 0
      ? extraction.pedagogical.objetivos
      : [
          `Compreender e aplicar os conceitos centrais de ${scope.disciplina} previstos no Escopo-Sequência do ${scope.bimestre}.`,
          'Desenvolver autonomia de estudo, argumentação fundamentada e resolução colaborativa de situações-problema.',
        ],
    10
  );

  const habilidades = mergeLists(
    scope.uniqueSkills,
    extraction.pedagogical.habilidades.map((h) => (h.description ? `${h.code} - ${h.description}` : h.code)),
    15
  );

  const escopoGuiaRows = buildOfficialEscopoGuiaRows(scope, extraction);

  const metodologias = mergeLists(
    extraction.pedagogical.metodologias,
    [
      'Utilização dos materiais digitais (CMSP / Sala do Futuro), impressos e tecnológicos.',
      'Leitura de materiais, livros e notícias; debates, palestras, visitas guiadas e projetos.',
      'Metodologias ativas e gamificação (rotação por estações, estudo dirigido e aprendizagem baseada em desafios).',
      ...(mapping?.desenvolvimento?.slice(0, 2) || []),
    ],
    8
  );

  const ambientes = buildAmbientesAprendizagem(scope.disciplina);

  const situacoesRows: string[][] = [
    [
      'Atividades Prévias (Sensibilização e Sondagem)',
      mergeLists(
        extraction.pedagogical.atividadesPrevias,
        [
          `Levantamento de conhecimentos prévios sobre ${scope.uniqueContents[0] || scope.disciplina} por meio de questões disparadoras, leitura de imagens/dados ou quiz diagnóstico inicial.`,
          mapping?.investigacao?.aplicacao || 'Problematização contextualizada conectada ao cotidiano dos estudantes.',
        ],
        3
      ).join(' '),
    ],
    [
      'Atividades Autodidáticas (Estudo Individual)',
      mergeLists(
        extraction.pedagogical.atividadesAutodidaticas,
        [
          'Leitura orientada dos slides do Material Digital SEDUC-SP, registro sistematizado no caderno, resolução individual de listas/tarefas nas plataformas digitais (CMSP / Tarefa SP) e elaboração de sínteses.',
          mapping?.centrado?.aplicacao || 'Pesquisa orientada com roteiro de perguntas-chave e autoavaliação.',
        ],
        3
      ).join(' '),
    ],
    [
      'Atividades Didático-Cooperativas (Em Duplas / Grupos)',
      mergeLists(
        extraction.pedagogical.atividadesCooperativas,
        [
          mapping?.desafios?.aplicacao ||
            `Resolução colaborativa de situações-problema envolvendo ${scope.uniqueContents.slice(0, 2).join(' e ') || scope.disciplina}, com socialização das estratégias no grande grupo.`,
          'Rotação por estações, checagem em duplas e seminários curtos de sistematização.',
        ],
        3
      ).join(' '),
    ],
    [
      'Atividades Complementares (Aprofundamento e Recomposição)',
      mergeLists(
        extraction.pedagogical.atividadesComplementares,
        [
          mapping?.maker?.aplicacao || 'Produção de mapas mentais, protótipos, infográficos ou projetos interdisciplinares.',
          'Listas de aprofundamento para estudantes com domínio consolidado e trilhas de recomposição orientadas para consolidação de habilidades em aberto.',
        ],
        3
      ).join(' '),
    ],
  ];

  const avaliacao = mergeLists(
    extraction.pedagogical.avaliacao,
    [
      ...(mapping?.avaliacao?.slice(0, 2) || []),
      'Recuperação contínua integrada às aulas regulares, com devolutivas imediatas e reavaliação de habilidades não consolidadas.',
    ],
    6
  );

  const fontesPesquisa = mergeLists(
    extraction.pedagogical.referencias,
    [
      'CMSP WEB ou APP — Atividades e Material Digital: https://cmspweb.ip.tv/',
      `Livro Didático oficial adotado pela Unidade Escolar para ${scope.disciplina} (${scope.serie}).`,
      `SEDUC-SP. Escopo-Sequência do Currículo Paulista — ${scope.disciplina} (${scope.anoLetivo}).`,
      'Fontes complementares de aprofundamento (uso opcional): Canal Futura, Descomplica, Nostalgia, Smile and Learn, Khan Academy e acervos digitais educativos indicados pelo docente.',
    ],
    8
  );

  const farolSection = buildFarolPaulistaSection(scope, 'farol-prova-paulista', '6. Farol da Prova Paulista — Prioridades de Avaliação');

  const sections: AdaptedDocumentSection[] = [
    {
      id: 'justificativa',
      title: '1. Justificativa',
      paragraphs: justificativa,
    },
    {
      id: 'aproximacao-realidade',
      title: '2. Aproximação com a Realidade do Estudante',
      paragraphs: aproximacaoRealidade,
    },
    {
      id: 'escopo-titulo-conteudos-objetivos',
      title: '3. Título, Conteúdos e Objetivos (Alinhados ao Escopo-Sequência)',
      table: {
        title: `Matriz Curricular do Bimestre — ${scope.disciplina} (${scope.serie} / ${scope.bimestre})`,
        headers: ['Título (Escopo-Sequência)', 'Conteúdos', 'Objetivos', 'Habilidades / AE'],
        rows: escopoGuiaRows,
      },
      bullets: habilidades.length > 0 ? habilidades.slice(0, 10) : undefined,
    },
    {
      id: 'metodologias-ambientes',
      title: '4. Metodologias e Ambientes de Aprendizagem',
      table: {
        title: 'Metodologias e Espaços Previstos no Bimestre',
        headers: ['Metodologias', 'Ambientes de Aprendizagem'],
        rows: [
          [
            metodologias.map((m) => `• ${m}`).join('\n'),
            ambientes.map((a) => `• ${a}`).join('\n'),
          ],
        ],
      },
    },
    {
      id: 'situacoes-aprendizagem',
      title: '5. Situações de Aprendizagem e Organização das Atividades',
      table: {
        title: 'Estrutura de Atividades do Guia de Aprendizagem',
        headers: ['Modalidade de Atividade', 'Descrição e Encaminhamento Pedagógico'],
        rows: situacoesRows,
      },
    },
    ...(farolSection ? [farolSection] : []),
    buildGuiaAvaliacaoSection(
      scope,
      avaliacao,
      'criterios-avaliacao',
      `${farolSection ? '7' : '6'}. Critérios de Avaliação (Resolução SEDUC nº 104/2024)`
    ),
    {
      id: 'fontes-pesquisa',
      title: `${farolSection ? '8' : '7'}. Fontes de Pesquisa para o Estudante`,
      bullets: fontesPesquisa,
    },
    buildValidacaoGuiaSection(
      'validacao-comunidade',
      `${farolSection ? '9' : '8'}. Validação, Monitoramento (CGPG / Líderes de Turma) e Divulgação`
    ),
  ];

  const templateTags = {
    ...buildBaseTemplateTags(id, scope, 'guia-aprendizagem'),
    justificativa: justificativa.join('\n\n'),
    aproximacao_realidade: aproximacaoRealidade.join('\n\n'),
    estrategias: formatBulletSummary(metodologias, 8),
    ambientes_aprendizagem: formatBulletSummary(ambientes, 8),
    avaliacao: formatBulletSummary(avaliacao, 8),
    referencias: formatBulletSummary(fontesPesquisa, 8),
  };

  return {
    documentType: 'guia-aprendizagem',
    documentLabel: `Guia de Aprendizagem — ${etapaCurta}`,
    subtitle: `${scope.disciplina} • ${scope.serie} • ${scope.bimestre} (${scope.anoLetivo})`,
    legalBasis:
      'Currículo Paulista, BNCC, Resolução SEDUC nº 104/2024 (Avaliação Escolar) e Orientações Oficiais de Elaboração do Guia de Aprendizagem (SEDUC-SP).',
    generatedAt: new Date().toISOString(),
    identification: id,
    sections,
    templateTags,
    geminiPrompt: buildGeminiRefinementPrompt('guia-aprendizagem', extraction, scope, overrides),
    alignmentSummary: scope.alignment,
    sourceSummary: {
      fileName: extraction.fileName,
      detectedType: extraction.metadata.tipoDetectado,
      preservedSectionsCount: extraction.sections.length,
      scopeLessonsCount: scope.totalAulas,
    },
  };
}

// ============================================================================
// 2. PLANO DE RECOMPOSIÇÃO / RECUPERAÇÃO CONTÍNUA (SEDUC-SP)
// ============================================================================
function adaptPlanoRecomposicao(
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides
): AdaptedSeducDocument {
  const id = buildCommonIdentification(extraction, scope, overrides);
  const mapping = scope.subjectMapping;

  const recoveryContents = scope.officialRecoveryItems.map((r) => `${r.bimestre}: ${r.conteudo}`);
  const recoverySkills = scope.officialRecoveryItems.map((r) => `${r.bimestre}: ${r.habilidade}`);
  const recoveryLessons = scope.officialRecoveryItems.flatMap((r) => r.revisaoAulas);

  const focalSkills = mergeLists(
    recoverySkills,
    scope.uniqueSkills,
    12
  );
  const focalContents = mergeLists(
    recoveryContents,
    scope.uniqueContents,
    12
  );

  // Extra skills from original doc are great candidates for prerequisite/support skills
  const priorSkills = mergeLists(
    scope.alignment.extraInDocument.map((code) => {
      const found = extraction.pedagogical.habilidades.find((h) => h.code === code);
      return found?.description ? `${code} - ${found.description}` : `${code} (habilidade de suporte identificada no documento original)`;
    }),
    [
      `Habilidades estruturantes dos anos/bimestres anteriores necessárias para a consolidação de ${scope.uniqueContents.slice(0, 3).join(', ') || scope.disciplina}.`,
      'Leitura e interpretação de enunciados, identificação de informações explícitas/implícitas e raciocínio lógico-operatório básico.',
    ],
    6
  );

  const firstContent = scope.uniqueContents[0] || scope.disciplina;
  const secondContent = scope.uniqueContents[1] || scope.uniqueContents[0] || scope.disciplina;

  const matrizCognitivaRows: string[][] = [
    [
      'Grupo 1 — Recomposição Intensiva (Abaixo do Básico / Nível: Reconhecer e Identificar)',
      `Retomar vocabulário essencial, conceitos-base e procedimentos elementares de ${firstContent}.`,
      'Mediação direta do docente, roteiros estruturados em pequenos passos, apoio visual/concreto e pareamento com estudante monitor.',
      'Identifica definições básicas e executa tarefas guiadas com suporte.',
    ],
    [
      'Grupo 2 — Consolidação (Básico / Nível: Compreender e Aplicar)',
      `Aplicar regras, relações e procedimentos em situações-problema contextualizadas de ${firstContent} e ${secondContent}.`,
      'Estudo dirigido em duplas produtivas, rotação por estações e correção comentada com análise de erros recorrentes.',
      'Resolve exercícios contextualizados padrão Prova Paulista com autonomia progressiva.',
    ],
    [
      'Grupo 3 — Aprofundamento (Adequado / Avançado / Nível: Analisar e Resolver Problemas)',
      `Analisar múltiplos cenários, comparar estratégias e resolver desafios complexos integrando ${scope.uniqueContents.slice(0, 3).join(', ') || scope.disciplina}.`,
      'Aprendizagem baseada em desafios (PBL), monitoria entre pares e elaboração de justificativas argumentativas.',
      'Transfere o conhecimento para situações inéditas e apoia a sistematização coletiva.',
    ],
  ];

  // Build intervention schedule aligned with official recovery lessons or scope lessons
  const targetAulasCount = Math.min(10, Math.max(6, recoveryLessons.length || scope.weeks.length || 8));
  const cronogramaIntervencaoRows: string[][] = [];

  for (let i = 0; i < targetAulasCount; i++) {
    const aulaNum = i + 1;
    const revTopic =
      recoveryLessons[i] ||
      scope.lessons[Math.floor((i * Math.max(1, scope.lessons.length)) / targetAulasCount)]?.titulo ||
      focalContents[i % Math.max(1, focalContents.length)] ||
      `Retomada de ${scope.disciplina}`;

    const skillRef =
      focalSkills[i % Math.max(1, focalSkills.length)] || 'Habilidades essenciais do Escopo-Sequência';

    const fase =
      i === 0
        ? 'Diagnóstico e Ancoragem'
        : i < Math.ceil(targetAulasCount * 0.45)
        ? 'Recomposição Conceitual (Pequenos Passos)'
        : i < targetAulasCount - 1
        ? 'Prática Guiada e Reagrupamento Produtivo'
        : 'Reavaliação Formativa e Devolutiva';

    const metodologia =
      i === 0
        ? 'Sondagem diagnóstica rápida (exit ticket / questões disparadoras) e mapeamento de erros recorrentes.'
        : i % 3 === 1
        ? 'Modelagem passo a passo no quadro (Princípio de Rosenshine) seguida de prática guiada em duplas produtivas.'
        : i % 3 === 2
        ? 'Rotação por estações (Estação 1: apoio docente; Estação 2: prática estruturada; Estação 3: plataforma digital/desafios).'
        : 'Resolução de itens no formato Prova Paulista / SARESP com análise comentada dos distratores e feedback imediato.';

    cronogramaIntervencaoRows.push([
      `Encontro ${aulaNum}`,
      fase,
      revTopic,
      skillRef.slice(0, 160),
      metodologia,
    ]);
  }

  const estrategiasIntervencao = mergeLists(
    extraction.pedagogical.recuperacao,
    [
      'Reagrupamento produtivo baseado nos resultados da Prova Paulista, avaliações diagnósticas e observação contínua em sala.',
      'Retomada contínua nos primeiros 10–15 minutos das aulas regulares (aquecimento/espiralamento de habilidades em defasagem).',
      'Atendimento focado na Semana de Estudos Intensivos (SEI) e registro sistemático na SED e no sistema Professor Presente.',
      'Uso de tutoria entre pares (estudantes monitores), fichas escalonadas por nível cognitivo e devolutiva formativa individualizada.',
      ...(mapping?.acessibilidade?.slice(0, 2) || []),
    ],
    8
  );

  const avaliacaoRecomposicao = mergeLists(
    extraction.pedagogical.avaliacao,
    [
      'Avaliação diagnóstica inicial para definição dos grupos de intervenção.',
      'Verificações rápidas de compreensão (tickets de saída, resolução comentada e caderno de registros) ao final de cada bloco.',
      'Reavaliação somativa/processual com itens de múltipla escolha e dissertativos alinhados aos descritores da Prova Paulista e do SARESP.',
      'Análise qualitativa dos distratores (erros mais comuns) para replanejamento contínuo das intervenções.',
    ],
    6
  );

  const sections: AdaptedDocumentSection[] = [
    {
      id: 'fundamentacao',
      title: '1. Fundamentação Legal e Diretrizes SEDUC-SP',
      paragraphs: [
        'Fundamentado na Resolução SEDUC nº 42/2024 (diretrizes de Recuperação e Aprofundamento), na Resolução SEDUC nº 140/2025 (acompanhamento pedagógico e Professor Presente) e no Currículo Paulista.',
        `Este plano estrutura a Recomposição e a Recuperação Contínua de ${scope.disciplina} (${scope.serie} — ${scope.bimestre}/${scope.anoLetivo}), assegurando intervenções pedagógicas imediatas para estudantes com rendimento inferior a 5,0 ou com habilidades essenciais ainda em desenvolvimento, com registro na Secretaria Escolar Digital (SED).`,
      ],
    },
    {
      id: 'diagnostico-habilidades',
      title: '2. Diagnóstico e Habilidades Prioritárias do Escopo-Sequência',
      paragraphs: [
        ...scope.alignment.notes,
        overrides.metasPrioritarias
          ? `Foco prioritário informado pelo docente: ${overrides.metasPrioritarias}`
          : 'Mapeamento consolidado a partir dos descritores críticos do Escopo-Sequência e dos dados oficiais de recuperação da SEDUC-SP.',
      ],
      bullets: [
        ...focalSkills.map((s) => `Habilidade Focal: ${s}`),
        ...priorSkills.map((p) => `Habilidade Prévia / Suporte: ${p}`),
      ],
    },
    {
      id: 'conteudos-prioritarios',
      title: '3. Objetos de Conhecimento Prioritários para Recomposição',
      bullets: focalContents.length > 0 ? focalContents : [`Conteúdos estruturantes de ${scope.disciplina} (${scope.bimestre}).`],
    },
    {
      id: 'matriz-cognitiva',
      title: '4. Matriz de Alinhamento Cognitivo e Reagrupamento Produtivo',
      table: {
        title: 'Intervenção Diferenciada por Nível de Proficiência',
        headers: ['Grupo / Nível Cognitivo', 'Foco de Recomposição', 'Estratégia de Mediação', 'Evidência de Avanço Esperada'],
        rows: matrizCognitivaRows,
      },
    },
    {
      id: 'cronograma-intervencao',
      title: '5. Cronograma de Aulas de Recomposição e Recuperação Contínua',
      table: {
        title: `Sequência de Intervenção Pedagógica (${targetAulasCount} Encontros)`,
        headers: ['Encontro', 'Etapa', 'Objeto de Estudo / Aula de Referência', 'Habilidade Prioritária', 'Metodologia Ativa e Prática'],
        rows: cronogramaIntervencaoRows,
      },
    },
    {
      id: 'estrategias-acompanhamento',
      title: '6. Estratégias de Mediação, Acompanhamento (SED) e Recursos',
      bullets: [
        ...estrategiasIntervencao,
        ...(mapping?.recursos?.slice(0, 3).map((r: string) => `Recurso de Apoio: ${r}`) || [
          'Recurso de Apoio: Material Digital SEDUC-SP, listas escalonadas impressas e plataformas digitais.',
        ]),
      ],
    },
    {
      id: 'avaliacao-devolutiva',
      title: '7. Instrumentos de Reavaliação e Feedback Pedagógico',
      bullets: avaliacaoRecomposicao,
    },
    ...(buildFarolPaulistaSection(
      scope,
      'farol-prova-paulista',
      '8. Farol da Prova Paulista — Base Diagnóstica de Recomposição',
      `Referência oficial do Farol da Prova Paulista (${scope.anoLetivo}) utilizada para priorizar as aulas e Aprendizagens Essenciais (AEs) com maior incidência na avaliação externa de ${scope.disciplina} (${scope.serie}).`
    )
      ? [
          buildFarolPaulistaSection(
            scope,
            'farol-prova-paulista',
            '8. Farol da Prova Paulista — Base Diagnóstica de Recomposição',
            `Referência oficial do Farol da Prova Paulista (${scope.anoLetivo}) utilizada para priorizar as aulas e Aprendizagens Essenciais (AEs) com maior incidência na avaliação externa de ${scope.disciplina} (${scope.serie}).`
          )!,
        ]
      : []),
  ];

  const templateTags = {
    ...buildBaseTemplateTags(id, scope, 'recomposicao'),
    habilidades_focais: formatBulletSummary(focalSkills, 10),
    habilidades_previas: formatBulletSummary(priorSkills, 6),
    estrategias_intervencao: formatBulletSummary(estrategiasIntervencao, 8),
    avaliacao_recomposicao: formatBulletSummary(avaliacaoRecomposicao, 6),
  };

  return {
    documentType: 'recomposicao',
    documentLabel: SEDUC_DOCUMENT_LABELS.recomposicao,
    subtitle: `${scope.disciplina} • ${scope.serie} • ${scope.bimestre} (${scope.anoLetivo})`,
    legalBasis:
      'Resolução SEDUC 42/2024, Resolução SEDUC 140/2025, Currículo Paulista e Matriz de Referência da Prova Paulista / SARESP.',
    generatedAt: new Date().toISOString(),
    identification: id,
    sections,
    templateTags,
    geminiPrompt: buildGeminiRefinementPrompt('recomposicao', extraction, scope, overrides),
    alignmentSummary: scope.alignment,
    sourceSummary: {
      fileName: extraction.fileName,
      detectedType: extraction.metadata.tipoDetectado,
      preservedSectionsCount: extraction.sections.length,
      scopeLessonsCount: scope.totalAulas,
    },
  };
}

// ============================================================================
// 3. GUIA DE APRENDIZAGEM — ESPECÍFICO PARA O PEI (PROGRAMA ENSINO INTEGRAL)
// ============================================================================
function adaptGuiaAprendizagemPEI(
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides
): AdaptedSeducDocument {
  const id: Record<string, string> = {
    ...buildCommonIdentification(extraction, scope, overrides),
    'Modelo Escolar': 'Programa Ensino Integral (PEI — SEDUC-SP)',
  };
  const mapping = scope.subjectMapping;

  const justificativaPEI = mergeLists(
    extraction.pedagogical.justificativa,
    [
      `Este Guia de Aprendizagem do Programa Ensino Integral (PEI) orienta estudantes, famílias e equipe escolar no percurso de ${scope.disciplina} (${scope.serie} — ${scope.bimestre}/${scope.anoLetivo}), assegurando transparência, autorregulação e protagonismo juvenil em alinhamento ao Escopo-Sequência da SEDUC-SP.`,
      `Por meio da Pedagogia da Presença e da Educação Interdimensional, os objetos de conhecimento (${scope.uniqueContents.slice(0, 4).join('; ') || scope.disciplina}) são articulados ao Projeto de Vida dos estudantes, promovendo o desenvolvimento acadêmico de excelência aliado às competências socioemocionais.`,
    ],
    4
  );

  const principiosPremissasRows: string[][] = [
    [
      'Quatro Pilares da Educação',
      'Aprender a Conhecer (domínio conceitual do Escopo-Sequência), Aprender a Fazer (práticas investigativas e aplicação), Aprender a Conviver (trabalho colaborativo e empatia) e Aprender a Ser (autonomia, ética e Projeto de Vida).',
    ],
    [
      'Pedagogia da Presença & Educação Interdimensional',
      'Acompanhamento próximo e intencional do estudante em suas dimensões cognitiva, afetiva, social e produtiva, com escuta ativa durante as aulas e momentos de Tutoria.',
    ],
    [
      'Premissas do PEI',
      mergeLists(
        extraction.pedagogical.premissasPei,
        [
          'Protagonismo (estudante como sujeito ativo das aulas e monitorias); Formação Continuada (ATPCA/ATPCG); Excelência em Gestão (PDCA e acompanhamento de resultados); Corresponsabilidade (escola, estudantes e famílias); Replicabilidade (compartilhamento de boas práticas).',
        ],
        3
      ).join(' '),
    ],
  ];

  const articulacaoPeiRows: string[][] = [
    [
      'Projeto de Vida',
      `Conectar os aprendizados de ${scope.disciplina} (${scope.uniqueContents[0] || 'habilidades do bimestre'}) às escolhas acadêmicas, profissionais e cidadãs dos estudantes.`,
    ],
    [
      'Orientação de Estudos (OE) & Nivelamento',
      `Retomar habilidades prévias e consolidar técnicas de estudo (resumos, mapas mentais, resolução de questões Prova Paulista) vinculadas às aulas do Escopo-Sequência de ${scope.disciplina}.`,
    ],
    [
      'Tutoria',
      'Acompanhamento individualizado da rotina de estudos, metas do bimestre, organização do Guia de Aprendizagem e superação de dificuldades específicas.',
    ],
    [
      'Eletivas, Práticas Experimentais & Clubes Juvenis',
      `Desdobramento prático e interdisciplinar dos temas de ${scope.disciplina} em oficinas, experimentos, projetos de culminância e ações lideradas pelos jovens protagonistas.`,
    ],
  ];

  const cronogramaPeiRows: string[][] =
    scope.weeks.length > 0
      ? scope.weeks.map((w) => [
          `Semana ${w.semana}\n(${w.periodo})`,
          w.aulasRange,
          w.titulos.slice(0, 3).join('; ') || w.conteudos.slice(0, 2).join('; '),
          w.habilidades.slice(0, 2).join(' | ') || w.aprendizagensEssenciais.slice(0, 2).join(' | ') || 'Habilidades do Escopo-Sequência',
          w.feriadoOuEvento || 'Aula Regular + Alinhamento com OE/Tutoria',
        ])
      : [
          [
            `Semanas do ${scope.bimestre}`,
            id['Carga Horária / Aulas do Escopo'],
            scope.uniqueContents.slice(0, 4).join('; ') || scope.disciplina,
            scope.uniqueSkills.slice(0, 3).join(' | ') || 'Habilidades oficiais do bimestre',
            'Alinhamento Horizontal/Vertical PEI',
          ],
        ];

  const atividadesPeiRows: string[][] = [
    [
      'Atividades Prévias',
      mergeLists(
        extraction.pedagogical.atividadesPrevias,
        [
          'Leitura antecipada do Guia de Aprendizagem, sondagem diagnóstica e problematização inicial conectada ao repertório juvenil.',
        ],
        3
      ).join(' '),
    ],
    [
      'Atividades Autodidáticas',
      mergeLists(
        extraction.pedagogical.atividadesAutodidaticas,
        [
          'Estudo autônomo orientado pelo Material Digital SEDUC-SP, tarefas na Sala do Futuro/CMSP, fichamentos, mapas conceituais e registro de dúvidas para a aula seguinte e para a Orientação de Estudos.',
        ],
        3
      ).join(' '),
    ],
    [
      'Atividades Didático-Cooperativas',
      mergeLists(
        extraction.pedagogical.atividadesCooperativas,
        [
          mapping?.desafios?.aplicacao ||
            'Resolução de problemas em equipes produtivas, rotação por estações, debates estruturados, seminários e monitoria entre pares.',
        ],
        3
      ).join(' '),
    ],
    [
      'Atividades Complementares',
      mergeLists(
        extraction.pedagogical.atividadesComplementares,
        [
          mapping?.maker?.aplicacao || 'Projetos interdisciplinares, práticas experimentais, feiras/culminâncias e trilhas de aprofundamento ou nivelamento.',
        ],
        3
      ).join(' '),
    ],
  ];

  const socioemocionais = mergeLists(
    extraction.pedagogical.competenciasSocioemocionais,
    [
      ...scope.socioemocionalCompetencias.map(
        (c) => `${c.dimensao} (${c.habilidade}): ${c.descricao} — Práticas: ${c.estrategias.join(', ')}.`
      ),
      'Engajamento com os Outros (Iniciativa Social e Assertividade): participação ativa em debates, lideranças de turma e trabalhos cooperativos.',
      'Resiliência Emocional e Abertura ao Novo (Tolerância à Frustração e Curiosidade para Aprender): enfrentamento de desafios cognitivos complexos com postura investigativa.',
    ],
    6
  );

  const avaliacaoPei = mergeLists(
    extraction.pedagogical.avaliacao,
    [
      'Avaliação contínua, formativa e transparente, pautada em rubricas previamente compartilhadas com os estudantes no Guia de Aprendizagem.',
      'Instrumentos diversificados: registros autodidáticos, atividades cooperativas, tarefas digitais (CMSP), produções práticas/experimentais, autoavaliação e Prova Paulista.',
      'Nivelamento e Recuperação Contínua articulados com a Orientação de Estudos e Tutoria, utilizando o ciclo PDCA para recomposição imediata das aprendizagens.',
    ],
    6
  );

  const referenciasPei = mergeLists(
    extraction.pedagogical.referencias,
    [
      `SEDUC-SP. Escopo-Sequência do Currículo Paulista — ${scope.disciplina} (${scope.anoLetivo}).`,
      'SEDUC-SP. Diretrizes do Programa Ensino Integral (PEI) — Caderno do Gestor e Guia de Aprendizagem.',
      'SEDUC-SP. Material Digital — Sala do Futuro / CMSP.',
      'DELORS, Jacques. Educação: um tesouro a descobrir (Quatro Pilares da Educação — UNESCO).',
      'COSTA, Antonio Carlos Gomes da. Pedagogia da Presença.',
    ],
    8
  );

  const etapaCurtaPei = getStageShortLabel(scope.segmento);
  const aproximacaoPei = [
    `Os conteúdos de ${scope.disciplina} (${scope.uniqueContents.slice(0, 3).join(', ') || scope.bimestre}) são aproximados intencionalmente da realidade vivida pelos jovens, conectando situações cotidianas, profissões, Projeto de Vida e transformações sociais com postura ativa, crítica e criativa.`,
  ];
  const ambientesPei = buildAmbientesAprendizagem(scope.disciplina);
  const escopoPeiRows = buildOfficialEscopoGuiaRows(scope, extraction);
  const farolPeiSection = buildFarolPaulistaSection(
    scope,
    'farol-prova-paulista-pei',
    '7. Farol da Prova Paulista — Prioridades do Bimestre'
  );
  const fontesPei = mergeLists(
    extraction.pedagogical.referencias,
    [
      'CMSP WEB ou APP — Atividades e Material Digital: https://cmspweb.ip.tv/',
      `Livro Didático oficial adotado pela Unidade Escolar para ${scope.disciplina} (${scope.serie}).`,
      ...referenciasPei,
    ],
    8
  );

  const sections: AdaptedDocumentSection[] = [
    {
      id: 'justificativa-pei',
      title: '1. Justificativa da Unidade no Contexto do PEI',
      paragraphs: justificativaPEI,
    },
    {
      id: 'aproximacao-realidade-pei',
      title: '2. Aproximação com a Realidade do Estudante',
      paragraphs: aproximacaoPei,
    },
    {
      id: 'principios-premissas-pei',
      title: '3. Princípios, Quatro Pilares e Premissas do Programa Ensino Integral',
      table: {
        title: 'Alinhamento ao Modelo Pedagógico e de Gestão do PEI',
        headers: ['Eixo Estruturante do PEI', 'Aplicação Intencional no Bimestre'],
        rows: principiosPremissasRows,
      },
    },
    {
      id: 'escopo-titulo-conteudos-objetivos-pei',
      title: '4. Título, Conteúdos e Objetivos (Alinhados ao Escopo-Sequência)',
      table: {
        title: `Matriz Curricular PEI — ${scope.disciplina} (${scope.serie} / ${scope.bimestre})`,
        headers: ['Título (Escopo-Sequência)', 'Conteúdos', 'Objetivos', 'Habilidades / AE'],
        rows: escopoPeiRows,
      },
    },
    {
      id: 'atividades-metodologias-pei',
      title: '5. Atividades (Prévias, Autodidáticas, Cooperativas, Complementares) e Ambientes',
      table: {
        title: 'Organização Metodológica do Guia de Aprendizagem PEI',
        headers: ['Tipo de Atividade', 'Encaminhamento para o Estudante'],
        rows: atividadesPeiRows,
      },
      bullets: [`Ambientes de Aprendizagem: ${ambientesPei.join('; ')}.`],
    },
    {
      id: 'articulacao-parte-diversificada',
      title: '6. Alinhamento Horizontal e Articulação com a Parte Diversificada PEI',
      table: {
        title: 'Integração com os Componentes e Metodologias do PEI',
        headers: ['Componente / Metodologia PEI', 'Articulação com o Escopo-Sequência da Disciplina'],
        rows: articulacaoPeiRows,
      },
    },
    ...(farolPeiSection ? [farolPeiSection] : []),
    {
      id: 'socioemocionais-valores',
      title: `${farolPeiSection ? '8' : '7'}. Competências Socioemocionais, Valores e Temas Transversais`,
      bullets: [
        ...socioemocionais,
        ...mergeLists(
          extraction.pedagogical.valoresETemasTransversais,
          [
            'Valores PEI: valorização da educação pública, protagonismo juvenil, respeito à diversidade, ética, solidariedade e corresponsabilidade.',
          ],
          3
        ),
      ],
    },
    buildGuiaAvaliacaoSection(
      scope,
      avaliacaoPei,
      'avaliacao-pei',
      `${farolPeiSection ? '9' : '8'}. Critérios de Avaliação (Resolução SEDUC nº 104/2024) e Nivelamento`
    ),
    {
      id: 'referencias-pei',
      title: `${farolPeiSection ? '10' : '9'}. Fontes de Pesquisa para o Estudante`,
      bullets: fontesPei,
    },
    buildValidacaoGuiaSection(
      'validacao-comunidade-pei',
      `${farolPeiSection ? '11' : '10'}. Validação, Monitoramento (CGPG / Líderes de Turma) e Divulgação`
    ),
  ];

  const templateTags = {
    ...buildBaseTemplateTags(id, scope, 'guia-aprendizagem-pei'),
    justificativa_pei: justificativaPEI.join('\n\n'),
    aproximacao_realidade: aproximacaoPei.join('\n\n'),
    ambientes_aprendizagem: formatBulletSummary(ambientesPei, 8),
    socioemocionais: formatBulletSummary(socioemocionais, 6),
    avaliacao_pei: formatBulletSummary(avaliacaoPei, 6),
    referencias: formatBulletSummary(fontesPei, 8),
  };

  return {
    documentType: 'guia-aprendizagem-pei',
    documentLabel: `Guia de Aprendizagem PEI — ${etapaCurtaPei}`,
    subtitle: `${scope.disciplina} • ${scope.serie} • ${scope.bimestre} (${scope.anoLetivo}) • Programa Ensino Integral`,
    legalBasis:
      'Diretrizes do Programa Ensino Integral (PEI / SEDUC-SP), Resolução SEDUC nº 104/2024, Currículo Paulista, BNCC, Quatro Pilares da Educação e Pedagogia da Presença.',
    generatedAt: new Date().toISOString(),
    identification: {
      'Símbolo Institucional (Canto Superior Direito)': 'Inserir o símbolo da unidade de ensino no canto superior direito',
      ...id,
      'Etapa de Ensino': etapaCurtaPei,
    },
    sections,
    templateTags,
    geminiPrompt: buildGeminiRefinementPrompt('guia-aprendizagem-pei', extraction, scope, overrides),
    alignmentSummary: scope.alignment,
    sourceSummary: {
      fileName: extraction.fileName,
      detectedType: extraction.metadata.tipoDetectado,
      preservedSectionsCount: extraction.sections.length,
      scopeLessonsCount: scope.totalAulas,
    },
  };
}

// ============================================================================
// 4. PLANO DE EDUCAÇÃO INDIVIDUALIZADO / COLABORATIVO (PEI / PAEE / ENSINO COLABORATIVO)
// ============================================================================
function adaptPlanoEducacaoIndividualizado(
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides
): AdaptedSeducDocument {
  const id: Record<string, string> = {
    ...buildCommonIdentification(extraction, scope, overrides),
    'Estudante (Identificação Protegida / RA)': '[Preencher Iniciais ou RA — LGPD]',
    'Professor(a) Especialista (PAEE / Ensino Colaborativo)': pickFirstNonEmpty(
      overrides.professorEspecialista,
      'Prof.(a) Especialista PAEE [Preencher Nome]'
    ),
    'Modalidade de Atendimento': 'Sala Comum + Ensino Colaborativo / Atendimento Educacional Especializado (AEE)',
  };

  const mapping = scope.subjectMapping;

  const perfilEstudante = mergeLists(
    overrides.perfilEstudante ? [overrides.perfilEstudante] : [],
    extraction.pedagogical.perfilEstudante.length > 0
      ? extraction.pedagogical.perfilEstudante
      : [
          'Potencialidades e interesses: [Registrar interesses, hiperfocos, canais sensoriais preferenciais — visual, auditivo, cinestésico — e habilidades já consolidadas].',
          'Forma de comunicação e interação: [Registrar se utiliza fala oral, escrita, recursos visuais, Comunicação Aumentativa e Alternativa (CAA) ou apoio mediado].',
          'Nível atual de autonomia nas rotinas escolares: [Registrar atividades realizadas com autonomia e atividades que demandam mediação ou apoio estruturado].',
        ],
    6
  );

  const barreiras = mergeLists(
    overrides.barreiras ? overrides.barreiras.split(/[;\n]+/) : [],
    extraction.pedagogical.barreirasIdentificadas.length > 0
      ? extraction.pedagogical.barreirasIdentificadas
      : [
          'Barreiras Pedagógicas / Metodológicas: excesso de estímulos verbais extensos, enunciados longos sem fragmentação ou ausência de apoios visuais/concretos.',
          'Barreiras Comunicacionais / de Linguagem: vocabulário técnico abstrato sem glossário ilustrado ou comandos múltiplos simultâneos.',
          'Barreiras de Tempo e Organização: necessidade de ampliação de tempo, pausas reguladoras e previsibilidade da rotina de aula.',
          'Barreiras Atitudinais / Ambientais: necessidade de ambiente acolhedor, posicionamento estratégico na sala e sensibilização dos pares.',
        ],
    8
  );

  const acessibilidadeDisciplina: string[] = mergeLists(
    extraction.pedagogical.adequacoesCurriculares,
    mapping?.acessibilidade || [
      'Linguagem clara, objetiva e comandos curtos apresentados em etapas sequenciais (um passo por vez).',
      'Uso de recursos visuais, esquemas gráficos, materiais manipuláveis concretos e exemplos ligados ao cotidiano do estudante.',
      'Flexibilização do tempo de realização das atividades e mediação individualizada pelo docente regente e professor especialista.',
      'Avaliação diversificada valorizando respostas orais, apontamento, produções visuais, práticas ou adaptadas.',
    ],
    8
  );

  const tecnologiaAssistiva = mergeLists(
    extraction.pedagogical.tecnologiaAssistiva,
    [
      'Apoios visuais de rotina, cartões de passo a passo, organizadores gráficos e glossário ilustrado de termos da disciplina.',
      'Recursos digitais de acessibilidade: leitores de tela, ampliação de fonte (mín. 14–16pt / sans-serif), alto contraste, legenda/áudio e ditado por voz quando necessário.',
      'Comunicação Aumentativa e Alternativa (CAA), pranchas temáticas ou materiais táteis/adaptados conforme avaliação do PAEE.',
    ],
    6
  );

  // Build Curriculum Adaptation Matrix directly from the discipline's Scope-Sequence!
  const adaptationRows: string[][] = [];
  const sourceUnits =
    scope.weeks.length > 0
      ? scope.weeks.slice(0, 8).map((w) => ({
          periodo: `Semana ${w.semana} (${w.aulasRange})`,
          conteudo: w.conteudos.slice(0, 2).join('; ') || w.titulos.slice(0, 2).join('; '),
          habilidade: w.habilidades[0] || w.aprendizagensEssenciais[0] || 'Habilidade do Escopo-Sequência',
        }))
      : scope.uniqueContents.slice(0, 6).map((c, idx) => ({
          periodo: `Bloco ${idx + 1}`,
          conteudo: c,
          habilidade: scope.uniqueSkills[idx] || 'Habilidade do Currículo Paulista',
        }));

  if (sourceUnits.length === 0) {
    sourceUnits.push({
      periodo: `${scope.bimestre}`,
      conteudo: `Conteúdos essenciais de ${scope.disciplina}`,
      habilidade: 'Habilidades essenciais do Escopo-Sequência da disciplina',
    });
  }

  sourceUnits.forEach((unit, idx) => {
    const duaStrategy = acessibilidadeDisciplina[idx % acessibilidadeDisciplina.length];
    const objectiveAdapted = `Objetivo funcional acessível: reconhecer e aplicar, com apoio visual/guiado, os elementos essenciais de "${unit.conteudo}" em situações concretas e significativas.`;
    const evalAdapted =
      idx % 3 === 0
        ? 'Avaliação processual com enunciados objetivos, apoio visual, alternativas reduzidas e tempo ampliado.'
        : idx % 3 === 1
        ? 'Registro alternativo (oral, esquema gráfico, associação por cartões ou atividade prática mediada) com rubrica funcional.'
        : 'Portfólio de evolução individual + verificação em pequenos passos com mediação do professor regente e PAEE.';

    adaptationRows.push([
      unit.periodo,
      `${unit.conteudo}\n[Escopo: ${unit.habilidade.slice(0, 130)}]`,
      objectiveAdapted,
      duaStrategy,
      evalAdapted,
    ]);
  });

  const duaRows: string[][] = [
    [
      'Múltiplos Meios de Engajamento (O "Porquê" da Aprendizagem)',
      'Conectar o conteúdo aos interesses/hiperfocos do estudante, oferecer escolhas seguras de formato, manter rotina visual previsível e reforçar conquistas incrementais.',
    ],
    [
      'Múltiplos Meios de Representação (O "O quê" da Aprendizagem)',
      'Apresentar o conteúdo do Material Digital em formatos combinados: texto simplificado em fonte ampliada, esquemas/infográficos, áudio, vídeo legendado e demonstração concreta.',
    ],
    [
      'Múltiplos Meios de Ação e Expressão (O "Como" da Aprendizagem)',
      'Permitir que o estudante demonstre o aprendizado por meios variados (oralidade, mapas visuais, exercícios fragmentados, recursos digitais, modelos práticos ou mediação de escriba/leitor).',
    ],
  ];

  const colaboracaoRows: string[][] = [
    [
      'Professor(a) Regente da Disciplina',
      `Planejar as aulas com base no Escopo-Sequência de ${scope.disciplina}, aplicar estratégias do DUA na sala comum, adaptar enunciados/avaliações em parceria com o PAEE e acompanhar o avanço diário.`,
    ],
    [
      'Professor(a) Especialista (PAEE / Ensino Colaborativo)',
      'Coplanejar adequações curriculares e materiais acessíveis, atuar em coensino na sala comum ou no contraturno (AEE), selecionar Tecnologias Assistivas e orientar a equipe escolar.',
    ],
    [
      'Equipe Gestora / Coordenação Pedagógica',
      'Garantir tempos de planejamento colaborativo (ATPC), providenciar recursos/impressões acessíveis, articular a rede intersetorial e monitorar o registro oficial na SED.',
    ],
    [
      'Família / Responsáveis',
      'Compartilhar informações sobre rotina, interesses e estratégias efetivas em casa, participar das reuniões bimestrais de revisão do plano e apoiar a autonomia do estudante.',
    ],
  ];

  const metasRows: string[][] = [
    [
      'Curto Prazo (Semanas 1 a 3)',
      'Estabelecer vínculo, rotina visual previsível e acesso aos recursos de acessibilidade para participação ativa nas aulas iniciais do Escopo-Sequência.',
      'Engajamento nas atividades com apoio estruturado e uso dos recursos combinados.',
    ],
    [
      'Médio Prazo (Semanas 4 a 7)',
      `Demonstrar compreensão funcional dos conceitos centrais de ${scope.uniqueContents.slice(0, 2).join(' e ') || scope.disciplina} por meio de atividades flexibilizadas.`,
      'Realização de tarefas adaptadas com redução gradual do nível de ajuda/suporte.',
    ],
    [
      'Longo Prazo (Fechamento do Bimestre)',
      'Consolidar habilidades essenciais flexibilizadas do bimestre, ampliar a autonomia nas interações escolares e reavaliar metas para o bimestre seguinte.',
      'Evidências registradas em portfólio, rubrica funcional e parecer descritivo bimestral conjunto (Regente + PAEE).',
    ],
  ];

  const sections: AdaptedDocumentSection[] = [
    {
      id: 'fundamentacao-legal-inclusao',
      title: '1. Fundamentação Legal e Princípios do Ensino Colaborativo',
      paragraphs: [
        'Elaborado em conformidade com a Lei Brasileira de Inclusão (Lei nº 13.146/2015 — LBI), a Política Nacional de Educação Especial na Perspectiva da Educação Inclusiva, a Política de Educação Especial do Estado de São Paulo (SEDUC-SP) e os princípios do Desenho Universal para a Aprendizagem (DUA).',
        `Este Plano de Educação Individualizado / Colaborativo assegura o direito de acesso, permanência, participação e aprendizagem no componente ${scope.disciplina} (${scope.serie} — ${scope.bimestre}/${scope.anoLetivo}), articulando o Escopo-Sequência oficial com adequações razoáveis e atuação conjunta entre Professor Regente e Professor Especialista (PAEE).`,
      ],
    },
    {
      id: 'perfil-estudante',
      title: '2. Perfil Pedagógico Funcional, Potencialidades e Interesses',
      bullets: perfilEstudante,
    },
    {
      id: 'barreiras-acessibilidade',
      title: '3. Mapeamento de Barreiras e Recursos de Tecnologia Assistiva',
      bullets: [
        ...barreiras.map((b) => `Barreira: ${b}`),
        ...tecnologiaAssistiva.map((t) => `Recurso / Tecnologia Assistiva: ${t}`),
      ],
    },
    {
      id: 'principios-dua',
      title: '4. Estratégias do Desenho Universal para a Aprendizagem (DUA)',
      table: {
        title: `Aplicação do DUA em ${scope.disciplina}`,
        headers: ['Princípio do DUA', 'Estratégias Práticas em Sala Comum'],
        rows: duaRows,
      },
    },
    {
      id: 'adaptacao-escopo-sequencia',
      title: '5. Adaptação Curricular do Escopo-Sequência da Disciplina',
      table: {
        title: `Flexibilização Curricular — ${scope.disciplina} (${scope.serie} / ${scope.bimestre})`,
        headers: [
          'Período / Bloco',
          'Conteúdo e Habilidade do Escopo-Sequência',
          'Objetivo Funcional Flexibilizado',
          'Adequação Metodológica / Material (DUA)',
          'Estratégia de Avaliação Acessível',
        ],
        rows: adaptationRows,
      },
    },
    {
      id: 'metas-monitoramento',
      title: '6. Metas Pedagógicas e Indicadores de Progresso',
      table: {
        title: 'Planejamento de Metas (Curto, Médio e Longo Prazo)',
        headers: ['Horizonte', 'Meta Funcional Esperada', 'Indicador / Evidência de Progresso'],
        rows: metasRows,
      },
    },
    {
      id: 'articulacao-colaborativa',
      title: '7. Plano de Ação Colaborativa (Papéis e Corresponsabilidades)',
      table: {
        title: 'Rede de Apoio e Ensino Colaborativo',
        headers: ['Ator da Rede Colaborativa', 'Responsabilidades e Ações Conjuntas'],
        rows: colaboracaoRows,
      },
      bullets: extraction.pedagogical.articulacaoColaborativa.length > 0
        ? extraction.pedagogical.articulacaoColaborativa
        : undefined,
    },
    {
      id: 'revisao-assinaturas',
      title: '8. Acompanhamento Bimestral, Revisão Contínua e Ciência',
      paragraphs: [
        'Este plano é um documento vivo e processual, revisado colaborativamente ao final de cada bimestre (ou sempre que houver novas evidências pedagógicas) pelo Professor Regente, Professor Especialista (PAEE), Coordenação Pedagógica e Família/Responsáveis.',
        'Assinaturas / Ciência: Professor(a) Regente: _______________________ | Professor(a) Especialista PAEE: _______________________ | Coordenação Pedagógica: _______________________ | Responsável Legal: _______________________',
      ],
    },
    ...(buildFarolPaulistaSection(
      scope,
      'farol-prova-paulista-colab',
      '9. Referência de Priorização — Farol da Prova Paulista',
      `Referência para apoiar a flexibilização e acessibilidade das avaliações externas (Prova Paulista ${scope.anoLetivo}) em ${scope.disciplina} (${scope.serie}), assegurando tempo ampliado, leitura/mediação quando necessária e foco nas Aprendizagens Essenciais (AEs).`
    )
      ? [
          buildFarolPaulistaSection(
            scope,
            'farol-prova-paulista-colab',
            '9. Referência de Priorização — Farol da Prova Paulista',
            `Referência para apoiar a flexibilização e acessibilidade das avaliações externas (Prova Paulista ${scope.anoLetivo}) em ${scope.disciplina} (${scope.serie}), assegurando tempo ampliado, leitura/mediação quando necessária e foco nas Aprendizagens Essenciais (AEs).`
          )!,
        ]
      : []),
  ];

  const templateTags = {
    ...buildBaseTemplateTags(id, scope, 'pei-colaborativo'),
    professor_especialista: id['Professor(a) Especialista (PAEE / Ensino Colaborativo)'],
    perfil_estudante: formatBulletSummary(perfilEstudante, 6),
    barreiras: formatBulletSummary(barreiras, 8),
    adequacoes_curriculares: formatBulletSummary(acessibilidadeDisciplina, 8),
    tecnologia_assistiva: formatBulletSummary(tecnologiaAssistiva, 6),
  };

  return {
    documentType: 'pei-colaborativo',
    documentLabel: SEDUC_DOCUMENT_LABELS['pei-colaborativo'],
    subtitle: `${scope.disciplina} • ${scope.serie} • ${scope.bimestre} (${scope.anoLetivo}) • Educação Inclusiva / Ensino Colaborativo`,
    legalBasis:
      'Lei Brasileira de Inclusão (Lei nº 13.146/2015), Política de Educação Especial de São Paulo (SEDUC-SP), Currículo Paulista e Desenho Universal para a Aprendizagem (DUA).',
    generatedAt: new Date().toISOString(),
    identification: id,
    sections,
    templateTags,
    geminiPrompt: buildGeminiRefinementPrompt('pei-colaborativo', extraction, scope, overrides),
    alignmentSummary: scope.alignment,
    sourceSummary: {
      fileName: extraction.fileName,
      detectedType: extraction.metadata.tipoDetectado,
      preservedSectionsCount: extraction.sections.length,
      scopeLessonsCount: scope.totalAulas,
    },
  };
}

export function adaptSeducDocument(
  documentType: SeducDocumentType,
  extraction: ExtractedDocumentInfo,
  scope: ScopeSequenceMatch,
  overrides: AdaptationOverrides = {}
): AdaptedSeducDocument {
  switch (documentType) {
    case 'guia-aprendizagem':
      return adaptGuiaAprendizagem(extraction, scope, overrides);
    case 'recomposicao':
      return adaptPlanoRecomposicao(extraction, scope, overrides);
    case 'guia-aprendizagem-pei':
      return adaptGuiaAprendizagemPEI(extraction, scope, overrides);
    case 'pei-colaborativo':
      return adaptPlanoEducacaoIndividualizado(extraction, scope, overrides);
    default:
      return adaptGuiaAprendizagem(extraction, scope, overrides);
  }
}
