import React, { useMemo, useRef, useState } from 'react';
import { getDocument } from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCode2,
  FileJson,
  FileText,
  FileUp,
  Loader2,
  Printer,
  Sparkles,
  Star,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  ALL_SEDUC_DOCUMENT_TYPES,
  buildAlignmentDiagnosis,
  buildStandaloneSeducHtml,
  exportSeducDocumentDocxBlob,
  extractAndAnalyzeDocument,
  ExtractedSourceDocument,
  GeneratedSeducDocument,
  generateSeducDocuments,
  inferSegmentFromGrade,
  listScopeCatalog,
  ScopeAlignmentDiagnosis,
  SEDUC_DOCUMENT_META,
  SeducDocumentType,
  SUPPORTED_SEDUC_EXTENSIONS,
} from '../../features/seducDocuments';
import { triggerFileDownload } from '../../features/documents/exportService';
import { sanitizePreviewHtml } from '../../lib/sanitizePreviewHtml';
import { AcademicYear } from '../../types';

// Ensure pdfjs-dist worker is registered statically so browser never fetches a blocked worker URL
if (typeof globalThis !== 'undefined' && !(globalThis as Record<string, unknown>).pdfjsWorker) {
  (globalThis as Record<string, unknown>).pdfjsWorker = {
    WorkerMessageHandler: (pdfjsWorker as { WorkerMessageHandler?: unknown }).WorkerMessageHandler,
  };
}

type UiOperationMode = SeducDocumentType | 'todos' | 'somente-extracao';

export interface SpecificDocumentsWorkspaceProps {
  academicYear: AcademicYear;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  planSubject: string;
  planGrade: string;
  planBimester: string;
  schoolName: string;
  docenteName: string;
  defaultIncludeSkillCodes?: boolean;
  defaultHighlightPrioritySkills?: boolean;
  onAfterDownload?: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const ALL_BIMESTERS = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];

function escapeShellArg(val: string): string {
  return `"${val.replace(/"/g, '\\"')}"`;
}

export function SpecificDocumentsWorkspace({
  academicYear: initialYear,
  selectedSegment: initialSegment,
  planSubject: initialSubject,
  planGrade: initialGrade,
  planBimester: initialBimester,
  schoolName: initialSchool,
  docenteName: initialDocente,
  defaultIncludeSkillCodes = true,
  defaultHighlightPrioritySkills = true,
  onAfterDownload,
  onNotify,
}: SpecificDocumentsWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<UiOperationMode>('guia-aprendizagem-pei');
  const [year, setYear] = useState<AcademicYear>(initialYear);
  const [segment, setSegment] = useState<'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO'>(initialSegment);
  const [subject, setSubject] = useState<string>(initialSubject);
  const [grade, setGrade] = useState<string>(initialGrade);
  const [bimester, setBimester] = useState<string>(initialBimester);
  const [school, setSchool] = useState<string>(initialSchool);
  const [docente, setDocente] = useState<string>(initialDocente);

  // Opções PEI Colaborativo
  const [perfilEstudante, setPerfilEstudante] = useState('');
  const [barreiras, setBarreiras] = useState('');
  const [paee, setPaee] = useState('');

  // Interruptores
  const [includeSkillCodes, setIncludeSkillCodes] = useState<boolean>(defaultIncludeSkillCodes);
  const [highlightPrioritySkills, setHighlightPrioritySkills] = useState<boolean>(defaultHighlightPrioritySkills);

  // Arquivo de entrada (extração / adaptação)
  const [extractedSource, setExtractedSource] = useState<ExtractedSourceDocument | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);

  // Resultados
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedDocs, setGeneratedDocs] = useState<GeneratedSeducDocument[]>([]);
  const [activeDocIndex, setActiveDocIndex] = useState(0);
  const [diagnosis, setDiagnosis] = useState<ScopeAlignmentDiagnosis | null>(null);

  // Acordeões
  const [showCatalog, setShowCatalog] = useState(false);
  const [showCliHelper, setShowCliHelper] = useState(false);

  const catalogEntries = useMemo(() => listScopeCatalog(year), [year]);
  const allCatalogEntries = useMemo(() => listScopeCatalog(), []);

  const subjectOptions = useMemo(() => {
    const forYearAndSegment = catalogEntries
      .filter((e) => e.segment === segment)
      .map((e) => e.subject);
    if (forYearAndSegment.length > 0) {
      return Array.from(new Set<string>(forYearAndSegment)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
    }
    const fallbackAll = allCatalogEntries
      .filter((e) => e.segment === segment)
      .map((e) => e.subject);
    return Array.from(new Set<string>(fallbackAll)).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [catalogEntries, allCatalogEntries, segment]);

  const gradeOptions =
    segment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
      ? ['6º Ano', '7º Ano', '8º Ano', '9º Ano']
      : ['1ª Série', '2ª Série', '3ª Série'];

  const activeDoc = generatedDocs[activeDocIndex] || null;
  const sanitizedActiveHtml = useMemo(
    () => (activeDoc ? sanitizePreviewHtml(activeDoc.html) : ''),
    [activeDoc]
  );

  const equivalentCliCommand = useMemo(() => {
    const parts = ['npm run seduc:adapt --'];
    if (extractedSource) {
      parts.push(`-i ${escapeShellArg(`./${extractedSource.fileName}`)}`);
    }
    if (mode === 'somente-extracao') {
      parts.push('--somente-extracao -o ./saida');
    } else {
      parts.push(`-t ${mode}`);
      parts.push(`-d ${escapeShellArg(subject)}`);
      parts.push(`-s ${escapeShellArg(grade)}`);
      parts.push(`-b ${escapeShellArg(bimester)}`);
      parts.push(`-a ${year}`);
      if (mode === 'pei-colaborativo' || mode === 'todos') {
        if (perfilEstudante.trim()) parts.push(`--perfil-estudante ${escapeShellArg(perfilEstudante.trim())}`);
        if (barreiras.trim()) parts.push(`--barreiras ${escapeShellArg(barreiras.trim())}`);
        if (paee.trim()) parts.push(`--paee ${escapeShellArg(paee.trim())}`);
      }
      if (!includeSkillCodes) parts.push('--sem-codigos');
      parts.push('--formatos json,md,html,docx,prompt');
      parts.push('-o ./saida');
    }
    return parts.join(' ');
  }, [
    extractedSource,
    mode,
    subject,
    grade,
    bimester,
    year,
    perfilEstudante,
    barreiras,
    paee,
    includeSkillCodes,
  ]);

  const handleFileUpload = async (file: File | undefined) => {
    if (!file) return;
    setIsExtracting(true);
    try {
      const buffer = await file.arrayBuffer();
      const extracted = await extractAndAnalyzeDocument({
        fileName: file.name,
        buffer,
        pdfJsModule: file.name.toLowerCase().endsWith('.pdf') ? { getDocument } : undefined,
      });
      setExtractedSource(extracted);

      if (extracted.detectedYear) setYear(extracted.detectedYear);
      if (extracted.detectedGrade) {
        setGrade(extracted.detectedGrade);
        setSegment(inferSegmentFromGrade(extracted.detectedGrade));
      }
      if (extracted.detectedSubject) setSubject(extracted.detectedSubject);
      if (extracted.detectedBimester) setBimester(extracted.detectedBimester);
      if (extracted.detectedSchool && !school) setSchool(extracted.detectedSchool);
      if (extracted.detectedTeacher && !docente) setDocente(extracted.detectedTeacher);
      if (extracted.detectedBarriers.length > 0 && !barreiras) {
        setBarreiras(extracted.detectedBarriers.join('; '));
      }
      if (mode !== 'todos' && mode !== 'somente-extracao') {
        setMode(extracted.detectedType);
      }

      onNotify(
        `Arquivo analisado: ${extracted.wordCount} palavras · Tipo sugerido: ${SEDUC_DOCUMENT_META[extracted.detectedType].shortLabel}.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao extrair o conteúdo do arquivo.';
      onNotify(msg, true);
    } finally {
      setIsExtracting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleGenerate = () => {
    setIsGenerating(true);
    window.setTimeout(() => {
      try {
        if (mode === 'somente-extracao') {
          const result = buildAlignmentDiagnosis(extractedSource, {
            academicYear: year,
            segment,
            subject,
            grade,
            bimester,
          });
          setDiagnosis(result.diagnosis);
          setGeneratedDocs([]);
          setActiveDocIndex(0);
          onNotify(`Diagnóstico concluído: ${result.diagnosis.alignmentScore}% de alinhamento ao Escopo-Sequência.`);
          return;
        }

        const bundle = generateSeducDocuments({
          targetType: mode,
          academicYear: year,
          segment,
          subject,
          grade,
          bimester,
          escola: school,
          docente,
          perfilEstudante,
          barreiras,
          paee,
          includeSkillCodes,
          highlightPrioritySkills,
          extractedSource,
        });
        setDiagnosis(bundle.diagnosis);
        setGeneratedDocs(bundle.documents);
        setActiveDocIndex(0);
        onNotify(
          bundle.documents.length > 1
            ? `${bundle.documents.length} modelos oficiais SEDUC-SP gerados com sucesso.`
            : `${bundle.documents[0].title} gerado com sucesso.`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Erro ao gerar o documento.';
        onNotify(msg, true);
      } finally {
        setIsGenerating(false);
      }
    }, 150);
  };

  const handleDownloadDocx = async () => {
    if (!activeDoc) return;
    try {
      const blob = await exportSeducDocumentDocxBlob(activeDoc);
      triggerFileDownload(blob, `${activeDoc.slug}-${activeDoc.metadata.resolvedAcademicYear}.docx`);
      onNotify('Arquivo Word (.docx) baixado com sucesso.');
      onAfterDownload?.();
    } catch (err: unknown) {
      onNotify(err instanceof Error ? err.message : 'Erro ao gerar DOCX.', true);
    }
  };

  const handleDownloadHtml = () => {
    if (!activeDoc) return;
    const html = buildStandaloneSeducHtml(activeDoc);
    triggerFileDownload(
      new Blob([html], { type: 'text/html;charset=utf-8' }),
      `${activeDoc.slug}-${activeDoc.metadata.resolvedAcademicYear}.html`
    );
    onNotify('Arquivo HTML baixado com sucesso.');
    onAfterDownload?.();
  };

  const handleDownloadMd = () => {
    if (!activeDoc) return;
    triggerFileDownload(
      new Blob([activeDoc.markdown], { type: 'text/markdown;charset=utf-8' }),
      `${activeDoc.slug}-${activeDoc.metadata.resolvedAcademicYear}.md`
    );
    onNotify('Arquivo Markdown (.md) baixado com sucesso.');
    onAfterDownload?.();
  };

  const handleDownloadJson = () => {
    const payload = activeDoc
      ? activeDoc.jsonData
      : diagnosis
      ? { extracao: extractedSource, diagnostico: diagnosis }
      : null;
    if (!payload) return;
    const filename = activeDoc
      ? `${activeDoc.slug}-${activeDoc.metadata.resolvedAcademicYear}.json`
      : `diagnostico-alinhamento-${year}.json`;
    triggerFileDownload(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
      filename
    );
    onNotify('Arquivo JSON baixado com sucesso.');
    onAfterDownload?.();
  };

  const handleCopyPrompt = async () => {
    if (!activeDoc) return;
    try {
      await navigator.clipboard.writeText(activeDoc.promptText);
      onNotify('Prompt copiado para a área de transferência.');
    } catch {
      onNotify('Não foi possível copiar o prompt.', true);
    }
  };

  const handlePrint = () => {
    if (!activeDoc) return;
    const frame = document.createElement('iframe');
    frame.style.visibility = 'hidden';
    frame.style.position = 'fixed';
    frame.onload = () => {
      window.setTimeout(() => {
        try {
          frame.contentWindow?.focus();
          frame.contentWindow?.print();
        } catch {
          window.print();
        }
        window.setTimeout(() => {
          if (document.body.contains(frame)) document.body.removeChild(frame);
        }, 1000);
      }, 200);
    };
    frame.srcdoc = buildStandaloneSeducHtml(activeDoc);
    document.body.appendChild(frame);
  };

  const handleCopyCli = async () => {
    try {
      await navigator.clipboard.writeText(equivalentCliCommand);
      onNotify('Comando CLI copiado.');
    } catch {
      onNotify('Não foi possível copiar o comando.', true);
    }
  };

  const showPeiFields = mode === 'pei-colaborativo' || mode === 'todos';

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="ui-page-title">Documentos específicos SEDUC-SP</h1>
        <p className="ui-body max-w-[70ch]">
          Gere direto do Escopo-Sequência ou envie um arquivo (.docx, .pdf, .xlsx, .html, .md ou .txt) para extrair, diagnosticar o alinhamento e adaptar para os 4 modelos oficiais (100% offline, sem uso de tokens de IA).
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna esquerda: Configuração */}
        <div className="lg:col-span-5 xl:col-span-4 min-w-0 space-y-5">
          {/* 1. Tipo de documento */}
          <section className="ui-panel p-5 space-y-4">
            <h2 className="ui-panel-title border-b border-[var(--border-subtle)] pb-3">
              1. Modelo desejado
            </h2>
            <div className="grid grid-cols-1 gap-2">
              {ALL_SEDUC_DOCUMENT_TYPES.map((typeId) => {
                const meta = SEDUC_DOCUMENT_META[typeId];
                const active = mode === typeId;
                return (
                  <button
                    key={typeId}
                    type="button"
                    onClick={() => setMode(typeId)}
                    aria-pressed={active}
                    className={`w-full min-h-[52px] p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-[var(--warn-soft)] border-[var(--warn-border)] text-[var(--warn-strong)]'
                        : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-primary)] hover:bg-[var(--bg-inset)]'
                    }`}
                  >
                    <div className="text-[15px] font-semibold leading-snug">{meta.title}</div>
                    <p className="text-[14px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                      {meta.description}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                aria-pressed={mode === 'todos'}
                onClick={() => setMode('todos')}
                className={`min-h-[44px] px-3 rounded-lg border text-[14px] font-semibold cursor-pointer transition-colors ${
                  mode === 'todos'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                Todos os 4 modelos
              </button>
              <button
                type="button"
                aria-pressed={mode === 'somente-extracao'}
                onClick={() => setMode('somente-extracao')}
                className={`min-h-[44px] px-3 rounded-lg border text-[14px] font-semibold cursor-pointer transition-colors ${
                  mode === 'somente-extracao'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                Somente diagnóstico
              </button>
            </div>
          </section>

          {/* 2. Upload opcional */}
          <section className="ui-panel p-5 space-y-3">
            <h2 className="ui-panel-title border-b border-[var(--border-subtle)] pb-3">
              2. Enviar documento (opcional)
            </h2>
            <input
              ref={fileInputRef}
              type="file"
              accept={SUPPORTED_SEDUC_EXTENSIONS.join(',')}
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isExtracting}
              className="ui-btn ui-btn-secondary w-full min-h-[52px] text-[15px] font-semibold inline-flex items-center justify-center gap-2"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Analisando arquivo…</span>
                </>
              ) : (
                <>
                  <FileUp className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>Escolher documento</span>
                </>
              )}
            </button>
            <p className="text-[14px] text-[var(--ink-muted)] text-center">
              Formatos aceitos: .docx, .pdf, .xlsx, .html, .md ou .txt
            </p>

            {extractedSource && (
              <div className="p-3 rounded-lg border border-[var(--accent-border)] bg-[var(--accent-soft)] space-y-1.5 text-[14px]">
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-[var(--ink-primary)] break-all">
                    {extractedSource.fileName}
                  </strong>
                  <button
                    type="button"
                    onClick={() => setExtractedSource(null)}
                    aria-label="Remover arquivo enviado"
                    className="p-1.5 rounded hover:bg-[var(--bg-card)] text-[var(--ink-muted)] cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
                <p className="text-[var(--ink-secondary)]">
                  {extractedSource.wordCount} palavras · Tipo detectado:{' '}
                  <strong>{SEDUC_DOCUMENT_META[extractedSource.detectedType].shortLabel}</strong>
                </p>
                {extractedSource.detectedSkillCodes.length > 0 && (
                  <p className="text-[var(--ink-secondary)]">
                    Códigos detectados: {extractedSource.detectedSkillCodes.slice(0, 6).join(', ')}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 3. Disciplina e Escopo */}
          <section className="ui-panel p-5 space-y-4">
            <h2 className="ui-panel-title border-b border-[var(--border-subtle)] pb-3">
              3. Escopo-Sequência e opções
            </h2>

            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Ano letivo">
              {(['2027', '2026'] as const).map((yr) => (
                <button
                  key={yr}
                  type="button"
                  aria-pressed={year === yr}
                  onClick={() => setYear(yr)}
                  className={`min-h-[44px] rounded-lg border text-[14px] font-semibold cursor-pointer transition-colors ${
                    year === yr
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                  }`}
                >
                  {yr}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2" role="group" aria-label="Nível de ensino">
              <button
                type="button"
                aria-pressed={segment === 'ENSINO FUNDAMENTAL ANOS FINAIS'}
                onClick={() => {
                  setSegment('ENSINO FUNDAMENTAL ANOS FINAIS');
                  setGrade('6º Ano');
                }}
                className={`min-h-[44px] px-2 rounded-lg border text-[14px] font-semibold cursor-pointer transition-colors ${
                  segment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                Anos Finais
              </button>
              <button
                type="button"
                aria-pressed={segment === 'ENSINO MÉDIO'}
                onClick={() => {
                  setSegment('ENSINO MÉDIO');
                  setGrade('1ª Série');
                }}
                className={`min-h-[44px] px-2 rounded-lg border text-[14px] font-semibold cursor-pointer transition-colors ${
                  segment === 'ENSINO MÉDIO'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--accent)]'
                    : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                }`}
              >
                Ensino Médio
              </button>
            </div>

            <div>
              <label htmlFor="seduc-subject-select" className="ui-label">
                Disciplina
              </label>
              <select
                id="seduc-subject-select"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="ui-input"
              >
                {!subjectOptions.includes(subject) && (
                  <option value={subject}>{subject}</option>
                )}
                {subjectOptions.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="seduc-grade-select" className="ui-label">
                  Série / Ano
                </label>
                <select
                  id="seduc-grade-select"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="ui-input"
                >
                  {gradeOptions.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="seduc-bimester-select" className="ui-label">
                  Bimestre
                </label>
                <select
                  id="seduc-bimester-select"
                  value={bimester}
                  onChange={(e) => setBimester(e.target.value)}
                  className="ui-input"
                >
                  {ALL_BIMESTERS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="seduc-school-input" className="ui-label">
                  Escola
                </label>
                <input
                  id="seduc-school-input"
                  type="text"
                  value={school}
                  onChange={(e) => setSchool(e.target.value)}
                  placeholder="Nome da escola"
                  className="ui-input"
                />
              </div>
              <div>
                <label htmlFor="seduc-docente-input" className="ui-label">
                  Docente
                </label>
                <input
                  id="seduc-docente-input"
                  type="text"
                  value={docente}
                  onChange={(e) => setDocente(e.target.value)}
                  placeholder="Seu nome"
                  className="ui-input"
                />
              </div>
            </div>

            {showPeiFields && (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
                <p className="text-[14px] font-semibold text-[var(--warn-strong)]">
                  Campos do PEI Colaborativo (PAEE)
                </p>
                <div>
                  <label htmlFor="seduc-perfil-input" className="ui-label">
                    Perfil e interesses do estudante
                  </label>
                  <textarea
                    id="seduc-perfil-input"
                    rows={2}
                    value={perfilEstudante}
                    onChange={(e) => setPerfilEstudante(e.target.value)}
                    placeholder="Ex: Interesse por mapas históricos e recursos visuais"
                    className="ui-input min-h-[72px]"
                  />
                </div>
                <div>
                  <label htmlFor="seduc-barreiras-input" className="ui-label">
                    Barreiras identificadas (separe por ;)
                  </label>
                  <textarea
                    id="seduc-barreiras-input"
                    rows={2}
                    value={barreiras}
                    onChange={(e) => setBarreiras(e.target.value)}
                    placeholder="Ex: Textos extensos; enunciados com múltiplos comandos"
                    className="ui-input min-h-[72px]"
                  />
                </div>
                <div>
                  <label htmlFor="seduc-paee-input" className="ui-label">
                    Professor(a) Especialista PAEE
                  </label>
                  <input
                    id="seduc-paee-input"
                    type="text"
                    value={paee}
                    onChange={(e) => setPaee(e.target.value)}
                    placeholder="Ex: Profa. Especialista PAEE"
                    className="ui-input"
                  />
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
              <button
                type="button"
                role="switch"
                aria-checked={highlightPrioritySkills}
                onClick={() => setHighlightPrioritySkills((v) => !v)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left px-2 rounded-lg hover:bg-[var(--bg-inset)] cursor-pointer transition-colors"
              >
                <span className="text-[14px] font-semibold text-[var(--ink-primary)] inline-flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-[#B45309] shrink-0" aria-hidden="true" />
                  Destaque SARESP / Provão Paulista
                </span>
                <span className="text-[13px] font-semibold text-[var(--ink-muted)]">
                  {highlightPrioritySkills ? 'Ligado' : 'Desl.'}
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={includeSkillCodes}
                onClick={() => setIncludeSkillCodes((v) => !v)}
                className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left px-2 rounded-lg hover:bg-[var(--bg-inset)] cursor-pointer transition-colors"
              >
                <span className="text-[14px] font-semibold text-[var(--ink-primary)]">
                  Códigos das habilidades (EF / EM)
                </span>
                <span className="text-[13px] font-semibold text-[var(--ink-muted)]">
                  {includeSkillCodes ? 'Ligado' : 'Desl.'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="ui-btn ui-btn-primary w-full min-h-[52px] text-[16px] font-bold"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                  <span>Gerando…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-5 w-5" aria-hidden="true" />
                  <span>
                    {mode === 'somente-extracao'
                      ? 'Gerar diagnóstico de alinhamento'
                      : mode === 'todos'
                      ? 'Gerar todos os 4 modelos'
                      : 'Gerar documento'}
                  </span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowCatalog((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between text-[14px] font-semibold text-[var(--ink-secondary)] hover:text-[var(--accent)] border-t border-[var(--border-subtle)] pt-3 cursor-pointer"
            >
              <span>Ver catálogo do Escopo-Sequência ({catalogEntries.length})</span>
              {showCatalog ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {showCatalog && (
              <div className="max-h-60 overflow-y-auto atelier-scroll divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-lg text-[13px]">
                {catalogEntries.map((entry) => (
                  <button
                    key={`${entry.academicYear}-${entry.segment}-${entry.subject}`}
                    type="button"
                    onClick={() => {
                      setSegment(entry.segment);
                      setSubject(entry.subject);
                      if (!entry.grades.includes(grade) && entry.grades[0]) {
                        setGrade(entry.grades[0]);
                      }
                      onNotify(`Selecionado: ${entry.subject} (${entry.academicYear}).`);
                    }}
                    className="w-full text-left px-3 py-2 hover:bg-[var(--bg-inset)] cursor-pointer transition-colors"
                  >
                    <div className="font-semibold text-[var(--ink-primary)]">
                      {entry.subject}{' '}
                      <span className="text-[var(--ink-muted)] font-normal">
                        ({entry.segment === 'ENSINO MÉDIO' ? 'EM' : 'EF'} · {entry.totalLessons} aulas)
                      </span>
                    </div>
                    <div className="text-[var(--ink-muted)]">{entry.grades.join(', ')}</div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Coluna direita: Diagnóstico, Exportação e Prévia A4 */}
        <div className="lg:col-span-7 xl:col-span-8 min-w-0 space-y-5">
          {diagnosis && (extractedSource || mode === 'somente-extracao') && (
            <section className="ui-panel p-5 space-y-3" aria-label="Diagnóstico de alinhamento">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-5 w-5 text-[var(--success)] shrink-0" aria-hidden="true" />
                  <h2 className="ui-panel-title">Diagnóstico de alinhamento ({diagnosis.alignmentScore}%)</h2>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 text-[14px] inline-flex items-center gap-1.5"
                >
                  <FileJson className="h-4 w-4" aria-hidden="true" />
                  <span>Baixar diagnóstico (.json)</span>
                </button>
              </div>
              <p className="text-[14px] text-[var(--ink-secondary)]">
                <strong>{diagnosis.subject}</strong> · {diagnosis.grade} · {diagnosis.bimester} ({diagnosis.resolvedAcademicYear}):{' '}
                {diagnosis.matchedLessonsCount} de {diagnosis.totalOfficialLessons} aula(s) correspondentes · Prioridades {diagnosis.priorityExam}:{' '}
                {diagnosis.coveredPriorityCodes.length}/{diagnosis.officialPriorityCodes.length} cobertas.
              </p>
              <ul className="list-disc pl-5 text-[14px] text-[var(--ink-secondary)] space-y-1">
                {diagnosis.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </section>
          )}

          {generatedDocs.length > 0 ? (
            <>
              {generatedDocs.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Modelos gerados"
                  className="flex flex-wrap gap-2"
                >
                  {generatedDocs.map((doc, idx) => {
                    const selected = idx === activeDocIndex;
                    return (
                      <button
                        key={doc.type}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setActiveDocIndex(idx)}
                        className={`min-h-[44px] px-4 rounded-lg border text-[14px] font-semibold cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[var(--warn-soft)] border-[var(--warn-border)] text-[var(--warn-strong)]'
                            : 'bg-[var(--bg-card)] border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)]'
                        }`}
                      >
                        {SEDUC_DOCUMENT_META[doc.type].shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Barra de exportação */}
              <div className="ui-panel p-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadDocx}
                  className="ui-btn ui-btn-primary min-h-[44px] px-4 text-[14px] font-semibold inline-flex items-center gap-2"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Baixar Word (.docx)</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 text-[14px] inline-flex items-center gap-1.5"
                >
                  <FileCode2 className="h-4 w-4" aria-hidden="true" />
                  <span>HTML</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMd}
                  className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 text-[14px] inline-flex items-center gap-1.5"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>Markdown</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 text-[14px] inline-flex items-center gap-1.5"
                >
                  <FileJson className="h-4 w-4" aria-hidden="true" />
                  <span>JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="ui-btn ui-btn-secondary min-h-[44px] px-3.5 text-[14px] inline-flex items-center gap-1.5"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar Prompt</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrint}
                  className="ui-btn ui-btn-ghost min-h-[44px] px-3.5 text-[14px] inline-flex items-center gap-1.5"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  <span>Imprimir / PDF</span>
                </button>
              </div>

              {/* Prévia A4 */}
              <div className="ui-panel p-4 sm:p-6 overflow-x-auto bg-white text-[#0f172a]">
                <div
                  className="min-w-[540px]"
                  dangerouslySetInnerHTML={{ __html: sanitizedActiveHtml }}
                />
              </div>
            </>
          ) : (
            <section className="ui-panel p-6 sm:p-8 space-y-4">
              <h2 className="ui-panel-title">Pronto para gerar documentos específicos SEDUC-SP</h2>
              <p className="ui-body max-w-[65ch]">
                Escolha um dos 4 modelos oficiais (ou <strong>Todos os 4 modelos</strong>), opcionalmente envie um arquivo existente para extração e diagnóstico automático, e clique em <strong>Gerar documento</strong>.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={handleGenerate}
                  className="ui-btn ui-btn-primary min-h-[52px] px-6 text-[16px] font-bold"
                >
                  Gerar {mode === 'todos' ? 'todos os 4 modelos' : mode === 'somente-extracao' ? 'diagnóstico' : SEDUC_DOCUMENT_META[mode].shortLabel} de {subject}
                </button>
              </div>
            </section>
          )}

          {/* Acordeão com o comando equivalente CLI */}
          <section className="ui-panel p-4 space-y-3">
            <button
              type="button"
              onClick={() => setShowCliHelper((v) => !v)}
              className="w-full min-h-[44px] flex items-center justify-between gap-2 text-[15px] font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Terminal className="h-4 w-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                <span>Comando equivalente no terminal (npm run seduc:adapt)</span>
              </span>
              {showCliHelper ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>
            {showCliHelper && (
              <div className="space-y-2.5">
                <pre className="p-3 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)] text-[13px] text-[var(--ink-primary)] overflow-x-auto whitespace-pre-wrap break-words font-mono">
                  {equivalentCliCommand}
                </pre>
                <button
                  type="button"
                  onClick={handleCopyCli}
                  className="ui-btn ui-btn-secondary min-h-[44px] px-4 text-[14px] inline-flex items-center gap-2"
                >
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copiar comando</span>
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
