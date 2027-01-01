import { getCurriculumDataByYear } from '../../data/curriculumData';
import { OFFICIAL_RECOVERY_DATA_2026 } from '../../data/recoveryData2026';
import { MATRIZ_SOCIOEMOCIONAL } from '../../data/socioemocionalDatabase';
import { SUBJECT_MAPPINGS } from '../../data/subjectMappings';
import { getWeeksForBimestre } from '../../lib/documentGenerator';
import { AcademicYear, CurriculumItem } from '../../types';
import {
  allMappedDiversificada,
  allMappedTecnico,
  cleanItinerariosEMData,
} from '../curriculum/curriculumMappers';
import { getFarolPaulistaEntries } from '../curriculum/farolPaulistaService';
import { normalizeBimester, normalizeFilter } from '../curriculum/subjectCatalog';
import { normalizeText } from './documentExtractor';
import {
  AdaptationOverrides,
  ExtractedDocumentInfo,
  OfficialRecoverySnippet,
  ScopeAlignmentDiagnostics,
  ScopeSequenceMatch,
  ScopeWeekGroup,
} from './types';

function extractLessonNumber(aula: string | number | undefined): number {
  const match = String(aula || '').match(/\d+/);
  return match ? parseInt(match[0], 10) : 999;
}

function cleanPedagogicalEntry(text: string | undefined): string {
  if (!text) return '';
  return String(text)
    .replace(/atividade\s+verificadora(\s+de\s+aprendizagem)?/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function uniqueClean(values: Array<string | undefined>, limit = 60): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const clean = cleanPedagogicalEntry(raw);
    if (!clean || clean.length < 3) continue;
    const key = normalizeText(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= limit) break;
  }
  return out;
}

function extractCodesFromText(text: string): string[] {
  const matches = String(text || '').match(
    /\b(?:EF\d{2}[A-Z]{2}\d{2,3}[A-Z]?|EM13[A-Z]{2,4}\d{2,3}[A-Z]?|AE\d{1,2})\b/gi
  );
  if (!matches) return [];
  return Array.from(new Set(matches.map((m) => m.toUpperCase())));
}

interface CatalogDataset {
  categoria: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  anoLetivo: AcademicYear;
  items: CurriculumItem[];
}

function getAllCatalogDatasets(preferredYear: AcademicYear): CatalogDataset[] {
  const secondaryYear: AcademicYear = preferredYear === '2027' ? '2026' : '2027';
  return [
    { categoria: 'FGB', anoLetivo: preferredYear, items: getCurriculumDataByYear(preferredYear) },
    { categoria: 'DIVERSIFICADA', anoLetivo: '2026', items: allMappedDiversificada },
    { categoria: 'ITINERARIOS', anoLetivo: '2026', items: cleanItinerariosEMData },
    { categoria: 'TECNICO', anoLetivo: '2026', items: allMappedTecnico },
    { categoria: 'FGB', anoLetivo: secondaryYear, items: getCurriculumDataByYear(secondaryYear) },
  ];
}

function normalizeGrade(grade: string | undefined): string {
  if (!grade) return '';
  const n = normalizeText(grade);
  const ef = n.match(/([6-9])/);
  if (ef && /ano|ef|fundamental/.test(n)) return `${ef[1]}º Ano`;
  const em = n.match(/([1-3])/);
  if (em && /serie|em|medio/.test(n)) return `${em[1]}ª Série`;
  if (ef && !em) return `${ef[1]}º Ano`;
  if (em) return `${em[1]}ª Série`;
  return grade.trim();
}

function resolveRequestedBimesters(bimestreInput: string | undefined): {
  label: string;
  bimesters: string[];
} {
  const norm = normalizeText(bimestreInput || '');
  if (!norm || norm === 'todos') {
    return {
      label: '1º Bimestre',
      bimesters: ['1º Bimestre'],
    };
  }
  if (/1.*semestre|primeiro\s+semestre/.test(norm)) {
    return {
      label: '1º Semestre (1º e 2º Bimestres)',
      bimesters: ['1º Bimestre', '2º Bimestre'],
    };
  }
  if (/2.*semestre|segundo\s+semestre/.test(norm)) {
    return {
      label: '2º Semestre (3º e 4º Bimestres)',
      bimesters: ['3º Bimestre', '4º Bimestre'],
    };
  }
  if (/anual|ano\s+todo|todos\s+os\s+bimestres/.test(norm)) {
    return {
      label: 'Anual (1º ao 4º Bimestre)',
      bimesters: ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'],
    };
  }

  const num = normalizeBimester(bimestreInput || '');
  if (['1', '2', '3', '4'].includes(num)) {
    return {
      label: `${num}º Bimestre`,
      bimesters: [`${num}º Bimestre`],
    };
  }

  return {
    label: '1º Bimestre',
    bimesters: ['1º Bimestre'],
  };
}

function subjectMatches(itemDisciplina: string | undefined, targetDisciplina: string): boolean {
  const a = normalizeFilter(itemDisciplina);
  const b = normalizeFilter(targetDisciplina);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a === 'linguainglesa' && b === 'ingles') return true;
  if (a === 'ingles' && b === 'linguainglesa') return true;
  if (a === 'redacaoeleitura' && b === 'redacaoeleitura') return true;
  return a.includes(b) || b.includes(a);
}

function findSubjectMapping(disciplina: string): Record<string, any> | undefined {
  const target = normalizeFilter(disciplina);
  const exactKey = Object.keys(SUBJECT_MAPPINGS).find((key) => normalizeFilter(key) === target);
  if (exactKey) return SUBJECT_MAPPINGS[exactKey];
  const fuzzyKey = Object.keys(SUBJECT_MAPPINGS).find((key) => {
    const nk = normalizeFilter(key);
    return nk.includes(target) || target.includes(nk);
  });
  return fuzzyKey ? SUBJECT_MAPPINGS[fuzzyKey] : undefined;
}

function findOfficialRecoveryItems(
  disciplina: string,
  serie: string,
  bimesters: string[]
): OfficialRecoverySnippet[] {
  const targetDisc = normalizeFilter(disciplina);
  const targetSerie = normalizeFilter(serie);
  const discKey = Object.keys(OFFICIAL_RECOVERY_DATA_2026).find((k) => {
    const nk = normalizeFilter(k);
    return nk === targetDisc || nk.includes(targetDisc) || targetDisc.includes(nk);
  });
  if (!discKey) return [];

  const gradeMap = OFFICIAL_RECOVERY_DATA_2026[discKey];
  const gradeKey = Object.keys(gradeMap).find((k) => {
    const nk = normalizeFilter(k);
    return nk === targetSerie || nk.includes(targetSerie) || targetSerie.includes(nk);
  });
  if (!gradeKey) return [];

  const bimMap = gradeMap[gradeKey];
  const targetBims = new Set(bimesters.map((b) => normalizeBimester(b)));
  const snippets: OfficialRecoverySnippet[] = [];

  for (const [bimKey, list] of Object.entries(bimMap)) {
    if (targetBims.size === 0 || targetBims.has(normalizeBimester(bimKey))) {
      for (const item of list || []) {
        snippets.push({
          bimestre: bimKey,
          habilidade: item.habilidade,
          conteudo: item.conteudo,
          revisaoAulas: item.revisaoAulas || [],
        });
      }
    }
  }

  // Fallback: if specific bimester has no recovery items, return all available for the grade/subject
  if (snippets.length === 0) {
    for (const [bimKey, list] of Object.entries(bimMap)) {
      for (const item of list || []) {
        snippets.push({
          bimestre: bimKey,
          habilidade: item.habilidade,
          conteudo: item.conteudo,
          revisaoAulas: item.revisaoAulas || [],
        });
      }
    }
  }

  return snippets;
}

function buildWeeklyDistribution(
  lessons: CurriculumItem[],
  bimesters: string[],
  academicYear: AcademicYear
): ScopeWeekGroup[] {
  if (lessons.length === 0) return [];

  const groups: ScopeWeekGroup[] = [];
  let runningWeekCounter = 1;

  for (const bim of bimesters) {
    const bimNum = normalizeBimester(bim);
    const bimLessons = lessons
      .filter((l) => normalizeBimester(l.bimestre) === bimNum)
      .sort((a, b) => extractLessonNumber(a.aula) - extractLessonNumber(b.aula));

    if (bimLessons.length === 0) continue;

    const calendarWeeks = getWeeksForBimestre(bim, academicYear);
    const teachingWeeksCount = Math.max(1, Math.min(calendarWeeks.length, Math.max(6, calendarWeeks.length - 2)));

    // Use explicit semanaInicio when present on lessons; otherwise distribute evenly across teaching weeks
    const hasExplicitWeeks = bimLessons.some((l) => typeof l.semanaInicio === 'number' && l.semanaInicio > 0);
    const buckets = new Map<number, CurriculumItem[]>();

    if (hasExplicitWeeks) {
      for (const lesson of bimLessons) {
        const w = Math.max(1, Math.min(calendarWeeks.length, lesson.semanaInicio || 1));
        const existing = buckets.get(w) || [];
        existing.push(lesson);
        buckets.set(w, existing);
      }
    } else {
      const perWeek = Math.max(1, Math.ceil(bimLessons.length / teachingWeeksCount));
      bimLessons.forEach((lesson, idx) => {
        const w = Math.min(teachingWeeksCount, Math.floor(idx / perWeek) + 1);
        const existing = buckets.get(w) || [];
        existing.push(lesson);
        buckets.set(w, existing);
      });
    }

    const sortedWeekNumbers = Array.from(buckets.keys()).sort((a, b) => a - b);
    for (const wNum of sortedWeekNumbers) {
      const weekLessons = buckets.get(wNum) || [];
      const cal = calendarWeeks[wNum - 1] || {
        num: wNum,
        period: `Semana ${wNum} (${bim})`,
        holiday: '',
      };

      const nums = weekLessons.map((l) => extractLessonNumber(l.aula)).filter((n) => n < 999);
      const aulasRange =
        nums.length === 0
          ? `${weekLessons.length} aula(s)`
          : nums.length === 1
          ? `Aula ${nums[0]}`
          : `Aulas ${Math.min(...nums)} a ${Math.max(...nums)}`;

      groups.push({
        semana: bimesters.length > 1 ? runningWeekCounter : wNum,
        periodo: bimesters.length > 1 ? `${bim} — ${cal.period}` : cal.period,
        feriadoOuEvento: cal.holiday || '',
        aulasRange,
        aulas: weekLessons,
        titulos: uniqueClean(weekLessons.map((l) => l.titulo), 12),
        conteudos: uniqueClean(
          weekLessons.map((l) => l.objetoConhecimento || l.conteudo),
          12
        ),
        habilidades: uniqueClean(
          weekLessons.map((l) =>
            l.habilidadeCodigo && l.habilidadeTexto
              ? `${l.habilidadeCodigo} - ${l.habilidadeTexto}`
              : l.habilidade
          ),
          12
        ),
        objetivos: uniqueClean(weekLessons.map((l) => l.objetivos), 12),
        aprendizagensEssenciais: uniqueClean(
          weekLessons.map((l) => l.aprendizagem || l.habilidade),
          12
        ),
      });
      runningWeekCounter++;
    }
  }

  return groups;
}

function getSocioemocionalSummary(serie: string, bimesters: string[]) {
  const results: ScopeSequenceMatch['socioemocionalCompetencias'] = [];
  for (const row of MATRIZ_SOCIOEMOCIONAL) {
    const gradeData = row.grades[serie] || Object.values(row.grades)[0];
    const bimData =
      gradeData?.bimestres[bimesters[0]] || (gradeData ? Object.values(gradeData.bimestres)[0] : undefined);
    results.push({
      dimensao: row.dimension,
      descricao: row.descricao || '',
      habilidade: bimData?.habilidade || row.dimension,
      estrategias: bimData?.estrategias || ['Roda de conversa', 'Autoavaliação orientada'],
    });
  }
  return results;
}

export function matchScopeSequence(
  extraction: ExtractedDocumentInfo,
  overrides: AdaptationOverrides = {}
): ScopeSequenceMatch {
  const warnings: string[] = [];

  const disciplina = (overrides.disciplina || extraction.metadata.disciplina || 'Matemática').trim();
  const serieRaw = overrides.serie || extraction.metadata.serie || '6º Ano';
  const serie = normalizeGrade(serieRaw);
  const segmento: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO' = /Série/i.test(serie)
    ? 'ENSINO MÉDIO'
    : 'ENSINO FUNDAMENTAL ANOS FINAIS';

  const requestedYear: AcademicYear = overrides.anoLetivo || extraction.metadata.anoLetivo || '2026';
  const bimesterSpec = resolveRequestedBimesters(overrides.bimestre || extraction.metadata.bimestre);
  const targetBimNums = new Set(bimesterSpec.bimesters.map((b) => normalizeBimester(b)));

  const datasets = getAllCatalogDatasets(requestedYear);

  let matchedLessons: CurriculumItem[] = [];
  let matchedCategoria: ScopeSequenceMatch['categoria'] = 'CUSTOM';
  let sourceYear: AcademicYear = requestedYear;

  for (const ds of datasets) {
    const bySubject = ds.items.filter((item) => subjectMatches(item.disciplina, disciplina));
    if (bySubject.length === 0) continue;

    const byGrade = bySubject.filter((item) => normalizeFilter(item.ano) === normalizeFilter(serie));
    const gradePool = byGrade.length > 0 ? byGrade : [];
    if (gradePool.length === 0) continue;

    const byBim = gradePool.filter((item) => targetBimNums.has(normalizeBimester(item.bimestre)));
    if (byBim.length > 0) {
      matchedLessons = byBim;
      matchedCategoria = ds.categoria;
      sourceYear = ds.anoLetivo;
      break;
    }
  }

  // Fallback: subject exists for another grade or bimester in catalog
  if (matchedLessons.length === 0) {
    for (const ds of datasets) {
      const bySubjectAndGrade = ds.items.filter(
        (item) =>
          subjectMatches(item.disciplina, disciplina) &&
          normalizeFilter(item.ano) === normalizeFilter(serie)
      );
      if (bySubjectAndGrade.length > 0) {
        matchedLessons = bySubjectAndGrade;
        matchedCategoria = ds.categoria;
        sourceYear = ds.anoLetivo;
        warnings.push(
          `Não há aulas cadastradas especificamente para ${bimesterSpec.label} em ${disciplina} (${serie}); carregadas todas as aulas disponíveis da série (${matchedLessons.length}).`
        );
        break;
      }
    }
  }

  if (matchedLessons.length === 0) {
    warnings.push(
      `Escopo-sequência oficial não encontrado para "${disciplina}" (${serie} / ${bimesterSpec.label} / ${requestedYear}). A adaptação usará os dados extraídos do documento e referências pedagógicas gerais.`
    );
  } else if (sourceYear !== requestedYear) {
    warnings.push(
      `O componente "${disciplina}" (${serie}) utilizou a base oficial do Escopo-Sequência ${sourceYear} como referência para o ano letivo ${requestedYear}.`
    );
  }

  matchedLessons = [...matchedLessons].sort((a, b) => {
    const bimDiff = Number(normalizeBimester(a.bimestre)) - Number(normalizeBimester(b.bimestre));
    if (bimDiff !== 0) return bimDiff;
    return extractLessonNumber(a.aula) - extractLessonNumber(b.aula);
  });

  const canonicalDisciplina = matchedLessons[0]?.disciplina || disciplina;
  const weeks = buildWeeklyDistribution(matchedLessons, bimesterSpec.bimesters, requestedYear);

  const uniqueSkills = uniqueClean(
    matchedLessons.map((l) =>
      l.habilidadeCodigo && l.habilidadeTexto
        ? `${l.habilidadeCodigo} - ${l.habilidadeTexto}`
        : l.habilidade
    ),
    60
  );
  const uniqueSkillCodes = Array.from(
    new Set(uniqueSkills.flatMap((s) => extractCodesFromText(s)))
  );
  const uniqueContents = uniqueClean(
    matchedLessons.map((l) => l.objetoConhecimento || l.conteudo),
    60
  );
  const uniqueObjectives = uniqueClean(matchedLessons.map((l) => l.objetivos), 60);
  const uniqueEssentialLearnings = uniqueClean(
    matchedLessons.map((l) => l.aprendizagem || l.habilidade),
    60
  );

  // Cross-check extracted document skills vs official scope-sequence skills
  const docCodes = new Set(extraction.pedagogical.habilidades.map((h) => h.code.toUpperCase()));
  const scopeCodeSet = new Set(uniqueSkillCodes);

  const matchedSkillCodes = uniqueSkillCodes.filter((code) => docCodes.has(code));
  const missingFromDocument = uniqueSkillCodes.filter((code) => !docCodes.has(code));
  const extraInDocument = Array.from(docCodes).filter((code) => !scopeCodeSet.has(code));

  const coveragePercent =
    uniqueSkillCodes.length > 0
      ? Math.round((matchedSkillCodes.length / uniqueSkillCodes.length) * 100)
      : 0;

  const alignmentNotes: string[] = [];
  if (extraction.charCount === 0) {
    alignmentNotes.push('Modo catálogo direto: documento gerado integralmente a partir do Escopo-Sequência oficial.');
  } else if (uniqueSkillCodes.length > 0) {
    alignmentNotes.push(
      `Cobertura de habilidades do Escopo-Sequência no documento original: ${matchedSkillCodes.length}/${uniqueSkillCodes.length} (${coveragePercent}%).`
    );
    if (missingFromDocument.length > 0) {
      alignmentNotes.push(
        `${missingFromDocument.length} habilidade(s) do Escopo-Sequência foram incorporadas automaticamente: ${missingFromDocument.join(', ')}.`
      );
    }
    if (extraInDocument.length > 0) {
      alignmentNotes.push(
        `${extraInDocument.length} habilidade(s) do documento original pertencem a outros períodos/anos e podem atuar como habilidades prévias/de suporte: ${extraInDocument.join(', ')}.`
      );
    }
  } else {
    alignmentNotes.push(
      'O Escopo-Sequência selecionado utiliza descrições sem código BNCC padronizado; o alinhamento foi realizado por conteúdos, objetivos e sequência de aulas.'
    );
  }

  const alignment: ScopeAlignmentDiagnostics = {
    matchedSkillCodes,
    missingFromDocument,
    extraInDocument,
    coveragePercent,
    notes: alignmentNotes,
  };

  return {
    disciplina: canonicalDisciplina,
    categoria: matchedCategoria,
    segmento,
    serie,
    bimestre: bimesterSpec.label,
    bimestresIncluidos: bimesterSpec.bimesters,
    anoLetivo: requestedYear,
    anoLetivoFonte: sourceYear,
    totalAulas: matchedLessons.length,
    lessons: matchedLessons,
    weeks,
    uniqueSkills,
    uniqueSkillCodes,
    uniqueContents,
    uniqueObjectives,
    uniqueEssentialLearnings,
    subjectMapping: findSubjectMapping(canonicalDisciplina),
    officialRecoveryItems: findOfficialRecoveryItems(canonicalDisciplina, serie, bimesterSpec.bimesters),
    farolPaulista: getFarolPaulistaEntries(canonicalDisciplina, serie, bimesterSpec.bimesters),
    socioemocionalCompetencias: getSocioemocionalSummary(serie, bimesterSpec.bimesters),
    alignment,
    warnings,
  };
}

export interface ScopeCatalogEntry {
  disciplina: string;
  categoria: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  anosLetivos: AcademicYear[];
  series: string[];
  bimestres: string[];
  totalAulas: number;
}

export function listAvailableScopeCatalog(): ScopeCatalogEntry[] {
  const map = new Map<
    string,
    {
      disciplina: string;
      categoria: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
      anosLetivos: Set<AcademicYear>;
      series: Set<string>;
      bimestres: Set<string>;
      totalAulas: number;
    }
  >();

  const sources: CatalogDataset[] = [
    { categoria: 'FGB', anoLetivo: '2026', items: getCurriculumDataByYear('2026') },
    { categoria: 'FGB', anoLetivo: '2027', items: getCurriculumDataByYear('2027') },
    { categoria: 'DIVERSIFICADA', anoLetivo: '2026', items: allMappedDiversificada },
    { categoria: 'ITINERARIOS', anoLetivo: '2026', items: cleanItinerariosEMData },
    { categoria: 'TECNICO', anoLetivo: '2026', items: allMappedTecnico },
  ];

  for (const src of sources) {
    for (const item of src.items) {
      const disc = (item.disciplina || '').trim();
      if (!disc) continue;
      const key = `${src.categoria}::${normalizeFilter(disc)}`;
      const entry = map.get(key) || {
        disciplina: disc,
        categoria: src.categoria,
        anosLetivos: new Set<AcademicYear>(),
        series: new Set<string>(),
        bimestres: new Set<string>(),
        totalAulas: 0,
      };
      entry.anosLetivos.add(src.anoLetivo);
      if (item.ano) entry.series.add(item.ano);
      if (item.bimestre) entry.bimestres.add(item.bimestre);
      entry.totalAulas += 1;
      map.set(key, entry);
    }
  }

  return Array.from(map.values())
    .map((entry) => ({
      disciplina: entry.disciplina,
      categoria: entry.categoria,
      anosLetivos: Array.from(entry.anosLetivos).sort(),
      series: Array.from(entry.series).sort(),
      bimestres: Array.from(entry.bimestres).sort(),
      totalAulas: entry.totalAulas,
    }))
    .sort((a, b) => a.categoria.localeCompare(b.categoria) || a.disciplina.localeCompare(b.disciplina, 'pt-BR'));
}
