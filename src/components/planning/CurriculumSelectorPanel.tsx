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
      {/* Formato do documento */}
      <section className="ui-panel p-4 sm:p-5 space-y-4">
        <div className="ui-panel-header border-b border-[var(--border-subtle)] pb-3">
          <h3 className="ui-panel-title">Formato do documento</h3>
          <span className="ui-panel-meta">A4</span>
        </div>

        <div>
          <label className="ui-label">Diagramação da folha</label>
          <select
            value={planFormat}
            onChange={(e) => setPlanFormat(e.target.value as PlanFormat)}
            className="ui-input font-medium"
          >
            <option value="campinas-leste">Modelo Oficial 1</option>
            <option value="campinas-leste-custom">Modelo Oficial 1 (Sequência Customizável)</option>
            <option value="ava-efape">Modelo Efape</option>
          </select>
        </div>
      </section>

      {/* Disciplina e bimestre */}
      <section className="ui-panel p-4 sm:p-5 space-y-4">
        <div className="ui-panel-header border-b border-[var(--border-subtle)] pb-3">
          <h3 className="ui-panel-title">Disciplina e bimestre</h3>
          <span className="ui-panel-meta">{academicYear}</span>
        </div>

        <div className="space-y-3.5 text-xs">
          {/* Ano letivo */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-[var(--ink-secondary)] font-medium text-xs">
                Ano letivo / base de aulas
              </label>
              <span className="text-[11px] text-[var(--ink-muted)] tabular-nums">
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
            <p className="mt-1.5 text-[11px] text-[var(--ink-muted)] leading-snug">
              {academicYear === '2027'
                ? 'Base 2027 ativa. Disciplinas marcadas "(Em breve)" ainda serão integradas.'
                : 'Base Escopo-Sequência 2026 completa.'}
            </p>
          </div>

          <div>
            <label className="ui-label">Nível de ensino</label>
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
            <label className="ui-label">Origem dos conteúdos</label>
            <div role="group" aria-label="Selecionar origem dos conteúdos" className="ui-seg">
              <button
                type="button"
                aria-pressed={dataSource === 'oficial'}
                onClick={() => setDataSource('oficial')}
              >
                Matriz integrada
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
            <div className="bg-[var(--bg-inset)] p-3.5 rounded-md border border-[var(--border-subtle)] space-y-2.5 text-xs">
              <div className="font-semibold text-[var(--ink-primary)]">Importar planilha personalizada</div>
              <p className="text-[11px] text-[var(--ink-secondary)] leading-relaxed">
                Envie um arquivo <strong>.xlsx / .xls</strong> com colunas de escopo (Ano, Bimestre, Aula, Conteúdo, Objetivos, Habilidade). As abas são lidas como disciplinas.
              </p>
              <div className="relative border border-dashed border-[var(--border-strong)] rounded-md bg-[var(--bg-elevated)] hover:border-[var(--accent)] transition-colors p-3 text-center cursor-pointer">
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={onExcelUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center gap-1">
                  <FileUp className="h-4 w-4 text-[var(--accent)]" />
                  <span className="text-[11px] font-medium text-[var(--ink-primary)] truncate max-w-full">
                    {uploadedFileName || 'Selecionar arquivo .xlsx'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Filtros */}
          <div className="space-y-3 pt-0.5">
            {dataSource === 'oficial' && (
              <div role="group" aria-label="Categoria curricular" className="ui-seg flex-wrap">
                <button
                  type="button"
                  aria-pressed={subjectCategory === 'FGB'}
                  onClick={() => {
                    setSubjectCategory('FGB');
                    setPlanSubject('Língua Portuguesa');
                  }}
                  className="min-w-[68px]"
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
                  className="min-w-[84px]"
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
                      className="min-w-[74px]"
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
                      className="min-w-[68px]"
                    >
                      Técnico
                    </button>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="ui-label">Componente curricular / disciplina</label>
              {dataSource === 'oficial' ? (
                <select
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

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="ui-label">Série / Ano</label>
                {dataSource === 'oficial' ? (
                  <select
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
                    value={planGrade}
                    onChange={(e) => setPlanGrade(e.target.value)}
                    className="ui-input"
                  >
                    {uploadedDb[planSubject] ? (
                      Array.from(new Set(uploadedDb[planSubject].slice(1).map((r) => String(r[0] || '').trim())))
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
                <label className="ui-label">Bimestre</label>
                {dataSource === 'oficial' ? (
                  <select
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
          </div>
        </div>
      </section>

      {/* Identificação */}
      <section className="ui-panel p-4 sm:p-5 space-y-4">
        <div className="ui-panel-header border-b border-[var(--border-subtle)] pb-3">
          <h3 className="ui-panel-title">Identificação</h3>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className="ui-label">Unidade escolar</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Ex: E.E. Nome da Escola"
              className="ui-input"
            />
          </div>

          <div>
            <label className="ui-label">Nome do(a) docente</label>
            <input
              type="text"
              value={docenteName}
              onChange={(e) => setDocenteName(e.target.value)}
              placeholder="Digite seu nome completo"
              className="ui-input"
            />
          </div>

          {planBimester === '4º Bimestre' && (
            <div className="ui-notice p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--warn-strong)] font-semibold text-xs flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  Avaliações externas (4º Bim.)
                </span>
                <button
                  type="button"
                  onClick={() => setShowCalendarDetails(!showCalendarDetails)}
                  className="text-[11px] font-semibold text-[var(--warn-ink)] hover:underline cursor-pointer inline-flex items-center gap-0.5 whitespace-nowrap"
                >
                  {showCalendarDetails ? (
                    <>
                      Ocultar <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      Calendário <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>

              {showCalendarDetails && (
                <div className="p-3 bg-[var(--bg-elevated)] rounded border border-[var(--warn-border)] text-[11px] text-[var(--ink-secondary)] space-y-1.5 tabular-nums">
                  {academicYear === '2027' ? (
                    <>
                      <div className="font-semibold text-[var(--ink-primary)]">Calendário Letivo 2027</div>
                      <p>&bull; <strong>1º Bimestre:</strong> 11/02/2027 a 23/04/2027 (11 semanas).</p>
                      <p>&bull; <strong>2º Bimestre:</strong> 26/04/2027 a 06/07/2027 (11 semanas).</p>
                      <p>&bull; <strong>3º Bimestre:</strong> 26/07/2027 a 05/10/2027 (11 semanas).</p>
                      <p>&bull; <strong>4º Bimestre:</strong> 06/10/2027 a 22/12/2027 (12 semanas).</p>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold text-[var(--ink-primary)]">Cronograma SEDUC 2026</div>
                      <p>&bull; <strong>Provão Paulista:</strong> 3ª EM (04–05/11), 2ª EM (10–11/11), 1ª EM (12–13/11).</p>
                      <p>&bull; <strong>SARESP 2026:</strong> 9º EF (29–30/10), 6º EF (18–19/11), 7º EF (26–27/11), 8º EF (30/11–01/12).</p>
                      <p>&bull; <strong>Reposição SARESP:</strong> 02 e 03/12/2026.</p>
                      <p>&bull; <strong>Recuperação Semestral:</strong> 07, 08 e 09/12/2026.</p>
                      <p>&bull; <strong>Conselho de Classe Final:</strong> 18/12/2026.</p>
                    </>
                  )}
                </div>
              )}

              <div className="p-2.5 rounded bg-[var(--bg-elevated)] border border-[var(--warn-border)] text-[11px] text-[var(--ink-secondary)] space-y-1 tabular-nums">
                {academicYear === '2027' ? (
                  <>
                    <p><strong>4º Bimestre 2027:</strong> 06/10/2027 a 22/12/2027 (12 semanas letivas).</p>
                    <p><strong>Avaliações Externas (SARESP / Provão):</strong> ajuste abaixo conforme o calendário oficial da sua unidade.</p>
                  </>
                ) : (
                  <>
                    <p><strong>Provão Paulista:</strong> 3ª EM (04–05/11), 2ª EM (10–11/11), 1ª EM (12–13/11) &mdash; <em>Aulas remotas</em>.</p>
                    <p><strong>SARESP 2026:</strong> 9º EF (29–30/10), 6º EF (19/11), 7º EF (26–27/11), 8º EF (30/11–01/12).</p>
                  </>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--warn-strong)] mb-1">
                  Data do SARESP desta série no plano
                </label>
                <input
                  type="text"
                  value={sarespDate}
                  onChange={(e) => setSarespDate(e.target.value)}
                  placeholder={academicYear === '2027' ? 'Ex: Novembro/2027 (Calendário SEDUC)' : 'Ex: 18 e 19/11/2026 (6º ano)'}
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
