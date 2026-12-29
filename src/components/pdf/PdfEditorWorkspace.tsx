import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  FileText,
  FileUp,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { getDocument } from 'pdfjs-dist';
import * as pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs';
import { LOGO_SP_BASE64 } from '../../data/logoSp';
import { triggerFileDownload } from '../../features/documents/exportService';
import {
  applyEditsToExistingPdf,
  buildCustomSectionsFromContext,
  buildPreviewPdfBytesWithFormValues,
  createCustomPdfBlob,
  CustomPdfDraft,
  CustomPdfSection,
  generateStarterPdfTemplate,
  InspectedPdfModel,
  inspectExistingPdf,
  PdfLogoOverlay,
  PdfOverlayColor,
  PdfTextOverlay,
} from '../../features/pdf';
import { buildTemplatePlanContext } from '../../features/templates';
import { AcademicYear, CurriculumItem, MarginSettings } from '../../types';

if (typeof globalThis !== 'undefined' && !(globalThis as Record<string, unknown>).pdfjsWorker) {
  (globalThis as Record<string, unknown>).pdfjsWorker = {
    WorkerMessageHandler: pdfjsWorker.WorkerMessageHandler,
  };
}

export interface PdfEditorWorkspaceProps {
  academicYear: AcademicYear;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  dataSource: 'oficial' | 'upload';
  uploadedDb: Record<string, any[][]>;
  planSubject: string;
  planGrade: string;
  planBimester: string;
  schoolName: string;
  docenteName: string;
  trabalhosDate: string;
  avaliacoesDate: string;
  sarespDate: string;
  items: CurriculumItem[];
  availableLessons: CurriculumItem[];
  orderedSelectedLessons: string[];
  marginSettings: MarginSettings;
  pendingPdfFile?: File | null;
  onConsumePendingPdfFile?: () => void;
  onNotify: (message: string, isError?: boolean) => void;
}

type PdfMode = 'create' | 'edit';

type PagePlanItem =
  | { id: string; kind: 'original'; sourceIndex: number }
  | { id: string; kind: 'blank'; orientation: 'portrait' | 'landscape' };

const COLOR_HEX: Record<PdfOverlayColor, string> = {
  ink: '#0F172A',
  blue: '#1D4ED8',
  red: '#B91C1C',
  green: '#15803D',
};

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function PdfEditorWorkspace({
  academicYear,
  selectedSegment,
  subjectCategory,
  dataSource,
  uploadedDb,
  planSubject,
  planGrade,
  planBimester,
  schoolName,
  docenteName,
  trabalhosDate,
  avaliacoesDate,
  sarespDate,
  items,
  availableLessons,
  orderedSelectedLessons,
  marginSettings,
  pendingPdfFile,
  onConsumePendingPdfFile,
  onNotify,
}: PdfEditorWorkspaceProps) {
  const [mode, setMode] = useState<PdfMode>('create');
  const pdfFileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Build curriculum context so teachers can inject curriculum content into PDFs in 1 click
  const curriculumContext = useMemo(() => {
    try {
      return buildTemplatePlanContext({
        dataSource,
        orderedSelectedLessons,
        availableLessons,
        planSubject,
        planGrade,
        planBimester,
        uploadedDb,
        items,
        schoolName,
        docenteName,
        selectedSegment,
        subjectCategory,
        trabalhosDate,
        avaliacoesDate,
        sarespDate,
        academicYear,
        options: {
          rowMode: 'semanal',
          includeSkillCodes: true,
          includeVerificationActivities: true,
          listStyle: 'bullets',
        },
      });
    } catch {
      return null;
    }
  }, [
    dataSource,
    orderedSelectedLessons,
    availableLessons,
    planSubject,
    planGrade,
    planBimester,
    uploadedDb,
    items,
    schoolName,
    docenteName,
    selectedSegment,
    subjectCategory,
    trabalhosDate,
    avaliacoesDate,
    sarespDate,
    academicYear,
  ]);

  // ------------------------------------------------------------------
  // MODO 1: Criar novo PDF do zero ou a partir do plano atual
  // ------------------------------------------------------------------
  const [draft, setDraft] = useState<CustomPdfDraft>(() => ({
    title: `Plano de Ensino - ${planSubject}`,
    subtitle: 'Secretaria da Educação do Estado de São Paulo',
    schoolName: schoolName || '',
    docenteName: docenteName || '',
    subjectLabel: planSubject,
    gradeLabel: planGrade,
    bimesterLabel: planBimester,
    academicYear,
    orientation: 'portrait',
    fontSize: 13,
    includeLogo: true,
    margins: { top: 2.0, bottom: 2.0, left: 2.0, right: 2.0 },
    sections: [
      {
        id: 'sec-1',
        heading: 'Objetivos e Conteúdos',
        body: 'Clique no botão verde "Importar do plano atual" acima para preencher automaticamente com as aulas selecionadas, ou escreva livremente aqui.',
      },
      {
        id: 'sec-2',
        heading: 'Avaliação e Observações',
        body: 'Registre critérios avaliativos, datas de entrega de trabalhos e orientações para a turma.',
      },
    ],
  }));
  const [isCreatingPdf, setIsCreatingPdf] = useState(false);

  const handleImportPlanToDraft = () => {
    if (!curriculumContext) {
      onNotify('Selecione uma disciplina com aulas na aba Plano de ensino primeiro.', true);
      return;
    }
    const generatedSections = buildCustomSectionsFromContext(curriculumContext);
    setDraft((prev) => ({
      ...prev,
      title: `Plano de Ensino ${academicYear} - ${planSubject} (${planGrade})`,
      schoolName: schoolName || prev.schoolName,
      docenteName: docenteName || prev.docenteName,
      subjectLabel: planSubject,
      gradeLabel: planGrade,
      bimesterLabel: planBimester,
      academicYear,
      sections:
        generatedSections.length > 0
          ? generatedSections
          : prev.sections,
    }));
    onNotify('Dados e aulas do plano atual importados para o PDF.');
  };

  const handleDownloadCreatedPdf = async () => {
    setIsCreatingPdf(true);
    try {
      const result = await createCustomPdfBlob({
        ...draft,
        margins: marginSettings,
      });
      triggerFileDownload(result.blob, result.fileName);
      onNotify(`PDF criado e baixado (${result.pageCount} página(s)).`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao criar o arquivo PDF.';
      onNotify(msg, true);
    } finally {
      setIsCreatingPdf(false);
    }
  };

  const addSection = () => {
    setDraft((prev) => ({
      ...prev,
      sections: [
        ...prev.sections,
        { id: makeId('sec'), heading: 'Nova seção', body: '' },
      ],
    }));
  };

  const updateSection = (id: string, patch: Partial<CustomPdfSection>) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const removeSection = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== id),
    }));
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    setDraft((prev) => {
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= prev.sections.length) return prev;
      const copy = [...prev.sections];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return { ...prev, sections: copy };
    });
  };

  // ------------------------------------------------------------------
  // MODO 2: Abrir, preencher e editar um PDF existente
  // ------------------------------------------------------------------
  const [pdfBuffer, setPdfBuffer] = useState<ArrayBuffer | null>(null);
  const [inspectedPdf, setInspectedPdf] = useState<InspectedPdfModel | null>(null);
  const [pagePlan, setPagePlan] = useState<PagePlanItem[]>([]);
  const [currentPageIdx, setCurrentPageIdx] = useState(0);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [textOverlays, setTextOverlays] = useState<PdfTextOverlay[]>([]);
  const [logoOverlays, setLogoOverlays] = useState<PdfLogoOverlay[]>([]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [isPlacingTextMode, setIsPlacingTextMode] = useState(false);
  const [pendingInsertText, setPendingInsertText] = useState('');
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [isRenderingPage, setIsRenderingPage] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [pageDims, setPageDims] = useState<{ width: number; height: number }>({
    width: 595.28,
    height: 841.89,
  });

  const openPdfArrayBuffer = useCallback(
    async (buffer: ArrayBuffer, fileName: string) => {
      setPdfError(null);
      setRenderError(null);
      setIsLoadingPdf(true);
      try {
        const info = await inspectExistingPdf(buffer, fileName);
        setPdfBuffer(buffer);
        setInspectedPdf(info);
        setPagePlan(
          info.pages.map((p) => ({
            id: `orig-${p.pageIndex}`,
            kind: 'original' as const,
            sourceIndex: p.pageIndex,
          }))
        );
        setCurrentPageIdx(0);
        const initialForms: Record<string, string | boolean> = {};
        info.formFields.forEach((f) => {
          initialForms[f.name] = f.type === 'checkbox' ? Boolean(f.checked) : f.value;
        });
        setFormValues(initialForms);
        setTextOverlays([]);
        setLogoOverlays([]);
        setSelectedOverlayId(null);
        setIsPlacingTextMode(false);
        setMode('edit');
        onNotify(
          info.formFields.length > 0
            ? `PDF aberto com ${info.pageCount} página(s) e ${info.formFields.length} campo(s) preenchíveis.`
            : `PDF aberto com ${info.pageCount} página(s). Clique na página para adicionar ou substituir textos.`
        );
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Não foi possível abrir o arquivo PDF.';
        setPdfError(msg);
        onNotify(msg, true);
      } finally {
        setIsLoadingPdf(false);
      }
    },
    [onNotify]
  );

  // Open pending PDF file forwarded from the Word/Excel tab
  useEffect(() => {
    if (!pendingPdfFile) return;
    pendingPdfFile
      .arrayBuffer()
      .then((buf) => openPdfArrayBuffer(buf, pendingPdfFile.name))
      .finally(() => onConsumePendingPdfFile?.());
  }, [pendingPdfFile, openPdfArrayBuffer, onConsumePendingPdfFile]);

  const handleUploadPdf = async (file: File | null) => {
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      await openPdfArrayBuffer(buf, file.name);
    } catch {
      setPdfError('Não foi possível ler o arquivo PDF selecionado.');
    }
  };

  const handleLoadStarterPdf = async () => {
    setIsLoadingPdf(true);
    try {
      const blob = await generateStarterPdfTemplate(academicYear);
      const buf = await blob.arrayBuffer();
      await openPdfArrayBuffer(buf, `Modelo_Plano_Ensino_${academicYear}.pdf`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar modelo PDF.';
      onNotify(msg, true);
      setIsLoadingPdf(false);
    }
  };

  // Render active page on <canvas> using pdfjs-dist (reflecting live AcroForm values)
  useEffect(() => {
    if (mode !== 'edit' || !pdfBuffer || !inspectedPdf || pagePlan.length === 0) return;
    const activePlanEntry = pagePlan[currentPageIdx];
    if (!activePlanEntry) return;

    let cancelled = false;
    let activeRenderTask: { cancel: () => void; promise: Promise<void> } | null = null;
    let activeLoadingTask: ReturnType<typeof getDocument> | null = null;

    const renderCurrent = async () => {
      const canvasEl = canvasRef.current;
      if (!canvasEl || cancelled) return;

      if (activePlanEntry.kind === 'blank') {
        const w = activePlanEntry.orientation === 'landscape' ? 841.89 : 595.28;
        const h = activePlanEntry.orientation === 'landscape' ? 595.28 : 841.89;
        setPageDims({ width: w, height: h });
        setRenderError(null);
        canvasEl.width = Math.round(w * 1.4);
        canvasEl.height = Math.round(h * 1.4);
        const ctx = canvasEl.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvasEl.width, canvasEl.height);
        }
        return;
      }

      setIsRenderingPage(true);
      setRenderError(null);
      try {
        const hasFields = inspectedPdf.formFields.length > 0;
        const bytesToRender = hasFields
          ? await buildPreviewPdfBytesWithFormValues(pdfBuffer, formValues)
          : new Uint8Array(pdfBuffer.slice(0));

        if (cancelled) return;

        activeLoadingTask = getDocument({ data: bytesToRender });
        const pdf = await activeLoadingTask.promise;
        if (cancelled) {
          await activeLoadingTask.destroy();
          return;
        }
        const page = await pdf.getPage(activePlanEntry.sourceIndex + 1);
        const baseViewport = page.getViewport({ scale: 1 });
        setPageDims({ width: baseViewport.width, height: baseViewport.height });
        const scale = 1.45;
        const viewport = page.getViewport({ scale });
        canvasEl.width = Math.round(viewport.width);
        canvasEl.height = Math.round(viewport.height);
        activeRenderTask = page.render({ canvas: canvasEl, viewport });
        await activeRenderTask.promise;
        await activeLoadingTask.destroy();
        activeLoadingTask = null;
      } catch (err: unknown) {
        if (!cancelled) {
          const isCancel =
            err instanceof Error &&
            (err.name === 'RenderingCancelledException' || err.message.includes('Rendering cancelled'));
          if (!isCancel) {
            console.error('[PdfEditorWorkspace] render error:', err);
            setRenderError('Não foi possível desenhar a pré-visualização desta página PDF.');
          }
        }
      } finally {
        if (!cancelled) setIsRenderingPage(false);
      }
    };

    const delayMs = inspectedPdf.formFields.length > 0 ? 140 : 0;
    const timerId = window.setTimeout(renderCurrent, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      try {
        activeRenderTask?.cancel();
      } catch {
        // ignore cancel errors
      }
      if (activeLoadingTask) {
        activeLoadingTask.destroy().catch(() => undefined);
      }
    };
  }, [mode, pdfBuffer, inspectedPdf, pagePlan, currentPageIdx, formValues]);

  const handleAutoFillPdfForms = () => {
    if (!inspectedPdf || !curriculumContext) {
      onNotify('Selecione uma disciplina com aulas para preencher os campos.', true);
      return;
    }
    let filledCount = 0;
    const nextValues = { ...formValues };
    inspectedPdf.formFields.forEach((field) => {
      if (field.type === 'text' && field.suggestedScalarKey) {
        const val = curriculumContext.scalars[field.suggestedScalarKey];
        if (val) {
          nextValues[field.name] = val;
          filledCount++;
        }
      }
    });
    setFormValues(nextValues);
    if (filledCount > 0) {
      onNotify(`${filledCount} campo(s) preenchido(s) automaticamente com o currículo.`);
    } else {
      onNotify('Nenhum campo de formulário correspondeu automaticamente. Preencha abaixo ou clique na página.', true);
    }
  };

  const handlePageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPlacingTextMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const xPct = Math.max(0.02, Math.min(0.82, (e.clientX - rect.left) / rect.width));
    const yPct = Math.max(0.02, Math.min(0.92, (e.clientY - rect.top) / rect.height));
    const newOverlay: PdfTextOverlay = {
      id: makeId('txt'),
      pageIndex: currentPageIdx,
      xPct,
      yPct,
      widthPct: 0.45,
      text: pendingInsertText.trim() || 'Novo texto editável',
      fontSize: 12,
      bold: false,
      color: 'ink',
      coverBackground: true,
    };
    setTextOverlays((prev) => [...prev, newOverlay]);
    setSelectedOverlayId(newOverlay.id);
    setIsPlacingTextMode(false);
    setPendingInsertText('');
  };

  const selectedOverlay = useMemo(
    () => textOverlays.find((o) => o.id === selectedOverlayId) || null,
    [textOverlays, selectedOverlayId]
  );

  const updateOverlay = (id: string, patch: Partial<PdfTextOverlay>) => {
    setTextOverlays((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  };

  const removeOverlay = (id: string) => {
    setTextOverlays((prev) => prev.filter((o) => o.id !== id));
    if (selectedOverlayId === id) setSelectedOverlayId(null);
  };

  const handleAddBlankPage = () => {
    const newPage: PagePlanItem = {
      id: makeId('blank'),
      kind: 'blank',
      orientation: pageDims.width > pageDims.height ? 'landscape' : 'portrait',
    };
    setPagePlan((prev) => [...prev, newPage]);
    setCurrentPageIdx(pagePlan.length);
    onNotify('Página em branco adicionada ao final do PDF.');
  };

  const handleDeleteCurrentPage = () => {
    if (pagePlan.length <= 1) {
      onNotify('O PDF precisa ter pelo menos 1 página.', true);
      return;
    }
    const removedIdx = currentPageIdx;
    setPagePlan((prev) => prev.filter((_, idx) => idx !== removedIdx));
    setTextOverlays((prev) =>
      prev
        .filter((o) => o.pageIndex !== removedIdx)
        .map((o) => (o.pageIndex > removedIdx ? { ...o, pageIndex: o.pageIndex - 1 } : o))
    );
    setLogoOverlays((prev) =>
      prev
        .filter((l) => l.pageIndex !== removedIdx)
        .map((l) => (l.pageIndex > removedIdx ? { ...l, pageIndex: l.pageIndex - 1 } : l))
    );
    setSelectedOverlayId(null);
    setCurrentPageIdx((idx) => Math.max(0, Math.min(idx, pagePlan.length - 2)));
    onNotify('Página removida.');
  };

  const handleStampSeducLogo = () => {
    setLogoOverlays((prev) => [
      ...prev,
      {
        id: makeId('logo'),
        pageIndex: currentPageIdx,
        xPct: 0.06,
        yPct: 0.03,
        widthPct: 0.24,
      },
    ]);
    onNotify('Brasão oficial SEDUC-SP inserido no topo desta página.');
  };

  const handleSaveEditedPdf = async () => {
    if (!pdfBuffer || !inspectedPdf) return;
    setIsSavingPdf(true);
    try {
      const result = await applyEditsToExistingPdf(pdfBuffer, inspectedPdf.fileName, {
        formValues,
        textOverlays,
        logoOverlays,
        pagePlan: pagePlan.map((p) =>
          p.kind === 'original'
            ? { kind: 'original', sourceIndex: p.sourceIndex }
            : { kind: 'blank', orientation: p.orientation }
        ),
      });
      triggerFileDownload(result.blob, result.fileName);
      onNotify(`PDF editado baixado com sucesso (${result.pageCount} página(s)).`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao salvar as alterações no PDF.';
      onNotify(msg, true);
    } finally {
      setIsSavingPdf(false);
    }
  };

  const quickCurriculumSnippets = useMemo(() => {
    if (!curriculumContext) return [];
    return [
      { label: 'Escola', value: curriculumContext.scalars.escola },
      { label: 'Docente', value: curriculumContext.scalars.docente },
      { label: 'Disciplina', value: curriculumContext.scalars.disciplina },
      { label: 'Série', value: curriculumContext.scalars.serie },
      { label: 'Bimestre', value: curriculumContext.scalars.bimestre },
      { label: 'Período', value: curriculumContext.scalars.periodo_letivo },
      { label: 'Habilidades', value: curriculumContext.scalars.resumo_habilidades },
      { label: 'Conteúdos', value: curriculumContext.scalars.resumo_conteudos },
    ].filter((s) => Boolean(s.value));
  }, [curriculumContext]);

  const activePageTextOverlays = textOverlays.filter((o) => o.pageIndex === currentPageIdx);
  const activePageLogos = logoOverlays.filter((l) => l.pageIndex === currentPageIdx);

  return (
    <div className="space-y-6">
      <input
        ref={pdfFileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        onChange={(e) => {
          const f = e.target.files?.[0] || null;
          handleUploadPdf(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Cabeçalho + seletor grande Criar vs Editar PDF */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="ui-page-title">Criar e editar arquivos PDF</h1>
          <p className="ui-body max-w-[65ch]">
            Monte um documento PDF novo com o conteúdo do plano de ensino ou abra um PDF do seu computador para preencher campos, escrever e corrigir textos.
          </p>
        </div>

        <div
          role="group"
          aria-label="Modo do editor de PDF"
          className="ui-seg flex-col sm:flex-row w-full sm:w-auto shrink-0"
        >
          <button
            type="button"
            aria-pressed={mode === 'create'}
            onClick={() => setMode('create')}
            className="inline-flex items-center justify-center gap-2 sm:whitespace-nowrap px-4"
          >
            <FilePlus2 className="w-5 h-5 shrink-0" />
            <span>Criar novo PDF</span>
          </button>
          <button
            type="button"
            aria-pressed={mode === 'edit'}
            onClick={() => setMode('edit')}
            className="inline-flex items-center justify-center gap-2 sm:whitespace-nowrap px-4"
          >
            <FileText className="w-5 h-5 shrink-0" />
            <span>Editar PDF existente</span>
          </button>
        </div>
      </div>

      {/* ================================================================ */}
      {/* MODO 1: CRIAR NOVO PDF                                           */}
      {/* ================================================================ */}
      {mode === 'create' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Coluna esquerda: Formulário estruturado */}
          <div className="lg:col-span-6 min-w-0 space-y-5">
            <section className="ui-panel p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                <h2 className="ui-panel-title">Dados do documento PDF</h2>
                <button
                  type="button"
                  onClick={handleImportPlanToDraft}
                  className="ui-btn ui-btn-success"
                >
                  <Sparkles className="w-5 h-5 shrink-0" />
                  <span>Importar do plano atual</span>
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="pdf-create-title" className="ui-label">
                    Título principal
                  </label>
                  <input
                    id="pdf-create-title"
                    type="text"
                    value={draft.title}
                    onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                    className="ui-input"
                  />
                </div>

                <div>
                  <label htmlFor="pdf-create-subtitle" className="ui-label">
                    Subtítulo ou secretaria
                  </label>
                  <input
                    id="pdf-create-subtitle"
                    type="text"
                    value={draft.subtitle}
                    onChange={(e) => setDraft((p) => ({ ...p, subtitle: e.target.value }))}
                    className="ui-input"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="pdf-create-school" className="ui-label">
                      Escola
                    </label>
                    <input
                      id="pdf-create-school"
                      type="text"
                      value={draft.schoolName}
                      onChange={(e) => setDraft((p) => ({ ...p, schoolName: e.target.value }))}
                      placeholder="Ex: E.E. Nome da Escola"
                      className="ui-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="pdf-create-docente" className="ui-label">
                      Professor(a)
                    </label>
                    <input
                      id="pdf-create-docente"
                      type="text"
                      value={draft.docenteName}
                      onChange={(e) => setDraft((p) => ({ ...p, docenteName: e.target.value }))}
                      placeholder="Seu nome completo"
                      className="ui-input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <span className="ui-label">Posição da folha</span>
                    <div role="group" aria-label="Posição da folha" className="ui-seg">
                      <button
                        type="button"
                        aria-pressed={draft.orientation === 'portrait'}
                        onClick={() => setDraft((p) => ({ ...p, orientation: 'portrait' }))}
                      >
                        Em pé
                      </button>
                      <button
                        type="button"
                        aria-pressed={draft.orientation === 'landscape'}
                        onClick={() => setDraft((p) => ({ ...p, orientation: 'landscape' }))}
                      >
                        Deitada
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="pdf-create-fontsize" className="ui-label">
                      Tamanho da letra
                    </label>
                    <select
                      id="pdf-create-fontsize"
                      value={draft.fontSize}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          fontSize: Number(e.target.value) as 11 | 13 | 15,
                        }))
                      }
                      className="ui-input"
                    >
                      <option value={11}>Normal (11 pt)</option>
                      <option value={13}>Grande (13 pt)</option>
                      <option value={15}>Extra grande (15 pt)</option>
                    </select>
                  </div>
                </div>

                <label className="flex items-center gap-3 text-[16px] font-medium text-[var(--ink-primary)] cursor-pointer select-none pt-1">
                  <input
                    type="checkbox"
                    checked={draft.includeLogo}
                    onChange={(e) => setDraft((p) => ({ ...p, includeLogo: e.target.checked }))}
                    className="w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                  />
                  <span>Incluir brasão oficial da SEDUC-SP no cabeçalho</span>
                </label>
              </div>
            </section>

            {/* Seções editáveis */}
            <section className="ui-panel p-5 sm:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-[var(--border-subtle)]">
                <h2 className="ui-panel-title">Blocos de texto do PDF</h2>
                <button type="button" onClick={addSection} className="ui-btn ui-btn-secondary">
                  <Plus className="w-5 h-5" />
                  <span>Nova seção</span>
                </button>
              </div>

              <div className="divide-y divide-[var(--border-subtle)]">
                {draft.sections.map((sec, idx) => (
                  <div key={sec.id} className="py-4 first:pt-0 last:pb-0 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-semibold text-[var(--ink-muted)] tabular-nums">
                        Seção {idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveSection(idx, -1)}
                          className="ui-btn ui-btn-ghost w-11 px-0"
                          aria-label="Subir seção"
                        >
                          <ArrowUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === draft.sections.length - 1}
                          onClick={() => moveSection(idx, 1)}
                          className="ui-btn ui-btn-ghost w-11 px-0"
                          aria-label="Descer seção"
                        >
                          <ArrowDown className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSection(sec.id)}
                          className="ui-btn ui-btn-ghost w-11 px-0 text-[var(--pdf)]"
                          aria-label="Remover seção"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor={`pdf-sec-head-${sec.id}`} className="ui-label">
                        Título da seção
                      </label>
                      <input
                        id={`pdf-sec-head-${sec.id}`}
                        type="text"
                        value={sec.heading}
                        onChange={(e) => updateSection(sec.id, { heading: e.target.value })}
                        className="ui-input"
                      />
                    </div>

                    <div>
                      <label htmlFor={`pdf-sec-body-${sec.id}`} className="ui-label">
                        Conteúdo
                      </label>
                      <textarea
                        id={`pdf-sec-body-${sec.id}`}
                        rows={5}
                        value={sec.body}
                        onChange={(e) => updateSection(sec.id, { body: e.target.value })}
                        className="ui-input resize-y"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Coluna direita: Prévia ao vivo + botão carmim de baixar PDF */}
          <div className="lg:col-span-6 min-w-0 space-y-4">
            <section className="ui-panel overflow-hidden">
              <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                <h2 className="ui-panel-title">Pré-visualização do PDF</h2>
                <button
                  type="button"
                  onClick={handleDownloadCreatedPdf}
                  disabled={isCreatingPdf}
                  className="ui-btn ui-btn-pdf min-h-[48px] px-5"
                >
                  {isCreatingPdf ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Criando PDF…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5" />
                      <span>Baixar PDF pronto</span>
                    </>
                  )}
                </button>
              </div>

              <div className="p-5 sm:p-7 atelier-drafting-mat">
                <div className="paper-scope bg-white atelier-paper-sheet rounded-md p-6 sm:p-8 space-y-5 text-slate-900">
                  <div className="flex flex-wrap items-center gap-4 pb-4 border-b-2 border-[#1D4ED8]">
                    {draft.includeLogo && (
                      <img
                        src={LOGO_SP_BASE64}
                        alt="Brasão Governo do Estado de São Paulo - Secretaria da Educação"
                        className="h-14 w-auto object-contain shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-[20px] font-bold text-slate-950 leading-tight">
                        {draft.title || 'Sem título'}
                      </p>
                      {draft.subtitle && (
                        <p className="text-[14px] text-slate-600 mt-1">{draft.subtitle}</p>
                      )}
                    </div>
                  </div>

                  {(draft.schoolName || draft.docenteName || draft.subjectLabel) && (
                    <div className="bg-slate-50 border border-slate-200 rounded-md px-4 py-3 text-[14px] text-slate-800 space-y-1">
                      {draft.schoolName && (
                        <p>
                          <strong>Escola:</strong> {draft.schoolName}
                        </p>
                      )}
                      {draft.docenteName && (
                        <p>
                          <strong>Professor(a):</strong> {draft.docenteName}
                        </p>
                      )}
                      <p>
                        <strong>Turma:</strong> {draft.subjectLabel} · {draft.gradeLabel} ·{' '}
                        {draft.bimesterLabel} ({draft.academicYear})
                      </p>
                    </div>
                  )}

                  <div className="space-y-5">
                    {draft.sections.map((sec) => (
                      <div key={sec.id} className="space-y-1.5">
                        {sec.heading && (
                          <h3 className="text-[16px] font-bold text-[#1D4ED8] border-b border-slate-200 pb-1">
                            {sec.heading}
                          </h3>
                        )}
                        <p className="text-[14px] text-slate-800 whitespace-pre-line leading-relaxed">
                          {sec.body || 'Escreva o conteúdo desta seção no painel ao lado.'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      ) : (
        /* ================================================================ */
        /* MODO 2: ABRIR E EDITAR PDF EXISTENTE                             */
        /* ================================================================ */
        !inspectedPdf ? (
          <section className="ui-panel p-6 sm:p-10 max-w-3xl mx-auto space-y-6">
            <div className="space-y-1.5">
              <h2 className="ui-panel-title">Abrir um arquivo PDF do computador</h2>
              <p className="ui-body">
                Você pode preencher formulários em PDF automaticamente com o currículo, clicar em qualquer ponto da página para escrever ou cobrir textos antigos, incluir o brasão da SEDUC-SP e adicionar ou remover páginas.
              </p>
            </div>

            <div className="rounded-xl border-2 border-dashed border-[var(--border-strong)] bg-[var(--bg-inset)] p-8 text-center">
              {isLoadingPdf ? (
                <div className="flex flex-col items-center gap-3 py-4">
                  <Loader2 className="w-8 h-8 text-[var(--pdf)] animate-spin" />
                  <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                    Carregando arquivo PDF…
                  </p>
                </div>
              ) : (
                <div className="flex flex-col items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-[var(--bg-card)] flex items-center justify-center text-[var(--pdf)]">
                    <FileUp className="w-7 h-7" />
                  </div>
                  <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                    Escolha o arquivo PDF que deseja preencher ou editar
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => pdfFileInputRef.current?.click()}
                      className="ui-btn ui-btn-pdf min-h-[52px] px-6"
                    >
                      <FileUp className="w-5 h-5" />
                      <span>Escolher arquivo PDF (.pdf)</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadStarterPdf}
                      className="ui-btn ui-btn-secondary min-h-[52px] px-5"
                    >
                      <FileText className="w-5 h-5 text-[var(--pdf)]" />
                      <span>Testar com modelo PDF editável</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {pdfError && (
              <div className="flex items-start gap-2.5 p-4 rounded-lg bg-[var(--pdf-soft)] text-[14px] text-[var(--pdf-strong)] font-medium">
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <span>{pdfError}</span>
              </div>
            )}
          </section>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Coluna esquerda: Ferramentas de edição do PDF */}
            <div className="lg:col-span-4 min-w-0 space-y-5">
              {/* Arquivo aberto + ações */}
              <section className="ui-panel p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2
                      title={inspectedPdf.fileName}
                      className="text-[16px] font-semibold text-[var(--ink-primary)] truncate"
                    >
                      {inspectedPdf.fileName}
                    </h2>
                    <p className="text-[14px] text-[var(--ink-muted)] tabular-nums mt-0.5">
                      {pagePlan.length} página(s) · {textOverlays.length} texto(s) adicionado(s)
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPdfBuffer(null);
                      setInspectedPdf(null);
                      setPagePlan([]);
                      setTextOverlays([]);
                      setLogoOverlays([]);
                      setSelectedOverlayId(null);
                    }}
                    className="ui-btn ui-btn-ghost w-11 px-0 text-[var(--pdf)] shrink-0"
                    aria-label="Fechar PDF"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleSaveEditedPdf}
                  disabled={isSavingPdf}
                  className="ui-btn ui-btn-pdf w-full min-h-[52px]"
                >
                  {isSavingPdf ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Salvando PDF…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5" />
                      <span>Baixar PDF editado</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => pdfFileInputRef.current?.click()}
                  className="ui-btn ui-btn-secondary w-full"
                >
                  Abrir outro arquivo PDF
                </button>
              </section>

              {/* Campos de formulário AcroForm (se o PDF tiver) */}
              {inspectedPdf.formFields.length > 0 && (
                <section className="ui-panel p-5 space-y-4">
                  <div className="space-y-2 pb-3 border-b border-[var(--border-subtle)]">
                    <h2 className="ui-panel-title">Campos preenchíveis do PDF</h2>
                    <button
                      type="button"
                      onClick={handleAutoFillPdfForms}
                      className="ui-btn ui-btn-success w-full"
                    >
                      <Sparkles className="w-5 h-5 shrink-0" />
                      <span>Preencher com o currículo</span>
                    </button>
                  </div>

                  <div className="space-y-3.5 max-h-[400px] overflow-y-auto atelier-scroll pr-1">
                    {inspectedPdf.formFields.map((field) => {
                      const fid = `pdf-form-${field.name}`;
                      if (field.type === 'checkbox') {
                        return (
                          <label
                            key={field.name}
                            className="flex items-center gap-3 text-[16px] text-[var(--ink-primary)] cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={Boolean(formValues[field.name])}
                              onChange={(e) =>
                                setFormValues((prev) => ({
                                  ...prev,
                                  [field.name]: e.target.checked,
                                }))
                              }
                              className="w-5 h-5 rounded border-[var(--border-strong)]"
                            />
                            <span>{field.label}</span>
                          </label>
                        );
                      }
                      const isLong = field.name.includes('resumo') || field.name.includes('obs');
                      return (
                        <div key={field.name}>
                          <label htmlFor={fid} className="ui-label">
                            {field.label}
                          </label>
                          {isLong ? (
                            <textarea
                              id={fid}
                              rows={3}
                              value={String(formValues[field.name] ?? '')}
                              onChange={(e) =>
                                setFormValues((prev) => ({
                                  ...prev,
                                  [field.name]: e.target.value,
                                }))
                              }
                              className="ui-input resize-y"
                            />
                          ) : (
                            <input
                              id={fid}
                              type="text"
                              value={String(formValues[field.name] ?? '')}
                              onChange={(e) =>
                                setFormValues((prev) => ({
                                  ...prev,
                                  [field.name]: e.target.value,
                                }))
                              }
                              className="ui-input"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Ferramenta: Escrever ou substituir texto diretamente na página */}
              <section className="ui-panel p-5 space-y-4">
                <div className="pb-3 border-b border-[var(--border-subtle)] space-y-1">
                  <h2 className="ui-panel-title">Escrever ou corrigir na página</h2>
                  <p className="text-[14px] text-[var(--ink-secondary)]">
                    Ative o botão abaixo e clique em qualquer lugar da página ao lado para inserir ou cobrir um texto.
                  </p>
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setIsPlacingTextMode((v) => !v)}
                    className={`ui-btn w-full ${
                      isPlacingTextMode ? 'ui-btn-pdf' : 'ui-btn-primary'
                    }`}
                  >
                    <Type className="w-5 h-5" />
                    <span>
                      {isPlacingTextMode
                        ? 'Clique na página ao lado para inserir…'
                        : 'Adicionar texto na página'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStampSeducLogo}
                    className="ui-btn ui-btn-secondary w-full"
                  >
                    <ImagePlus className="w-5 h-5 text-[var(--accent)]" />
                    <span>Inserir brasão SEDUC-SP nesta página</span>
                  </button>
                </div>

                {quickCurriculumSnippets.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                    <label htmlFor="pdf-quick-snippet" className="ui-label">
                      Ou escolha um dado do currículo para colar na página
                    </label>
                    <select
                      id="pdf-quick-snippet"
                      defaultValue=""
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        setPendingInsertText(val);
                        setIsPlacingTextMode(true);
                        onNotify('Agora clique no ponto da página onde o texto deve aparecer.');
                        e.target.value = '';
                      }}
                      className="ui-input"
                    >
                      <option value="">Selecionar dado do currículo…</option>
                      {quickCurriculumSnippets.map((item) => (
                        <option key={item.label} value={item.value}>
                          {item.label}: {item.value.slice(0, 40)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {/* Propriedades do texto selecionado */}
                {selectedOverlay && (
                  <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[16px] font-semibold text-[var(--ink-primary)]">
                        Texto selecionado
                      </h3>
                      <button
                        type="button"
                        onClick={() => removeOverlay(selectedOverlay.id)}
                        className="text-[14px] font-semibold text-[var(--pdf)] hover:underline cursor-pointer"
                      >
                        Remover
                      </button>
                    </div>

                    <div>
                      <label htmlFor="pdf-overlay-text" className="ui-label">
                        Conteúdo do texto
                      </label>
                      <textarea
                        id="pdf-overlay-text"
                        rows={3}
                        value={selectedOverlay.text}
                        onChange={(e) =>
                          updateOverlay(selectedOverlay.id, { text: e.target.value })
                        }
                        className="ui-input resize-y"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="pdf-overlay-size" className="ui-label">
                          Tamanho (pt)
                        </label>
                        <input
                          id="pdf-overlay-size"
                          type="number"
                          min={8}
                          max={28}
                          value={selectedOverlay.fontSize}
                          onChange={(e) =>
                            updateOverlay(selectedOverlay.id, {
                              fontSize: Number(e.target.value) || 12,
                            })
                          }
                          className="ui-input tabular-nums"
                        />
                      </div>

                      <div>
                        <label htmlFor="pdf-overlay-color" className="ui-label">
                          Cor
                        </label>
                        <select
                          id="pdf-overlay-color"
                          value={selectedOverlay.color}
                          onChange={(e) =>
                            updateOverlay(selectedOverlay.id, {
                              color: e.target.value as PdfOverlayColor,
                            })
                          }
                          className="ui-input"
                        >
                          <option value="ink">Preto</option>
                          <option value="blue">Azul caneta</option>
                          <option value="red">Vermelho</option>
                          <option value="green">Verde</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="pdf-overlay-width" className="ui-label">
                        Largura da caixa ({Math.round(selectedOverlay.widthPct * 100)}%)
                      </label>
                      <input
                        id="pdf-overlay-width"
                        type="range"
                        min={15}
                        max={92}
                        value={Math.round(selectedOverlay.widthPct * 100)}
                        onChange={(e) =>
                          updateOverlay(selectedOverlay.id, {
                            widthPct: Number(e.target.value) / 100,
                          })
                        }
                        className="w-full"
                      />
                    </div>

                    <label className="flex items-center gap-3 text-[14px] text-[var(--ink-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedOverlay.bold}
                        onChange={(e) =>
                          updateOverlay(selectedOverlay.id, { bold: e.target.checked })
                        }
                        className="w-5 h-5 rounded border-[var(--border-strong)]"
                      />
                      <span>Negrito</span>
                    </label>

                    <label className="flex items-center gap-3 text-[14px] text-[var(--ink-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedOverlay.coverBackground}
                        onChange={(e) =>
                          updateOverlay(selectedOverlay.id, {
                            coverBackground: e.target.checked,
                          })
                        }
                        className="w-5 h-5 rounded border-[var(--border-strong)]"
                      />
                      <span>Cobrir texto original abaixo (fundo branco)</span>
                    </label>
                  </div>
                )}
              </section>
            </div>

            {/* Coluna direita: Visualizador interativo da página PDF */}
            <div className="lg:col-span-8 min-w-0">
              <section className="ui-panel overflow-hidden">
                <div className="px-4 py-3.5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={currentPageIdx === 0}
                      onClick={() => setCurrentPageIdx((i) => Math.max(0, i - 1))}
                      className="ui-btn ui-btn-secondary w-11 px-0"
                      aria-label="Página anterior"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <span className="text-[16px] font-semibold tabular-nums px-2">
                      Página {currentPageIdx + 1} de {pagePlan.length}
                    </span>
                    <button
                      type="button"
                      disabled={currentPageIdx >= pagePlan.length - 1}
                      onClick={() =>
                        setCurrentPageIdx((i) => Math.min(pagePlan.length - 1, i + 1))
                      }
                      className="ui-btn ui-btn-secondary w-11 px-0"
                      aria-label="Próxima página"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAddBlankPage}
                      className="ui-btn ui-btn-secondary"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nova página</span>
                    </button>
                    <button
                      type="button"
                      disabled={pagePlan.length <= 1}
                      onClick={handleDeleteCurrentPage}
                      className="ui-btn ui-btn-ghost text-[var(--pdf)]"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Excluir página</span>
                    </button>
                  </div>
                </div>

                {isPlacingTextMode && (
                  <div className="px-4 py-3 bg-[var(--pdf-soft)] border-b border-[var(--pdf-border)] text-[14px] font-semibold text-[var(--pdf-strong)]">
                    Clique em qualquer local da folha abaixo para posicionar o texto.
                  </div>
                )}

                <div className="p-4 sm:p-6 atelier-drafting-mat overflow-x-auto atelier-scroll flex justify-center">
                  <div
                    onClick={handlePageClick}
                    className={`relative bg-white atelier-paper-sheet select-none ${
                      isPlacingTextMode ? 'cursor-crosshair ring-2 ring-[var(--pdf)]' : ''
                    }`}
                    style={{
                      width: '100%',
                      maxWidth: pageDims.width > pageDims.height ? '860px' : '680px',
                      aspectRatio: `${pageDims.width} / ${pageDims.height}`,
                    }}
                  >
                    <canvas
                      ref={canvasRef}
                      className="w-full h-full block"
                    />

                    {isRenderingPage && (
                      <div className="absolute inset-0 bg-white/70 flex items-center justify-center">
                        <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
                      </div>
                    )}

                    {renderError && !isRenderingPage && (
                      <div
                        role="alert"
                        className="absolute inset-x-4 top-4 p-4 rounded-lg bg-[var(--pdf-soft)] border border-[var(--pdf-border)] text-[14px] font-semibold text-[var(--pdf-strong)] flex items-start gap-2.5"
                      >
                        <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                        <span>{renderError}</span>
                      </div>
                    )}

                    {/* Logos inseridos */}
                    {activePageLogos.map((logo) => (
                      <div
                        key={logo.id}
                        style={{
                          left: `${logo.xPct * 100}%`,
                          top: `${logo.yPct * 100}%`,
                          width: `${logo.widthPct * 100}%`,
                        }}
                        className="absolute group border border-dashed border-[var(--accent)] bg-white/90 p-1 rounded"
                      >
                        <img
                          src={LOGO_SP_BASE64}
                          alt="Brasão SEDUC-SP inserido"
                          className="w-full h-auto block"
                        />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setLogoOverlays((prev) => prev.filter((l) => l.id !== logo.id));
                          }}
                          className="absolute -top-3 -right-3 w-7 h-7 rounded-full bg-[var(--pdf-solid)] text-white flex items-center justify-center text-[14px] font-bold cursor-pointer"
                          aria-label="Remover brasão"
                        >
                          ×
                        </button>
                      </div>
                    ))}

                    {/* Textos inseridos / substituições */}
                    {activePageTextOverlays.map((ov) => {
                      const isSelected = ov.id === selectedOverlayId;
                      return (
                        <div
                          key={ov.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOverlayId(ov.id);
                          }}
                          style={{
                            left: `${ov.xPct * 100}%`,
                            top: `${ov.yPct * 100}%`,
                            width: `${ov.widthPct * 100}%`,
                            color: COLOR_HEX[ov.color],
                            fontSize: `${ov.fontSize}px`,
                            fontWeight: ov.bold ? 700 : 400,
                          }}
                          className={`absolute px-1.5 py-0.5 rounded whitespace-pre-line leading-snug cursor-pointer ${
                            ov.coverBackground ? 'bg-white' : 'bg-white/75'
                          } ${
                            isSelected
                              ? 'ring-2 ring-[var(--pdf)] shadow-md'
                              : 'border border-dashed border-[var(--accent)]'
                          }`}
                        >
                          {ov.text}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </section>
            </div>
          </div>
        )
      )}
    </div>
  );
}
