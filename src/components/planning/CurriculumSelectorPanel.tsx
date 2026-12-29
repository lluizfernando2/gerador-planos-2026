import React from 'react';
import { Calendar, ChevronDown, ChevronUp, FileUp } from 'lucide-react';
import {
  FUNDAMENTAL_DIVERSIFICADA_SUBJECTS,
  FUNDAMENTAL_FGB_SUBJECTS,
  MEDIO_DIVERSIFICADA_SUBJECTS,
  MEDIO_FGB_SUBJECTS,
  MEDIO_ITINERARIOS_SUBJECTS,
  MEDIO_TECNICO_SUBJECTS,
} from '../../features/curriculum/subjectCatalog';
import { hasOfficial2027SubjectData } from '../../features/curriculum/curriculumMappers';
import { getBimestreDateRange } from '../../features/calendar/academicCalendar';
import { AcademicYear, PlanFormat } from '../../types';

export interface CurriculumSelectorPanelProps {
  academicYear: AcademicYear;
  setAcademicYear: (year: AcademicYear) => void;
  planFormat: PlanFormat;
  setPlanFormat: (fmt: PlanFormat) => void;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  setSelectedSegment: (seg: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO') => void;
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  setSubjectCategory: (cat: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO') => void;
  dataSource: 'oficial' | 'upload';
  setDataSource: (src: 'oficial' | 'upload') => void;
  uploadedDb: Record<string, any[][]>;
  uploadedFileName: string;
  onExcelUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  planSubject: string;
  setPlanSubject: (subj: string) => void;
  planGrade: string;
  setPlanGrade: (grade: string) => void;
  planBimester: string;
  setPlanBimester: (bim: string) => void;
  schoolName: string;
  setSchoolName: (name: string) => void;
  docenteName: string;
  setDocenteName: (name: string) => void;
  sarespDate: string;
  setSarespDate: (date: string) => void;
  showCalendarDetails: boolean;
  setShowCalendarDetails: (show: boolean) => void;
}

export function CurriculumSelectorPanel({
  academicYear,
  setAcademicYear,
  planFormat,
  setPlanFormat,
  selectedSegment,
  setSelectedSegment,
  subjectCategory,
  setSubjectCategory,
  dataSource,
  setDataSource,
  uploadedDb,
  uploadedFileName,
  onExcelUpload,
  planSubject,
  setPlanSubject,
  planGrade,
  setPlanGrade,
  planBimester,
  setPlanBimester,
  schoolName,
  setSchoolName,
  docenteName,
  setDocenteName,
  sarespDate,
  setSarespDate,
  showCalendarDetails,
  setShowCalendarDetails,
}: CurriculumSelectorPanelProps) {
  const subjectsList =
    selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
      ? subjectCategory === 'FGB'
        ? FUNDAMENTAL_FGB_SUBJECTS
        : FUNDAMENTAL_DIVERSIFICADA_SUBJECTS
      : subjectCategory === 'FGB'
      ? MEDIO_FGB_SUBJECTS
      : subjectCategory === 'DIVERSIFICADA'
      ? MEDIO_DIVERSIFICADA_SUBJECTS
      : subjectCategory === 'TECNICO'
      ? MEDIO_TECNICO_SUBJECTS
      : MEDIO_ITINERARIOS_SUBJECTS;

  return (
    <>
      {/* 1. Disciplina e bimestre */}
      <section className="ui-panel p-5 sm:p-6 space-y-5">
        <div className="ui-panel-header border-b border-[var(--border-subtle)] pb-3.5">
          <h2 className="ui-panel-title">Disciplina e bimestre</h2>
          <span className="ui-panel-meta">{academicYear}</span>
        </div>

        <div className="space-y-5">
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
              <span className="ui-label mb-0">Ano letivo</span>
              <span className="text-[14px] text-[var(--ink-muted)] tabular-nums">
                {getBimestreDateRange(planBimester, academicYear)}
              </span>
            </div>
            <div role="group" aria-label="Selecionar ano letivo" className="ui-seg">
              {(['2026', '2027'] as const).map((year) => {
                const isSelected = academicYear === year;
                return (
                  <button
                    key={year}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setAcademicYear(year)}
                    className="tabular-nums"
                  >
                    {year} · {year === '2027' ? 'Priorizado' : 'Escopo'}
                  </button>
                );
              })}
            </div>
            <p className="mt-2 text-[14px] text-[var(--ink-muted)] leading-snug">
              {academicYear === '2027'
                ? 'Base 2027 ativa. Disciplinas marcadas "(Em breve)" ainda serão integradas.'
                : 'Base Escopo-Sequência 2026 completa.'}
            </p>
          </div>

          <div>
            <span className="ui-label">Nível de ensino</span>
            <div role="group" aria-label="Selecionar nível de ensino" className="ui-seg">
              <button
                type="button"
                aria-pressed={selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'}
                onClick={() => {
                  setSelectedSegment('ENSINO FUNDAMENTAL ANOS FINAIS');
                  setPlanGrade('6º Ano');
                  setSubjectCategory('FGB');
                  setPlanSubject('Língua Portuguesa');
                }}
              >
                Anos Finais
              </button>
              <button
                type="button"
                aria-pressed={selectedSegment === 'ENSINO MÉDIO'}
                onClick={() => {
                  setSelectedSegment('ENSINO MÉDIO');
                  setPlanGrade('1ª Série');
                  setSubjectCategory('FGB');
                  setPlanSubject('Língua Portuguesa');
                }}
              >
                Ensino Médio
              </button>
            </div>
          </div>

          <div>
            <span className="ui-label">Origem das aulas</span>
            <div role="group" aria-label="Selecionar origem das aulas" className="ui-seg">
              <button
                type="button"
                aria-pressed={dataSource === 'oficial'}
                onClick={() => setDataSource('oficial')}
              >
                Matriz oficial
              </button>
              <button
                type="button"
                aria-pressed={dataSource === 'upload'}
                onClick={() => setDataSource('upload')}
              >
                Planilha própria
              </button>
            </div>
          </div>

          {dataSource === 'upload' && (
            <div className="bg-[var(--bg-inset)] p-4 rounded-lg space-y-3">
              <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                Importar planilha personalizada
              </p>
              <p className="text-[14px] text-[var(--ink-secondary)] leading-relaxed">
                Envie um arquivo <strong>.xlsx</strong> ou <strong>.xls</strong> com as colunas do escopo. Cada aba será lida como uma disciplina.
              </p>
              <label
                htmlFor="plan-excel-upload"
                className="ui-btn ui-btn-secondary w-full border-dashed border-2 cursor-pointer"
              >
                <FileUp className="h-5 w-5 text-[var(--accent)] shrink-0" />
                <span className="truncate">
                  {uploadedFileName || 'Escolher planilha (.xlsx)'}
                </span>
                <input
                  id="plan-excel-upload"
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={onExcelUpload}
                  className="sr-only"
                />
              </label>
            </div>
          )}

          {dataSource === 'oficial' && (
            <div>
              <span className="ui-label">Categoria curricular</span>
              <div role="group" aria-label="Categoria curricular" className="ui-seg flex-wrap">
                <button
                  type="button"
                  aria-pressed={subjectCategory === 'FGB'}
                  onClick={() => {
                    setSubjectCategory('FGB');
                    setPlanSubject('Língua Portuguesa');
                  }}
                >
                  FGB
                </button>
                <button
                  type="button"
                  aria-pressed={subjectCategory === 'DIVERSIFICADA'}
                  onClick={() => {
                    setSubjectCategory('DIVERSIFICADA');
                    setPlanSubject('Projeto de Vida');
                  }}
                >
                  Diversificada
                </button>
                {selectedSegment === 'ENSINO MÉDIO' && (
                  <>
                    <button
                      type="button"
                      aria-pressed={subjectCategory === 'ITINERARIOS'}
                      onClick={() => {
                        setSubjectCategory('ITINERARIOS');
                        setPlanSubject('Aprofundamento em Biologia');
                      }}
                    >
                      Itinerários
                    </button>
                    <button
                      type="button"
                      aria-pressed={subjectCategory === 'TECNICO'}
                      onClick={() => {
                        setSubjectCategory('TECNICO');
                        setPlanGrade('2ª Série');
                        setPlanSubject('Introdução à Administração, Legislação e Pessoas');
                      }}
                    >
                      Técnico
                    </button>
                  </>
                )}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="plan-subject-select" className="ui-label">
              Disciplina
            </label>
            {dataSource === 'oficial' ? (
              <select
                id="plan-subject-select"
                value={planSubject}
                onChange={(e) => setPlanSubject(e.target.value)}
                className="ui-input"
              >
                {subjectsList.map((s) => {
                  const missing2027 =
                    academicYear === '2027' &&
                    !hasOfficial2027SubjectData(selectedSegment, subjectCategory, s.id);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.label}
                      {missing2027 ? ' (Em breve)' : ''}
                    </option>
                  );
                })}
              </select>
            ) : (
              <select
                id="plan-subject-select"
                value={planSubject}
                onChange={(e) => setPlanSubject(e.target.value)}
                className="ui-input"
              >
                {Object.keys(uploadedDb).length > 0 ? (
                  Object.keys(uploadedDb).map((sheet) => (
                    <option key={sheet} value={sheet}>
                      {sheet}
                    </option>
                  ))
                ) : (
                  <option value="">Carregue uma planilha primeiro</option>
                )}
              </select>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label htmlFor="plan-grade-select" className="ui-label">
                Série / Ano
              </label>
              {dataSource === 'oficial' ? (
                <select
                  id="plan-grade-select"
                  value={planGrade}
                  onChange={(e) => setPlanGrade(e.target.value)}
                  className="ui-input"
                >
                  {selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS' ? (
                    <>
                      <option value="6º Ano">6º Ano</option>
                      <option value="7º Ano">7º Ano</option>
                      <option value="8º Ano">8º Ano</option>
                      <option value="9º Ano">9º Ano</option>
                    </>
                  ) : (
                    <>
                      <option value="1ª Série">1ª Série</option>
                      <option value="2ª Série">2ª Série</option>
                      <option value="3ª Série">3ª Série</option>
                    </>
                  )}
                </select>
              ) : (
                <select
                  id="plan-grade-select"
                  value={planGrade}
                  onChange={(e) => setPlanGrade(e.target.value)}
                  className="ui-input"
                >
                  {uploadedDb[planSubject] ? (
                    Array.from(
                      new Set(uploadedDb[planSubject].slice(1).map((r) => String(r[0] || '').trim()))
                    )
                      .filter(Boolean)
                      .map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))
                  ) : (
                    <option value="">Sem dados</option>
                  )}
                </select>
              )}
            </div>

            <div>
              <label htmlFor="plan-bimester-select" className="ui-label">
                Bimestre
              </label>
              {dataSource === 'oficial' ? (
                <select
                  id="plan-bimester-select"
                  value={planBimester}
                  onChange={(e) => setPlanBimester(e.target.value)}
                  className="ui-input"
                >
                  <option value="1º Bimestre">1º Bimestre</option>
                  <option value="2º Bimestre">2º Bimestre</option>
                  <option value="3º Bimestre">3º Bimestre</option>
                  <option value="4º Bimestre">4º Bimestre</option>
                </select>
              ) : (
                <select
                  id="plan-bimester-select"
                  value={planBimester}
                  onChange={(e) => setPlanBimester(e.target.value)}
                  className="ui-input"
                >
                  {uploadedDb[planSubject] ? (
                    Array.from(
                      new Set(
                        uploadedDb[planSubject]
                          .slice(1)
                          .filter((r) => String(r[0] || '').trim() === planGrade)
                          .map((r) => String(r[1] || '').trim())
                      )
                    )
                      .filter(Boolean)
                      .map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))
                  ) : (
                    <option value="">Sem dados</option>
                  )}
                </select>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-subtle)]">
            <label htmlFor="plan-format-select" className="ui-label">
              Modelo da folha A4
            </label>
            <select
              id="plan-format-select"
              value={planFormat}
              onChange={(e) => setPlanFormat(e.target.value as PlanFormat)}
              className="ui-input font-medium"
            >
              <option value="campinas-leste">Modelo Oficial 1 (Padrão)</option>
              <option value="campinas-leste-custom">Modelo Oficial 1 (Semanas editáveis)</option>
              <option value="ava-efape">Modelo EFAPE</option>
            </select>
          </div>
        </div>
      </section>

      {/* 2. Identificação da escola e docente */}
      <section className="ui-panel p-5 sm:p-6 space-y-4">
        <div className="ui-panel-header border-b border-[var(--border-subtle)] pb-3.5">
          <h2 className="ui-panel-title">Identificação</h2>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="plan-school-input" className="ui-label">
              Nome da escola
            </label>
            <input
              id="plan-school-input"
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Ex: E.E. Nome da Escola"
              className="ui-input"
            />
          </div>

          <div>
            <label htmlFor="plan-docente-input" className="ui-label">
              Nome do professor(a)
            </label>
            <input
              id="plan-docente-input"
              type="text"
              value={docenteName}
              onChange={(e) => setDocenteName(e.target.value)}
              placeholder="Digite seu nome completo"
              className="ui-input"
            />
          </div>

          {planBimester === '4º Bimestre' && (
            <div className="ui-notice p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[16px] font-semibold text-[var(--warn-strong)] flex items-center gap-2">
                  <Calendar className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Avaliações externas (4º Bim.)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowCalendarDetails(!showCalendarDetails)}
                  className="text-[14px] font-semibold text-[var(--warn-ink)] hover:underline cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>{showCalendarDetails ? 'Ocultar datas' : 'Ver datas'}</span>
                  {showCalendarDetails ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
              </div>

              {showCalendarDetails && (
                <div className="pt-2 border-t border-[var(--warn-border)]/40 text-[14px] text-[var(--ink-secondary)] space-y-1.5 tabular-nums">
                  {academicYear === '2027' ? (
                    <>
                      <p><strong>1º Bimestre:</strong> 11/02/2027 a 23/04/2027 (11 semanas)</p>
                      <p><strong>2º Bimestre:</strong> 26/04/2027 a 06/07/2027 (11 semanas)</p>
                      <p><strong>3º Bimestre:</strong> 26/07/2027 a 05/10/2027 (11 semanas)</p>
                      <p><strong>4º Bimestre:</strong> 06/10/2027 a 22/12/2027 (12 semanas)</p>
                    </>
                  ) : (
                    <>
                      <p><strong>Provão Paulista:</strong> 3ª EM (04 a 05/11), 2ª EM (10 a 11/11), 1ª EM (12 a 13/11, aulas remotas)</p>
                      <p><strong>SARESP 2026:</strong> 9º EF (29 a 30/10), 6º EF (18 a 19/11), 7º EF (26 a 27/11), 8º EF (30/11 a 01/12)</p>
                      <p><strong>Recuperação Semestral:</strong> 07, 08 e 09/12/2026</p>
                      <p><strong>Conselho Final:</strong> 18/12/2026</p>
                    </>
                  )}
                </div>
              )}

              <div className="pt-2 border-t border-[var(--warn-border)]/40">
                <label htmlFor="plan-saresp-input" className="ui-label text-[var(--warn-strong)]">
                  Data do SARESP no plano
                </label>
                <input
                  id="plan-saresp-input"
                  type="text"
                  value={sarespDate}
                  onChange={(e) => setSarespDate(e.target.value)}
                  placeholder={
                    academicYear === '2027'
                      ? 'Ex: Novembro/2027 (Calendário SEDUC)'
                      : 'Ex: 18 e 19/11/2026 (6º ano)'
                  }
                  className="ui-input"
                />
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
