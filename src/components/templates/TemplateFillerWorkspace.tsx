import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Bookmark,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Layers,
  Loader2,
  PenLine,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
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
import { triggerFileDownload } from '../../features/documents/exportService';
import {
  ALL_PLAN_PERIODICITIES,
  buildTemplatePlanContext,
  cloneVisualMapping,
  countVisualBindings,
  createEmptyVisualMapping,
  cycleMultiTagSeparator,
  deleteSavedVisualMapping,
  extractVisualDocxModel,
  extractVisualXlsxModel,
  fillDocxTemplate,
  fillXlsxTemplate,
  findSavedVisualMapping,
  generateStarterDocxTemplate,
  generateStarterXlsxTemplate,
  getDefaultSemesterBimesters,
  getScalarBindingFields,
  listSavedVisualMappings,
  parseVisualMappingPreset,
  PLAN_PERIODICITY_META,
  reorderBindingItems,
  saveVisualMapping,
  serializeVisualMappingPreset,
  validateTemplateFile,
} from '../../features/templates';
import type {
  DraggableBlockDef,
  PlanPeriodicity,
  SavedVisualMapping,
  TemplateColumnKey,
  TemplateFillOptions,
  TemplateFillStats,
  TemplateScalarKey,
  VisualColumnCellBinding,
  VisualInsertMode,
  VisualMappingState,
  VisualScalarBinding,
  VisualTemplateModel,
} from '../../features/templates';
import { AcademicYear, CurriculumItem } from '../../types';
import { getBimestreDateRange } from '../../features/calendar/academicCalendar';
import { TemplateTagGuideModal } from './TemplateTagGuideModal';
import { TagBlockPalette } from './TagBlockPalette';
import { SelectedTemplateTarget } from './TemplateCellInspector';
import { VisualTemplateCanvas } from './VisualTemplateCanvas';

export interface TemplateFillerWorkspaceProps {
  academicYear: AcademicYear;
  setAcademicYear: (year: AcademicYear) => void;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  setSelectedSegment: (seg: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO') => void;
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  setSubjectCategory: (cat: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO') => void;
  dataSource: 'oficial' | 'upload';
  setDataSource?: (src: 'oficial' | 'upload') => void;
  uploadedDb: Record<string, any[][]>;
  uploadedFileName?: string;
  onExcelUpload?: (e: React.ChangeEvent<HTMLInputElement>) => void;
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
  trabalhosDate: string;
  setTrabalhosDate?: (date: string) => void;
  avaliacoesDate: string;
  setAvaliacoesDate?: (date: string) => void;
  items: CurriculumItem[];
  availableLessons: CurriculumItem[];
  selectedPlanLessons: Set<string>;
  orderedSelectedLessons: string[];
  onSelectAll: (lessons: CurriculumItem[]) => void;
  onDeselectAll: (lessons: CurriculumItem[]) => void;
  onToggleLesson: (key: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const MAX_UNDO_HISTORY = 40;
const ALL_BIMESTERS = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];

const FIELD_INPUT_CLASS =
  'w-full px-2.5 py-2 rounded-md border border-[var(--border-strong)] bg-[var(--bg-elevated)] text-[var(--ink-primary)] text-xs font-medium placeholder:text-[var(--ink-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]/20 focus:border-[var(--accent)] transition-colors';

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function nextInsertMode(mode: VisualInsertMode): VisualInsertMode {
  if (mode === 'smart') return 'replace';
  if (mode === 'replace') return 'append';
  return 'smart';
}

function buildCellAddressForTable(tableId: string, rowIndex: number, colIndex: number): string | null {
  const docxBodyMatch = /^docx-table-(\d+)$/.exec(tableId);
  if (docxBodyMatch) {
    return `docx:tbl:${docxBodyMatch[1]}:r:${rowIndex}:c:${colIndex}`;
  }
  const docxHdrMatch = /^docx-(hdr|ftr)-(\d+)-table-(\d+)$/.exec(tableId);
  if (docxHdrMatch) {
    return `docx:${docxHdrMatch[1]}:${docxHdrMatch[2]}:tbl:${docxHdrMatch[3]}:r:${rowIndex}:c:${colIndex}`;
  }
  const xlsxMatch = /^xlsx-sheet-(\d+)$/.exec(tableId);
  if (xlsxMatch) {
    return `xlsx:s:${xlsxMatch[1]}:r:${rowIndex}:c:${colIndex}`;
  }
  return null;
}

function parseTableCoordsFromAddress(
  address: string
): { tableId: string; rowIndex: number; colIndex: number } | null {
  const docxBodyMatch = /^docx:tbl:(\d+):r:(\d+):c:(\d+)$/.exec(address);
  if (docxBodyMatch) {
    return {
      tableId: `docx-table-${docxBodyMatch[1]}`,
      rowIndex: Number(docxBodyMatch[2]),
      colIndex: Number(docxBodyMatch[3]),
    };
  }
  const docxHdrMatch = /^docx:(hdr|ftr):(\d+):tbl:(\d+):r:(\d+):c:(\d+)$/.exec(address);
  if (docxHdrMatch) {
    return {
      tableId: `docx-${docxHdrMatch[1]}-${docxHdrMatch[2]}-table-${docxHdrMatch[3]}`,
      rowIndex: Number(docxHdrMatch[4]),
      colIndex: Number(docxHdrMatch[5]),
    };
  }
  const xlsxMatch = /^xlsx:s:(\d+):r:(\d+):c:(\d+)$/.exec(address);
  if (xlsxMatch) {
    return {
      tableId: `xlsx-sheet-${xlsxMatch[1]}`,
      rowIndex: Number(xlsxMatch[2]),
      colIndex: Number(xlsxMatch[3]),
    };
  }
  return null;
}

export function TemplateFillerWorkspace({
  academicYear,
  setAcademicYear,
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
  trabalhosDate,
  setTrabalhosDate,
  avaliacoesDate,
  setAvaliacoesDate,
  items,
  availableLessons,
  selectedPlanLessons,
  orderedSelectedLessons,
  onSelectAll,
  onDeselectAll,
  onToggleLesson,
  onNotify,
}: TemplateFillerWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonImportInputRef = useRef<HTMLInputElement | null>(null);
  const lastTextEditRef = useRef<{ address: string; ts: number } | null>(null);

  const [templateBuffer, setTemplateBuffer] = useState<ArrayBuffer | null>(null);
  const [visualModel, setVisualModel] = useState<VisualTemplateModel | null>(null);
  const [visualMapping, setVisualMapping] = useState<VisualMappingState>(() => createEmptyVisualMapping());
  const [historyStack, setHistoryStack] = useState<VisualMappingState[]>([]);
  const [futureStack, setFutureStack] = useState<VisualMappingState[]>([]);

  const [draggingBlock, setDraggingBlock] = useState<DraggableBlockDef | null>(null);
  const [activeBlock, setActiveBlock] = useState<DraggableBlockDef | null>(null);
  const [selectedTarget, setSelectedTarget] = useState<SelectedTemplateTarget | null>(null);
  const [isFocusMode, setIsFocusMode] = useState(false);

  const [activePeriodicity, setActivePeriodicity] = useState<PlanPeriodicity>('semanal');
  const [semesterBimesters, setSemesterBimesters] = useState<string[]>(() =>
    getDefaultSemesterBimesters(planBimester)
  );

  const [savedMappings, setSavedMappings] = useState<SavedVisualMapping[]>(() => listSavedVisualMappings());
  const [restoredSavedLabel, setRestoredSavedLabel] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFillStats, setLastFillStats] = useState<TemplateFillStats | null>(null);

  const [showTagGuide, setShowTagGuide] = useState(false);
  const [showCurriculumDrawer, setShowCurriculumDrawer] = useState(true);
  const [showLessonsPicker, setShowLessonsPicker] = useState(false);
  const [isMobilePaletteOpen, setIsMobilePaletteOpen] = useState(false);

  const [fillPrefs, setFillPrefs] = useState({
    includeSkillCodes: true,
    includeVerificationActivities: true,
    listStyle: 'bullets' as 'bullets' | 'plain',
  });

  const effectiveFillOptions: TemplateFillOptions = useMemo(
    () => ({
      rowMode: activePeriodicity,
      semesterBimesters,
      includeSkillCodes: fillPrefs.includeSkillCodes,
      includeVerificationActivities: fillPrefs.includeVerificationActivities,
      listStyle: fillPrefs.listStyle,
    }),
    [activePeriodicity, semesterBimesters, fillPrefs]
  );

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

  const gradeOptions =
    selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
      ? ['6º Ano', '7º Ano', '8º Ano', '9º Ano']
      : ['1ª Série', '2ª Série', '3ª Série'];

  const isMissing2027Subject =
    dataSource === 'oficial' &&
    academicYear === '2027' &&
    !hasOfficial2027SubjectData(selectedSegment, subjectCategory, planSubject);

  const availableGrades2027 =
    dataSource === 'oficial' && academicYear === '2027' && !isMissing2027Subject
      ? getAvailableGradesForOfficialSubject(selectedSegment, subjectCategory, planSubject, '2027')
      : [];

  // Compile deterministic curriculum context live for all 6 periodicities (zero AI tokens)
  const previewBuild = useMemo(() => {
    try {
      const ctx = buildTemplatePlanContext({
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
        options: effectiveFillOptions,
      });
      return { context: ctx, error: null as string | null };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Selecione ao menos uma aula.';
      return { context: null, error: msg };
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
    effectiveFillOptions,
  ]);

  const selectedCountInView = useMemo(() => {
    return availableLessons.filter((lesson) => {
      const key = dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
      return selectedPlanLessons.has(key);
    }).length;
  }, [availableLessons, dataSource, planSubject, selectedPlanLessons]);

  const bindingCounts = useMemo(() => countVisualBindings(visualMapping), [visualMapping]);
  const activeMeta = PLAN_PERIODICITY_META[activePeriodicity];

  const commitMappingChange = useCallback(
    (updater: (draft: VisualMappingState) => VisualMappingState, coalesceKey?: string) => {
      const now = Date.now();
      const shouldCoalesce = Boolean(
        coalesceKey &&
          lastTextEditRef.current &&
          lastTextEditRef.current.address === coalesceKey &&
          now - lastTextEditRef.current.ts < 900
      );

      if (coalesceKey) {
        lastTextEditRef.current = { address: coalesceKey, ts: now };
      } else {
        lastTextEditRef.current = null;
      }

      setVisualMapping((current) => {
        if (!shouldCoalesce) {
          const snapshot = cloneVisualMapping(current);
          setHistoryStack((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), snapshot]);
        }
        setFutureStack([]);
        return updater(cloneVisualMapping(current));
      });
      setLastFillStats(null);
    },
    []
  );

  const handleUndo = useCallback(() => {
    lastTextEditRef.current = null;
    setHistoryStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setVisualMapping((curr) => {
        setFutureStack((fPrev) => [...fPrev.slice(-(MAX_UNDO_HISTORY - 1)), cloneVisualMapping(curr)]);
        return previous;
      });
      setLastFillStats(null);
      return prev.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    lastTextEditRef.current = null;
    setFutureStack((prev) => {
      if (prev.length === 0) return prev;
      const next = prev[prev.length - 1];
      setVisualMapping((curr) => {
        setHistoryStack((hPrev) => [...hPrev.slice(-(MAX_UNDO_HISTORY - 1)), cloneVisualMapping(curr)]);
        return next;
      });
      setLastFillStats(null);
      return prev.slice(0, -1);
    });
  }, []);

  // Keyboard ergonomics: Escape exits modes sequentially; Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z navigate Undo/Redo
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (isMobilePaletteOpen) setIsMobilePaletteOpen(false);
        else if (activeBlock) setActiveBlock(null);
        else if (selectedTarget) setSelectedTarget(null);
      } else if (!isEditable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (historyStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      } else if (
        !isEditable &&
        (e.ctrlKey || e.metaKey) &&
        (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))
      ) {
        if (futureStack.length > 0) {
          e.preventDefault();
          handleRedo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeBlock,
    selectedTarget,
    historyStack.length,
    futureStack.length,
    handleUndo,
    handleRedo,
    isMobilePaletteOpen,
  ]);

  const handleChangePeriodicity = useCallback(
    (next: PlanPeriodicity) => {
      setActivePeriodicity(next);
      setLastFillStats(null);
      commitMappingChange((draft) => {
        Object.keys(draft.tableBindings).forEach((tableId) => {
          draft.tableBindings[tableId].rowMode = next;
        });
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleToggleSemesterBimester = useCallback((bim: string) => {
    setSemesterBimesters((prev) => {
      if (prev.includes(bim)) {
        if (prev.length === 1) return prev;
        return prev.filter((b) => b !== bim);
      }
      return ALL_BIMESTERS.filter((b) => prev.includes(b) || b === bim);
    });
    setLastFillStats(null);
  }, []);

  const processTemplateArrayBuffer = async (buffer: ArrayBuffer, fileName: string) => {
    setErrorMessage(null);
    setLastFillStats(null);
    setActiveBlock(null);
    setDraggingBlock(null);
    setSelectedTarget(null);
    setIsAnalyzing(true);
    try {
      const { fileType } = validateTemplateFile(fileName, buffer.byteLength, buffer);
      const model =
        fileType === 'docx'
          ? await extractVisualDocxModel(buffer, fileName)
          : await extractVisualXlsxModel(buffer, fileName);

      const saved = findSavedVisualMapping(model.fingerprint);
      const initialMapping = saved
        ? cloneVisualMapping(saved.mapping)
        : cloneVisualMapping(model.initialAutoMapping);

      const resolvedPeriodicity = saved?.periodicity || model.periodicityDetection.detected;
      setActivePeriodicity(resolvedPeriodicity);
      if (saved?.semesterBimesters && saved.semesterBimesters.length > 0) {
        setSemesterBimesters(saved.semesterBimesters);
      }

      setTemplateBuffer(buffer);
      setVisualModel(model);
      setVisualMapping(initialMapping);
      setHistoryStack([]);
      setFutureStack([]);
      setRestoredSavedLabel(saved ? saved.label : null);
      setShowCurriculumDrawer(false);

      const periodLabel = PLAN_PERIODICITY_META[resolvedPeriodicity].label;
      if (saved) {
        onNotify(`Mapeamento "${saved.label}" restaurado (${periodLabel}).`);
      } else {
        const autoCounts = countVisualBindings(initialMapping);
        onNotify(
          `Plano ${periodLabel} detectado com ${autoCounts.total} campo(s) mapeado(s). Clique em qualquer campo para editar.`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao ler o template enviado.';
      setErrorMessage(msg);
      onNotify(msg, true);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      await processTemplateArrayBuffer(buffer, file.name);
    } catch {
      const msg = 'Não foi possível ler o arquivo selecionado.';
      setErrorMessage(msg);
      onNotify(msg, true);
    }
  };

  const handleDownloadStarter = async (type: 'docx' | 'xlsx') => {
    try {
      const blob =
        type === 'docx' ? await generateStarterDocxTemplate() : await generateStarterXlsxTemplate();
      triggerFileDownload(blob, `Modelo_Plano_Ensino_${academicYear}.${type}`);
      onNotify(`Modelo exemplo .${type} baixado.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar template modelo.';
      onNotify(msg, true);
    }
  };

  const handleLoadStarterForQuickTest = async (type: 'docx' | 'xlsx') => {
    try {
      const blob =
        type === 'docx' ? await generateStarterDocxTemplate() : await generateStarterXlsxTemplate();
      const buffer = await blob.arrayBuffer();
      await processTemplateArrayBuffer(buffer, `Modelo_Plano_Ensino_${academicYear}.${type}`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao carregar template modelo.';
      setErrorMessage(msg);
      onNotify(msg, true);
    }
  };

  // Multi-tag scalar drop: appends a new tag to the cell instead of overwriting
  const handleDropScalar = useCallback(
    (address: string, fieldKey: TemplateScalarKey) => {
      commitMappingChange((draft) => {
        const existing = draft.scalarBindings[address];
        if (existing) {
          const currentFields = getScalarBindingFields(existing);
          if (!currentFields.includes(fieldKey)) {
            existing.fields = [...currentFields, fieldKey];
            existing.fieldKey = existing.fields[0];
            existing.origin = 'manual';
          }
        } else {
          draft.scalarBindings[address] = {
            fields: [fieldKey],
            fieldKey,
            separator: 'dash',
            insertMode: 'smart',
            origin: 'manual',
          };
        }

        const coords = parseTableCoordsFromAddress(address);
        if (coords) {
          const tb = draft.tableBindings[coords.tableId];
          if (tb && tb.templateRowIndex === coords.rowIndex && tb.columnBindings[coords.colIndex]) {
            delete tb.columnBindings[coords.colIndex];
            if ((Object.values(tb.columnBindings) as VisualColumnCellBinding[]).every((cb) => cb.keys.length === 0)) {
              delete draft.tableBindings[coords.tableId];
            }
          }
        }
        return draft;
      });
      setDraggingBlock(null);
    },
    [commitMappingChange]
  );

  // Multi-tag repeating column drop
  const handleDropTableColumn = useCallback(
    (
      tableId: string,
      rowIndex: number,
      colIndex: number,
      colKey: TemplateColumnKey,
      recommendedRowMode?: PlanPeriodicity
    ) => {
      commitMappingChange((draft) => {
        const existing = draft.tableBindings[tableId];
        const targetMode = recommendedRowMode || activePeriodicity;
        if (!existing) {
          draft.tableBindings[tableId] = {
            templateRowIndex: rowIndex,
            rowMode: targetMode,
            columnBindings: {
              [colIndex]: {
                keys: [colKey],
                separator: 'newline',
              },
            },
            origin: 'manual',
            trimTrailingBlankRows: false,
          };
        } else {
          const sameRow = existing.templateRowIndex === rowIndex;
          if (!sameRow) {
            existing.templateRowIndex = rowIndex;
            existing.columnBindings = {
              [colIndex]: { keys: [colKey], separator: 'newline' },
            };
          } else {
            const currentCell = existing.columnBindings[colIndex];
            if (currentCell) {
              if (!currentCell.keys.includes(colKey)) {
                currentCell.keys = [...currentCell.keys, colKey];
              }
            } else {
              existing.columnBindings[colIndex] = {
                keys: [colKey],
                separator: 'newline',
              };
            }
          }
          existing.origin = 'manual';
          if (recommendedRowMode) {
            existing.rowMode = recommendedRowMode;
          }
        }

        const cellAddr = buildCellAddressForTable(tableId, rowIndex, colIndex);
        if (cellAddr && draft.scalarBindings[cellAddr]) {
          delete draft.scalarBindings[cellAddr];
        }
        return draft;
      });
      setDraggingBlock(null);
    },
    [commitMappingChange, activePeriodicity]
  );

  const handleRemoveScalarTag = useCallback(
    (address: string, tagIndex: number) => {
      commitMappingChange((draft) => {
        const existing = draft.scalarBindings[address];
        if (!existing) return draft;
        const nextFields = getScalarBindingFields(existing).filter((_, idx) => idx !== tagIndex);
        if (nextFields.length === 0) {
          delete draft.scalarBindings[address];
        } else {
          existing.fields = nextFields;
          existing.fieldKey = nextFields[0];
          existing.origin = 'manual';
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleMoveScalarTag = useCallback(
    (address: string, fromIdx: number, toIdx: number) => {
      commitMappingChange((draft) => {
        const existing = draft.scalarBindings[address];
        if (!existing) return draft;
        const nextFields = reorderBindingItems(getScalarBindingFields(existing), fromIdx, toIdx);
        existing.fields = nextFields;
        existing.fieldKey = nextFields[0];
        existing.origin = 'manual';
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleCycleScalarSeparator = useCallback(
    (address: string) => {
      commitMappingChange((draft) => {
        const existing = draft.scalarBindings[address];
        if (existing) {
          existing.separator = cycleMultiTagSeparator(existing.separator || 'dash');
          existing.origin = 'manual';
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleToggleScalarInsertMode = useCallback(
    (address: string) => {
      commitMappingChange((draft) => {
        const existing = draft.scalarBindings[address];
        if (existing) {
          existing.insertMode = nextInsertMode(existing.insertMode);
          existing.origin = 'manual';
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleUpdateScalarMeta = useCallback(
    (
      address: string,
      patch: Partial<Pick<VisualScalarBinding, 'separator' | 'insertMode' | 'prefix' | 'suffix'>>
    ) => {
      commitMappingChange((draft) => {
        const existing = draft.scalarBindings[address];
        if (existing) {
          Object.assign(existing, patch, { origin: 'manual' });
        }
        return draft;
      }, `scalar-meta:${address}`);
    },
    [commitMappingChange]
  );

  const handleRemoveTableColumnTag = useCallback(
    (tableId: string, colIndex: number, keyIndex: number) => {
      commitMappingChange((draft) => {
        const tb = draft.tableBindings[tableId];
        if (!tb || !tb.columnBindings[colIndex]) return draft;
        const nextKeys = tb.columnBindings[colIndex].keys.filter((_, idx) => idx !== keyIndex);
        if (nextKeys.length === 0) {
          delete tb.columnBindings[colIndex];
        } else {
          tb.columnBindings[colIndex].keys = nextKeys;
        }
        const remaining = (Object.values(tb.columnBindings) as VisualColumnCellBinding[]).filter(
          (cb) => cb.keys.length > 0
        );
        if (remaining.length === 0) {
          delete draft.tableBindings[tableId];
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleMoveTableColumnTag = useCallback(
    (tableId: string, colIndex: number, fromIdx: number, toIdx: number) => {
      commitMappingChange((draft) => {
        const cell = draft.tableBindings[tableId]?.columnBindings[colIndex];
        if (!cell) return draft;
        cell.keys = reorderBindingItems(cell.keys, fromIdx, toIdx);
        draft.tableBindings[tableId].origin = 'manual';
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleCycleTableColumnSeparator = useCallback(
    (tableId: string, colIndex: number) => {
      commitMappingChange((draft) => {
        const tb = draft.tableBindings[tableId];
        const cell = tb?.columnBindings[colIndex];
        if (cell) {
          cell.separator = cycleMultiTagSeparator(cell.separator || 'newline');
          tb.origin = 'manual';
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleUpdateTableColumnMeta = useCallback(
    (
      tableId: string,
      colIndex: number,
      patch: Partial<Pick<VisualColumnCellBinding, 'separator' | 'prefix' | 'suffix'>>
    ) => {
      commitMappingChange((draft) => {
        const tb = draft.tableBindings[tableId];
        const cell = tb?.columnBindings[colIndex];
        if (cell && tb) {
          Object.assign(cell, patch);
          tb.origin = 'manual';
        }
        return draft;
      }, `col-meta:${tableId}:${colIndex}`);
    },
    [commitMappingChange]
  );

  const handleChangeTableRowMode = useCallback(
    (tableId: string, rowMode: PlanPeriodicity) => {
      commitMappingChange((draft) => {
        const tb = draft.tableBindings[tableId];
        if (tb) {
          tb.rowMode = rowMode;
          tb.origin = 'manual';
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleSetTableRepeatingRow = useCallback(
    (tableId: string, rowIndex: number, rowMode: PlanPeriodicity) => {
      commitMappingChange((draft) => {
        const existing = draft.tableBindings[tableId];
        if (existing) {
          // Move existing mapped columns cleanly to the newly chosen repeating row!
          existing.templateRowIndex = rowIndex;
          existing.rowMode = rowMode;
          existing.origin = 'manual';
        } else {
          const defaultKey: TemplateColumnKey =
            rowMode === 'semestral'
              ? 'bimestre_col'
              : rowMode === 'mensal'
              ? 'mes'
              : rowMode === 'quinzenal'
              ? 'quinzena'
              : rowMode === 'por-aula'
              ? 'aula'
              : 'semana';
          const defaultColIdx = tableId.startsWith('xlsx-') ? 1 : 0;
          draft.tableBindings[tableId] = {
            templateRowIndex: rowIndex,
            rowMode,
            columnBindings: {
              [defaultColIdx]: { keys: [defaultKey], separator: 'newline' },
            },
            origin: 'manual',
            trimTrailingBlankRows: false,
          };
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleClearTableRepeating = useCallback(
    (tableId: string) => {
      commitMappingChange((draft) => {
        delete draft.tableBindings[tableId];
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleToggleTrimBlankRows = useCallback(
    (tableId: string, trim: boolean) => {
      commitMappingChange((draft) => {
        const tb = draft.tableBindings[tableId];
        if (tb) {
          tb.trimTrailingBlankRows = trim;
          tb.origin = 'manual';
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleChangeTextOverride = useCallback(
    (address: string, text: string | null) => {
      commitMappingChange(
        (draft) => {
          if (!draft.textOverrides) draft.textOverrides = {};
          if (text === null) {
            delete draft.textOverrides[address];
          } else {
            draft.textOverrides[address] = text;
          }
          return draft;
        },
        text !== null ? `text:${address}` : undefined
      );
    },
    [commitMappingChange]
  );

  const handleClearTargetAll = useCallback(
    (target: SelectedTemplateTarget) => {
      commitMappingChange((draft) => {
        delete draft.scalarBindings[target.address];
        if (draft.textOverrides) {
          delete draft.textOverrides[target.address];
        }
        if (target.tableId && target.colIndex !== undefined) {
          const tb = draft.tableBindings[target.tableId];
          if (tb && tb.templateRowIndex === target.rowIndex && tb.columnBindings[target.colIndex]) {
            delete tb.columnBindings[target.colIndex];
            const remaining = Object.keys(tb.columnBindings).filter(
              (colKey) => tb.columnBindings[Number(colKey)].keys.length > 0
            );
            if (remaining.length === 0) {
              delete draft.tableBindings[target.tableId];
            }
          }
        }
        return draft;
      });
    },
    [commitMappingChange]
  );

  const handleResetToAuto = useCallback(() => {
    if (!visualModel) return;
    commitMappingChange(() => cloneVisualMapping(visualModel.initialAutoMapping));
    setActivePeriodicity(visualModel.periodicityDetection.detected);
    setRestoredSavedLabel(null);
    onNotify('Detecção automática reaplicada ao documento.');
  }, [visualModel, commitMappingChange, onNotify]);

  const handleClearAll = useCallback(() => {
    commitMappingChange(() => createEmptyVisualMapping());
    setRestoredSavedLabel(null);
  }, [commitMappingChange]);

  const handleSaveMapping = useCallback(
    (label: string) => {
      if (!visualModel) return;
      const saved = saveVisualMapping({
        fingerprint: visualModel.fingerprint,
        label,
        fileType: visualModel.fileType,
        fileName: visualModel.fileName,
        periodicity: activePeriodicity,
        semesterBimesters,
        mapping: visualMapping,
      });
      setSavedMappings(listSavedVisualMappings());
      setRestoredSavedLabel(saved.label);
      onNotify(`Mapa "${saved.label}" salvo localmente para reutilização.`);
    },
    [visualModel, visualMapping, activePeriodicity, semesterBimesters, onNotify]
  );

  const handleApplySavedMappingItem = useCallback(
    (item: SavedVisualMapping) => {
      if (!visualModel) return;
      if (item.fileType !== visualModel.fileType) {
        onNotify(
          `Este mapa é de um arquivo .${item.fileType}, mas o documento aberto é .${visualModel.fileType}.`,
          true
        );
        return;
      }
      commitMappingChange(() => cloneVisualMapping(item.mapping));
      if (item.periodicity) setActivePeriodicity(item.periodicity);
      if (item.semesterBimesters && item.semesterBimesters.length > 0) {
        setSemesterBimesters(item.semesterBimesters);
      }
      setRestoredSavedLabel(item.label);
      onNotify(`Mapa "${item.label}" aplicado ao template atual.`);
    },
    [visualModel, commitMappingChange, onNotify]
  );

  const handleDeleteSavedMapping = (fingerprint: string, label: string) => {
    deleteSavedVisualMapping(fingerprint);
    setSavedMappings(listSavedVisualMappings());
    if (visualModel && visualModel.fingerprint === fingerprint) {
      setRestoredSavedLabel(null);
    }
    onNotify(`Mapa salvo "${label}" removido.`);
  };

  const handleExportMappingJson = useCallback(() => {
    if (!visualModel) return;
    const label = restoredSavedLabel || visualModel.fileName.replace(/\.(docx|xlsx)$/i, '');
    const json = serializeVisualMappingPreset({
      fingerprint: visualModel.fingerprint,
      label,
      fileName: visualModel.fileName,
      fileType: visualModel.fileType,
      periodicity: activePeriodicity,
      semesterBimesters,
      mapping: visualMapping,
    });
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const safeName = label.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40) || 'Mapa_Template';
    triggerFileDownload(blob, `${safeName}_mapa.json`);
    onNotify('Arquivo .json do mapeamento exportado!');
  }, [visualModel, restoredSavedLabel, activePeriodicity, semesterBimesters, visualMapping, onNotify]);

  const handleImportMappingJsonFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseVisualMappingPreset(text);
      if (visualModel && imported.fileType && imported.fileType !== visualModel.fileType) {
        onNotify(
          `Atenção: o mapa importado foi criado para .${imported.fileType} e o arquivo atual é .${visualModel.fileType}.`,
          true
        );
        return;
      }
      commitMappingChange(() => cloneVisualMapping(imported.mapping));
      if (imported.periodicity) setActivePeriodicity(imported.periodicity);
      if (imported.semesterBimesters && imported.semesterBimesters.length > 0) {
        setSemesterBimesters(imported.semesterBimesters);
      }
      setRestoredSavedLabel(imported.label);
      onNotify(`Mapa "${imported.label}" importado com sucesso!`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao importar o arquivo JSON.';
      onNotify(msg, true);
    }
  };

  const handleFillAndDownload = async () => {
    if (!templateBuffer || !visualModel) {
      onNotify('Envie um template .docx ou .xlsx primeiro.', true);
      return;
    }
    if (!previewBuild.context) {
      onNotify(previewBuild.error || 'Selecione pelo menos uma aula para preencher o template.', true);
      return;
    }
    if (bindingCounts.editableTotal === 0) {
      onNotify('Adicione pelo menos um bloco ou edite um texto no documento antes de baixar.', true);
      return;
    }

    setIsFilling(true);
    setErrorMessage(null);
    try {
      const result =
        visualModel.fileType === 'docx'
          ? await fillDocxTemplate(
              templateBuffer,
              visualModel.fileName,
              previewBuild.context,
              effectiveFillOptions,
              {},
              visualMapping
            )
          : await fillXlsxTemplate(
              templateBuffer,
              visualModel.fileName,
              previewBuild.context,
              effectiveFillOptions,
              {},
              visualMapping
            );

      triggerFileDownload(result.blob, result.fileName);
      setLastFillStats(result.stats);
      onNotify(
        `Template preenchido baixado (${result.stats.rowsInserted} linha(s), ${
          result.stats.tagsReplaced + result.stats.headerFieldsFilled
        } campo(s)).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao preencher o arquivo template.';
      setErrorMessage(msg);
      onNotify(msg, true);
    } finally {
      setIsFilling(false);
    }
  };

  const handlePaletteSelectBlock = useCallback(
    (block: DraggableBlockDef | null) => {
      if (!block) {
        setActiveBlock(null);
        return;
      }

      if (selectedTarget) {
        if (block.kind === 'scalar') {
          handleDropScalar(selectedTarget.address, block.key as TemplateScalarKey);
          onNotify(`"${block.label}" colocado no espaço selecionado.`);
          return;
        }
        if (
          block.kind === 'column' &&
          selectedTarget.tableId !== undefined &&
          selectedTarget.rowIndex !== undefined &&
          selectedTarget.colIndex !== undefined
        ) {
          handleDropTableColumn(
            selectedTarget.tableId,
            selectedTarget.rowIndex,
            selectedTarget.colIndex,
            block.key as TemplateColumnKey,
            block.recommendedRowMode || activePeriodicity
          );
          onNotify(`"${block.label}" colocado na coluna da tabela.`);
          return;
        }
        // User selected a column tag while a non-table paragraph is open
        setSelectedTarget(null);
        setActiveBlock(block);
        onNotify(`Agora clique na coluna da tabela onde deseja colocar "${block.label}".`);
        return;
      }

      setActiveBlock((prev) => (prev?.id === block.id ? null : block));
    },
    [selectedTarget, handleDropScalar, handleDropTableColumn, activePeriodicity, onNotify]
  );

  const friendlyPeriodLabel = (p: PlanPeriodicity): string => {
    switch (p) {
      case 'semanal':
        return 'Por Semana';
      case 'por-aula':
        return 'Aula por Aula';
      case 'quinzenal':
        return 'Por Quinzena';
      case 'mensal':
        return 'Por Mês';
      case 'bimestral':
        return 'Bimestral';
      case 'semestral':
        return 'Por Semestre';
    }
  };

  const currentSubjectLabel = useMemo(() => {
    if (dataSource === 'upload') return planSubject;
    return subjectsList.find((s) => s.id === planSubject)?.label || planSubject;
  }, [dataSource, planSubject, subjectsList]);

  return (
    <div className="space-y-5">
      {/* Hidden JSON Preset Importer */}
      <input
        ref={jsonImportInputRef}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          const f = e.target.files?.[0] || null;
          handleImportMappingJsonFile(f);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Cabeçalho da página */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-semibold text-[var(--ink-primary)] tracking-tight">
            Meu template
          </h1>
          <p className="text-[13px] text-[var(--ink-secondary)] max-w-2xl leading-relaxed">
            Preencha automaticamente o modelo Word (.docx) ou Excel (.xlsx) da sua escola em 3 passos simples, mantendo toda a formatação original.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowTagGuide(true)}
            className="ui-btn ui-btn-secondary shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span>Guia de marcadores</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadStarter('docx')}
            className="ui-btn ui-btn-secondary shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span>Exemplo .docx</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadStarter('xlsx')}
            className="ui-btn ui-btn-secondary shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--ink-secondary)]" />
            <span>Exemplo .xlsx</span>
          </button>
        </div>
      </div>

      {/* Faixa guiada de 3 passos */}
      <div className="ui-panel p-3 sm:px-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <ol className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
          <li className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${
                visualModel
                  ? 'bg-[var(--success-solid)] text-white'
                  : 'bg-[var(--accent-solid)] text-white'
              }`}
            >
              {visualModel ? <Check className="w-3.5 h-3.5" /> : '1'}
            </span>
            <span className={visualModel ? 'text-[var(--ink-secondary)] font-medium' : 'text-[var(--ink-primary)] font-semibold'}>
              1. Disciplina e arquivo da escola
            </span>
          </li>

          <li className="flex items-center gap-2">
            <span
              className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 ${
                visualModel
                  ? 'bg-[var(--accent-solid)] text-white'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-muted)] border border-[var(--border-subtle)]'
              }`}
            >
              2
            </span>
            <span className={visualModel ? 'text-[var(--ink-primary)] font-semibold' : 'text-[var(--ink-muted)]'}>
              2. Clicar nos campos para preencher
              {visualModel && bindingCounts.editableTotal > 0 ? (
                <span className="ml-1.5 font-normal text-[var(--ink-muted)] tabular-nums">
                  ({bindingCounts.editableTotal} preenchido{bindingCounts.editableTotal === 1 ? '' : 's'})
                </span>
              ) : null}
            </span>
          </li>

          <li className="flex items-center gap-2">
            <span className="w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0 bg-[var(--bg-inset)] text-[var(--ink-muted)] border border-[var(--border-subtle)]">
              3
            </span>
            <span className="text-[var(--ink-muted)]">3. Baixar arquivo pronto</span>
          </li>
        </ol>

        {visualModel && (
          <button
            type="button"
            onClick={handleFillAndDownload}
            disabled={isFilling || !previewBuild.context || bindingCounts.editableTotal === 0}
            className="ui-btn ui-btn-primary h-9 px-4 shrink-0 self-start md:self-auto"
          >
            {isFilling ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Gerando…</span>
              </>
            ) : (
              <>
                <Download className="w-3.5 h-3.5" />
                <span>Baixar arquivo pronto</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Seletor simples de divisão da tabela (visível após abrir o arquivo) */}
      {visualModel && (
        <section className="ui-panel px-4 py-3 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <span className="text-xs font-semibold text-[var(--ink-primary)]">
              Como a tabela do seu plano é dividida?
            </span>

            <div className="flex items-center gap-1.5 overflow-x-auto atelier-scroll pb-0.5">
              {ALL_PLAN_PERIODICITIES.map((p) => {
                const isSelected = activePeriodicity === p;
                const isDetected = visualModel.periodicityDetection.detected === p;
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => handleChangePeriodicity(p)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-[var(--accent-solid)] text-white border-[var(--accent-solid)] font-semibold'
                        : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {friendlyPeriodLabel(p)}
                    {isDetected ? ' (detectado)' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {activePeriodicity === 'semestral' && (
            <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--accent)]">
                  Bimestres incluídos no semestre:
                </span>
                {ALL_BIMESTERS.map((bim) => {
                  const isChecked = semesterBimesters.includes(bim);
                  return (
                    <label
                      key={bim}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer select-none transition-colors ${
                        isChecked
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)] text-[var(--accent-strong)] font-semibold'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)] text-[var(--ink-secondary)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSemesterBimester(bim)}
                        className="rounded border-[var(--border-strong)] cursor-pointer"
                      />
                      <span>{bim}</span>
                    </label>
                  );
                })}
              </div>
              {previewBuild.context && (
                <span className="text-[11px] tabular-nums text-[var(--ink-muted)]">
                  {previewBuild.context.semestres.length} bimestre(s) · {previewBuild.context.semanas.length}{' '}
                  semanas · {previewBuild.context.aulas.length} aula(s)
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* Aviso de clique pendente no mobile */}
      {visualModel && activeBlock && (
        <div className="lg:hidden sticky top-[58px] z-30 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-white shadow-md text-xs">
          <span className="font-medium leading-snug truncate">
            Clique no espaço para colocar: <strong>{activeBlock.shortLabel}</strong>
          </span>
          <button
            type="button"
            onClick={() => setActiveBlock(null)}
            className="px-2.5 py-1 rounded bg-white/20 font-semibold text-xs shrink-0 cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Input de arquivo oculto único (reutilizado em toda a tela) */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.xlsx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={(e) => {
          const file = e.target.files?.[0] || null;
          handleFileSelected(file);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Layout principal em 2 colunas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* COLUNA ESQUERDA */}
        <div
          className={`${
            !visualModel
              ? 'lg:col-span-5'
              : isFocusMode
              ? 'lg:hidden'
              : 'lg:col-span-4'
          } space-y-4`}
        >
          {/* Card compacto do arquivo aberto (apenas quando já carregado) */}
          {visualModel && (
            <section className="ui-panel p-4 space-y-3">
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-md bg-[var(--bg-inset)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                    {visualModel.fileType === 'docx' ? (
                      <FileText className="w-4 h-4 text-[var(--accent)]" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4 text-[var(--success)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--ink-primary)] truncate">
                      {visualModel.fileName}
                    </p>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                      {visualModel.fileType.toUpperCase()} · {formatFileSize(visualModel.fileSize)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="ui-btn ui-btn-secondary h-7 px-2.5 text-[11px]"
                  >
                    Trocar arquivo
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateBuffer(null);
                      setVisualModel(null);
                      setVisualMapping(createEmptyVisualMapping());
                      setHistoryStack([]);
                      setFutureStack([]);
                      setRestoredSavedLabel(null);
                      setActiveBlock(null);
                      setDraggingBlock(null);
                      setSelectedTarget(null);
                      setIsFocusMode(false);
                      setLastFillStats(null);
                      setErrorMessage(null);
                      setShowCurriculumDrawer(true);
                      setIsMobilePaletteOpen(false);
                    }}
                    className="p-1.5 text-[var(--ink-muted)] hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                    aria-label="Remover arquivo"
                    title="Remover arquivo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs">
                <span className="text-[var(--ink-secondary)] truncate tabular-nums">
                  {currentSubjectLabel} · {planGrade} ·{' '}
                  {activePeriodicity === 'semestral'
                    ? `${semesterBimesters.length} bim.`
                    : planBimester}
                </span>
                <button
                  type="button"
                  onClick={() => setShowCurriculumDrawer((prev) => !prev)}
                  className="text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {showCurriculumDrawer ? 'Ocultar dados' : 'Alterar escola ou disciplina'}
                </button>
              </div>

              {errorMessage && (
                <div className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </section>
          )}

          {/* Lista simplificada de informações para inserir (desktop) */}
          {visualModel && (
            <div className="hidden lg:block">
              <TagBlockPalette
                activePeriodicity={activePeriodicity}
                visualMapping={visualMapping}
                previewContext={previewBuild.context}
                activeBlock={activeBlock}
                hasSelectedTarget={Boolean(selectedTarget)}
                onSelectActiveBlock={handlePaletteSelectBlock}
                onDragStartBlock={(b) => setDraggingBlock(b)}
                onDragEndBlock={() => setDraggingBlock(null)}
              />
            </div>
          )}

          {/* Formulário da escola e disciplina (aberto antes de enviar arquivo, recolhível depois) */}
          {(!visualModel || showCurriculumDrawer) && (
            <section className="ui-panel overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="ui-panel-title">
                    {!visualModel ? 'Passo 1: Escolha sua escola e disciplina' : 'Escola e disciplina'}
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Esses dados serão usados para preencher o seu arquivo.
                  </p>
                </div>
                {visualModel && (
                  <button
                    type="button"
                    onClick={() => setShowCurriculumDrawer(false)}
                    className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
                    aria-label="Fechar dados"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="px-4 pb-4 pt-3 space-y-3 text-xs">
                {/* Academic Year Selector */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="font-medium text-[var(--ink-secondary)]">
                      Ano letivo / base curricular
                    </label>
                    <span className="font-mono text-[10px] text-[var(--ink-muted)] tabular-nums">
                      {getBimestreDateRange(planBimester, academicYear)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--bg-inset)] rounded-md border border-[var(--border-subtle)]">
                    {(['2026', '2027'] as const).map((year) => {
                      const isSelected = academicYear === year;
                      return (
                        <button
                          key={year}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setAcademicYear(year)}
                          className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer flex items-center justify-center gap-1.5 tabular-nums whitespace-nowrap ${
                            isSelected
                              ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs ring-1 ring-[var(--border-subtle)]'
                              : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          <span className="font-mono">{year}</span>
                          <span
                            className={`text-[10px] font-normal ${
                              isSelected ? 'text-[var(--mark)] font-medium' : 'text-[var(--ink-muted)]'
                            }`}
                          >
                            {year === '2027' ? 'Priorizado' : 'Escopo'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Data Source Switcher (Matriz Integrada vs Planilha Customizada) */}
                {setDataSource && (
                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1.5">
                      Origem das aulas
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--bg-inset)] rounded-md border border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => setDataSource('oficial')}
                        className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                          dataSource === 'oficial'
                            ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Matriz Integrada
                      </button>
                      <button
                        type="button"
                        onClick={() => setDataSource('upload')}
                        className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer ${
                          dataSource === 'upload'
                            ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Planilha Própria
                      </button>
                    </div>
                  </div>
                )}

                {dataSource === 'upload' && onExcelUpload && (
                  <div className="p-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] space-y-2">
                    <span className="font-semibold text-[var(--ink-primary)] block text-[11px]">
                      Escopo personalizado (.xlsx / .xls)
                    </span>
                    <label className="flex items-center justify-center gap-2 px-3 py-2 border border-dashed border-[var(--border-strong)] rounded cursor-pointer hover:border-[var(--accent)] transition-colors">
                      <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span className="text-[11px] font-medium truncate">
                        {uploadedFileName || 'Selecionar planilha de aulas'}
                      </span>
                      <input
                        type="file"
                        accept=".xlsx,.xls"
                        onChange={onExcelUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}

                {/* Segment */}
                {dataSource === 'oficial' && (
                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1.5">
                      Segmento de ensino
                    </label>
                    <div className="grid grid-cols-2 gap-1.5 p-1 bg-[var(--bg-inset)] rounded-md border border-[var(--border-subtle)]">
                      <button
                        type="button"
                        onClick={() => setSelectedSegment('ENSINO FUNDAMENTAL ANOS FINAIS')}
                        className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                            ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Fundamental II
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedSegment('ENSINO MÉDIO')}
                        className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          selectedSegment === 'ENSINO MÉDIO'
                            ? 'bg-[var(--bg-elevated)] text-[var(--ink-primary)] shadow-2xs'
                            : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        Ensino Médio
                      </button>
                    </div>
                  </div>
                )}

                {/* Category */}
                {dataSource === 'oficial' && (
                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1.5">
                      Categoria curricular
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                          ? (['FGB', 'DIVERSIFICADA'] as const)
                          : (['FGB', 'DIVERSIFICADA', 'ITINERARIOS', 'TECNICO'] as const)
                      ).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSubjectCategory(cat);
                            const nextList =
                              selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                                ? cat === 'FGB'
                                  ? FUNDAMENTAL_FGB_SUBJECTS
                                  : FUNDAMENTAL_DIVERSIFICADA_SUBJECTS
                                : cat === 'FGB'
                                ? MEDIO_FGB_SUBJECTS
                                : cat === 'DIVERSIFICADA'
                                ? MEDIO_DIVERSIFICADA_SUBJECTS
                                : cat === 'TECNICO'
                                ? MEDIO_TECNICO_SUBJECTS
                                : MEDIO_ITINERARIOS_SUBJECTS;
                            if (nextList.length > 0) {
                              setPlanSubject(nextList[0].id);
                            }
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                            subjectCategory === cat
                              ? 'bg-[var(--accent-solid)] text-white border-[var(--accent)]'
                              : 'bg-[var(--bg-elevated)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {cat === 'FGB'
                            ? 'FGB'
                            : cat === 'DIVERSIFICADA'
                            ? 'Diversificada'
                            : cat === 'ITINERARIOS'
                            ? 'Itinerários'
                            : 'Técnico'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Subject / Grade / Bimester */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="col-span-2">
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                      Componente curricular
                    </label>
                    <select
                      value={planSubject}
                      onChange={(e) => setPlanSubject(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    >
                      {dataSource === 'upload'
                        ? Object.keys(uploadedDb).map((sheetName) => (
                            <option key={sheetName} value={sheetName}>
                              {sheetName}
                            </option>
                          ))
                        : subjectsList.map((subj) => {
                            const missing2027 =
                              academicYear === '2027' &&
                              !hasOfficial2027SubjectData(selectedSegment, subjectCategory, subj.id);
                            return (
                              <option key={subj.id} value={subj.id}>
                                {subj.label}
                                {missing2027 ? ' (Em breve)' : ''}
                              </option>
                            );
                          })}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                      Ano / Série
                    </label>
                    <select
                      value={planGrade}
                      onChange={(e) => setPlanGrade(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    >
                      {gradeOptions.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                      Bimestre base
                    </label>
                    <select
                      value={planBimester}
                      onChange={(e) => setPlanBimester(e.target.value)}
                      className={FIELD_INPUT_CLASS}
                    >
                      {ALL_BIMESTERS.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* School & Teacher */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                      Unidade escolar
                    </label>
                    <input
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="Ex: E.E. Prof. João"
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                      Professor(a)
                    </label>
                    <input
                      type="text"
                      value={docenteName}
                      onChange={(e) => setDocenteName(e.target.value)}
                      placeholder="Seu nome completo"
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Optional Milestone Dates (Trabalhos / Avaliações / SARESP) */}
                {(setTrabalhosDate || setAvaliacoesDate) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {setTrabalhosDate && (
                      <div>
                        <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                          Data de Trabalhos
                        </label>
                        <input
                          type="text"
                          value={trabalhosDate}
                          onChange={(e) => setTrabalhosDate(e.target.value)}
                          className={FIELD_INPUT_CLASS}
                        />
                      </div>
                    )}
                    {setAvaliacoesDate && (
                      <div>
                        <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                          Data de Avaliações
                        </label>
                        <input
                          type="text"
                          value={avaliacoesDate}
                          onChange={(e) => setAvaliacoesDate(e.target.value)}
                          className={FIELD_INPUT_CLASS}
                        />
                      </div>
                    )}
                  </div>
                )}

                {planBimester === '4º Bimestre' && (
                  <div>
                    <label className="block font-medium text-[var(--ink-secondary)] mb-1">
                      Previsão do SARESP (4º Bimestre)
                    </label>
                    <input
                      type="text"
                      value={sarespDate}
                      onChange={(e) => setSarespDate(e.target.value)}
                      placeholder={
                        academicYear === '2027'
                          ? 'Ex: Novembro/2027 (Calendário SEDUC)'
                          : 'Ex: 25/11/2026 e 26/11/2026'
                      }
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                )}

                {/* Formatting Checkboxes */}
                <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
                  <label className="flex items-center gap-2 text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.includeSkillCodes}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({ ...prev, includeSkillCodes: e.target.checked }))
                      }
                      className="rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                    />
                    <span>Incluir códigos de habilidade (EF / EM)</span>
                  </label>

                  <label className="flex items-center gap-2 text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.includeVerificationActivities}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({
                          ...prev,
                          includeVerificationActivities: e.target.checked,
                        }))
                      }
                      className="rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                    />
                    <span>Incluir Atividades Verificadoras</span>
                  </label>

                  <label className="flex items-center gap-2 text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.listStyle === 'bullets'}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({
                          ...prev,
                          listStyle: e.target.checked ? 'bullets' : 'plain',
                        }))
                      }
                      className="rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                    />
                    <span>Usar marcadores (&bull;) em múltiplos itens</span>
                  </label>
                </div>

                {/* Collapsible Lesson Selector */}
                <div className="pt-2.5 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setShowLessonsPicker((prev) => !prev)}
                    className="w-full flex items-center justify-between py-1 text-xs font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <span className="font-mono tabular-nums">
                      Aulas selecionadas: {selectedCountInView} de {availableLessons.length}
                    </span>
                    {showLessonsPicker ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>

                  {showLessonsPicker && (
                    <div className="mt-2 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onSelectAll(availableLessons)}
                          className="text-[var(--accent)] hover:underline font-semibold cursor-pointer"
                        >
                          Selecionar todas
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeselectAll(availableLessons)}
                          className="text-[var(--ink-muted)] hover:underline font-medium cursor-pointer"
                        >
                          Limpar seleção
                        </button>
                      </div>

                      <div className="max-h-44 overflow-y-auto atelier-scroll border border-[var(--border-subtle)] rounded-md divide-y divide-[var(--border-subtle)] bg-[var(--bg-elevated)]">
                        {availableLessons.map((lesson) => {
                          const key =
                            dataSource === 'oficial'
                              ? `oficial|${lesson.id}`
                              : `upload|${planSubject}|${lesson.rowIdx}`;
                          const isChecked = selectedPlanLessons.has(key);
                          return (
                            <label
                              key={key}
                              className="flex items-start gap-2 px-2.5 py-1.5 text-[11px] hover:bg-[var(--bg-inset)]/50 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleLesson(key)}
                                className="mt-0.5 rounded border-[var(--border-strong)] text-[var(--accent)] focus:ring-[var(--accent)] cursor-pointer"
                              />
                              <span className="text-[var(--ink-primary)] leading-snug">
                                <strong className="font-mono">{lesson.aula}:</strong> {lesson.titulo}
                              </span>
                            </label>
                          );
                        })}
                        {availableLessons.length === 0 && (
                          <div className="p-3 text-center text-[11px] text-[var(--warn-strong)] bg-[var(--warn-soft)] space-y-2">
                            {isMissing2027Subject ? (
                              <>
                                <p className="font-semibold">
                                  Sistema sendo atualizado em breve para {currentSubjectLabel} (2027).
                                </p>
                                <div className="flex items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setAcademicYear('2026')}
                                    className="px-2.5 py-1 rounded bg-[var(--accent-solid)] hover:bg-[var(--accent-solid-hover)] text-white font-semibold cursor-pointer"
                                  >
                                    Usar 2026
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDataSource('upload')}
                                    className="px-2.5 py-1 rounded bg-[var(--bg-elevated)] border border-[var(--warn-border)] text-[var(--warn-strong)] font-semibold cursor-pointer"
                                  >
                                    Planilha Própria
                                  </button>
                                </div>
                              </>
                            ) : dataSource === 'oficial' &&
                              academicYear === '2027' &&
                              availableGrades2027.length > 0 ? (
                              <span>
                                Sem aulas de 2027 para <strong>{planGrade}</strong>. Séries disponíveis:{' '}
                                <strong>{availableGrades2027.join(', ')}</strong>.
                              </span>
                            ) : (
                              <span className="text-[var(--ink-muted)]">
                                Nenhuma aula encontrada para este filtro.
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* 04. Locally Saved Mappings (with 1-click Apply & Delete) */}
          {visualModel && savedMappings.length > 0 && (
            <section className="editorial-panel rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
                <div className="flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-[var(--mark)]" />
                  <h2 className="font-display text-xs font-bold text-[var(--ink-primary)]">
                    Mapas Salvos no Navegador
                  </h2>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-[var(--ink-muted)]">
                  {savedMappings.length}
                </span>
              </div>

              <div className="space-y-1.5 max-h-44 overflow-y-auto atelier-scroll">
                {savedMappings.map((item) => {
                  const isCurrent = visualModel?.fingerprint === item.fingerprint;
                  const canApplyToCurrent = Boolean(visualModel && visualModel.fileType === item.fileType);
                  const meta = item.periodicity ? PLAN_PERIODICITY_META[item.periodicity] : null;
                  return (
                    <div
                      key={item.fingerprint}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs ${
                        isCurrent
                          ? 'bg-[var(--accent-soft)] border-[var(--accent-border)]'
                          : 'bg-[var(--bg-elevated)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink-primary)] truncate">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-[var(--ink-muted)] font-mono truncate flex items-center gap-1.5">
                          <span>{item.fileType.toUpperCase()}</span>
                          {meta && (
                            <>
                              <span>&middot;</span>
                              <span className={meta.accentText}>{meta.label}</span>
                            </>
                          )}
                          <span>&middot;</span>
                          <span>{item.fileName}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {canApplyToCurrent && !isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleApplySavedMappingItem(item)}
                            className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] hover:bg-[var(--bg-inset)] text-[10px] font-semibold text-[var(--ink-primary)] cursor-pointer"
                            title="Aplicar este mapa ao arquivo aberto"
                          >
                            Aplicar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedMapping(item.fingerprint, item.label)}
                          className="p-1 text-[var(--ink-muted)] hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer"
                          title="Excluir mapa salvo"
                          aria-label={`Excluir ${item.label}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* COLUNA DIREITA */}
        <div
          className={`${
            !visualModel
              ? 'lg:col-span-7'
              : isFocusMode
              ? 'lg:col-span-12'
              : 'lg:col-span-8'
          } space-y-4`}
        >
          {!visualModel ? (
            <section className="ui-panel overflow-hidden">
              <div className="p-6 sm:p-8 space-y-6">
                <div className="space-y-1.5">
                  <h2 className="text-base sm:text-lg font-semibold text-[var(--ink-primary)] tracking-tight">
                    Passo 2: Abra o modelo da sua escola (.docx ou .xlsx)
                  </h2>
                  <p className="text-[13px] text-[var(--ink-secondary)] leading-relaxed">
                    Envie o arquivo Word ou Excel que a sua escola já usa. O sistema identifica os campos automaticamente e você pode ajustar tudo com poucos cliques.
                  </p>
                </div>

                {/* Área ÚNICA de envio */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    const droppedFile = e.dataTransfer.files?.[0] || null;
                    handleFileSelected(droppedFile);
                  }}
                  className={`rounded-lg border-2 border-dashed p-8 text-center transition-colors ${
                    isDraggingFile
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-strong)] bg-[var(--bg-inset)]'
                  }`}
                >
                  {isAnalyzing ? (
                    <div className="flex flex-col items-center gap-3 py-4">
                      <Loader2 className="w-7 h-7 text-[var(--accent)] animate-spin" />
                      <p className="text-sm font-medium text-[var(--ink-primary)]">
                        Lendo o seu arquivo e procurando os espaços para preencher…
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-4">
                      <div className="w-12 h-12 rounded-full bg-[var(--bg-card)] border border-[var(--border-subtle)] flex items-center justify-center text-[var(--accent)]">
                        <FileUp className="w-6 h-6" />
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-[var(--ink-primary)]">
                          Arraste o arquivo aqui ou clique no botão abaixo
                        </p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          Aceita Word (.docx) ou Excel (.xlsx) com até 10 MB
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="ui-btn ui-btn-primary h-11 px-5 text-sm"
                      >
                        <FileUp className="w-4 h-4" />
                        <span>Escolher arquivo do computador (.docx ou .xlsx)</span>
                      </button>
                    </div>
                  )}
                </div>

                {errorMessage && (
                  <div className="flex items-start gap-2 p-3 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                {/* Como funciona em 3 linhas */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[var(--border-subtle)] text-xs">
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--ink-primary)]">1. Escolha o arquivo</p>
                    <p className="text-[var(--ink-secondary)] leading-relaxed">
                      Word (.docx) ou Excel (.xlsx) da sua escola.
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--ink-primary)]">2. Clique nos espaços</p>
                    <p className="text-[var(--ink-secondary)] leading-relaxed">
                      Escolha o que entra em cada campo com 1 clique.
                    </p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="font-semibold text-[var(--ink-primary)]">3. Baixe pronto</p>
                    <p className="text-[var(--ink-secondary)] leading-relaxed">
                      Tudo é feito no seu navegador, sem perder a formatação.
                    </p>
                  </div>
                </div>

                {/* Testar exemplos */}
                <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[var(--ink-muted)] mr-1">Não tem um arquivo agora?</span>
                  <button
                    type="button"
                    onClick={() => handleLoadStarterForQuickTest('docx')}
                    className="ui-btn ui-btn-secondary h-8 px-3"
                  >
                    Testar com exemplo Word (.docx)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadStarterForQuickTest('xlsx')}
                    className="ui-btn ui-btn-secondary h-8 px-3"
                  >
                    Testar com exemplo Excel (.xlsx)
                  </button>
                </div>

                {/* Modelos salvos anteriormente */}
                {savedMappings.length > 0 && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                    <p className="text-xs font-semibold text-[var(--ink-primary)]">
                      Seus modelos salvos neste navegador
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {savedMappings.map((item) => (
                        <div
                          key={item.fingerprint}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[var(--ink-primary)] truncate">{item.label}</p>
                            <p className="text-[11px] text-[var(--ink-muted)] truncate">
                              {item.fileType.toUpperCase()} · {item.fileName}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteSavedMapping(item.fingerprint, item.label)}
                            className="p-1 text-[var(--ink-muted)] hover:text-red-600 cursor-pointer shrink-0"
                            title="Excluir modelo salvo"
                            aria-label={`Excluir ${item.label}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          ) : (
            <>
              {/* Aviso claro quando o usuário clicou na lista esquerda sem selecionar espaço antes */}
              {activeBlock && (
                <div className="hidden lg:flex items-center justify-between gap-3 px-4 py-3 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] text-xs">
                  <span className="text-[var(--accent-strong)] font-medium">
                    Agora clique no espaço do documento abaixo onde você quer colocar:{' '}
                    <strong className="font-semibold">{activeBlock.label}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveBlock(null)}
                    className="ui-btn ui-btn-secondary h-7 px-2.5 text-[11px] shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {/* Compact Palette Drawer Strip when in Wide Focus Mode on Desktop */}
              {isFocusMode && (
                <div className="hidden lg:block">
                  <TagBlockPalette
                    activePeriodicity={activePeriodicity}
                    visualMapping={visualMapping}
                    previewContext={previewBuild.context}
                    activeBlock={activeBlock}
                    hasSelectedTarget={Boolean(selectedTarget)}
                    onSelectActiveBlock={handlePaletteSelectBlock}
                    onDragStartBlock={(b) => setDraggingBlock(b)}
                    onDragEndBlock={() => setDraggingBlock(null)}
                  />
                </div>
              )}

              <div key={`${visualModel.fingerprint}-${visualModel.fileName}`}>
                <VisualTemplateCanvas
                  model={visualModel}
                  mapping={visualMapping}
                  activePeriodicity={activePeriodicity}
                  previewContext={previewBuild.context}
                  draggingBlock={draggingBlock}
                  activeBlock={activeBlock}
                  selectedTarget={selectedTarget}
                  onSelectTarget={setSelectedTarget}
                  onClearActiveBlock={() => setActiveBlock(null)}
                  isFocusMode={isFocusMode}
                  onToggleFocusMode={() => setIsFocusMode((prev) => !prev)}
                  canUndo={historyStack.length > 0}
                  canRedo={futureStack.length > 0}
                  restoredSavedLabel={restoredSavedLabel}
                  onDropScalar={handleDropScalar}
                  onDropTableColumn={handleDropTableColumn}
                  onRemoveScalarTag={handleRemoveScalarTag}
                  onMoveScalarTag={handleMoveScalarTag}
                  onCycleScalarSeparator={handleCycleScalarSeparator}
                  onToggleScalarInsertMode={handleToggleScalarInsertMode}
                  onUpdateScalarMeta={handleUpdateScalarMeta}
                  onRemoveTableColumnTag={handleRemoveTableColumnTag}
                  onMoveTableColumnTag={handleMoveTableColumnTag}
                  onCycleTableColumnSeparator={handleCycleTableColumnSeparator}
                  onUpdateTableColumnMeta={handleUpdateTableColumnMeta}
                  onChangeTableRowMode={handleChangeTableRowMode}
                  onSetTableRepeatingRow={handleSetTableRepeatingRow}
                  onClearTableRepeating={handleClearTableRepeating}
                  onToggleTrimBlankRows={handleToggleTrimBlankRows}
                  onChangeTextOverride={handleChangeTextOverride}
                  onClearTargetAll={handleClearTargetAll}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onResetToAuto={handleResetToAuto}
                  onClearAll={handleClearAll}
                  onSaveMapping={handleSaveMapping}
                  onExportMappingJson={handleExportMappingJson}
                  onTriggerImportMappingJson={() => jsonImportInputRef.current?.click()}
                />
              </div>

              {/* Barra final de download */}
              <section className="ui-panel p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  {isMissing2027Subject ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--warn-strong)] font-medium">
                      <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--warn-ink)]" />
                      <span>
                        <strong>{currentSubjectLabel} (2027):</strong> sistema sendo atualizado em breve. Alterne para
                        2026 ou importe uma planilha própria.
                      </span>
                    </div>
                  ) : previewBuild.error ? (
                    <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 font-medium">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{previewBuild.error}</span>
                    </div>
                  ) : lastFillStats ? (
                    <div className="flex items-center gap-2 text-xs text-[var(--success)] font-semibold">
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="tabular-nums">
                        Documento baixado com sucesso ({lastFillStats.rowsInserted} linha(s) e{' '}
                        {lastFillStats.tagsReplaced + lastFillStats.headerFieldsFilled} campo(s) preenchido(s)).
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs text-[var(--ink-secondary)]">
                      <strong className="text-[var(--ink-primary)]">Passo 3:</strong>{' '}
                      <span className="tabular-nums">
                        {bindingCounts.editableTotal} campo(s) configurado(s) · Divisão{' '}
                        {friendlyPeriodLabel(activePeriodicity)}
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-[var(--ink-muted)]">
                    O arquivo é gerado no seu computador, mantendo fontes, bordas e margens originais.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleFillAndDownload}
                  disabled={isFilling || !previewBuild.context || bindingCounts.editableTotal === 0}
                  className="ui-btn ui-btn-primary h-11 px-5 text-[13px] shrink-0"
                >
                  {isFilling ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Gerando arquivo…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Baixar documento preenchido</span>
                    </>
                  )}
                </button>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Mobile Floating Trigger for Tag Block Bottom Sheet (< lg only) */}
      {visualModel && (
        <div className="lg:hidden fixed bottom-[68px] inset-x-4 z-30 flex items-center justify-center pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 bg-[var(--ink-primary)] text-[var(--bg-card)] rounded-lg shadow-xl p-1.5 border border-white/10 dark:border-black/15">
            <button
              type="button"
              onClick={() => setIsMobilePaletteOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Inserir campo</span>
            </button>
            <span className="w-px h-5 bg-white/20 dark:bg-black/15" />
            <button
              type="button"
              onClick={handleFillAndDownload}
              disabled={isFilling || !previewBuild.context || bindingCounts.editableTotal === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-md bg-[var(--accent-solid)] text-white text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Baixar</span>
            </button>
          </div>
        </div>
      )}

      {/* Mobile Slide-Up Bottom Sheet for Tag Block Palette */}
      <AnimatePresence>
        {visualModel && isMobilePaletteOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobilePaletteOpen(false)}
              className="absolute inset-0 bg-black/65 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 360 }}
              className="relative z-10 bg-[var(--bg-card)] rounded-t-2xl border-t border-[var(--border-subtle)] px-4 pt-3 pb-6 pb-safe shadow-2xl max-h-[82vh] flex flex-col"
            >
              <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-3" />
              <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-[var(--border-subtle)]">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--ink-primary)]">
                    Inserir informação no documento
                  </h3>
                  <p className="text-[11px] text-[var(--ink-secondary)]">
                    Toque em um item abaixo e depois no espaço do documento.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobilePaletteOpen(false)}
                  className="p-2 rounded-md text-[var(--ink-secondary)] hover:bg-[var(--bg-inset)] cursor-pointer"
                  aria-label="Fechar lista"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <TagBlockPalette
                compactMobile
                activePeriodicity={activePeriodicity}
                visualMapping={visualMapping}
                previewContext={previewBuild.context}
                activeBlock={activeBlock}
                hasSelectedTarget={Boolean(selectedTarget)}
                onSelectActiveBlock={(block) => {
                  handlePaletteSelectBlock(block);
                  if (block) setIsMobilePaletteOpen(false);
                }}
                onDragStartBlock={(b) => setDraggingBlock(b)}
                onDragEndBlock={() => setDraggingBlock(null)}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Tag Guide Modal */}
      <TemplateTagGuideModal isOpen={showTagGuide} onClose={() => setShowTagGuide(false)} />
    </div>
  );
}
