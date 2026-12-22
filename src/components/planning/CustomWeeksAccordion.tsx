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
    <section className="ui-panel overflow-hidden flex flex-col space-y-3 p-4">
      <div className="border-b border-[var(--border-subtle)] pb-3 space-y-1">
        <h4 className="ui-panel-title">Distribuição por semana</h4>
        <p className="text-[11px] text-[var(--ink-secondary)]">
          Abra cada semana para distribuir aulas e registrar projetos ou atividades diferenciadas.
        </p>
      </div>

      <div className="space-y-2 max-h-[520px] overflow-y-auto atelier-scroll pr-1">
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
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)] bg-[var(--bg-elevated)]'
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
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    Sem {weekIdx + 1}
                  </span>
                  <span className="text-xs font-semibold text-[var(--ink-primary)] tabular-nums">
                    {getWeekPeriod(planBimester, weekIdx, academicYear)}
                  </span>
                  {assignedCount > 0 && (
                    <span className="text-[10px] font-medium text-[var(--accent)] tabular-nums">
                      &middot; {assignedCount} aula(s)
                    </span>
                  )}
                  {hasProject && (
                    <span className="text-[10px] font-semibold text-[var(--warn-ink)]">
                      &middot; Projeto
                    </span>
                  )}
                  {!isContentWeek && weekIdx === evalWeekIdx && (
                    <span className="text-[10px] font-semibold text-[var(--accent)]">
                      &middot; {planBimester === '4º Bimestre' ? 'SARESP' : 'Prova Paulista'}
                    </span>
                  )}
                </div>

                <span className="text-[var(--ink-muted)] shrink-0">
                  {isOpened ? (
                    <ChevronUp className="h-4 w-4 text-[var(--accent)]" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </span>
              </button>

              {isOpened && (
                <div className="p-3 border-t border-[var(--border-subtle)] space-y-3 bg-[var(--bg-card)] rounded-b-md text-xs">
                  <div className="ui-notice p-3 space-y-2">
                    <div className="font-semibold text-[var(--warn-strong)] text-[11px] flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5 text-[var(--warn-ink)]" />
                      Atividade diferenciada / projeto
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] text-[var(--warn-strong)] font-medium mb-1">
                          Datas / período
                        </label>
                        <input
                          type="text"
                          value={alloc.projectDates || ''}
                          onChange={(e) => onUpdateCustomWeekProject(weekIdx, 'projectDates', e.target.value)}
                          placeholder="Ex: 15/09 a 18/09"
                          className="ui-input text-xs py-1.5 px-2.5"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-[var(--warn-strong)] font-medium mb-1">
                          Descrição
                        </label>
                        <input
                          type="text"
                          value={alloc.projectDescription || ''}
                          onChange={(e) => onUpdateCustomWeekProject(weekIdx, 'projectDescription', e.target.value)}
                          placeholder="Ex: Oficina prática"
                          className="ui-input text-xs py-1.5 px-2.5"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[var(--ink-primary)] font-semibold text-[11px]">
                      Aulas da Semana {weekIdx + 1}:
                    </label>

                    <div className="max-h-48 overflow-y-auto atelier-scroll border border-[var(--border-subtle)] rounded-md p-2 space-y-1 bg-[var(--bg-elevated)]">
                      {availableLessons.length > 0 ? (
                        availableLessons.map((lesson) => {
                          const key = dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
                          const isChecked = alloc.lessonKeys.includes(key);

                          return (
                            <label
                              key={key}
                              className={`flex items-start gap-2 p-1.5 rounded text-xs cursor-pointer transition-colors select-none ${
                                isChecked
                                  ? 'bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[var(--accent-strong)] font-medium'
                                  : 'hover:bg-[var(--bg-inset)] text-[var(--ink-secondary)]'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleLessonInCustomWeek(weekIdx, key)}
                                className="mt-0.5 rounded border-[var(--border-strong)] cursor-pointer"
                              />
                              <div className="min-w-0 flex-1">
                                <span className="font-mono font-semibold text-[var(--accent)] mr-1.5 text-[11px]">
                                  {lesson.aula}
                                </span>
                                <span>{lesson.titulo}</span>
                              </div>
                            </label>
                          );
                        })
                      ) : (
                        <div className="text-center py-4 text-[var(--ink-muted)] text-xs">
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
