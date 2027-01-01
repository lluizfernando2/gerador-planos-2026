import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Inbox, Loader2, Sparkles } from 'lucide-react';
import {
  FUNDAMENTAL_DIVERSIFICADA_SUBJECTS,
  FUNDAMENTAL_FGB_SUBJECTS,
  MEDIO_DIVERSIFICADA_SUBJECTS,
  MEDIO_FGB_SUBJECTS,
  MEDIO_ITINERARIOS_SUBJECTS,
  MEDIO_TECNICO_SUBJECTS,
} from '../../features/curriculum/subjectCatalog';
import {
  getAvailableGradesForOfficialSubject,
  hasOfficial2027SubjectData,
} from '../../features/curriculum/curriculumMappers';
import {
  getFarolEvaluatedLessonsMap,
  getFarolPaulistaBimester,
} from '../../features/curriculum/farolPaulistaService';
import { getWeeksForBimestre } from '../../lib/documentGenerator';
import { AcademicYear, CurriculumItem } from '../../types';

export interface AvailableLessonsPanelProps {
  academicYear: AcademicYear;
  dataSource: 'oficial' | 'upload';
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  planSubject: string;
  planGrade?: string;
  planBimester: string;
  lessons: CurriculumItem[];
  selectedPlanLessons: Set<string>;
  isGeneratingPlan: boolean;
  onSelectAll: (lessons: CurriculumItem[]) => void;
  onDeselectAll: (lessons: CurriculumItem[]) => void;
  onToggleLesson: (key: string) => void;
  onGeneratePlan: () => void;
  onSwitchTo2026?: () => void;
  onSwitchToUpload?: () => void;
}

export function AvailableLessonsPanel({
  academicYear,
  dataSource,
  selectedSegment,
  subjectCategory,
  planSubject,
  planGrade,
  planBimester,
  lessons,
  selectedPlanLessons,
  isGeneratingPlan,
  onSelectAll,
  onDeselectAll,
  onToggleLesson,
  onGeneratePlan,
  onSwitchTo2026,
  onSwitchToUpload,
}: AvailableLessonsPanelProps) {
  const [showFarol, setShowFarol] = useState(false);

  const farolBimester = useMemo(() => {
    if (dataSource !== 'oficial' || academicYear !== '2027' || !planGrade) return undefined;
    return getFarolPaulistaBimester(planSubject, planGrade, planBimester);
  }, [dataSource, academicYear, planSubject, planGrade, planBimester]);

  const farolLessonsMap = useMemo(() => {
    if (!farolBimester || !planGrade) return new Map<number, Array<{ aeCodigo: string; descricao: string }>>();
    return getFarolEvaluatedLessonsMap(planSubject, planGrade, planBimester);
  }, [farolBimester, planSubject, planGrade, planBimester]);

  const isConstruction =
    dataSource === 'oficial' &&
    ((selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS' &&
      !(subjectCategory === 'FGB' ? FUNDAMENTAL_FGB_SUBJECTS : FUNDAMENTAL_DIVERSIFICADA_SUBJECTS).find(
        (s) => s.id === planSubject
      )?.ready) ||
      (selectedSegment === 'ENSINO MÉDIO' &&
        !(
          subjectCategory === 'FGB'
            ? MEDIO_FGB_SUBJECTS
            : subjectCategory === 'DIVERSIFICADA'
            ? MEDIO_DIVERSIFICADA_SUBJECTS
            : subjectCategory === 'TECNICO'
            ? MEDIO_TECNICO_SUBJECTS
            : MEDIO_ITINERARIOS_SUBJECTS
        ).find((s) => s.id === planSubject)?.ready));

  const isMissing2027Subject =
    dataSource === 'oficial' &&
    academicYear === '2027' &&
    !hasOfficial2027SubjectData(selectedSegment, subjectCategory, planSubject);

  const availableGrades2027 =
    dataSource === 'oficial' && academicYear === '2027' && !isMissing2027Subject
      ? getAvailableGradesForOfficialSubject(selectedSegment, subjectCategory, planSubject, '2027')
      : [];

  if (isMissing2027Subject) {
    const categoryLabel =
      subjectCategory === 'FGB'
        ? selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
          ? 'Anos Finais'
          : 'Ensino Médio'
        : subjectCategory === 'DIVERSIFICADA'
        ? 'Parte Diversificada'
        : subjectCategory === 'ITINERARIOS'
        ? 'Itinerários Formativos'
        : 'Ensino Técnico';

    return (
      <div className="ui-notice p-5 text-left space-y-3">
        <div className="space-y-1">
          <span className="text-[11px] font-semibold text-[var(--warn-ink)] block">
            Base 2027 &middot; {categoryLabel}
          </span>
          <h4 className="font-semibold text-[var(--warn-strong)] text-sm">
            Sistema sendo atualizado em breve
          </h4>
        </div>
        <p className="text-xs text-[var(--warn-strong)] leading-relaxed">
          O arquivo oficial de 2027 para <strong>{planSubject}</strong> ({categoryLabel}) ainda não foi publicado na
          base do sistema. Nenhuma aula de 2026 foi exibida para evitar mistura de matrizes.
        </p>
        {(onSwitchTo2026 || onSwitchToUpload) && (
          <div className="flex flex-col gap-2 pt-1">
            {onSwitchTo2026 && (
              <button
                type="button"
                onClick={onSwitchTo2026}
                className="ui-btn ui-btn-primary w-full h-9"
              >
                Usar base de 2026
              </button>
            )}
            {onSwitchToUpload && (
              <button
                type="button"
                onClick={onSwitchToUpload}
                className="ui-btn ui-btn-secondary w-full h-9"
              >
                Importar Planilha Própria
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  if (isConstruction) {
    return (
      <div className="ui-notice p-5 text-left space-y-2.5">
        <h4 className="font-semibold text-[var(--warn-strong)] text-sm">
          Matriz em integração
        </h4>
        <p className="text-xs text-[var(--warn-strong)] leading-relaxed">
          A matriz oficial de <strong>{planSubject}</strong> para o{' '}
          {selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS' ? 'Ensino Fundamental' : 'Ensino Médio'} está em
          preparação.
        </p>
        <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed bg-[var(--bg-elevated)] p-2.5 rounded-md border border-[var(--warn-border)]">
          <strong>Dica:</strong> use a opção <strong>Planilha própria</strong> acima para importar o escopo desta
          disciplina agora mesmo.
        </p>
      </div>
    );
  }

  const keyPrefix = dataSource === 'oficial' ? 'oficial|' : 'upload|';
  const activeSelectedCount = Array.from(selectedPlanLessons).filter((k: string) => k.startsWith(keyPrefix)).length;
  const weeksCount = getWeeksForBimestre(planBimester, academicYear).length;

  return (
    <section className="ui-panel overflow-hidden flex flex-col h-[440px]">
      <div className="bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] px-4 py-3 shrink-0 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="ui-panel-title">Aulas do bimestre</h3>
          <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
            {activeSelectedCount} de {lessons.length} selecionadas
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSelectAll(lessons)}
            className="ui-btn ui-btn-secondary h-7 px-2.5 text-[11px]"
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => onDeselectAll(lessons)}
            className="ui-btn ui-btn-ghost h-7 px-2 text-[11px]"
          >
            Limpar
          </button>
        </div>
      </div>

      {farolBimester && (
        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] shrink-0">
          <button
            type="button"
            onClick={() => setShowFarol((prev) => !prev)}
            className="w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-inset)] transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink-primary)] min-w-0">
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-solid)] shrink-0" />
              <span className="truncate">
                Farol da Prova Paulista &middot; {farolBimester.totalQuestoes} questões
              </span>
            </span>
            {showFarol ? (
              <ChevronUp className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)] shrink-0" />
            )}
          </button>
          {showFarol && (
            <div className="px-3.5 pb-2.5 max-h-40 overflow-y-auto atelier-scroll space-y-2 text-[11px] border-t border-[var(--border-subtle)] pt-2">
              {farolBimester.aprendizagens.map((ae) => (
                <div key={ae.codigo} className="space-y-0.5">
                  <div className="font-semibold text-[var(--ink-primary)] flex items-center justify-between gap-2">
                    <span>
                      {ae.codigo} &middot; {ae.questoes} quest.
                    </span>
                    {ae.habilidadesPrioritarias && ae.habilidadesPrioritarias.length > 0 && (
                      <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                        {ae.habilidadesPrioritarias.join(', ')}
                      </span>
                    )}
                  </div>
                  <ul className="space-y-0.5 text-[var(--ink-secondary)] pl-2 border-l border-[var(--border-subtle)]">
                    {ae.conteudosAvaliados.map((c, idx) => (
                      <li key={idx} className="leading-snug">
                        {c.descricao}{' '}
                        {c.aulas && (
                          <span className="font-mono text-[10px] text-[var(--ink-muted)]">
                            (Aulas: {c.aulas})
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="overflow-y-auto atelier-scroll divide-y divide-[var(--border-subtle)] flex-1 bg-[var(--bg-card)]">
        {lessons.length > 0 ? (
          lessons.map((lesson) => {
            const key = dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
            const isChecked = selectedPlanLessons.has(key);
            const lessonNum = parseInt(String(lesson.aula || '').replace(/\D/g, ''), 10);
            const farolHits = Number.isFinite(lessonNum) ? farolLessonsMap.get(lessonNum) : undefined;
            const farolTitle = farolHits
              ? farolHits.map((h) => `${h.aeCodigo}: ${h.descricao}`).join(' | ')
              : undefined;
            return (
              <div
                key={key}
                onClick={() => onToggleLesson(key)}
                className={`px-3.5 py-2.5 text-xs text-left cursor-pointer transition-colors flex gap-2.5 items-start ${
                  isChecked
                    ? 'bg-[var(--accent-soft)] hover:brightness-97'
                    : 'bg-transparent hover:bg-[var(--bg-inset)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => {}}
                  className="mt-0.5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="font-medium text-[var(--ink-primary)] flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-[10px] font-medium px-1.5 py-0.5 bg-[var(--bg-inset)] text-[var(--ink-secondary)] rounded shrink-0 tabular-nums border border-[var(--border-subtle)]">
                      {lesson.aula}
                    </span>
                    <span className="line-clamp-1 flex-1 min-w-0">{lesson.titulo}</span>
                    {farolHits && farolHits.length > 0 && (
                      <span
                        title={farolTitle}
                        className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent-ink,var(--ink-primary))] border border-[var(--border-subtle)] shrink-0"
                      >
                        Prova Paulista
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)] line-clamp-1">
                    {lesson.conteudo}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-8 text-center text-[var(--ink-muted)] text-xs flex flex-col items-center justify-center h-full gap-2">
            <Inbox className="h-6 w-6 opacity-50" />
            {dataSource === 'oficial' && academicYear === '2027' && availableGrades2027.length > 0 ? (
              <span className="leading-relaxed">
                O arquivo de 2027 de <strong>{planSubject}</strong> não possui aulas para{' '}
                <strong>{planGrade || 'esta série'}</strong>. Séries disponíveis:{' '}
                <strong>{availableGrades2027.join(', ')}</strong>.
              </span>
            ) : (
              <span>Nenhuma aula disponível para os filtros selecionados.</span>
            )}
          </div>
        )}
      </div>

      <div className="bg-[var(--bg-card)] border-t border-[var(--border-subtle)] p-4 shrink-0 space-y-2">
        <button
          type="button"
          onClick={onGeneratePlan}
          disabled={isGeneratingPlan || lessons.length === 0 || activeSelectedCount === 0}
          className="ui-btn ui-btn-primary w-full h-10 text-[13px]"
        >
          {isGeneratingPlan ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Gerando plano…</span>
            </>
          ) : (
            <span>Gerar plano</span>
          )}
        </button>
        <div className="text-[11px] text-[var(--ink-muted)] text-center tabular-nums">
          {activeSelectedCount} aula(s) · {weeksCount} semanas
        </div>
      </div>
    </section>
  );
}
