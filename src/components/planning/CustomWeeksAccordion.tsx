import React from 'react';
import { Calendar, ChevronDown, ChevronUp } from 'lucide-react';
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
  onUpdateCustomWeekProject: (
    weekIdx: number,
    field: 'projectDates' | 'projectDescription',
    value: string
  ) => void;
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
    <section className="ui-panel overflow-hidden flex flex-col p-5 space-y-4">
      <div className="border-b border-[var(--border-subtle)] pb-3.5 space-y-1">
        <h2 className="ui-panel-title">Distribuição por semana</h2>
        <p className="text-[14px] text-[var(--ink-secondary)] leading-snug">
          Abra cada semana para escolher as aulas e registrar projetos ou atividades diferenciadas.
        </p>
      </div>

      <div className="divide-y divide-[var(--border-subtle)] max-h-[540px] overflow-y-auto atelier-scroll">
        {Array.from({ length: totalWeeks }).map((_, weekIdx) => {
          const isOpened = openCustomWeekIdx === weekIdx;
          const alloc = weeklyCustomAllocations[weekIdx] || {
            lessonKeys: [],
            projectDates: '',
            projectDescription: '',
          };
          const assignedCount = alloc.lessonKeys.length;
          const hasProject = Boolean(alloc.projectDates || alloc.projectDescription);
          const isContentWeek = weekIdx < numContentWeeks;

          return (
            <div key={weekIdx} className={isOpened ? 'bg-[var(--bg-inset)]/45' : ''}>
              <button
                type="button"
                onClick={() => setOpenCustomWeekIdx(isOpened ? null : weekIdx)}
                aria-expanded={isOpened}
                className="w-full py-3.5 px-2 flex items-center justify-between gap-3 text-left cursor-pointer hover:bg-[var(--bg-inset)]/60 transition-colors"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[16px] font-semibold text-[var(--ink-primary)] tabular-nums">
                    <span className="text-[var(--accent)] mr-2">Semana {weekIdx + 1}</span>
                    <span>{getWeekPeriod(planBimester, weekIdx, academicYear)}</span>
                  </div>
                  <div className="text-[14px] text-[var(--ink-muted)] tabular-nums">
                    {assignedCount > 0 ? `${assignedCount} aula(s) marcada(s)` : 'Nenhuma aula marcada'}
                    {hasProject ? ' · Com projeto' : ''}
                    {!isContentWeek && weekIdx === evalWeekIdx
                      ? ` · ${planBimester === '4º Bimestre' ? 'SARESP' : 'Prova Paulista'}`
                      : ''}
                  </div>
                </div>

                <span className="text-[var(--ink-muted)] shrink-0">
                  {isOpened ? (
                    <ChevronUp className="h-5 w-5 text-[var(--accent)]" />
                  ) : (
                    <ChevronDown className="h-5 w-5" />
                  )}
                </span>
              </button>

              {isOpened && (
                <div className="px-3 pb-4 pt-2 space-y-4">
                  <div className="ui-notice p-3.5 space-y-3">
                    <div className="font-semibold text-[var(--warn-strong)] text-[14px] flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[var(--warn-ink)]" />
                      <span>Atividade diferenciada ou projeto</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`week-${weekIdx}-project-dates`}
                          className="block text-[14px] font-semibold text-[var(--warn-strong)] mb-1"
                        >
                          Datas
                        </label>
                        <input
                          id={`week-${weekIdx}-project-dates`}
                          type="text"
                          value={alloc.projectDates || ''}
                          onChange={(e) =>
                            onUpdateCustomWeekProject(weekIdx, 'projectDates', e.target.value)
                          }
                          placeholder="Ex: 15/09 a 18/09"
                          className="ui-input"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`week-${weekIdx}-project-desc`}
                          className="block text-[14px] font-semibold text-[var(--warn-strong)] mb-1"
                        >
                          Descrição
                        </label>
                        <input
                          id={`week-${weekIdx}-project-desc`}
                          type="text"
                          value={alloc.projectDescription || ''}
                          onChange={(e) =>
                            onUpdateCustomWeekProject(weekIdx, 'projectDescription', e.target.value)
                          }
                          placeholder="Ex: Oficina prática"
                          className="ui-input"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-[14px] font-semibold text-[var(--ink-primary)]">
                      Aulas da Semana {weekIdx + 1}
                    </p>

                    <div className="max-h-56 overflow-y-auto atelier-scroll divide-y divide-[var(--border-subtle)] bg-[var(--bg-card)] rounded-lg">
                      {availableLessons.length > 0 ? (
                        availableLessons.map((lesson) => {
                          const key =
                            dataSource === 'oficial'
                              ? `oficial|${lesson.id}`
                              : `upload|${planSubject}|${lesson.rowIdx}`;
                          const isChecked = alloc.lessonKeys.includes(key);

                          return (
                            <label
                              key={key}
                              className={`flex items-start gap-3 p-3 text-[14px] cursor-pointer transition-colors select-none ${
                                isChecked
                                  ? 'bg-[var(--accent-soft)] text-[var(--ink-primary)] font-medium'
                                  : 'hover:bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleLessonInCustomWeek(weekIdx, key)}
                                className="mt-0.5 w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="font-semibold text-[var(--accent)] tabular-nums mr-1.5">
                                  {lesson.aula}
                                </span>
                                <span>{lesson.titulo}</span>
                              </div>
                            </label>
                          );
                        })
                      ) : (
                        <div className="text-center py-5 text-[var(--ink-muted)] text-[14px]">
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
