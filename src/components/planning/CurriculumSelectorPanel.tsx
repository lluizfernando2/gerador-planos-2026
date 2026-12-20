import React from 'react';
import { Calendar, ChevronDown, ChevronUp, FileCode, FileText, FileUp, Sliders } from 'lucide-react';
import {
  FUNDAMENTAL_DIVERSIFICADA_SUBJECTS,
  FUNDAMENTAL_FGB_SUBJECTS,
  MEDIO_DIVERSIFICADA_SUBJECTS,
  MEDIO_FGB_SUBJECTS,
  MEDIO_ITINERARIOS_SUBJECTS,
  MEDIO_TECNICO_SUBJECTS,
} from '../../features/curriculum/subjectCatalog';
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

const INPUT_CLASS =
  'w-full px-3 py-2 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-blue-700/20 dark:focus:ring-blue-400/20 focus:border-blue-700 dark:focus:border-blue-400 transition-colors';

const LABEL_CLASS = 'block text-zinc-600 dark:text-zinc-400 font-medium mb-1.5 text-xs';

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
      {/* 01. MODELO DO DOCUMENTO */}
      <section className="bg-white dark:bg-[#11141B] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800/80 pb-3">
          <h3 className="font-display font-bold text-zinc-950 dark:text-zinc-50 text-sm flex items-center gap-2">
            <Sliders className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            Modelo do Documento
          </h3>
          <span className="font-mono text-[11px] font-medium text-zinc-400 dark:text-zinc-500 tabular-nums">
            01
          </span>
        </div>

        <div>
          <label className={LABEL_CLASS}>Escolha o modelo de formatação</label>
          <select
            value={planFormat}
            onChange={(e) => setPlanFormat(e.target.value as PlanFormat)}
            className={`${INPUT_CLASS} font-medium`}
          >
            <option value="campinas-leste">Modelo Oficial 1</option>
            <option value="campinas-leste-custom">Modelo Oficial 1 (Sequência Customizável)</option>
            <option value="ava-efape">Modelo Efape</option>
          </select>
        </div>
      </section>

      {/* 02. FONTE DE DADOS & SELEÇÃO */}
      <section className="bg-white dark:bg-[#11141B] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800/80 pb-3">
          <h3 className="font-display font-bold text-zinc-950 dark:text-zinc-50 text-sm flex items-center gap-2">
            <FileCode className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            Matriz Curricular
          </h3>
          <span className="font-mono text-[11px] font-medium text-zinc-400 dark:text-zinc-500 tabular-nums">
            02
          </span>
        </div>

        <div className="space-y-3.5 text-xs">
          {/* Ano Letivo / Base Curricular Selector */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-zinc-600 dark:text-zinc-400 font-medium text-xs">
                Ano letivo / base de aulas
              </label>
              <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                {getBimestreDateRange(planBimester, academicYear)}
              </span>
            </div>
            <div
              role="group"
              aria-label="Selecionar ano letivo"
              className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-md border border-zinc-200/80 dark:border-zinc-800"
            >
              {(['2026', '2027'] as const).map((year) => {
                const isSelected = academicYear === year;
                return (
                  <button
                    key={year}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setAcademicYear(year)}
                    className={`py-1.5 px-2.5 rounded text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 tabular-nums ${
                      isSelected
                        ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs ring-1 ring-zinc-200/80 dark:ring-zinc-700'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span className="font-mono">{year}</span>
                    <span
                      className={`text-[10px] font-normal ${
                        isSelected ? 'text-blue-700 dark:text-blue-400 font-medium' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      {year === '2027' ? 'Priorizado' : 'Escopo'}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
              {academicYear === '2027'
                ? 'Calendário 2027 ativo · Matemática atualizada pelo Guia do Currículo Priorizado 2027.'
                : 'Calendário 2026 ativo · Aulas de Matemática da base Escopo-Sequência 2026.'}
            </p>
          </div>

          <div>
            <label className={LABEL_CLASS}>Nível de ensino</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedSegment('ENSINO FUNDAMENTAL ANOS FINAIS');
                  setPlanGrade('6º Ano');
                  setSubjectCategory('FGB');
                  setPlanSubject('Língua Portuguesa');
                }}
                className={`px-3 py-2 rounded-md border text-xs font-semibold text-center transition-colors cursor-pointer ${
                  selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-700 dark:border-blue-500 text-blue-800 dark:text-blue-200'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                Anos Finais
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedSegment('ENSINO MÉDIO');
                  setPlanGrade('1ª Série');
                  setSubjectCategory('FGB');
                  setPlanSubject('Língua Portuguesa');
                }}
                className={`px-3 py-2 rounded-md border text-xs font-semibold text-center transition-colors cursor-pointer ${
                  selectedSegment === 'ENSINO MÉDIO'
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-700 dark:border-blue-500 text-blue-800 dark:text-blue-200'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                Ensino Médio
              </button>
            </div>
          </div>

          <div>
            <label className={LABEL_CLASS}>Origem dos conteúdos</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDataSource('oficial')}
                className={`px-3 py-2 rounded-md border text-xs font-semibold text-center transition-colors cursor-pointer ${
                  dataSource === 'oficial'
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-700 dark:border-blue-500 text-blue-800 dark:text-blue-200'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                Matriz Integrada
              </button>
              <button
                type="button"
                onClick={() => setDataSource('upload')}
                className={`px-3 py-2 rounded-md border text-xs font-semibold text-center transition-colors cursor-pointer ${
                  dataSource === 'upload'
                    ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-700 dark:border-blue-500 text-blue-800 dark:text-blue-200'
                    : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                Nova Planilha
              </button>
            </div>
          </div>

          {dataSource === 'upload' && (
            <div className="bg-zinc-50 dark:bg-zinc-900/70 p-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 space-y-2.5 text-xs">
              <div className="font-semibold text-zinc-900 dark:text-zinc-100">Importar planilha personalizada</div>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Envie um arquivo <strong className="text-zinc-700 dark:text-zinc-200">.xlsx / .xls</strong> com colunas de escopo (Ano, Bimestre, Aula, Conteúdo, Objetivos, Habilidade). As abas são lidas como disciplinas.
              </p>
              <div className="relative border border-dashed border-zinc-300 dark:border-zinc-700 rounded-md bg-white dark:bg-zinc-950 hover:border-blue-600 dark:hover:border-blue-400 transition-colors p-3 text-center cursor-pointer">
                <input
                  type="file"
                  accept=".xlsx, .xls"
                  onChange={onExcelUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center gap-1">
                  <FileUp className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <span className="text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate max-w-full">
                    {uploadedFileName || 'Selecionar arquivo .xlsx'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Filter fields */}
          <div className="space-y-3 pt-0.5">
            {dataSource === 'oficial' && (
              <div className="flex bg-zinc-100 dark:bg-zinc-900 p-1 rounded-md gap-1 flex-wrap border border-zinc-200/80 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setSubjectCategory('FGB');
                    setPlanSubject('Língua Portuguesa');
                  }}
                  className={`flex-1 min-w-[74px] text-xs py-1.5 rounded font-semibold transition-colors cursor-pointer ${
                    subjectCategory === 'FGB'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  FGB
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSubjectCategory('DIVERSIFICADA');
                    setPlanSubject('Projeto de Vida');
                  }}
                  className={`flex-1 min-w-[74px] text-xs py-1.5 rounded font-semibold transition-colors cursor-pointer ${
                    subjectCategory === 'DIVERSIFICADA'
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                  }`}
                >
                  Diversificada
                </button>
                {selectedSegment === 'ENSINO MÉDIO' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectCategory('ITINERARIOS');
                        setPlanSubject('Aprofundamento em Biologia');
                      }}
                      className={`flex-1 min-w-[74px] text-xs py-1.5 rounded font-semibold transition-colors cursor-pointer ${
                        subjectCategory === 'ITINERARIOS'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      Itinerários
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubjectCategory('TECNICO');
                        setPlanGrade('2ª Série');
                        setPlanSubject('Introdução à Administração, Legislação e Pessoas');
                      }}
                      className={`flex-1 min-w-[74px] text-xs py-1.5 rounded font-semibold transition-colors cursor-pointer ${
                        subjectCategory === 'TECNICO'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                      }`}
                    >
                      Técnico
                    </button>
                  </>
                )}
              </div>
            )}

            <div>
              <label className={LABEL_CLASS}>Componente curricular / disciplina</label>
              {dataSource === 'oficial' ? (
                <select
                  value={planSubject}
                  onChange={(e) => setPlanSubject(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {subjectsList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={planSubject}
                  onChange={(e) => setPlanSubject(e.target.value)}
                  className={INPUT_CLASS}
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
                <label className={LABEL_CLASS}>Série / Ano</label>
                {dataSource === 'oficial' ? (
                  <select
                    value={planGrade}
                    onChange={(e) => setPlanGrade(e.target.value)}
                    className={INPUT_CLASS}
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
                    className={INPUT_CLASS}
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
                <label className={LABEL_CLASS}>Bimestre</label>
                {dataSource === 'oficial' ? (
                  <select
                    value={planBimester}
                    onChange={(e) => setPlanBimester(e.target.value)}
                    className={INPUT_CLASS}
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
                    className={INPUT_CLASS}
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

      {/* 03. IDENTIFICAÇÃO DO PLANO */}
      <section className="bg-white dark:bg-[#11141B] rounded-lg border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800/80 pb-3">
          <h3 className="font-display font-bold text-zinc-950 dark:text-zinc-50 text-sm flex items-center gap-2">
            <FileText className="h-4 w-4 text-blue-700 dark:text-blue-400" />
            Identificação
          </h3>
          <span className="font-mono text-[11px] font-medium text-zinc-400 dark:text-zinc-500 tabular-nums">
            03
          </span>
        </div>

        <div className="space-y-3 text-xs">
          <div>
            <label className={LABEL_CLASS}>Unidade escolar</label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Ex: E.E. Nome da Escola"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <label className={LABEL_CLASS}>Nome do(a) docente</label>
            <input
              type="text"
              value={docenteName}
              onChange={(e) => setDocenteName(e.target.value)}
              placeholder="Digite seu nome completo"
              className={INPUT_CLASS}
            />
          </div>

          {planBimester === '4º Bimestre' && (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 p-3.5 rounded-md border border-amber-200 dark:border-amber-800/80 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-amber-900 dark:text-amber-200 font-semibold text-xs flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  Avaliações externas (4º Bim.)
                </span>
                <button
                  type="button"
                  onClick={() => setShowCalendarDetails(!showCalendarDetails)}
                  className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer inline-flex items-center gap-0.5 whitespace-nowrap"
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
                <div className="p-3 bg-white dark:bg-zinc-900 rounded border border-amber-200 dark:border-amber-800/70 text-[11px] text-zinc-700 dark:text-zinc-300 space-y-1.5 tabular-nums">
                  {academicYear === '2027' ? (
                    <>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">Calendário Letivo 2027</div>
                      <p>&bull; <strong>1º Bimestre:</strong> 11/02/2027 a 23/04/2027 (11 semanas).</p>
                      <p>&bull; <strong>2º Bimestre:</strong> 26/04/2027 a 06/07/2027 (11 semanas).</p>
                      <p>&bull; <strong>3º Bimestre:</strong> 26/07/2027 a 05/10/2027 (11 semanas).</p>
                      <p>&bull; <strong>4º Bimestre:</strong> 06/10/2027 a 22/12/2027 (12 semanas).</p>
                    </>
                  ) : (
                    <>
                      <div className="font-semibold text-zinc-900 dark:text-zinc-100">Cronograma SEDUC 2026</div>
                      <p>&bull; <strong>Provão Paulista:</strong> 3ª EM (04–05/11), 2ª EM (10–11/11), 1ª EM (12–13/11).</p>
                      <p>&bull; <strong>SARESP 2026:</strong> 9º EF (29–30/10), 6º EF (18–19/11), 7º EF (26–27/11), 8º EF (30/11–01/12).</p>
                      <p>&bull; <strong>Reposição SARESP:</strong> 02 e 03/12/2026.</p>
                      <p>&bull; <strong>Recuperação Semestral:</strong> 07, 08 e 09/12/2026.</p>
                      <p>&bull; <strong>Conselho de Classe Final:</strong> 18/12/2026.</p>
                    </>
                  )}
                </div>
              )}

              <div className="p-2.5 rounded bg-white/90 dark:bg-zinc-900/80 border border-amber-200/80 dark:border-amber-800/60 text-[11px] text-zinc-700 dark:text-zinc-300 space-y-1 tabular-nums">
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

              <div className="space-y-1">
                <label className="block text-[11px] font-semibold text-amber-900 dark:text-amber-200">
                  Data do SARESP desta série no plano:
                </label>
                <input
                  type="text"
                  value={sarespDate}
                  onChange={(e) => setSarespDate(e.target.value)}
                  placeholder={academicYear === '2027' ? 'Ex: Novembro/2027 (Calendário SEDUC)' : 'Ex: 18 e 19/11/2026 (6º ano)'}
                  className="w-full px-2.5 py-1.5 border border-amber-300 dark:border-amber-700 rounded-md bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-amber-500/25"
                />
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
