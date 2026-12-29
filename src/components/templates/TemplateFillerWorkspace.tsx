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
  Loader2,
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
import { SelectedTemplateTarget, TemplateCellInspector } from './TemplateCellInspector';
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
  onOpenPdfFile?: (file: File) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const MAX_UNDO_HISTORY = 40;
const ALL_BIMESTERS = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];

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

const FRIENDLY_PERIOD_LABEL: Record<PlanPeriodicity, string> = {
  semanal: 'Por semana',
  'por-aula': 'Aula por aula',
  quinzenal: 'Por quinzena',
  mensal: 'Por mês',
  bimestral: 'Bimestral',
  semestral: 'Por semestre',
};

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
  onOpenPdfFile,
  onNotify,
}: TemplateFillerWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonImportInputRef = useRef<HTMLInputElement | null>(null);
  const lastTextEditRef = useRef<{ address: string; ts: number } | null>(null);

  const [templateBuffer, setTemplateBuffer] = useState<ArrayBuffer | null>(null);
  const [visualModel, setVisualModel] = useState<VisualTemplateModel | null>(null);
  const [visualMapping, setVisualMapping] = useState<VisualMappingState>(() =>
    createEmptyVisualMapping()
  );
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

  const [savedMappings, setSavedMappings] = useState<SavedVisualMapping[]>(() =>
    listSavedVisualMappings()
  );
  const [restoredSavedLabel, setRestoredSavedLabel] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isFilling, setIsFilling] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastFillStats, setLastFillStats] = useState<TemplateFillStats | null>(null);

  const [showTagGuide, setShowTagGuide] = useState(false);
  const [showCurriculumDrawer, setShowCurriculumDrawer] = useState(true);
  const [showLessonsPicker, setShowLessonsPicker] = useState(false);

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
      const key =
        dataSource === 'oficial' ? `oficial|${lesson.id}` : `upload|${planSubject}|${lesson.rowIdx}`;
      return selectedPlanLessons.has(key);
    }).length;
  }, [availableLessons, dataSource, planSubject, selectedPlanLessons]);

  const bindingCounts = useMemo(() => countVisualBindings(visualMapping), [visualMapping]);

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
        if (activeBlock) setActiveBlock(null);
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
  }, [activeBlock, selectedTarget, historyStack.length, futureStack.length, handleUndo, handleRedo]);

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
        onNotify(`Configuração "${saved.label}" restaurada (${periodLabel}).`);
      } else {
        const autoCounts = countVisualBindings(initialMapping);
        onNotify(
          `Arquivo aberto com ${autoCounts.total} campo(s) destacado(s) na sua página (${periodLabel}). Clique em qualquer destaque para ajustar ou clique em Baixar.`
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao ler o arquivo enviado.';
      setErrorMessage(msg);
      onNotify(msg, true);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.pdf') && onOpenPdfFile) {
      onNotify('Arquivo PDF detectado. Abrindo no Editor de PDF com seus dados do currículo.');
      onOpenPdfFile(file);
      return;
    }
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
      const msg = err instanceof Error ? err.message : 'Erro ao gerar arquivo exemplo.';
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
      const msg = err instanceof Error ? err.message : 'Erro ao carregar arquivo exemplo.';
      setErrorMessage(msg);
      onNotify(msg, true);
    }
  };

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
            if (
              (Object.values(tb.columnBindings) as VisualColumnCellBinding[]).every(
                (cb) => cb.keys.length === 0
              )
            ) {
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
              [colIndex]: { keys: [colKey], separator: 'newline' },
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
              existing.columnBindings[colIndex] = { keys: [colKey], separator: 'newline' };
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
    onNotify('Detecção automática reaplicada ao arquivo.');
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
      onNotify(`Configuração "${saved.label}" salva no navegador.`);
    },
    [visualModel, visualMapping, activePeriodicity, semesterBimesters, onNotify]
  );

  const handleApplySavedMappingItem = useCallback(
    (item: SavedVisualMapping) => {
      if (!visualModel) return;
      if (item.fileType !== visualModel.fileType) {
        onNotify(
          `Esta configuração é para .${item.fileType}, mas o arquivo aberto é .${visualModel.fileType}.`,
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
      onNotify(`Configuração "${item.label}" aplicada.`);
    },
    [visualModel, commitMappingChange, onNotify]
  );

  const handleDeleteSavedMapping = (fingerprint: string, label: string) => {
    deleteSavedVisualMapping(fingerprint);
    setSavedMappings(listSavedVisualMappings());
    if (visualModel && visualModel.fingerprint === fingerprint) {
      setRestoredSavedLabel(null);
    }
    onNotify(`Modelo salvo "${label}" removido.`);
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
    onNotify('Configuração (.json) exportada.');
  }, [visualModel, restoredSavedLabel, activePeriodicity, semesterBimesters, visualMapping, onNotify]);

  const handleImportMappingJsonFile = async (file: File | null) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseVisualMappingPreset(text);
      if (visualModel && imported.fileType && imported.fileType !== visualModel.fileType) {
        onNotify(
          `A configuração importada foi criada para .${imported.fileType} e o arquivo atual é .${visualModel.fileType}.`,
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
      onNotify(`Configuração "${imported.label}" importada.`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Falha ao importar arquivo JSON.';
      onNotify(msg, true);
    }
  };

  const handleFillAndDownload = async () => {
    if (!templateBuffer || !visualModel) {
      onNotify('Envie um arquivo Word (.docx) ou Excel (.xlsx) primeiro.', true);
      return;
    }
    if (!previewBuild.context) {
      onNotify(previewBuild.error || 'Selecione pelo menos uma aula para preencher o arquivo.', true);
      return;
    }

    const useVisualMapping = bindingCounts.editableTotal > 0 ? visualMapping : undefined;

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
              useVisualMapping
            )
          : await fillXlsxTemplate(
              templateBuffer,
              visualModel.fileName,
              previewBuild.context,
              effectiveFillOptions,
              {},
              useVisualMapping
            );

      triggerFileDownload(result.blob, result.fileName);
      setLastFillStats(result.stats);
      onNotify(
        `Arquivo preenchido baixado (${result.stats.rowsInserted} linha(s) e ${
          result.stats.tagsReplaced + result.stats.headerFieldsFilled
        } campo(s)).`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao preencher o arquivo.';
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
        setSelectedTarget(null);
        setActiveBlock(block);
        onNotify(`Agora clique na coluna da tabela onde deseja colocar "${block.label}".`);
        return;
      }

      setActiveBlock((prev) => (prev?.id === block.id ? null : block));
    },
    [selectedTarget, handleDropScalar, handleDropTableColumn, activePeriodicity, onNotify]
  );

  const currentSubjectLabel = useMemo(() => {
    if (dataSource === 'upload') return planSubject;
    return subjectsList.find((s) => s.id === planSubject)?.label || planSubject;
  }, [dataSource, planSubject, subjectsList]);

  const downloadButtonClass =
    visualModel?.fileType === 'xlsx' ? 'ui-btn ui-btn-success' : 'ui-btn ui-btn-primary';
  const downloadButtonLabel =
    visualModel?.fileType === 'xlsx'
      ? 'Baixar Excel preenchido (.xlsx)'
      : 'Baixar Word preenchido (.docx)';

  return (
    <div className="space-y-6">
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

      <input
        ref={fileInputRef}
        type="file"
        accept=".docx,.xlsx,.pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
        onChange={(e) => {
          const file = e.target.files?.[0] || null;
          handleFileSelected(file);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Cabeçalho da página */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="ui-page-title">Preencher meu modelo Word ou Excel</h1>
          <p className="ui-body max-w-[65ch]">
            Envie o arquivo Word (.docx) ou planilha Excel (.xlsx) da sua escola. O sistema preenche automaticamente com as aulas escolhidas e devolve o seu arquivo pronto, mantendo a formatação original.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowTagGuide(true)}
          className="ui-btn ui-btn-secondary shrink-0 self-start md:self-auto"
        >
          <BookOpen className="w-5 h-5 text-[var(--accent)]" />
          <span>Guia de marcadores</span>
        </button>
      </div>

      {/* Barra de progresso limpa (sem numeração duplicada) */}
      <div className="ui-panel px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <ol className="flex flex-wrap items-center gap-x-8 gap-y-3 text-[16px]">
          <li className="flex items-center gap-2.5">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-[14px] font-bold shrink-0 ${
                visualModel
                  ? 'bg-[var(--success-solid)] text-white'
                  : 'bg-[var(--accent-solid)] text-white'
              }`}
            >
              {visualModel ? <Check className="w-4 h-4" /> : '1'}
            </span>
            <span
              className={
                visualModel
                  ? 'text-[var(--ink-secondary)] font-medium'
                  : 'text-[var(--ink-primary)] font-semibold'
              }
            >
              Disciplina e arquivo
            </span>
          </li>

          <li className="flex items-center gap-2.5">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-[14px] font-bold shrink-0 ${
                visualModel
                  ? 'bg-[var(--accent-solid)] text-white'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-muted)]'
              }`}
            >
              2
            </span>
            <span
              className={
                visualModel
                  ? 'text-[var(--ink-primary)] font-semibold'
                  : 'text-[var(--ink-muted)]'
              }
            >
              Conferir na sua página
              {visualModel && bindingCounts.editableTotal > 0 ? (
                <span className="ml-1.5 text-[14px] font-normal text-[var(--ink-muted)] tabular-nums">
                  ({bindingCounts.editableTotal} pronto{bindingCounts.editableTotal === 1 ? '' : 's'})
                </span>
              ) : null}
            </span>
          </li>

          <li className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full flex items-center justify-center text-[14px] font-bold shrink-0 bg-[var(--bg-inset)] text-[var(--ink-muted)]">
              3
            </span>
            <span className="text-[var(--ink-muted)]">Baixar arquivo preenchido</span>
          </li>
        </ol>

        {visualModel && (
          <button
            type="button"
            onClick={handleFillAndDownload}
            disabled={isFilling || !previewBuild.context}
            className={`${downloadButtonClass} w-full sm:w-auto min-h-[48px] px-5 shrink-0 self-stretch sm:self-start lg:self-auto`}
          >
            {isFilling ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Preenchendo arquivo…</span>
              </>
            ) : (
              <>
                <Download className="w-5 h-5" />
                <span>{downloadButtonLabel}</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Layout em 2 colunas com min-w-0 obrigatório (elimina overflow no mobile) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* COLUNA ESQUERDA */}
        <div
          className={`min-w-0 ${
            !visualModel
              ? 'lg:col-span-5'
              : isFocusMode
              ? 'lg:hidden'
              : 'lg:col-span-4'
          } space-y-5`}
        >
          {/* Resumo do arquivo aberto */}
          {visualModel && (
            <section className="ui-panel p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-lg bg-[var(--bg-inset)] flex items-center justify-center shrink-0">
                    {visualModel.fileType === 'docx' ? (
                      <FileText className="w-6 h-6 text-[var(--accent)]" />
                    ) : (
                      <FileSpreadsheet className="w-6 h-6 text-[var(--success)]" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p
                      title={visualModel.fileName}
                      className="text-[16px] font-semibold text-[var(--ink-primary)] truncate leading-snug"
                    >
                      {visualModel.fileName}
                    </p>
                    <p className="text-[14px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                      {visualModel.fileType.toUpperCase()} · {formatFileSize(visualModel.fileSize)}
                    </p>
                  </div>
                </div>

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
                  }}
                  className="ui-btn ui-btn-ghost w-11 px-0 text-[var(--pdf)] shrink-0"
                  aria-label="Fechar arquivo atual"
                  title="Fechar arquivo atual"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="ui-btn ui-btn-secondary flex-1"
                >
                  Trocar arquivo
                </button>
                <button
                  type="button"
                  onClick={() => setShowCurriculumDrawer((prev) => !prev)}
                  className="ui-btn ui-btn-secondary flex-1"
                >
                  {showCurriculumDrawer ? 'Ocultar dados' : 'Mudar disciplina'}
                </button>
              </div>

              <p className="text-[14px] text-[var(--ink-secondary)] tabular-nums">
                {currentSubjectLabel} · {planGrade} ·{' '}
                {activePeriodicity === 'semestral'
                  ? `${semesterBimesters.length} bimestre(s)`
                  : planBimester}
              </p>

              {errorMessage && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[var(--pdf-soft)] text-[14px] text-[var(--pdf-strong)] font-medium">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}
            </section>
          )}

          {/* Desktop: Painel lateral inteligente (Inspetor da célula clicada OU Lista de campos) */}
          {visualModel && (
            <div className="hidden lg:block">
              {selectedTarget ? (
                <TemplateCellInspector
                  target={selectedTarget}
                  mapping={visualMapping}
                  activePeriodicity={activePeriodicity}
                  previewContext={previewBuild.context}
                  onClose={() => setSelectedTarget(null)}
                  onChangeTextOverride={handleChangeTextOverride}
                  onAddQuickScalarTag={handleDropScalar}
                  onAddTableColumnTag={handleDropTableColumn}
                  onRemoveScalarTag={handleRemoveScalarTag}
                  onMoveScalarTag={handleMoveScalarTag}
                  onUpdateScalarMeta={handleUpdateScalarMeta}
                  onRemoveTableColumnTag={handleRemoveTableColumnTag}
                  onMoveTableColumnTag={handleMoveTableColumnTag}
                  onUpdateTableColumnMeta={handleUpdateTableColumnMeta}
                  onSetTableRepeatingRow={handleSetTableRepeatingRow}
                  onClearTableRepeating={handleClearTableRepeating}
                  onToggleTrimBlankRows={handleToggleTrimBlankRows}
                  onClearTargetAll={handleClearTargetAll}
                />
              ) : (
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
              )}
            </div>
          )}

          {/* Formulário da escola e disciplina */}
          {(!visualModel || showCurriculumDrawer) && (
            <section className="ui-panel p-5 sm:p-6 space-y-5">
              <div className="pb-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="ui-panel-title">Dados da escola e disciplina</h2>
                  <p className="text-[14px] text-[var(--ink-muted)] mt-0.5">
                    Essas informações entram automaticamente no seu arquivo.
                  </p>
                </div>
                {visualModel && (
                  <button
                    type="button"
                    onClick={() => setShowCurriculumDrawer(false)}
                    className="ui-btn ui-btn-ghost w-11 px-0 shrink-0"
                    aria-label="Ocultar dados"
                  >
                    <X className="w-5 h-5" />
                  </button>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                    <span className="ui-label mb-0">Ano letivo</span>
                    <span className="text-[14px] text-[var(--ink-muted)] tabular-nums">
                      {getBimestreDateRange(planBimester, academicYear)}
                    </span>
                  </div>
                  <div role="group" aria-label="Selecionar ano letivo" className="ui-seg">
                    {(['2026', '2027'] as const).map((year) => (
                      <button
                        key={year}
                        type="button"
                        aria-pressed={academicYear === year}
                        onClick={() => setAcademicYear(year)}
                        className="tabular-nums"
                      >
                        {year} · {year === '2027' ? 'Priorizado' : 'Escopo'}
                      </button>
                    ))}
                  </div>
                </div>

                {setDataSource && (
                  <div>
                    <span className="ui-label">Origem das aulas</span>
                    <div role="group" aria-label="Origem das aulas" className="ui-seg">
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
                )}

                {dataSource === 'upload' && onExcelUpload && (
                  <div className="p-4 rounded-lg bg-[var(--bg-inset)] space-y-2.5">
                    <span className="text-[14px] font-semibold text-[var(--ink-primary)] block">
                      Escopo personalizado (.xlsx / .xls)
                    </span>
                    <label
                      htmlFor="tpl-custom-excel-upload"
                      className="ui-btn ui-btn-secondary w-full border-dashed border-2 cursor-pointer"
                    >
                      <Upload className="w-5 h-5 text-[var(--accent)]" />
                      <span className="truncate">
                        {uploadedFileName || 'Selecionar planilha de aulas'}
                      </span>
                      <input
                        id="tpl-custom-excel-upload"
                        type="file"
                        accept=".xlsx,.xls"
                        onChange={onExcelUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                )}

                {dataSource === 'oficial' && (
                  <>
                    <div>
                      <span className="ui-label">Nível de ensino</span>
                      <div role="group" aria-label="Nível de ensino" className="ui-seg">
                        <button
                          type="button"
                          aria-pressed={selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'}
                          onClick={() => setSelectedSegment('ENSINO FUNDAMENTAL ANOS FINAIS')}
                        >
                          Anos Finais
                        </button>
                        <button
                          type="button"
                          aria-pressed={selectedSegment === 'ENSINO MÉDIO'}
                          onClick={() => setSelectedSegment('ENSINO MÉDIO')}
                        >
                          Ensino Médio
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="ui-label">Categoria curricular</span>
                      <div role="group" aria-label="Categoria curricular" className="ui-seg flex-wrap">
                        {(
                          selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                            ? (['FGB', 'DIVERSIFICADA'] as const)
                            : (['FGB', 'DIVERSIFICADA', 'ITINERARIOS', 'TECNICO'] as const)
                        ).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            aria-pressed={subjectCategory === cat}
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
                  </>
                )}

                <div>
                  <label htmlFor="tpl-subject-select" className="ui-label">
                    Disciplina
                  </label>
                  <select
                    id="tpl-subject-select"
                    value={planSubject}
                    onChange={(e) => setPlanSubject(e.target.value)}
                    className="ui-input"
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="tpl-grade-select" className="ui-label">
                      Ano / Série
                    </label>
                    <select
                      id="tpl-grade-select"
                      value={planGrade}
                      onChange={(e) => setPlanGrade(e.target.value)}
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
                    <label htmlFor="tpl-bimester-select" className="ui-label">
                      Bimestre
                    </label>
                    <select
                      id="tpl-bimester-select"
                      value={planBimester}
                      onChange={(e) => setPlanBimester(e.target.value)}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="tpl-school-input" className="ui-label">
                      Nome da escola
                    </label>
                    <input
                      id="tpl-school-input"
                      type="text"
                      value={schoolName}
                      onChange={(e) => setSchoolName(e.target.value)}
                      placeholder="Ex: E.E. Prof. João"
                      className="ui-input"
                    />
                  </div>
                  <div>
                    <label htmlFor="tpl-docente-input" className="ui-label">
                      Professor(a)
                    </label>
                    <input
                      id="tpl-docente-input"
                      type="text"
                      value={docenteName}
                      onChange={(e) => setDocenteName(e.target.value)}
                      placeholder="Seu nome completo"
                      className="ui-input"
                    />
                  </div>
                </div>

                {(setTrabalhosDate || setAvaliacoesDate) && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {setTrabalhosDate && (
                      <div>
                        <label htmlFor="tpl-trabalhos-input" className="ui-label">
                          Data de trabalhos
                        </label>
                        <input
                          id="tpl-trabalhos-input"
                          type="text"
                          value={trabalhosDate}
                          onChange={(e) => setTrabalhosDate(e.target.value)}
                          className="ui-input"
                        />
                      </div>
                    )}
                    {setAvaliacoesDate && (
                      <div>
                        <label htmlFor="tpl-avaliacoes-input" className="ui-label">
                          Data de avaliações
                        </label>
                        <input
                          id="tpl-avaliacoes-input"
                          type="text"
                          value={avaliacoesDate}
                          onChange={(e) => setAvaliacoesDate(e.target.value)}
                          className="ui-input"
                        />
                      </div>
                    )}
                  </div>
                )}

                {planBimester === '4º Bimestre' && (
                  <div>
                    <label htmlFor="tpl-saresp-input" className="ui-label">
                      Previsão do SARESP (4º Bimestre)
                    </label>
                    <input
                      id="tpl-saresp-input"
                      type="text"
                      value={sarespDate}
                      onChange={(e) => setSarespDate(e.target.value)}
                      placeholder={
                        academicYear === '2027'
                          ? 'Ex: Novembro/2027 (Calendário SEDUC)'
                          : 'Ex: 25/11/2026 e 26/11/2026'
                      }
                      className="ui-input"
                    />
                  </div>
                )}

                <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2.5 text-[14px]">
                  <label className="flex items-center gap-3 text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.includeSkillCodes}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({ ...prev, includeSkillCodes: e.target.checked }))
                      }
                      className="w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                    />
                    <span>Incluir códigos de habilidade (EF / EM)</span>
                  </label>

                  <label className="flex items-center gap-3 text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.includeVerificationActivities}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({
                          ...prev,
                          includeVerificationActivities: e.target.checked,
                        }))
                      }
                      className="w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                    />
                    <span>Incluir atividades verificadoras</span>
                  </label>

                  <label className="flex items-center gap-3 text-[var(--ink-secondary)] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.listStyle === 'bullets'}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({
                          ...prev,
                          listStyle: e.target.checked ? 'bullets' : 'plain',
                        }))
                      }
                      className="w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                    />
                    <span>Usar marcadores em listas de itens</span>
                  </label>
                </div>

                {/* Seletor recolhível de aulas */}
                <div className="pt-3 border-t border-[var(--border-subtle)]">
                  <button
                    type="button"
                    onClick={() => setShowLessonsPicker((prev) => !prev)}
                    className="w-full flex items-center justify-between py-2 text-[16px] font-semibold text-[var(--ink-primary)] hover:text-[var(--accent)] transition-colors cursor-pointer"
                  >
                    <span className="tabular-nums">
                      Aulas incluídas: {selectedCountInView} de {availableLessons.length}
                    </span>
                    {showLessonsPicker ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                  </button>

                  {showLessonsPicker && (
                    <div className="mt-2.5 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-[14px]">
                        <button
                          type="button"
                          onClick={() => onSelectAll(availableLessons)}
                          className="text-[var(--accent)] hover:underline font-semibold cursor-pointer"
                        >
                          Marcar todas
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeselectAll(availableLessons)}
                          className="text-[var(--ink-muted)] hover:underline font-medium cursor-pointer"
                        >
                          Limpar seleção
                        </button>
                      </div>

                      <div className="max-h-52 overflow-y-auto atelier-scroll divide-y divide-[var(--border-subtle)] bg-[var(--bg-inset)] rounded-lg">
                        {availableLessons.map((lesson) => {
                          const key =
                            dataSource === 'oficial'
                              ? `oficial|${lesson.id}`
                              : `upload|${planSubject}|${lesson.rowIdx}`;
                          const isChecked = selectedPlanLessons.has(key);
                          return (
                            <label
                              key={key}
                              className="flex items-start gap-3 px-3 py-2.5 text-[14px] hover:bg-[var(--bg-card)]/70 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleLesson(key)}
                                className="mt-0.5 w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer shrink-0"
                              />
                              <span className="text-[var(--ink-primary)] leading-snug">
                                <strong className="tabular-nums text-[var(--accent)]">{lesson.aula}:</strong>{' '}
                                {lesson.titulo}
                              </span>
                            </label>
                          );
                        })}
                        {availableLessons.length === 0 && (
                          <div className="p-4 text-center text-[14px] text-[var(--warn-strong)] bg-[var(--warn-soft)] space-y-2">
                            {isMissing2027Subject ? (
                              <>
                                <p className="font-semibold">
                                  Base 2027 de {currentSubjectLabel} em atualização.
                                </p>
                                <div className="flex flex-wrap items-center justify-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setAcademicYear('2026')}
                                    className="ui-btn ui-btn-primary"
                                  >
                                    Usar 2026
                                  </button>
                                  {setDataSource && (
                                    <button
                                      type="button"
                                      onClick={() => setDataSource('upload')}
                                      className="ui-btn ui-btn-secondary"
                                    >
                                      Planilha própria
                                    </button>
                                  )}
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

          {visualModel && savedMappings.length > 0 && (
            <section className="ui-panel p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border-subtle)]">
                <h2 className="text-[16px] font-semibold text-[var(--ink-primary)] flex items-center gap-2">
                  <Bookmark className="w-5 h-5 text-[var(--accent)]" />
                  <span>Modelos salvos</span>
                </h2>
                <span className="text-[14px] tabular-nums text-[var(--ink-muted)]">
                  {savedMappings.length}
                </span>
              </div>

              <div className="divide-y divide-[var(--border-subtle)] max-h-48 overflow-y-auto atelier-scroll">
                {savedMappings.map((item) => {
                  const isCurrent = visualModel?.fingerprint === item.fingerprint;
                  const canApplyToCurrent = Boolean(visualModel && visualModel.fileType === item.fileType);
                  return (
                    <div
                      key={item.fingerprint}
                      className="flex items-center justify-between gap-2 py-2.5 text-[14px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[var(--ink-primary)] truncate">
                          {item.label}
                        </div>
                        <div className="text-[14px] text-[var(--ink-muted)] truncate">
                          {item.fileType.toUpperCase()} · {item.fileName}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {canApplyToCurrent && !isCurrent && (
                          <button
                            type="button"
                            onClick={() => handleApplySavedMappingItem(item)}
                            className="ui-btn ui-btn-secondary px-3"
                          >
                            Aplicar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedMapping(item.fingerprint, item.label)}
                          className="ui-btn ui-btn-ghost w-11 px-0 text-[var(--pdf)]"
                          aria-label={`Excluir ${item.label}`}
                        >
                          <Trash2 className="w-4 h-4" />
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
          className={`min-w-0 ${
            !visualModel
              ? 'lg:col-span-7'
              : isFocusMode
              ? 'lg:col-span-12'
              : 'lg:col-span-8'
          } space-y-5`}
        >
          {!visualModel ? (
            <section className="ui-panel p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5">
                <h2 className="ui-panel-title">Abrir o modelo da sua escola</h2>
                <p className="ui-body max-w-[65ch]">
                  Envie o arquivo Word (.docx) ou planilha Excel (.xlsx) que a escola já usa. Você verá a própria página do seu documento com os campos e tabelas destacados onde entrarão os dados do currículo de 2027.
                </p>
              </div>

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
                className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
                  isDraggingFile
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-strong)] bg-[var(--bg-inset)]'
                }`}
              >
                {isAnalyzing ? (
                  <div className="flex flex-col items-center gap-3 py-4">
                    <Loader2 className="w-8 h-8 text-[var(--accent)] animate-spin" />
                    <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                      Lendo o arquivo e procurando os campos para preencher…
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-4">
                    <div className="w-14 h-14 rounded-full bg-[var(--bg-card)] flex items-center justify-center text-[var(--accent)]">
                      <FileUp className="w-7 h-7" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                        Arraste seu arquivo aqui ou clique no botão abaixo
                      </p>
                      <p className="text-[14px] text-[var(--ink-muted)]">
                        Aceita Word (.docx) e Excel (.xlsx) até 10 MB. Arquivos PDF são encaminhados automaticamente ao Editor de PDF.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="ui-btn ui-btn-primary min-h-[52px] px-6 text-[16px]"
                    >
                      <FileUp className="w-5 h-5" />
                      <span>Escolher arquivo do computador</span>
                    </button>
                  </div>
                )}
              </div>

              {errorMessage && (
                <div className="flex items-start gap-2.5 p-4 rounded-lg bg-[var(--pdf-soft)] text-[14px] text-[var(--pdf-strong)] font-medium">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Exemplos prontos coloridos por formato */}
              <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                  Quer testar agora ou baixar um modelo pronto?
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => handleLoadStarterForQuickTest('docx')}
                    className="ui-btn ui-btn-primary w-full"
                  >
                    <FileText className="w-5 h-5 shrink-0" />
                    <span>Abrir exemplo Word (.docx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleLoadStarterForQuickTest('xlsx')}
                    className="ui-btn ui-btn-success w-full"
                  >
                    <FileSpreadsheet className="w-5 h-5 shrink-0" />
                    <span>Abrir exemplo Excel (.xlsx)</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-4 pt-1 text-[14px]">
                  <button
                    type="button"
                    onClick={() => handleDownloadStarter('docx')}
                    className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Baixar modelo Word vazio (.docx)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadStarter('xlsx')}
                    className="font-semibold text-[var(--success)] hover:underline cursor-pointer"
                  >
                    Baixar modelo Excel vazio (.xlsx)
                  </button>
                </div>
              </div>

              {savedMappings.length > 0 && (
                <div className="pt-5 border-t border-[var(--border-subtle)] space-y-3">
                  <p className="text-[16px] font-semibold text-[var(--ink-primary)]">
                    Modelos salvos neste navegador
                  </p>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {savedMappings.map((item) => (
                      <div
                        key={item.fingerprint}
                        className="flex items-center justify-between gap-3 py-2.5 text-[14px]"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[var(--ink-primary)] truncate">
                            {item.label}
                          </p>
                          <p className="text-[var(--ink-muted)] truncate">
                            {item.fileType.toUpperCase()} · {item.fileName}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedMapping(item.fingerprint, item.label)}
                          className="ui-btn ui-btn-ghost w-11 px-0 text-[var(--pdf)] shrink-0"
                          aria-label={`Excluir ${item.label}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <>
              {/* Seletor acessível de divisão da tabela (sempre visível em 100% das telas!) */}
              <section className="ui-panel p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <label htmlFor="template-periodicity-select" className="ui-label mb-0">
                    Como a tabela do seu plano é dividida?
                  </label>
                  <select
                    id="template-periodicity-select"
                    value={activePeriodicity}
                    onChange={(e) => handleChangePeriodicity(e.target.value as PlanPeriodicity)}
                    className="ui-input sm:max-w-sm font-semibold"
                  >
                    {ALL_PLAN_PERIODICITIES.map((p) => {
                      const isDetected = visualModel.periodicityDetection.detected === p;
                      return (
                        <option key={p} value={p}>
                          {FRIENDLY_PERIOD_LABEL[p]}
                          {isDetected ? ' (detectado)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {activePeriodicity === 'semestral' && (
                  <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[14px] font-semibold text-[var(--accent)]">
                        Bimestres do semestre:
                      </span>
                      {ALL_BIMESTERS.map((bim) => {
                        const isChecked = semesterBimesters.includes(bim);
                        return (
                          <label
                            key={bim}
                            className="inline-flex items-center gap-2 text-[14px] font-medium text-[var(--ink-primary)] cursor-pointer select-none"
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => handleToggleSemesterBimester(bim)}
                              className="w-5 h-5 rounded border-[var(--border-strong)] cursor-pointer"
                            />
                            <span>{bim}</span>
                          </label>
                        );
                      })}
                    </div>
                    {previewBuild.context && (
                      <span className="text-[14px] tabular-nums text-[var(--ink-muted)]">
                        {previewBuild.context.semestres.length} bimestre(s) ·{' '}
                        {previewBuild.context.semanas.length} semanas ·{' '}
                        {previewBuild.context.aulas.length} aula(s)
                      </span>
                    )}
                  </div>
                )}
              </section>

              {activeBlock && (
                <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[14px]">
                  <span className="text-[var(--accent-strong)] font-semibold">
                    Agora clique na célula da folha abaixo para colocar: {activeBlock.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveBlock(null)}
                    className="ui-btn ui-btn-secondary px-3 shrink-0"
                  >
                    Cancelar
                  </button>
                </div>
              )}

              {isFocusMode && (
                <div className="hidden lg:block">
                  {selectedTarget ? (
                    <TemplateCellInspector
                      target={selectedTarget}
                      mapping={visualMapping}
                      activePeriodicity={activePeriodicity}
                      previewContext={previewBuild.context}
                      onClose={() => setSelectedTarget(null)}
                      onChangeTextOverride={handleChangeTextOverride}
                      onAddQuickScalarTag={handleDropScalar}
                      onAddTableColumnTag={handleDropTableColumn}
                      onRemoveScalarTag={handleRemoveScalarTag}
                      onMoveScalarTag={handleMoveScalarTag}
                      onUpdateScalarMeta={handleUpdateScalarMeta}
                      onRemoveTableColumnTag={handleRemoveTableColumnTag}
                      onMoveTableColumnTag={handleMoveTableColumnTag}
                      onUpdateTableColumnMeta={handleUpdateTableColumnMeta}
                      onSetTableRepeatingRow={handleSetTableRepeatingRow}
                      onClearTableRepeating={handleClearTableRepeating}
                      onToggleTrimBlankRows={handleToggleTrimBlankRows}
                      onClearTargetAll={handleClearTargetAll}
                    />
                  ) : (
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
                  )}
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
                  onCycleScalarSeparator={handleCycleScalarSeparator}
                  onToggleScalarInsertMode={handleToggleScalarInsertMode}
                  onRemoveTableColumnTag={handleRemoveTableColumnTag}
                  onCycleTableColumnSeparator={handleCycleTableColumnSeparator}
                  onChangeTableRowMode={handleChangeTableRowMode}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onResetToAuto={handleResetToAuto}
                  onClearAll={handleClearAll}
                  onSaveMapping={handleSaveMapping}
                  onExportMappingJson={handleExportMappingJson}
                  onTriggerImportMappingJson={() => jsonImportInputRef.current?.click()}
                />
              </div>

              {/* Status final e confirmação de download (sem competir com pill flutuante no mobile) */}
              <section className="ui-panel p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  {isMissing2027Subject ? (
                    <div className="flex items-center gap-2 text-[14px] text-[var(--warn-strong)] font-semibold">
                      <AlertTriangle className="w-5 h-5 shrink-0 text-[var(--warn-ink)]" />
                      <span>
                        {currentSubjectLabel} (2027) em atualização. Troque para 2026 ou importe uma planilha.
                      </span>
                    </div>
                  ) : previewBuild.error ? (
                    <div className="flex items-center gap-2 text-[14px] text-[var(--warn-strong)] font-semibold">
                      <AlertTriangle className="w-5 h-5 shrink-0" />
                      <span>{previewBuild.error}</span>
                    </div>
                  ) : lastFillStats ? (
                    <div className="flex items-center gap-2 text-[16px] text-[var(--success)] font-semibold">
                      <Check className="w-5 h-5 shrink-0" />
                      <span className="tabular-nums">
                        Arquivo pronto baixado ({lastFillStats.rowsInserted} linha(s) e{' '}
                        {lastFillStats.tagsReplaced + lastFillStats.headerFieldsFilled} campo(s)).
                      </span>
                    </div>
                  ) : (
                    <p className="text-[16px] font-semibold text-[var(--ink-primary)] tabular-nums">
                      {bindingCounts.editableTotal} campo(s) configurado(s) ·{' '}
                      {FRIENDLY_PERIOD_LABEL[activePeriodicity]}
                    </p>
                  )}
                  <p className="text-[14px] text-[var(--ink-muted)]">
                    O arquivo preenchido é devolvido no seu formato original, preservando fontes, bordas e margens.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleFillAndDownload}
                  disabled={isFilling || !previewBuild.context}
                  className={`${downloadButtonClass} min-h-[52px] px-5 shrink-0`}
                >
                  {isFilling ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Preenchendo…</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-5 h-5" />
                      <span>{downloadButtonLabel}</span>
                    </>
                  )}
                </button>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Mobile (< lg): Gaveta confortável ao clicar em qualquer célula da folha */}
      <AnimatePresence>
        {visualModel && selectedTarget && (
          <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedTarget(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.22 }}
              className="relative z-10 bg-[var(--bg-ground)] rounded-t-2xl border-t border-[var(--border-subtle)] p-4 pb-6 pb-safe shadow-2xl max-h-[85vh] overflow-y-auto atelier-scroll"
            >
              <div className="w-12 h-1.5 rounded-full bg-[var(--border-strong)] mx-auto mb-3" />
              <TemplateCellInspector
                target={selectedTarget}
                mapping={visualMapping}
                activePeriodicity={activePeriodicity}
                previewContext={previewBuild.context}
                onClose={() => setSelectedTarget(null)}
                onChangeTextOverride={handleChangeTextOverride}
                onAddQuickScalarTag={handleDropScalar}
                onAddTableColumnTag={handleDropTableColumn}
                onRemoveScalarTag={handleRemoveScalarTag}
                onMoveScalarTag={handleMoveScalarTag}
                onUpdateScalarMeta={handleUpdateScalarMeta}
                onRemoveTableColumnTag={handleRemoveTableColumnTag}
                onMoveTableColumnTag={handleMoveTableColumnTag}
                onUpdateTableColumnMeta={handleUpdateTableColumnMeta}
                onSetTableRepeatingRow={handleSetTableRepeatingRow}
                onClearTableRepeating={handleClearTableRepeating}
                onToggleTrimBlankRows={handleToggleTrimBlankRows}
                onClearTargetAll={handleClearTargetAll}
              />
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <TemplateTagGuideModal isOpen={showTagGuide} onClose={() => setShowTagGuide(false)} />
    </div>
  );
}
