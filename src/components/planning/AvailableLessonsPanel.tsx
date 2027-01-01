import React from 'react';
import { Inbox, Loader2, Sparkles } from 'lucide-react';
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
import { getWeeksForBimestre } from '../../lib/documentGenerator';
import {
  analyzeLessonPriority,
  getPriorityExamForSegment,
} from '../../features/curriculum/prioritySkills';
import {
  getFarolMatchesForLesson,
  getProvaPaulistaFarol,
  parseLessonNumber,
} from '../../features/curriculum/provaPaulistaFarol';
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
  highlightPrioritySkills?: boolean;
  includeSkillCodes?: boolean;
  showProvaPaulistaFarol?: boolean;
  onSelectAll: (lessons: CurriculumItem[]) => void;
  onDeselectAll: (lessons: CurriculumItem[]) => void;
  onToggleLesson: (key: string) => void;
  onGeneratePlan: () => void;
  onSwitchTo2026?: () => void;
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
  highlightPrioritySkills = true,
  includeSkillCodes = true,
  showProvaPaulistaFarol = true,
  onSelectAll,
  onDeselectAll,
  onToggleLesson,
  onGeneratePlan,
  onSwitchTo2026,
}: AvailableLessonsPanelProps) {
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
      <section className="ui-notice p-5 text-left space-y-4">
        <h2 className="text-[20px] font-semibold text-[var(--warn-strong)]">
          Base 2027 de {planSubject} em atualização
        </h2>
        <p className="text-[16px] text-[var(--warn-strong)] leading-relaxed">
          O material oficial de 2027 para <strong>{planSubject}</strong> ({categoryLabel}) ainda não foi integrado. Você pode usar a base de 2026 enquanto isso.
        </p>
        {onSwitchTo2026 && (
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={onSwitchTo2026}
              className="ui-btn ui-btn-primary w-full"
            >
              Usar base de 2026
            </button>
          </div>
        )}
      </section>
    );
  }

  if (isConstruction) {
    return (
      <section className="ui-notice p-5 text-left space-y-3">
        <h2 className="text-[20px] font-semibold text-[var(--warn-strong)]">
          Matriz de {planSubject} em preparação
        </h2>
        <p className="text-[16px] text-[var(--warn-strong)] leading-relaxed">
          A matriz oficial desta disciplina está em integração e será disponibilizada em breve.
        </p>
      </section>
    );
  }

  const keyPrefix = dataSource === 'oficial' ? 'oficial|' : 'upload|';
  const activeSelectedCount = Array.from(selectedPlanLessons).filter((k: string) =>
    k.startsWith(keyPrefix)
  ).length;
  const weeksCount = getWeeksForBimestre(planBimester, academicYear).length;
  const examName = getPriorityExamForSegment(selectedSegment);
  const lessonPriorities = lessons.map((lesson) =>
    analyzeLessonPriority(lesson, selectedSegment, planSubject)
  );
  const priorityCount = lessonPriorities.filter(Boolean).length;
  const farol = showProvaPaulistaFarol
    ? getProvaPaulistaFarol(planSubject, planGrade || '', planBimester, academicYear)
    : null;

  return (
    <section className="ui-panel overflow-hidden flex flex-col max-h-[540px]">
      <div className="bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] px-5 py-4 shrink-0 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="ui-panel-title">Aulas do bimestre</h2>
            <p className="text-[14px] text-[var(--ink-muted)] tabular-nums mt-0.5">
              {activeSelectedCount} de {lessons.length} selecionadas
              {highlightPrioritySkills && priorityCount > 0 && (
                <span className="text-[#92400E] font-semibold">
                  {' '}· {priorityCount} prioritária(s) {examName}
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectAll(lessons)}
              className="ui-btn ui-btn-secondary px-3"
            >
              Marcar todas
            </button>
            <button
              type="button"
              onClick={() => onDeselectAll(lessons)}
              className="ui-btn ui-btn-ghost px-3"
            >
              Limpar
            </button>
          </div>
        </div>
        {farol && (
          <div className="rounded-lg border border-[#93C5FD] bg-[#EFF6FF] dark:bg-blue-950/50 dark:border-blue-700 px-3 py-2 text-[14px] font-semibold text-[#1E3A8A] dark:text-blue-200 leading-snug">
            Farol da Prova Paulista disponível · {farol.totalQuestoes} questões ({farol.blocos.length} AEs)
          </div>
        )}
      </div>

      <div className="overflow-y-auto atelier-scroll divide-y divide-[var(--border-subtle)] flex-1 bg-[var(--bg-card)]">
        {lessons.length > 0 ? (
          lessons.map((lesson, idx) => {
            const key =
              dataSource === 'oficial'
                ? `oficial|${lesson.id}`
                : `upload|${planSubject}|${lesson.rowIdx}`;
            const isChecked = selectedPlanLessons.has(key);
            const priority = lessonPriorities[idx];
            const badgeCode =
              includeSkillCodes && priority && priority.codes.length > 0
                ? ` · ${priority.codes[0]}`
                : '';
            const lessonNum = parseLessonNumber(lesson);
            const farolMatches = farol ? getFarolMatchesForLesson(farol, lessonNum) : [];
            const uniqueFarolAEs = Array.from(new Set(farolMatches.map((m) => m.aeCode)));
            return (
              <label
                key={key}
                className={`px-5 py-3.5 text-left cursor-pointer transition-colors flex gap-3.5 items-start ${
                  isChecked
                    ? 'bg-[var(--accent-soft)]'
                    : 'bg-transparent hover:bg-[var(--bg-inset)]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => onToggleLesson(key)}
                  className="mt-1 w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                />
                <div className="min-w-0 space-y-1">
                  <div className="text-[16px] leading-snug text-[var(--ink-primary)] flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--accent)] tabular-nums">
                      {lesson.aula}
                    </span>
                    <span className="font-medium">{lesson.titulo}</span>
                    {highlightPrioritySkills && priority && (
                      <span
                        title={priority.focus || `Habilidade prioritária para o ${priority.exam}`}
                        className="inline-flex items-center px-2 py-0.5 rounded border text-[13px] font-bold bg-[#FEF3C7] text-[#92400E] border-[#F59E0B] leading-tight"
                      >
                        ★ {priority.exam}{badgeCode}
                      </span>
                    )}
                    {uniqueFarolAEs.length > 0 && (
                      <span
                        title={`Avaliada no Farol da Prova Paulista (${uniqueFarolAEs.join(', ')})`}
                        className="inline-flex items-center px-2 py-0.5 rounded border text-[13px] font-semibold bg-[#EFF6FF] text-[#1E3A8A] border-[#93C5FD] dark:bg-blue-950/60 dark:text-blue-200 dark:border-blue-700 leading-tight"
                      >
                        Prova Paulista · {uniqueFarolAEs.join(', ')}
                      </span>
                    )}
                  </div>
                  <p className="text-[14px] text-[var(--ink-muted)] line-clamp-2 leading-snug">
                    {lesson.conteudo}
                  </p>
                </div>
              </label>
            );
          })
        ) : (
          <div className="p-8 text-center text-[var(--ink-muted)] text-[16px] flex flex-col items-center justify-center gap-3">
            <Inbox className="h-8 w-8 opacity-60" aria-hidden="true" />
            {dataSource === 'oficial' && academicYear === '2027' && availableGrades2027.length > 0 ? (
              <p className="leading-relaxed">
                O material de 2027 de <strong>{planSubject}</strong> não possui aulas para{' '}
                <strong>{planGrade || 'esta série'}</strong>. Séries disponíveis:{' '}
                <strong>{availableGrades2027.join(', ')}</strong>.
              </p>
            ) : (
              <p>Nenhuma aula disponível para os filtros selecionados.</p>
            )}
          </div>
        )}
      </div>

      <div className="bg-[var(--bg-card)] border-t border-[var(--border-subtle)] p-5 shrink-0 space-y-2.5">
        <button
          type="button"
          onClick={onGeneratePlan}
          disabled={isGeneratingPlan || lessons.length === 0 || activeSelectedCount === 0}
          className="ui-btn ui-btn-primary w-full min-h-[52px] text-[16px] font-bold"
        >
          {isGeneratingPlan ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Gerando plano…</span>
            </>
          ) : (
            <>
              <Sparkles className="h-5 w-5" aria-hidden="true" />
              <span>Gerar plano de ensino</span>
            </>
          )}
        </button>
        <p className="text-[14px] text-[var(--ink-muted)] text-center tabular-nums">
          {activeSelectedCount} aula(s) distribuídas em {weeksCount} semanas
        </p>
      </div>
    </section>
  );
}
