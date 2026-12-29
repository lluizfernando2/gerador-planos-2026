import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Check, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import { AcademicYear, CurriculumItem, MarginSettings, PlanFormat, WeekPlan } from './types';
import GuidedTour from './components/GuidedTour';
import AppLayout, { MainTabId } from './components/AppLayout';
import { WelcomePixModal } from './components/WelcomePixModal';
import { DocumentFrame } from './design-system/DocumentFrame';
import { initAuth, ensureGoogleWorkspaceToken } from './lib/firebase';
import { getWeeksForBimestre } from './lib/documentGenerator';
import { saveToGoogleDocs } from './lib/googleDocsExport';
import buildInfo from './buildInfo.json';
import { normalizeFilter, normalizeBimester } from './features/curriculum/subjectCatalog';
import {
  getAvailableGradesForOfficialSubject,
  getCombinedCurriculumDataByYear,
  getOfficialCurriculumData,
  getImportedCurriculumData,
  hasOfficial2027SubjectData,
  parseExcelCurriculumWorkbook,
} from './features/curriculum/curriculumMappers';
import {
  generateBimesterPlan,
  buildGeminiVerificationPrompt,
  sanitizeTextForAE,
  sanitizeTextForBloom,
} from './features/planning/planGenerator';
import {
  sanitizeHtmlForExport,
  triggerFileDownload,
  buildStandaloneHtmlDocument,
  buildPrintIframeHtml,
  copyLockedTablesForGoogleDocs,
  downloadPlanDocument,
  downloadPlanPdf,
} from './features/documents/exportService';
import {
  CurriculumSelectorPanel,
  CustomWeeksAccordion,
  CustomWeekAllocation,
  AvailableLessonsPanel,
  GeminiAlertModal,
  MarginSettingsModal,
  UpdateInfoModal,
} from './components/planning';
import { TemplateFillerWorkspace } from './components/templates';
import { PdfEditorWorkspace } from './components/pdf/PdfEditorWorkspace';

export { sanitizeTextForAE, sanitizeTextForBloom };

function createEmptyWeeklyAllocations(): Record<number, CustomWeekAllocation> {
  const init: Record<number, CustomWeekAllocation> = {};
  for (let i = 0; i < 12; i++) {
    init[i] = { lessonKeys: [], projectDates: '', projectDescription: '' };
  }
  return init;
}

const DEFAULT_DATES_BY_YEAR: Record<
  AcademicYear,
  { trabalhos: string; avaliacoes: string; saresp: string }
> = {
  '2026': {
    trabalhos: '18 a 22/05/2026',
    avaliacoes: '15 a 19/06/2026',
    saresp: '25/11/2026 e 26/11/2026',
  },
  '2027': {
    trabalhos: '17 a 21/05/2027',
    avaliacoes: '14 a 18/06/2027',
    saresp: 'A definir (Calendário SEDUC 2027)',
  },
};

const CALENDAR_SUMMARY: Record<
  AcademicYear,
  Array<{ bimester: string; range: string; weeks: number; holidays: string }>
> = {
  '2026': [
    { bimester: '1º Bimestre', range: '02/02 a 10/04/2026', weeks: 10, holidays: 'Carnaval 17/02 · Sexta-feira Santa 03/04' },
    { bimester: '2º Bimestre', range: '22/04 a 03/07/2026', weeks: 10, holidays: 'Dia do Trabalho 01/05 · Corpus Christi 04/06' },
    { bimester: '3º Bimestre', range: '24/07 a 02/10/2026', weeks: 10, holidays: 'Independência 07/09' },
    { bimester: '4º Bimestre', range: '05/10 a 18/12/2026', weeks: 11, holidays: 'N. Sra. Aparecida 12/10 · Finados 02/11 · Consciência Negra 20/11' },
  ],
  '2027': [
    { bimester: '1º Bimestre', range: '11/02 a 23/04/2027', weeks: 11, holidays: 'Sexta-feira Santa 26/03 · Tiradentes 21/04' },
    { bimester: '2º Bimestre', range: '26/04 a 06/07/2027', weeks: 11, holidays: 'Dia do Trabalho 01/05 · Corpus Christi 27/05' },
    { bimester: '3º Bimestre', range: '26/07 a 05/10/2027', weeks: 11, holidays: 'Independência 07/09' },
    { bimester: '4º Bimestre', range: '06/10 a 22/12/2027', weeks: 12, holidays: 'N. Sra. Aparecida 12/10 · Finados 02/11 · Proclamação 15/11 · Consciência Negra 20/11' },
  ],
};

export default function App() {
  const [academicYear, setAcademicYearState] = useState<AcademicYear>(() => {
    try {
      return localStorage.getItem('academic_year_selection') === '2026' ? '2026' : '2027';
    } catch {
      return '2027';
    }
  });

  const items = useMemo<CurriculumItem[]>(
    () => getCombinedCurriculumDataByYear(academicYear),
    [academicYear]
  );

  // Navegação principal (3 abas claras) — sem modal bloqueando a abertura!
  const [activeTab, setActiveTab] = useState<MainTabId>('plan-generator');
  const [showCalendarDetails, setShowCalendarDetails] = useState<boolean>(false);
  const [showWelcomePixModal, setShowWelcomePixModal] = useState<boolean>(false);
  const [pendingPdfFile, setPendingPdfFile] = useState<File | null>(null);

  // Estados do gerador de planos
  const [schoolName, setSchoolName] = useState('');
  const [docenteName, setDocenteName] = useState('');
  const [selectedSegment, setSelectedSegment] = useState<'ENSINO FUNDAMENTAL ANOS FINAIS' | 'ENSINO MÉDIO'>(
    'ENSINO FUNDAMENTAL ANOS FINAIS'
  );
  const [subjectCategory, setSubjectCategory] = useState<'FGB' | 'DIVERSIFICADA' | 'ITINERARIOS' | 'TECNICO'>('FGB');

  const [dataSource, setDataSource] = useState<'oficial' | 'upload'>('oficial');
  const [uploadedDb, setUploadedDb] = useState<Record<string, any[][]>>({});
  const [uploadedFileName, setUploadedFileName] = useState('');

  const [planSubject, setPlanSubject] = useState('Língua Portuguesa');
  const [planGrade, setPlanGrade] = useState('6º Ano');
  const [planBimester, setPlanBimester] = useState('1º Bimestre');
  const didMountFiltersRef = useRef(false);

  const [selectedPlanLessons, setSelectedPlanLessons] = useState<Set<string>>(new Set());
  const [orderedSelectedLessons, setOrderedSelectedLessons] = useState<string[]>([]);
  const [planFormat, setPlanFormat] = useState<PlanFormat>('campinas-leste');

  const [marginSettings, setMarginSettings] = useState<MarginSettings>(() => {
    try {
      const saved = localStorage.getItem('a4_margins_config');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore invalid stored margins
    }
    return { top: 1.27, bottom: 1.27, left: 1.27, right: 1.27 };
  });

  useEffect(() => {
    try {
      localStorage.setItem('a4_margins_config', JSON.stringify(marginSettings));
    } catch {
      // ignore storage quota errors
    }
  }, [marginSettings]);

  const [showMarginModal, setShowMarginModal] = useState(false);

  useEffect(() => {
    setOrderedSelectedLessons((prev) => {
      const nextArr = prev.filter((k) => selectedPlanLessons.has(k));
      selectedPlanLessons.forEach((k) => {
        if (!nextArr.includes(k)) {
          nextArr.push(k);
        }
      });
      return nextArr;
    });
  }, [selectedPlanLessons]);

  const [trabalhosDate, setTrabalhosDate] = useState(() => DEFAULT_DATES_BY_YEAR[academicYear].trabalhos);
  const [avaliacoesDate, setAvaliacoesDate] = useState(() => DEFAULT_DATES_BY_YEAR[academicYear].avaliacoes);
  const [sarespDate, setSarespDate] = useState(() => DEFAULT_DATES_BY_YEAR[academicYear].saresp);

  const handleChangeAcademicYear = useCallback(
    (nextYear: AcademicYear) => {
      if (nextYear === academicYear) return;
      try {
        localStorage.setItem('academic_year_selection', nextYear);
      } catch {
        // ignore storage errors
      }
      setAcademicYearState(nextYear);
      setTrabalhosDate(DEFAULT_DATES_BY_YEAR[nextYear].trabalhos);
      setAvaliacoesDate(DEFAULT_DATES_BY_YEAR[nextYear].avaliacoes);
      setSarespDate((prev) =>
        prev === DEFAULT_DATES_BY_YEAR[academicYear].saresp
          ? DEFAULT_DATES_BY_YEAR[nextYear].saresp
          : prev
      );
      setGeneratedDocHtml('');
      setGeneratedWeeks([]);
    },
    [academicYear]
  );

  const [weeklyCustomAllocations, setWeeklyCustomAllocations] = useState<Record<number, CustomWeekAllocation>>(
    createEmptyWeeklyAllocations
  );
  const [openCustomWeekIdx, setOpenCustomWeekIdx] = useState<number | null>(0);

  const toggleLessonInCustomWeek = (weekIdx: number, key: string) => {
    setWeeklyCustomAllocations((prev) => {
      const currentList = prev[weekIdx]?.lessonKeys || [];
      const isPresent = currentList.includes(key);
      const updatedList = isPresent ? currentList.filter((k) => k !== key) : [...currentList, key];

      setSelectedPlanLessons((setPrev) => {
        const next = new Set(setPrev);
        if (isPresent) {
          const existsElsewhere = Object.keys(prev).some((rawIdx) => {
            const w = Number(rawIdx);
            return w !== weekIdx && Boolean(prev[w]?.lessonKeys?.includes(key));
          });
          if (!existsElsewhere) {
            next.delete(key);
          }
        } else {
          next.add(key);
        }
        return next;
      });

      return {
        ...prev,
        [weekIdx]: {
          ...(prev[weekIdx] || { projectDates: '', projectDescription: '' }),
          lessonKeys: updatedList,
        },
      };
    });
  };

  const updateCustomWeekProject = (weekIdx: number, field: 'projectDates' | 'projectDescription', value: string) => {
    setWeeklyCustomAllocations((prev) => ({
      ...prev,
      [weekIdx]: {
        ...(prev[weekIdx] || { lessonKeys: [] }),
        [field]: value,
      },
    }));
  };

  const [generatedDocHtml, setGeneratedDocHtml] = useState<string>('');
  const [showTour, setShowTour] = useState<boolean>(false);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastIsError, setToastIsError] = useState(false);
  const toastTimeoutRef = useRef<number | null>(null);
  const planTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, isError = false) => {
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    setToastMessage(message);
    setToastIsError(isError);
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimeoutRef.current = null;
    }, 4000);
  }, []);

  const [generatedWeeks, setGeneratedWeeks] = useState<WeekPlan[]>([]);
  const [showGeminiAlert, setShowGeminiAlert] = useState(false);

  const COMPILED_BUILD_NUMBER = buildInfo.buildNumber || 95;
  const COMPILED_BUILD_TIMESTAMP = buildInfo.timestamp || new Date().toISOString();

  const [updateCount] = useState<number>(COMPILED_BUILD_NUMBER);
  const [lastUpdateFormatted] = useState<string>(() => {
    try {
      return new Intl.DateTimeFormat('pt-BR', {
        timeZone: 'America/Sao_Paulo',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
        .format(new Date(COMPILED_BUILD_TIMESTAMP))
        .replace(',', ' às');
    } catch {
      return new Date().toLocaleDateString('pt-BR');
    }
  });

  const [showUpdateModal, setShowUpdateModal] = useState(false);

  useEffect(() => {
    const unsubscribe = initAuth();
    return () => {
      unsubscribe();
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
      if (planTimerRef.current !== null) {
        window.clearTimeout(planTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!didMountFiltersRef.current) {
      didMountFiltersRef.current = true;
      return;
    }
    if (dataSource !== 'oficial') return;

    setSubjectCategory('FGB');
    setPlanSubject('Língua Portuguesa');
    setPlanGrade(selectedSegment === 'ENSINO FUNDAMENTAL ANOS FINAIS' ? '6º Ano' : '1ª Série');

    if (!planBimester) {
      setPlanBimester('1º Bimestre');
    }
  }, [dataSource, selectedSegment]);

  useEffect(() => {
    if (dataSource === 'upload' && planSubject && uploadedDb[planSubject]) {
      const sheetRows = uploadedDb[planSubject];
      const uniqueGrades = Array.from(new Set(sheetRows.slice(1).map((r) => String(r[0] || '').trim()))).filter(
        Boolean
      );
      if (uniqueGrades.length > 0) {
        if (!uniqueGrades.includes(planGrade)) {
          setPlanGrade(uniqueGrades[0]);
        }
      } else {
        setPlanGrade('');
      }
    }
  }, [planSubject, dataSource, uploadedDb, planGrade]);

  useEffect(() => {
    if (dataSource === 'oficial' && planSubject) {
      const relevant = getOfficialCurriculumData(selectedSegment, subjectCategory, academicYear).filter(
        (i) => normalizeFilter(i.disciplina) === normalizeFilter(planSubject)
      );
      if (relevant.length > 0) {
        const uniqueGrades = Array.from(new Set(relevant.map((r) => r.ano))).filter(Boolean);
        let currentGrade = planGrade;
        if (uniqueGrades.length > 0 && !uniqueGrades.includes(planGrade)) {
          currentGrade = uniqueGrades[0];
          setPlanGrade(currentGrade);
        }
        const relevantForGrade = relevant.filter((r) => r.ano === currentGrade);
        const uniqueBims = Array.from(new Set(relevantForGrade.map((r) => r.bimestre))).filter(Boolean);
        if (uniqueBims.length > 0 && !uniqueBims.includes(planBimester)) {
          setPlanBimester(uniqueBims[0]);
        }
      }
    }
  }, [planSubject, subjectCategory, selectedSegment, dataSource, academicYear]);

  useEffect(() => {
    if (dataSource === 'upload' && planSubject && planGrade && uploadedDb[planSubject]) {
      const sheetRows = uploadedDb[planSubject];
      const filteredRows = sheetRows.slice(1).filter((r) => String(r[0] || '').trim() === planGrade);
      const uniqueBims = Array.from(new Set(filteredRows.map((r) => String(r[1] || '').trim()))).filter(Boolean);
      if (uniqueBims.length > 0) {
        if (!uniqueBims.includes(planBimester)) {
          setPlanBimester(uniqueBims[0]);
        }
      } else {
        setPlanBimester('4º Bimestre');
      }
    }
  }, [planGrade, planSubject, dataSource, uploadedDb, planBimester]);

  const getAvailableLessons = useCallback((): CurriculumItem[] => {
    if (!planSubject || !planGrade || !planBimester) {
      return [];
    }

    const source =
      dataSource === 'oficial'
        ? getOfficialCurriculumData(selectedSegment, subjectCategory, academicYear)
        : getImportedCurriculumData(planSubject, uploadedDb);

    return source.filter(
      (item) =>
        normalizeFilter(item.disciplina) === normalizeFilter(planSubject) &&
        normalizeFilter(item.ano) === normalizeFilter(planGrade) &&
        normalizeBimester(item.bimestre) === normalizeBimester(planBimester)
    );
  }, [planSubject, planGrade, planBimester, dataSource, selectedSegment, subjectCategory, uploadedDb, academicYear]);

  const isMissing2027Subject =
    dataSource === 'oficial' &&
    academicYear === '2027' &&
    !hasOfficial2027SubjectData(selectedSegment, subjectCategory, planSubject);

  const availableGrades2027 =
    dataSource === 'oficial' && academicYear === '2027' && !isMissing2027Subject
      ? getAvailableGradesForOfficialSubject(selectedSegment, subjectCategory, planSubject, '2027')
      : [];

  useEffect(() => {
    if (isMissing2027Subject) {
      setGeneratedDocHtml('');
      setGeneratedWeeks([]);
    }
  }, [isMissing2027Subject]);

  useEffect(() => {
    const available = getAvailableLessons();
    setSelectedPlanLessons(() => {
      const next = new Set<string>();
      available.forEach((l) => {
        const key = dataSource === 'oficial' ? `oficial|${l.id}` : `upload|${planSubject}|${l.rowIdx}`;
        next.add(key);
      });
      return next;
    });

    setWeeklyCustomAllocations(createEmptyWeeklyAllocations);
  }, [getAvailableLessons, dataSource, planSubject, items]);

  const togglePlanLesson = (key: string) => {
    setSelectedPlanLessons((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
        setWeeklyCustomAllocations((cPrev) => {
          const updated = { ...cPrev };
          Object.keys(updated).forEach((rawIdx) => {
            const w = Number(rawIdx);
            if (updated[w]?.lessonKeys?.includes(key)) {
              updated[w] = {
                ...updated[w],
                lessonKeys: updated[w].lessonKeys.filter((k) => k !== key),
              };
            }
          });
          return updated;
        });
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const selectAllPlanLessons = (lessons: CurriculumItem[]) => {
    setSelectedPlanLessons((prev) => {
      const next = new Set(prev);
      lessons.forEach((l) => {
        const key = dataSource === 'oficial' ? `oficial|${l.id}` : `upload|${planSubject}|${l.rowIdx}`;
        next.add(key);
      });
      return next;
    });
  };

  const deselectAllPlanLessons = (lessons: CurriculumItem[]) => {
    setSelectedPlanLessons((prev) => {
      const next = new Set(prev);
      lessons.forEach((l) => {
        const key = dataSource === 'oficial' ? `oficial|${l.id}` : `upload|${planSubject}|${l.rowIdx}`;
        next.delete(key);
      });
      setWeeklyCustomAllocations((cPrev) => {
        const updated = { ...cPrev };
        lessons.forEach((l) => {
          const key = dataSource === 'oficial' ? `oficial|${l.id}` : `upload|${planSubject}|${l.rowIdx}`;
          Object.keys(updated).forEach((rawIdx) => {
            const w = Number(rawIdx);
            if (updated[w]?.lessonKeys?.includes(key)) {
              updated[w] = {
                ...updated[w],
                lessonKeys: updated[w].lessonKeys.filter((k) => k !== key),
              };
            }
          });
        });
        return updated;
      });
      return next;
    });
  };

  const handleExcelUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadedFileName(file.name);
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const buffer = evt?.target?.result as ArrayBuffer;
        const db = parseExcelCurriculumWorkbook(buffer, file.size);

        setUploadedDb(db);
        setDataSource('upload');

        const sheets = Object.keys(db);
        if (sheets.length > 0) {
          setPlanSubject(sheets[0]);
          const sheetRows = db[sheets[0]];
          const uniqueGrades = Array.from(new Set(sheetRows.slice(1).map((r) => String(r[0] || '').trim()))).filter(
            Boolean
          );
          if (uniqueGrades.length > 0) {
            setPlanGrade(uniqueGrades[0]);
            const filteredRows = sheetRows.slice(1).filter((r) => String(r[0] || '').trim() === uniqueGrades[0]);
            const uniqueBims = Array.from(new Set(filteredRows.map((r) => String(r[1] || '').trim()))).filter(Boolean);
            const b4 = uniqueBims.find((b) => b.includes('4') || b.toLowerCase().includes('quarto'));
            setPlanBimester(b4 || uniqueBims[0] || '4º Bimestre');
          } else {
            setPlanGrade('');
            setPlanBimester('4º Bimestre');
          }
        }
        showToast('Planilha de escopo carregada com sucesso.');
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Erro ao ler o arquivo Excel.';
        showToast(message, true);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleGeneratePlan = () => {
    setIsGeneratingPlan(true);
    if (planTimerRef.current !== null) {
      window.clearTimeout(planTimerRef.current);
    }

    planTimerRef.current = window.setTimeout(() => {
      try {
        const { docHtml, fullWeeks } = generateBimesterPlan({
          dataSource,
          orderedSelectedLessons,
          planSubject,
          planGrade,
          planBimester,
          planFormat,
          uploadedDb,
          weeklyCustomAllocations,
          items,
          schoolName,
          docenteName,
          selectedSegment,
          trabalhosDate,
          avaliacoesDate,
          sarespDate,
          academicYear,
        });
        setGeneratedDocHtml(docHtml);
        setGeneratedWeeks(fullWeeks);
        showToast('Plano de ensino gerado com sucesso.');
      } catch (err: unknown) {
        console.error('Plan generation failed:', err);
        const msg = err instanceof Error ? err.message : 'Erro ao gerar o plano.';
        showToast(msg, true);
      } finally {
        setIsGeneratingPlan(false);
        planTimerRef.current = null;
      }
    }, 350);
  };

  const handleOpenGeminiPrompt = (verificadoraLesson: any) => {
    const promptText = buildGeminiVerificationPrompt(verificadoraLesson, planSubject, planGrade, planBimester);

    navigator.clipboard
      .writeText(promptText)
      .then(() => {
        showToast('Instrução copiada com sucesso.');
        setShowGeminiAlert(true);
      })
      .catch((err) => {
        console.error('Failed to copy', err);
        showToast('Erro ao copiar o texto automático.', true);
      });
  };

  const handleCopy = async () => {
    if (!generatedDocHtml) {
      showToast('Gere um plano primeiro.', true);
      return;
    }
    try {
      await copyLockedTablesForGoogleDocs(generatedDocHtml, marginSettings);
      showToast('Tabelas copiadas para colar no Google Docs.');
    } catch {
      showToast('Erro ao copiar.', true);
    }
  };

  const handleDownloadHtml = () => {
    if (!generatedDocHtml) {
      showToast('Gere um plano primeiro.', true);
      return;
    }
    const cleanDocHtml = sanitizeHtmlForExport(generatedDocHtml);
    const fullHtml = buildStandaloneHtmlDocument(cleanDocHtml, planFormat, academicYear);
    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    triggerFileDownload(blob, `Plano_Ensino_${academicYear}_${planFormat}.html`);
    showToast('Arquivo HTML baixado.');
  };

  const handleDownloadDoc = async () => {
    if (!generatedDocHtml && (!generatedWeeks || generatedWeeks.length === 0)) {
      showToast('Gere um plano primeiro.', true);
      return;
    }

    showToast('Preparando arquivo Word (.docx)…');
    const downloadedExt = await downloadPlanDocument({
      escola: schoolName || 'E.E. Unidade Escolar',
      docente: docenteName || 'Docente',
      segmento: selectedSegment || 'Ensino Fundamental Anos Finais',
      componente: planSubject || 'Componente Curricular',
      serie: planGrade || 'Ano/Série',
      bimestre: planBimester || 'Bimestre',
      semanas: generatedWeeks,
      trabalhosDate,
      avaliacoesDate,
      academicYear,
      format: planFormat,
      margins: marginSettings,
    });

    if (downloadedExt === 'docx') {
      showToast('Arquivo Word (.docx) baixado com sucesso.');
    } else {
      showToast('Arquivo compatível com Word (.doc) baixado.');
    }
  };

  const handleDownloadPdf = async () => {
    if (!generatedDocHtml && (!generatedWeeks || generatedWeeks.length === 0)) {
      showToast('Gere um plano primeiro.', true);
      return;
    }
    setIsExportingPdf(true);
    try {
      const pages = await downloadPlanPdf({
        escola: schoolName || 'E.E. Unidade Escolar',
        docente: docenteName || 'Docente',
        segmento: selectedSegment || 'Ensino Fundamental Anos Finais',
        componente: planSubject || 'Componente Curricular',
        serie: planGrade || 'Ano/Série',
        bimestre: planBimester || 'Bimestre',
        semanas: generatedWeeks,
        trabalhosDate,
        avaliacoesDate,
        academicYear,
        format: planFormat,
        margins: marginSettings,
      });
      showToast(`Arquivo PDF baixado com sucesso (${pages} página(s)).`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Erro ao gerar o PDF.';
      showToast(msg, true);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleSaveGoogleDocs = async () => {
    if (!generatedDocHtml) {
      showToast('Gere um plano primeiro.', true);
      return;
    }
    try {
      showToast('Conectando ao Google Docs…');
      const workspaceToken = await ensureGoogleWorkspaceToken();
      if (!workspaceToken) {
        throw new Error('Faça login com o Google para salvar direto no Google Docs.');
      }
      const docTitle = `Plano de Ensino ${academicYear} - ${planSubject || 'Curriculo'} - ${planGrade || ''} - ${planBimester || ''}`;
      const docUrl = await saveToGoogleDocs(docTitle, generatedDocHtml, workspaceToken);
      const opened = window.open(docUrl, '_blank', 'noopener,noreferrer');
      if (opened) {
        showToast('Documento salvo no Google Docs.');
      } else {
        showToast(`Salvo no Google Docs: ${docUrl}`);
      }
    } catch (error: unknown) {
      console.error('[handleSaveGoogleDocs] Error:', error);
      const msg = error instanceof Error ? error.message : String(error);
      showToast(`Erro ao salvar no Google Docs: ${msg}`, true);
    }
  };

  const handlePrintPdf = () => {
    if (!generatedDocHtml) {
      showToast('Gere um plano primeiro.', true);
      return;
    }
    const cleanDocHtml = sanitizeHtmlForExport(generatedDocHtml);
    const printableHtml = buildPrintIframeHtml(cleanDocHtml, planFormat, marginSettings);
    try {
      const printFrame = document.createElement('iframe');
      printFrame.style.visibility = 'hidden';
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.onload = () => {
        window.setTimeout(() => {
          try {
            printFrame.contentWindow?.focus();
            printFrame.contentWindow?.print();
          } catch {
            window.print();
          }
          window.setTimeout(() => {
            if (document.body.contains(printFrame)) {
              document.body.removeChild(printFrame);
            }
          }, 1000);
        }, 250);
      };
      printFrame.srcdoc = printableHtml;
      document.body.appendChild(printFrame);
    } catch {
      window.print();
    }
  };

  const availableLessons = getAvailableLessons();
  const weeksCount = getWeeksForBimestre(planBimester, academicYear).length;

  return (
    <MotionConfig reducedMotion="user">
      <AppLayout
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onShowPixModal={() => setShowWelcomePixModal(true)}
        onShowUpdateModal={() => setShowUpdateModal(true)}
        selectedBimester={planBimester}
        weeksCount={weeksCount}
        academicYear={academicYear}
      >
        {activeTab === 'template-filler' ? (
          <TemplateFillerWorkspace
            academicYear={academicYear}
            setAcademicYear={handleChangeAcademicYear}
            selectedSegment={selectedSegment}
            setSelectedSegment={setSelectedSegment}
            subjectCategory={subjectCategory}
            setSubjectCategory={setSubjectCategory}
            dataSource={dataSource}
            setDataSource={setDataSource}
            uploadedDb={uploadedDb}
            uploadedFileName={uploadedFileName}
            onExcelUpload={handleExcelUpload}
            planSubject={planSubject}
            setPlanSubject={setPlanSubject}
            planGrade={planGrade}
            setPlanGrade={setPlanGrade}
            planBimester={planBimester}
            setPlanBimester={setPlanBimester}
            schoolName={schoolName}
            setSchoolName={setSchoolName}
            docenteName={docenteName}
            setDocenteName={setDocenteName}
            sarespDate={sarespDate}
            setSarespDate={setSarespDate}
            trabalhosDate={trabalhosDate}
            setTrabalhosDate={setTrabalhosDate}
            avaliacoesDate={avaliacoesDate}
            setAvaliacoesDate={setAvaliacoesDate}
            items={items}
            availableLessons={availableLessons}
            selectedPlanLessons={selectedPlanLessons}
            orderedSelectedLessons={orderedSelectedLessons}
            onSelectAll={selectAllPlanLessons}
            onDeselectAll={deselectAllPlanLessons}
            onToggleLesson={togglePlanLesson}
            onOpenPdfFile={(file) => {
              setPendingPdfFile(file);
              setActiveTab('pdf-editor');
            }}
            onNotify={showToast}
          />
        ) : activeTab === 'pdf-editor' ? (
          <PdfEditorWorkspace
            academicYear={academicYear}
            selectedSegment={selectedSegment}
            subjectCategory={subjectCategory}
            dataSource={dataSource}
            uploadedDb={uploadedDb}
            planSubject={planSubject}
            planGrade={planGrade}
            planBimester={planBimester}
            schoolName={schoolName}
            docenteName={docenteName}
            trabalhosDate={trabalhosDate}
            avaliacoesDate={avaliacoesDate}
            sarespDate={sarespDate}
            items={items}
            availableLessons={availableLessons}
            orderedSelectedLessons={orderedSelectedLessons}
            marginSettings={marginSettings}
            pendingPdfFile={pendingPdfFile}
            onConsumePendingPdfFile={() => setPendingPdfFile(null)}
            onNotify={showToast}
          />
        ) : (
          <div className="space-y-6">
            <div className="space-y-1.5">
              <h1 className="ui-page-title">Plano de ensino</h1>
              <p className="ui-body max-w-[65ch]">
                Escolha a disciplina, a série e o bimestre ao lado, confira as aulas e clique em <strong>Gerar plano de ensino</strong> para baixar em Word, baixar em PDF ou imprimir.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Coluna esquerda: Filtros, identificação e aulas */}
              <div className="lg:col-span-5 xl:col-span-4 min-w-0 space-y-5 text-left">
                <CurriculumSelectorPanel
                  academicYear={academicYear}
                  setAcademicYear={handleChangeAcademicYear}
                  planFormat={planFormat}
                  setPlanFormat={setPlanFormat}
                  selectedSegment={selectedSegment}
                  setSelectedSegment={setSelectedSegment}
                  subjectCategory={subjectCategory}
                  setSubjectCategory={setSubjectCategory}
                  dataSource={dataSource}
                  setDataSource={setDataSource}
                  uploadedDb={uploadedDb}
                  uploadedFileName={uploadedFileName}
                  onExcelUpload={handleExcelUpload}
                  planSubject={planSubject}
                  setPlanSubject={setPlanSubject}
                  planGrade={planGrade}
                  setPlanGrade={setPlanGrade}
                  planBimester={planBimester}
                  setPlanBimester={setPlanBimester}
                  schoolName={schoolName}
                  setSchoolName={setSchoolName}
                  docenteName={docenteName}
                  setDocenteName={setDocenteName}
                  sarespDate={sarespDate}
                  setSarespDate={setSarespDate}
                  showCalendarDetails={showCalendarDetails}
                  setShowCalendarDetails={setShowCalendarDetails}
                />

                {planFormat === 'campinas-leste-custom' && (
                  <CustomWeeksAccordion
                    academicYear={academicYear}
                    planBimester={planBimester}
                    planSubject={planSubject}
                    dataSource={dataSource}
                    availableLessons={availableLessons}
                    weeklyCustomAllocations={weeklyCustomAllocations}
                    openCustomWeekIdx={openCustomWeekIdx}
                    setOpenCustomWeekIdx={setOpenCustomWeekIdx}
                    onToggleLessonInCustomWeek={toggleLessonInCustomWeek}
                    onUpdateCustomWeekProject={updateCustomWeekProject}
                  />
                )}

                <AvailableLessonsPanel
                  academicYear={academicYear}
                  dataSource={dataSource}
                  selectedSegment={selectedSegment}
                  subjectCategory={subjectCategory}
                  planSubject={planSubject}
                  planGrade={planGrade}
                  planBimester={planBimester}
                  lessons={availableLessons}
                  selectedPlanLessons={selectedPlanLessons}
                  isGeneratingPlan={isGeneratingPlan}
                  onSelectAll={selectAllPlanLessons}
                  onDeselectAll={deselectAllPlanLessons}
                  onToggleLesson={togglePlanLesson}
                  onGeneratePlan={handleGeneratePlan}
                  onSwitchTo2026={() => handleChangeAcademicYear('2026')}
                  onSwitchToUpload={() => setDataSource('upload')}
                />
              </div>

              {/* Coluna direita: Pré-visualização A4 ou instruções alinhadas ao topo */}
              <div className="lg:col-span-7 xl:col-span-8 min-w-0 flex flex-col">
                {isGeneratingPlan ? (
                  <div className="ui-panel p-12 flex flex-col items-center justify-center gap-3 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-[var(--accent)]" />
                    <p className="text-[20px] font-semibold text-[var(--ink-primary)]">
                      Montando o seu plano de ensino…
                    </p>
                    <p className="text-[16px] text-[var(--ink-muted)] max-w-md tabular-nums">
                      Distribuindo {orderedSelectedLessons.length} aula(s) em {weeksCount} semanas do calendário {academicYear}.
                    </p>
                  </div>
                ) : generatedDocHtml ? (
                  <DocumentFrame
                    htmlContent={generatedDocHtml}
                    marginSettings={marginSettings}
                    planFormat={planFormat}
                    isExportingPdf={isExportingPdf}
                    onOpenMargins={() => setShowMarginModal(true)}
                    onCopy={handleCopy}
                    onDownloadDoc={handleDownloadDoc}
                    onDownloadPdf={handleDownloadPdf}
                    onDownloadHtml={handleDownloadHtml}
                    onPrintPdf={handlePrintPdf}
                    onSaveGoogleDocs={handleSaveGoogleDocs}
                    onWeekTriggerClick={(weekIdx) => {
                      const week = generatedWeeks[weekIdx];
                      if (week) {
                        const verificadora = week.lessons?.find((l: any) => l.num === 999);
                        handleOpenGeminiPrompt(verificadora || { previousLessons: week.lessons || [] });
                      }
                    }}
                  />
                ) : (
                  <section className="ui-panel p-6 sm:p-8 space-y-8">
                    {isMissing2027Subject ? (
                      <div className="space-y-4">
                        <h2 className="ui-panel-title">
                          {planSubject} ainda não está disponível na base 2027
                        </h2>
                        <p className="ui-body max-w-[65ch]">
                          O material oficial desta disciplina ainda será integrado. Enquanto isso, você pode montar o plano usando a base de 2026 ou importar uma planilha própria.
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <button
                            type="button"
                            onClick={() => handleChangeAcademicYear('2026')}
                            className="ui-btn ui-btn-primary"
                          >
                            Usar base de 2026
                          </button>
                          <button
                            type="button"
                            onClick={() => setDataSource('upload')}
                            className="ui-btn ui-btn-secondary"
                          >
                            Importar planilha
                          </button>
                        </div>
                      </div>
                    ) : availableGrades2027.length > 0 && availableLessons.length === 0 ? (
                      <div className="space-y-3">
                        <h2 className="ui-panel-title">
                          {planSubject} não tem aulas para {planGrade} em 2027
                        </h2>
                        <p className="ui-body max-w-[65ch]">
                          O material oficial de 2027 desta disciplina cobre apenas:{' '}
                          <strong className="font-semibold text-[var(--ink-primary)]">
                            {availableGrades2027.join(', ')}
                          </strong>
                          .
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <h2 className="ui-panel-title">Pronto para gerar o plano em A4</h2>
                        <p className="ui-body max-w-[65ch]">
                          Confira a disciplina, a série e as aulas na coluna ao lado e clique em{' '}
                          <strong className="font-semibold text-[var(--ink-primary)]">
                            Gerar plano de ensino
                          </strong>
                          . O documento terá <span className="tabular-nums font-semibold">{weeksCount}</span>{' '}
                          semanas e aparecerá aqui pronto para baixar em Word, baixar em PDF ou imprimir.
                        </p>

                        <div className="pt-1">
                          <button
                            type="button"
                            onClick={handleGeneratePlan}
                            disabled={availableLessons.length === 0 || selectedPlanLessons.size === 0}
                            className="ui-btn ui-btn-primary w-full sm:w-auto min-h-[52px] px-6"
                          >
                            Gerar plano de {planSubject} ({planGrade})
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="pt-6 border-t border-[var(--border-subtle)] space-y-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-[20px] font-semibold text-[var(--ink-primary)]">
                          Calendário letivo {academicYear}
                        </h3>
                        <span className="text-[14px] font-semibold text-[var(--ink-muted)]">
                          SEDUC-SP
                        </span>
                      </div>

                      <dl className="divide-y divide-[var(--border-subtle)] text-[16px]">
                        {CALENDAR_SUMMARY[academicYear].map((row) => {
                          const isCurrentBim = row.bimester === planBimester;
                          return (
                            <div
                              key={row.bimester}
                              className={`grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-2 py-3.5 px-3 rounded-lg ${
                                isCurrentBim
                                  ? 'bg-[var(--accent-soft)] text-[var(--ink-primary)]'
                                  : 'text-[var(--ink-secondary)]'
                              }`}
                            >
                              <dt className="font-semibold">{row.bimester}</dt>
                              <dd className="space-y-1">
                                <span className="tabular-nums font-medium">
                                  {row.range} · {row.weeks} semanas
                                </span>
                                <span className="block text-[14px] text-[var(--ink-muted)]">
                                  {row.holidays}
                                </span>
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                  </section>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Rodapé limpo */}
        <footer className="w-full border-t border-[var(--border-subtle)] mt-14 pt-6 pb-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-[14px] text-[var(--ink-muted)]">
            <p className="text-center sm:text-left">
              Currículo Priorizado · Planejamento docente offline ({academicYear})
            </p>
            <p className="text-center sm:text-right tabular-nums">
              Currículo Paulista · SEDUC-SP · Versão #{updateCount}
            </p>
          </div>
        </footer>

        {/* Notificação toast legível */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              role="status"
              aria-live="polite"
              initial={{ opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.18 }}
              className={`fixed bottom-24 md:bottom-6 right-4 md:right-6 z-50 flex items-center gap-3 px-5 py-3.5 rounded-xl shadow-2xl text-[16px] font-semibold border max-w-md ${
                toastIsError
                  ? 'bg-[var(--pdf-soft)] border-[var(--pdf-border)] text-[var(--pdf-strong)]'
                  : 'bg-[var(--ink-primary)] border-transparent text-[var(--bg-card)]'
              }`}
            >
              {toastIsError ? (
                <AlertCircle className="h-5 w-5 text-[var(--pdf)] shrink-0" />
              ) : (
                <Check className="h-5 w-5 text-[var(--success)] shrink-0" />
              )}
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        <GeminiAlertModal isOpen={showGeminiAlert} onClose={() => setShowGeminiAlert(false)} />

        <MarginSettingsModal
          isOpen={showMarginModal}
          marginSettings={marginSettings}
          onChangeMargins={setMarginSettings}
          onClose={() => setShowMarginModal(false)}
        />

        <UpdateInfoModal
          isOpen={showUpdateModal}
          updateCount={updateCount}
          lastUpdateFormatted={lastUpdateFormatted}
          onClose={() => setShowUpdateModal(false)}
        />

        <GuidedTour
          isOpen={showTour}
          onClose={() => setShowTour(false)}
          onNavigateToTab={(tab) => setActiveTab(tab)}
        />

        <WelcomePixModal isOpen={showWelcomePixModal} onClose={() => setShowWelcomePixModal(false)} />
      </AppLayout>
    </MotionConfig>
  );
}
