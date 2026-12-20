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
  Sliders,
  Trash2,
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
  PLAN_PERIODICITY_META,
  saveVisualMapping,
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
  VisualTemplateModel,
} from '../../features/templates';
import { AcademicYear, CurriculumItem } from '../../types';
import { getBimestreDateRange } from '../../features/calendar/academicCalendar';
import { TemplateTagGuideModal } from './TemplateTagGuideModal';
import { TagBlockPalette } from './TagBlockPalette';
import { VisualTemplateCanvas } from './VisualTemplateCanvas';

export interface TemplateFillerWorkspaceProps {
  academicYear: AcademicYear;
  setAcademicYear: (year: AcademicYear) => void;
  selectedSegment: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO';
  setSelectedSegment: (seg: 'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO') => void;
  subjectCategory: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO';
  setSubjectCategory: (cat: 'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO') => void;
  dataSource: 'oficial' | 'upload';
  uploadedDb: Record<string, any[][]>;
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
  avaliacoesDate: string;
  items: CurriculumItem[];
  availableLessons: CurriculumItem[];
  selectedPlanLessons: Set<string>;
  orderedSelectedLessons: string[];
  onSelectAll: (lessons: CurriculumItem[]) => void;
  onDeselectAll: (lessons: CurriculumItem[]) => void;
  onToggleLesson: (key: string) => void;
  onNotify: (message: string, isError?: boolean) => void;
}

const MAX_UNDO_HISTORY = 30;
const ALL_BIMESTERS = ['1º Bimestre', '2º Bimestre', '3º Bimestre', '4º Bimestre'];

const FIELD_INPUT_CLASS =
  'w-full px-2.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-700/20 focus:border-blue-700 transition-colors';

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
  uploadedDb,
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
  avaliacoesDate,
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

  const [templateBuffer, setTemplateBuffer] = useState<ArrayBuffer | null>(null);
  const [visualModel, setVisualModel] = useState<VisualTemplateModel | null>(null);
  const [visualMapping, setVisualMapping] = useState<VisualMappingState>(() => createEmptyVisualMapping());
  const [historyStack, setHistoryStack] = useState<VisualMappingState[]>([]);
  const [draggingBlock, setDraggingBlock] = useState<DraggableBlockDef | null>(null);
  const [activeBlock, setActiveBlock] = useState<DraggableBlockDef | null>(null);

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

  const commitMappingChange = useCallback((updater: (draft: VisualMappingState) => VisualMappingState) => {
    setVisualMapping((current) => {
      const snapshot = cloneVisualMapping(current);
      setHistoryStack((prev) => [...prev.slice(-(MAX_UNDO_HISTORY - 1)), snapshot]);
      return updater(cloneVisualMapping(current));
    });
    setLastFillStats(null);
  }, []);

  const handleUndo = useCallback(() => {
    setHistoryStack((prev) => {
      if (prev.length === 0) return prev;
      const previous = prev[prev.length - 1];
      setVisualMapping(previous);
      setLastFillStats(null);
      return prev.slice(0, -1);
    });
  }, []);

  // Keyboard ergonomics: Escape cancels click-to-place; Ctrl/Cmd+Z undoes visual mapping edits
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
      } else if (!isEditable && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (historyStack.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeBlock, historyStack.length, handleUndo, isMobilePaletteOpen]);

  const handleChangePeriodicity = useCallback(
    (next: PlanPeriodicity) => {
      setActivePeriodicity(next);
      setLastFillStats(null);
      // Automatically adapt mapped repeating tables when user switches the overall plan periodicity
      setVisualMapping((current) => {
        if (Object.keys(current.tableBindings).length === 0) return current;
        const cloned = cloneVisualMapping(current);
        Object.values(cloned.tableBindings).forEach((tb) => {
          tb.rowMode = next;
        });
        return cloned;
      });
    },
    []
  );

  const handleToggleSemesterBimester = useCallback((bim: string) => {
    setSemesterBimesters((prev) => {
      if (prev.includes(bim)) {
        if (prev.length === 1) return prev; // Keep at least 1 bimester checked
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
      setRestoredSavedLabel(saved ? saved.label : null);
      setShowCurriculumDrawer(false);

      const periodLabel = PLAN_PERIODICITY_META[resolvedPeriodicity].label;
      if (saved) {
        onNotify(`Mapeamento "${saved.label}" restaurado (${periodLabel}).`);
      } else {
        const autoCounts = countVisualBindings(initialMapping);
        onNotify(
          `Plano ${periodLabel} detectado com ${autoCounts.total} campo(s) mapeado(s). Arraste blocos para ajustar.`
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

  // Multi-tag scalar drop: appends a new tag to the cell instead of overwriting!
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

  // Multi-tag repeating column drop: appends another column tag into the same repeating cell!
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
      onNotify(`Mapeamento "${saved.label}" salvo localmente para reutilização.`);
    },
    [visualModel, visualMapping, activePeriodicity, semesterBimesters, onNotify]
  );

  const handleDeleteSavedMapping = (fingerprint: string, label: string) => {
    deleteSavedVisualMapping(fingerprint);
    setSavedMappings(listSavedVisualMappings());
    if (visualModel && visualModel.fingerprint === fingerprint) {
      setRestoredSavedLabel(null);
    }
    onNotify(`Mapeamento salvo "${label}" removido.`);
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
    if (bindingCounts.total === 0) {
      onNotify('Adicione pelo menos um bloco ao documento antes de baixar.', true);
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

  const currentSubjectLabel = useMemo(() => {
    if (dataSource === 'upload') return planSubject;
    return subjectsList.find((s) => s.id === planSubject)?.label || planSubject;
  }, [dataSource, planSubject, subjectsList]);

  return (
    <div className="space-y-5">
      {/* Swiss Editorial Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-zinc-200 dark:border-zinc-800">
        <div className="space-y-1">
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-zinc-50 tracking-tight">
            Estúdio de Templates
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 max-w-2xl">
            Envie o Word (.docx) ou Planilha (.xlsx) da escola, combine blocos coloridos em qualquer parte do arquivo e baixe preenchido localmente com o banco curricular.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="Selecionar ano letivo"
            className="inline-flex items-center p-0.5 rounded-md bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shrink-0"
          >
            {(['2026', '2027'] as const).map((year) => {
              const isSelected = academicYear === year;
              return (
                <button
                  key={year}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setAcademicYear(year)}
                  className={`px-2.5 py-1.5 rounded text-xs font-mono font-semibold transition-colors cursor-pointer tabular-nums whitespace-nowrap ${
                    isSelected
                      ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs ring-1 ring-zinc-200/80 dark:ring-zinc-700'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                  }`}
                >
                  {year}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setShowTagGuide(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#11141B] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            <span>Guia de Tags</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadStarter('docx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#11141B] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
            <span>Modelo .docx</span>
          </button>

          <button
            type="button"
            onClick={() => handleDownloadStarter('xlsx')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-[#11141B] hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
            <span>Modelo .xlsx</span>
          </button>
        </div>
      </div>

      {/* Automatic 6-Type Periodicity Detection & Selector Bar (visible once file is uploaded) */}
      {visualModel && (
        <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`w-2.5 h-2.5 rounded-xs shrink-0 ${activeMeta.dot}`} />
              <span className="font-display text-xs font-bold text-zinc-950 dark:text-zinc-50">
                Tipo de plano: {activeMeta.label}
              </span>
              <span className="text-xs text-zinc-500 dark:text-zinc-400">
                &mdash; {visualModel.periodicityDetection.detected === activePeriodicity
                  ? visualModel.periodicityDetection.reason
                  : activeMeta.description}
              </span>
            </div>

            {visualModel.periodicityDetection.detected !== activePeriodicity && (
              <button
                type="button"
                onClick={() => handleChangePeriodicity(visualModel.periodicityDetection.detected)}
                className="text-[11px] font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                Voltar ao detectado ({PLAN_PERIODICITY_META[visualModel.periodicityDetection.detected].label})
              </button>
            )}
          </div>

          {/* 6 Color-Coded Periodicity Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {ALL_PLAN_PERIODICITIES.map((p) => {
              const meta = PLAN_PERIODICITY_META[p];
              const isSelected = activePeriodicity === p;
              const isDetected = visualModel.periodicityDetection.detected === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleChangePeriodicity(p)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] rounded-md border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isSelected
                      ? meta.activeTab
                      : 'bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span className={`w-2 h-2 rounded-xs shrink-0 ${isSelected ? 'bg-white' : meta.dot}`} />
                  <span>{meta.label}</span>
                  {isDetected && (
                    <span
                      className={`text-[10px] font-mono ${
                        isSelected ? 'text-white/80' : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    >
                      (auto)
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Semestral Bimesters Picker (explicit user choice: check which bimesters compose the semester) */}
          {activePeriodicity === 'semestral' && (
            <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-violet-900 dark:text-violet-200">
                  Bimestres do semestre:
                </span>
                {ALL_BIMESTERS.map((bim) => {
                  const isChecked = semesterBimesters.includes(bim);
                  return (
                    <label
                      key={bim}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer select-none transition-colors ${
                        isChecked
                          ? 'bg-violet-50 dark:bg-violet-950/50 border-violet-400 dark:border-violet-700 text-violet-900 dark:text-violet-100 font-semibold'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleToggleSemesterBimester(bim)}
                        className="rounded border-violet-300 text-violet-700 focus:ring-violet-500 cursor-pointer"
                      />
                      <span>{bim}</span>
                    </label>
                  );
                })}
              </div>
              {previewBuild.context && (
                <span className="text-[11px] font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                  {previewBuild.context.semestres.length} bimestre(s) &middot; {previewBuild.context.semanas.length}{' '}
                  semanas &middot; {previewBuild.context.aulas.length} aula(s)
                </span>
              )}
            </div>
          )}
        </section>
      )}

      {/* Mobile Active Click-to-Place Sticky Banner */}
      {visualModel && activeBlock && (
        <div className="lg:hidden sticky top-[56px] z-30 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-md text-xs">
          <div className="min-w-0">
            <span className="font-semibold block truncate">
              Toque nas células para inserir: {activeBlock.shortLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveBlock(null)}
            className="px-3 py-1 rounded bg-white/15 dark:bg-black/15 font-semibold text-xs shrink-0 cursor-pointer"
          >
            Concluir
          </button>
        </div>
      )}

      {/* Main 12-Column Visual Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT DECK (4 cols) */}
        <div className="lg:col-span-4 space-y-4">
          {/* 01. Upload Card */}
          <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-zinc-100 dark:border-zinc-800">
              <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                Arquivo do Template
              </h2>
              <span className="text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
                .docx &middot; .xlsx
              </span>
            </div>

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

            {!visualModel ? (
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
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`border border-dashed rounded-md p-6 text-center transition-colors cursor-pointer ${
                  isDraggingFile
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
                    : 'border-zinc-300 dark:border-zinc-700 hover:border-blue-600 dark:hover:border-blue-400 bg-zinc-50/60 dark:bg-zinc-950/40'
                }`}
              >
                {isAnalyzing ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <Loader2 className="w-6 h-6 text-blue-700 dark:text-blue-400 animate-spin" />
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      Analisando estrutura e tipo do plano...
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <div className="w-10 h-10 rounded-md bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                      <FileUp className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Arraste seu arquivo aqui ou clique
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        Word (.docx) ou Excel (.xlsx) até 10 MB
                      </p>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-start justify-between gap-2.5 p-3 rounded-md bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-200 dark:border-zinc-800">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0">
                    {visualModel.fileType === 'docx' ? (
                      <FileText className="w-4 h-4 text-blue-700 dark:text-blue-400" />
                    ) : (
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-950 dark:text-zinc-100 truncate">
                      {visualModel.fileName}
                    </p>
                    <div className="flex items-center flex-wrap gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 font-mono tabular-nums">
                      <span>{visualModel.fileType.toUpperCase()}</span>
                      <span aria-hidden="true">&middot;</span>
                      <span>{formatFileSize(visualModel.fileSize)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 text-[11px] font-semibold rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Trocar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTemplateBuffer(null);
                      setVisualModel(null);
                      setVisualMapping(createEmptyVisualMapping());
                      setHistoryStack([]);
                      setRestoredSavedLabel(null);
                      setActiveBlock(null);
                      setDraggingBlock(null);
                      setLastFillStats(null);
                      setErrorMessage(null);
                      setShowCurriculumDrawer(true);
                      setIsMobilePaletteOpen(false);
                    }}
                    className="p-1.5 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 rounded hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors cursor-pointer"
                    aria-label="Remover template"
                    title="Remover template"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {errorMessage && (
              <div className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMessage}</span>
              </div>
            )}
          </section>

          {/* 02. Desktop Tag Block Palette (on mobile, lives in the slide-up Bottom Sheet) */}
          {visualModel && (
            <div className="hidden lg:block">
              <TagBlockPalette
                activePeriodicity={activePeriodicity}
                visualMapping={visualMapping}
                previewContext={previewBuild.context}
                activeBlock={activeBlock}
                onSelectActiveBlock={setActiveBlock}
                onDragStartBlock={(b) => setDraggingBlock(b)}
                onDragEndBlock={() => setDraggingBlock(null)}
              />
            </div>
          )}

          {/* 03. Collapsible Curriculum DB & Fill Options Drawer */}
          <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCurriculumDrawer((prev) => !prev)}
              className="w-full px-4 py-3 flex items-center justify-between gap-2 text-left hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-blue-700 dark:text-blue-400 shrink-0" />
                  <h2 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                    Banco Curricular e Opções
                  </h2>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 font-mono tabular-nums">
                  {academicYear} &middot; {currentSubjectLabel} &middot; {planGrade} &middot;{' '}
                  {activePeriodicity === 'semestral'
                    ? `${semesterBimesters.length} bim.`
                    : planBimester}{' '}
                  &middot; {selectedCountInView} aula(s)
                </p>
              </div>
              {showCurriculumDrawer ? (
                <ChevronUp className="w-4 h-4 text-zinc-400 shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-zinc-400 shrink-0" />
              )}
            </button>

            {showCurriculumDrawer && (
              <div className="px-4 pb-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-3 text-xs">
                {/* Academic Year Selector */}
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label className="font-medium text-zinc-600 dark:text-zinc-400">
                      Ano letivo / base de aulas
                    </label>
                    <span className="font-mono text-[10px] text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {getBimestreDateRange(planBimester, academicYear)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-md border border-zinc-200/80 dark:border-zinc-800">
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
                </div>

                {/* Segment */}
                <div>
                  <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                    Segmento de ensino
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-md border border-zinc-200/80 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setSelectedSegment('ENSINO FUNDAMENTAL ANOS FINAIS')}
                      className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      Fundamental II
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedSegment('ENSINO MÉDIO')}
                      className={`py-1.5 px-2 rounded text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        selectedSegment === 'ENSINO MÉDIO'
                          ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-zinc-50 shadow-2xs'
                          : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      Ensino Médio
                    </button>
                  </div>
                </div>

                {/* Category */}
                {dataSource === 'oficial' && (
                  <div>
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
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
                              ? 'bg-blue-700 text-white border-blue-700'
                              : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800'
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
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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
                        : subjectsList.map((subj) => (
                            <option key={subj.id} value={subj.id}>
                              {subj.label}
                            </option>
                          ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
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

                {planBimester === '4º Bimestre' && (
                  <div>
                    <label className="block font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Data do SARESP (4º Bimestre)
                    </label>
                    <input
                      type="text"
                      value={sarespDate}
                      onChange={(e) => setSarespDate(e.target.value)}
                      placeholder={academicYear === '2027' ? 'Ex: Novembro/2027 (Calendário SEDUC)' : 'Ex: 25/11/2026 e 26/11/2026'}
                      className={FIELD_INPUT_CLASS}
                    />
                  </div>
                )}

                {/* Formatting Checkboxes */}
                <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
                  <label className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.includeSkillCodes}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({ ...prev, includeSkillCodes: e.target.checked }))
                      }
                      className="rounded border-zinc-300 dark:border-zinc-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                    />
                    <span>Incluir códigos de habilidade (EF / EM)</span>
                  </label>

                  <label className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.includeVerificationActivities}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({
                          ...prev,
                          includeVerificationActivities: e.target.checked,
                        }))
                      }
                      className="rounded border-zinc-300 dark:border-zinc-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                    />
                    <span>Incluir Atividades Verificadoras</span>
                  </label>

                  <label className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={fillPrefs.listStyle === 'bullets'}
                      onChange={(e) =>
                        setFillPrefs((prev) => ({
                          ...prev,
                          listStyle: e.target.checked ? 'bullets' : 'plain',
                        }))
                      }
                      className="rounded border-zinc-300 dark:border-zinc-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                    />
                    <span>Usar marcadores (&bull;) em múltiplos itens</span>
                  </label>
                </div>

                {/* Collapsible Lesson Selector */}
                <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setShowLessonsPicker((prev) => !prev)}
                    className="w-full flex items-center justify-between py-1 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:text-blue-700 dark:hover:text-blue-400 transition-colors cursor-pointer"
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
                          className="text-blue-700 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
                        >
                          Selecionar todas
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeselectAll(availableLessons)}
                          className="text-zinc-500 dark:text-zinc-400 hover:underline font-medium cursor-pointer"
                        >
                          Limpar seleção
                        </button>
                      </div>

                      <div className="max-h-44 overflow-y-auto border border-zinc-200 dark:border-zinc-800 rounded-md divide-y divide-zinc-100 dark:divide-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/40">
                        {availableLessons.map((lesson) => {
                          const key =
                            dataSource === 'oficial'
                              ? `oficial|${lesson.id}`
                              : `upload|${planSubject}|${lesson.rowIdx}`;
                          const isChecked = selectedPlanLessons.has(key);
                          return (
                            <label
                              key={key}
                              className="flex items-start gap-2 px-2.5 py-1.5 text-[11px] hover:bg-zinc-100/70 dark:hover:bg-zinc-800/40 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => onToggleLesson(key)}
                                className="mt-0.5 rounded border-zinc-300 dark:border-zinc-600 text-blue-700 focus:ring-blue-600 cursor-pointer"
                              />
                              <span className="text-zinc-700 dark:text-zinc-300 leading-snug">
                                <strong className="font-mono">{lesson.aula}:</strong> {lesson.titulo}
                              </span>
                            </label>
                          );
                        })}
                        {availableLessons.length === 0 && (
                          <div className="p-3 text-center text-[11px] text-zinc-400">
                            Nenhuma aula encontrada para este filtro.
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* 04. Locally Saved Mappings */}
          {savedMappings.length > 0 && (
            <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  <h2 className="font-display text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    Mapeamentos Salvos
                  </h2>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {savedMappings.length}
                </span>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {savedMappings.map((item) => {
                  const isCurrent = visualModel?.fingerprint === item.fingerprint;
                  const meta = item.periodicity ? PLAN_PERIODICITY_META[item.periodicity] : null;
                  return (
                    <div
                      key={item.fingerprint}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs ${
                        isCurrent
                          ? 'bg-blue-50/60 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800'
                          : 'bg-zinc-50/70 dark:bg-zinc-900/50 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {item.label}
                        </div>
                        <div className="text-[10px] text-zinc-500 dark:text-zinc-400 font-mono truncate flex items-center gap-1.5">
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
                      <button
                        type="button"
                        onClick={() => handleDeleteSavedMapping(item.fingerprint, item.label)}
                        className="p-1 text-zinc-400 hover:text-red-600 dark:hover:text-red-400 rounded transition-colors cursor-pointer shrink-0"
                        title="Excluir mapeamento salvo"
                        aria-label={`Excluir ${item.label}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT STUDIO (8 cols): Visual Interactive Document Canvas + Export Bar */}
        <div className="lg:col-span-8 space-y-4">
          {!visualModel ? (
            <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg p-7 sm:p-10 text-center space-y-6">
              <div className="mx-auto w-12 h-12 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                <FileUp className="w-6 h-6" />
              </div>

              <div className="space-y-1.5 max-w-lg mx-auto">
                <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950 dark:text-zinc-50 tracking-tight">
                  Envie seu modelo para começar
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  O sistema identifica automaticamente se o documento é Semestral, Bimestral, Mensal, Quinzenal, Semanal ou Por Aula, exibe o arquivo na tela e libera blocos coloridos para você combinar em qualquer célula ou parágrafo.
                </p>
              </div>

              {/* 6-Periodicity Color Key */}
              <div className="flex flex-wrap items-center justify-center gap-2 max-w-xl mx-auto">
                {ALL_PLAN_PERIODICITIES.map((p) => {
                  const meta = PLAN_PERIODICITY_META[p];
                  return (
                    <span
                      key={p}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-semibold ${meta.chip} ${meta.chipBorder}`}
                    >
                      <span className={`w-2 h-2 rounded-xs ${meta.dot}`} />
                      {meta.label}
                    </span>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-2xl mx-auto pt-1">
                <div className="p-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-1">
                  <div className="font-mono text-[11px] font-semibold text-blue-700 dark:text-blue-400">
                    01 &middot; Detecção
                  </div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Tipo de plano automático
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Reconhece a periodicidade e pré-mapeia cabeçalho, corpo, tabelas e rodapé.
                  </p>
                </div>

                <div className="p-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-1">
                  <div className="font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                    02 &middot; Múltiplas Tags
                  </div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Combine no mesmo campo
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Adicione mais de uma tag na mesma célula com quebra de linha, traço ou espaço.
                  </p>
                </div>

                <div className="p-3.5 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-1">
                  <div className="font-mono text-[11px] font-semibold text-violet-700 dark:text-violet-400">
                    03 &middot; Download Local
                  </div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    Layout preservado
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Salve o mapa no navegador e baixe o arquivo pronto sem alterar suas formatações.
                  </p>
                </div>
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Enviar meu template</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadStarterForQuickTest('docx')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                  <span>Testar modelo .docx</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadStarterForQuickTest('xlsx')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>Testar modelo .xlsx</span>
                </button>
              </div>
            </section>
          ) : (
            <>
              <div key={`${visualModel.fingerprint}-${visualModel.fileName}`}>
                <VisualTemplateCanvas
                  model={visualModel}
                  mapping={visualMapping}
                  activePeriodicity={activePeriodicity}
                  previewContext={previewBuild.context}
                  draggingBlock={draggingBlock}
                  activeBlock={activeBlock}
                  canUndo={historyStack.length > 0}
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
                  onResetToAuto={handleResetToAuto}
                  onClearAll={handleClearAll}
                  onSaveMapping={handleSaveMapping}
                />
              </div>

              {/* Action & Export Bar */}
              <section className="bg-white dark:bg-[#11141B] border border-zinc-200 dark:border-zinc-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  {previewBuild.error ? (
                    <div className="flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 font-medium">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>{previewBuild.error}</span>
                    </div>
                  ) : lastFillStats ? (
                    <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      <Check className="w-4 h-4 shrink-0" />
                      <span className="font-mono tabular-nums">
                        Gerado com sucesso: {lastFillStats.rowsInserted} linha(s) &middot;{' '}
                        {lastFillStats.tagsReplaced + lastFillStats.headerFieldsFilled} campo(s) preenchido(s)
                      </span>
                    </div>
                  ) : (
                    <div className="text-xs text-zinc-600 dark:text-zinc-400">
                      <strong className="text-zinc-950 dark:text-zinc-100">Pronto para gerar:</strong>{' '}
                      <span className="font-mono tabular-nums">
                        {bindingCounts.total} tag(s) posicionada(s) &middot; Plano {activeMeta.label}
                      </span>
                    </div>
                  )}
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Processamento local e offline no navegador. Nenhum dado sai do seu dispositivo.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleFillAndDownload}
                  disabled={isFilling || !previewBuild.context || bindingCounts.total === 0}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] rounded-md bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isFilling ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Gerando arquivo...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      <span>Baixar Template Preenchido</span>
                    </>
                  )}
                </button>
              </section>
            </>
          )}
        </div>
      </div>

      {/* Mobile Floating Trigger for Tag Block Bottom Sheet (< lg only, sits cleanly above bottom nav) */}
      {visualModel && (
        <div className="lg:hidden fixed bottom-[68px] inset-x-4 z-30 flex items-center justify-center pointer-events-none">
          <div className="pointer-events-auto inline-flex items-center gap-2 bg-zinc-950 dark:bg-zinc-100 text-white dark:text-zinc-950 rounded-lg shadow-xl p-1.5 border border-zinc-800 dark:border-zinc-200">
            <button
              type="button"
              onClick={() => setIsMobilePaletteOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 min-h-[40px] rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <span className={`w-2 h-2 rounded-xs shrink-0 ${activeMeta.dot}`} />
              <Layers className="w-3.5 h-3.5" />
              <span>Blocos ({activeMeta.label})</span>
            </button>
            <span className="w-px h-5 bg-white/20 dark:bg-black/15" />
            <button
              type="button"
              onClick={handleFillAndDownload}
              disabled={isFilling || !previewBuild.context || bindingCounts.total === 0}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-md bg-blue-600 text-white text-xs font-semibold disabled:opacity-45 cursor-pointer whitespace-nowrap"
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
              className="absolute inset-0 bg-zinc-950/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 32, stiffness: 360 }}
              className="relative z-10 bg-white dark:bg-[#11141B] rounded-t-2xl border-t border-zinc-200 dark:border-zinc-800 px-4 pt-3 pb-6 pb-safe shadow-2xl max-h-[82vh] flex flex-col"
            >
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3" />
              <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-zinc-100 dark:border-zinc-800">
                <div>
                  <h3 className="font-display text-sm font-bold text-zinc-950 dark:text-zinc-50">
                    Escolha um bloco para inserir
                  </h3>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Toque no bloco e depois toque nos campos do documento.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobilePaletteOpen(false)}
                  className="p-2 rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                  aria-label="Fechar blocos"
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
                onSelectActiveBlock={(block) => {
                  setActiveBlock(block);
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
