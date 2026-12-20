import React from 'react';
import { BookOpen, Inbox, Info, Loader2 } from 'lucide-react';
import {
  FUNDAMENTAL_DIVERSIFICADA_SUBJECTS,
  FUNDAMENTAL_FGB_SUBJECTS,
  MEDIO_DIVERSIFICADA_SUBJECTS,
  MEDIO_FGB_SUBJECTS,
  MEDIO_ITINERARIOS_SUBJECTS,
  MEDIO_TECNICO_SUBJECTS,
} from '../../features/curriculum/subjectCatalog';
import { getWeeksForBimestre } from '../../lib/documentGenerator';
import { AcademicYear, CurriculumItem } from '../../types';

export interface AvailableLessonsPanelProps {
  academicYear: AcademicYear;
  dataSource: 'oficial' | 'upload';
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  planSubject: string;
  planBimester: string;
  lessons: CurriculumItem[];
  selectedPlanLessons: Set<string>;
  isGeneratingPlan: boolean;
  onSelectAll: (lessons: CurriculumItem[]) => void;
  onDeselectAll: (lessons: CurriculumItem[]) => void;
  onToggleLesson: (key: string) => void;
  onGeneratePlan: () => void;
}

export function AvailableLessonsPanel({
  academicYear,
  dataSource,
  selectedSegment,
  subjectCategory,
  planSubject,
  planBimester,
  lessons,
  selectedPlanLessons,
  isGeneratingPlan,
  onSelectAll,
  onDeselectAll,
  onToggleLesson,
  onGeneratePlan,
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

  if (isConstruction) {
    return (
      <div className="bg-amber-50/80 dark:bg-amber-950/30 rounded-lg border border-amber-200 dark:border-amber-800/80 p-5 text-center space-y-3">
        <Info className="h-7 w-7 text-amber-600 dark:text-amber-400 mx-auto" />
        <h4 className="font-display font-bold text-amber-950 dark:text-amber-100 text-sm">
          Matriz em integração
        </h4>
        <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
          A matriz oficial de <strong>{planSubject}</strong> para o{' '}
          {selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS' ? 'Ensino Fundamental' : 'Ensino Médio'} está em
          preparação.
        </p>
        <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed bg-white/70 dark:bg-zinc-900/60 p-2.5 rounded-md border border-amber-200/80 dark:border-amber-800/60">
          <strong>Dica:</strong> use a opção <strong>Nova Planilha</strong> acima para importar o escopo desta
          disciplina agora mesmo.
        </p>
      </div>
    );
  }

  const keyPrefix = dataSource === 'oficial' ? 'oficial|' : 'upload|';
  const activeSelectedCount = Array.from(selectedPlanLessons).filter((k: string) => k.startsWith(keyPrefix)).length;
  const weeksCount = getWeeksForBimestre(planBimester, academicYear).length;

  return (
    <section className="bg-white dark:bg-[#11141B] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col h-[420px]">
      <div className="bg-zinc-50 dark:bg-zinc-900/70 border-b border-zinc-200 dark:border-zinc-800 px-4 py-3 shrink-0 flex items-center justify-between gap-2">
        <div>
          <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-100 text-xs">
            Aulas disponíveis
          </h4>
          <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-mono tabular-nums">
            {lessons.length} encontradas &middot; Base {academicYear}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectAll(lessons)}
            className="text-[11px] bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 font-semibold px-2.5 py-1 rounded-md cursor-pointer transition-colors"
          >
            Todas
          </button>
          <button
            type="button"
            onClick={() => onDeselectAll(lessons)}
            className="text-[11px] bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-medium px-2 py-1 rounded-md cursor-pointer transition-colors"
          >
            Limpar
          </button>
        </div>
      </div>

      <div className="overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/70 flex-1">
        {lessons.length > 0 ? (
          lessons.map((lesson) => {
            const key = dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
            const isChecked = selectedPlanLessons.has(key);
            return (
              <div
                key={key}
                onClick={() => onToggleLesson(key)}
                className={`px-3.5 py-2.5 text-xs text-left cursor-pointer transition-colors flex gap-2.5 items-start ${
                  isChecked
                    ? 'bg-blue-50/50 dark:bg-blue-950/25 hover:bg-blue-50 dark:hover:bg-blue-950/35'
                    : 'bg-white dark:bg-transparent hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => {}}
                  className="mt-0.5 rounded border-zinc-300 dark:border-zinc-600 text-blue-700 focus:ring-blue-600 cursor-pointer shrink-0"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 rounded shrink-0 tabular-nums">
                      {lesson.aula}
                    </span>
                    <span className="line-clamp-1">{lesson.titulo}</span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-1">
                    {lesson.conteudo}
                  </p>
                </div>
              </div>
            );
          })
        ) : (
          <div className="p-8 text-center text-zinc-400 dark:text-zinc-500 text-xs flex flex-col items-center justify-center h-full gap-2">
            <Inbox className="h-6 w-6 text-zinc-300 dark:text-zinc-700" />
            <span>Nenhuma aula disponível para os filtros selecionados.</span>
          </div>
        )}
      </div>

      <div className="bg-zinc-50 dark:bg-zinc-900/70 border-t border-zinc-200 dark:border-zinc-800 p-4 shrink-0 space-y-2">
        <button
          type="button"
          onClick={onGeneratePlan}
          disabled={isGeneratingPlan || lessons.length === 0 || activeSelectedCount === 0}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold rounded-md disabled:opacity-45 transition-colors cursor-pointer"
        >
          {isGeneratingPlan ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Elaborando plano de ensino...</span>
            </>
          ) : (
            <>
              <BookOpen className="h-4 w-4" />
              <span>Gerar Plano de Ensino Pronto</span>
            </>
          )}
        </button>
        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 text-center font-mono tabular-nums">
          {activeSelectedCount} aula(s) selecionada(s) &middot; {weeksCount} semanas
        </div>
      </div>
    </section>
  );
}
