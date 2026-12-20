import React from 'react';
import { Calendar, ChevronDown, ChevronUp, Layers } from 'lucide-react';
import { getWeekPeriod, getWeeksForBimestre } from '../../lib/documentGenerator';
import { AcademicYear, CurriculumItem } from '../../types';

export interface CustomWeekAllocation {
  lessonKeys: string[];
  projectDates: string;
  projectDescription: string;
}

export interface CustomWeeksAccordionProps {
  academicYear: AcademicYear;
  planBimester: string;
  planSubject: string;
  dataSource: 'oficial' | 'upload';
  availableLessons: CurriculumItem[];
  weeklyCustomAllocations: Record<number, CustomWeekAllocation>;
  openCustomWeekIdx: number | null;
  setOpenCustomWeekIdx: (idx: number | null) => void;
  onToggleLessonInCustomWeek: (weekIdx: number, key: string) => void;
  onUpdateCustomWeekProject: (weekIdx: number, field: 'projectDates' | 'projectDescription', value: string) => void;
}

export function CustomWeeksAccordion({
  academicYear,
  planBimester,
  planSubject,
  dataSource,
  availableLessons,
  weeklyCustomAllocations,
  openCustomWeekIdx,
  setOpenCustomWeekIdx,
  onToggleLessonInCustomWeek,
  onUpdateCustomWeekProject,
}: CustomWeeksAccordionProps) {
  const numContentWeeks = academicYear === '2027' ? 8 : planBimester === '3º Bimestre' ? 6 : 7;
  const evalWeekIdx = academicYear === '2027' ? 8 : 7;
  const totalWeeks = getWeeksForBimestre(planBimester, academicYear).length;

  return (
    <section className="bg-white dark:bg-[#11141B] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col space-y-3 p-4">
      <div className="border-b border-zinc-100 dark:border-zinc-800 pb-3">
        <h4 className="font-display font-bold text-zinc-900 dark:text-zinc-100 text-xs flex items-center gap-1.5">
          <Layers className="h-4 w-4 text-blue-700 dark:text-blue-400" />
          Organização por semanas
        </h4>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
          Abra cada semana para distribuir aulas e registrar projetos ou atividades diferenciadas.
        </p>
      </div>

      <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
        {Array.from({ length: totalWeeks }).map((_, weekIdx) => {
          const isOpened = openCustomWeekIdx === weekIdx;
          const alloc = weeklyCustomAllocations[weekIdx] || { lessonKeys: [], projectDates: '', projectDescription: '' };
          const assignedCount = alloc.lessonKeys.length;
          const hasProject = Boolean(alloc.projectDates || alloc.projectDescription);
          const isContentWeek = weekIdx < numContentWeeks;

          return (
            <div
              key={weekIdx}
              className={`border rounded-md transition-colors ${
                isOpened
                  ? 'border-blue-600 dark:border-blue-500 bg-blue-50/20 dark:bg-blue-950/15'
                  : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900/40'
              }`}
            >
              <button
                type="button"
                onClick={() => setOpenCustomWeekIdx(isOpened ? null : weekIdx)}
                className="w-full p-3 flex items-center justify-between gap-2 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono font-semibold rounded tabular-nums ${
                      isContentWeek
                        ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300'
                    }`}
                  >
                    Sem {weekIdx + 1}
                  </span>
                  <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 tabular-nums">
                    {getWeekPeriod(planBimester, weekIdx, academicYear)}
                  </span>
                  {assignedCount > 0 && (
                    <span className="text-[10px] font-mono font-medium text-blue-700 dark:text-blue-400 tabular-nums">
                      &middot; {assignedCount} aula(s)
                    </span>
                  )}
                  {hasProject && (
                    <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                      &middot; Projeto
                    </span>
                  )}
                  {!isContentWeek && weekIdx === evalWeekIdx && (
                    <span className="text-[10px] font-semibold text-violet-700 dark:text-violet-400">
                      &middot; {planBimester === '4º Bimestre' ? 'SARESP' : 'Prova Paulista'}
                    </span>
                  )}
                </div>

                <span className="text-zinc-400 shrink-0">
                  {isOpened ? (
                    <ChevronUp className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              {isOpened && (
                <div className="p-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3 bg-white dark:bg-[#11141B] rounded-b-md text-xs">
                  <div className="bg-amber-50/60 dark:bg-amber-950/25 p-3 rounded-md border border-amber-200/80 dark:border-amber-800/70 space-y-2">
                    <div className="font-semibold text-amber-900 dark:text-amber-200 text-[11px] flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
                      Atividade diferenciada / projeto
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-amber-900 dark:text-amber-300 font-medium mb-1">
                          Datas / período
                        </label>
                        <input
                          type="text"
                          value={alloc.projectDates || ''}
                          onChange={(e) => onUpdateCustomWeekProject(weekIdx, 'projectDates', e.target.value)}
                          placeholder="Ex: 15/09 a 18/09"
                          className="w-full px-2.5 py-1.5 border border-amber-300 dark:border-amber-700 rounded-md bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-amber-900 dark:text-amber-300 font-medium mb-1">
                          Descrição
                        </label>
                        <input
                          type="text"
                          value={alloc.projectDescription || ''}
                          onChange={(e) => onUpdateCustomWeekProject(weekIdx, 'projectDescription', e.target.value)}
                          placeholder="Ex: Oficina prática"
                          className="w-full px-2.5 py-1.5 border border-amber-300 dark:border-amber-700 rounded-md bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-zinc-700 dark:text-zinc-300 font-semibold text-[11px]">
                      Aulas da Semana {weekIdx + 1}:
                    </label>

                    <div className="max-h-48 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-md p-2 space-y-1 bg-zinc-50/60 dark:bg-zinc-900/50">
                      {availableLessons.length > 0 ? (
                        availableLessons.map((lesson) => {
                          const key = dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
                          const isChecked = alloc.lessonKeys.includes(key);

                          return (
                            <label
                              key={key}
                              className={`flex items-start gap-2 p-1.5 rounded text-xs cursor-pointer transition-colors select-none ${
                                isChecked
                                  ? 'bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-950 dark:text-blue-100 font-medium'
                                  : 'hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleLessonInCustomWeek(weekIdx, key)}
                                className="mt-0.5 rounded border-zinc-300 dark:border-zinc-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="font-mono font-semibold text-blue-800 dark:text-blue-300 mr-1.5 text-[11px]">
                                  {lesson.aula}
                                </span>
                                <span>{lesson.titulo}</span>
                              </div>
                            </label>
                          );
                        })
                      ) : (
                        <div className="text-center py-4 text-zinc-400 dark:text-zinc-500 text-xs">
                          Nenhuma aula disponível para os filtros selecionados.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
