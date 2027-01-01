import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Plus, Repeat, Search, Sparkles, X } from 'lucide-react';
import {
  DRAGGABLE_BLOCKS,
  DraggableBlockDef,
  findColumnBlockDef,
  findScalarBlockDef,
  getDatasetForPeriodicity,
  getScalarBindingFields,
  interpolateInlineTags,
  PLAN_PERIODICITY_META,
  PlanPeriodicity,
  resolveColumnCellBindingValue,
  resolveScalarCellText,
  TemplateColumnKey,
  TemplatePlanContext,
  TemplateScalarKey,
  VisualColumnCellBinding,
  VisualDocxBlock,
  VisualDocxSection,
  VisualDocxTable,
  VisualMappingState,
  VisualScalarBinding,
  VisualTemplateModel,
  VisualXlsxCell,
} from '../../features/templates';
import { SelectedTemplateTarget } from './TemplateCellInspector';

export interface TemplatePageViewProps {
  model: VisualTemplateModel;
  mapping: VisualMappingState;
  activePeriodicity: PlanPeriodicity;
  previewContext: TemplatePlanContext | null;
  selectedTarget: SelectedTemplateTarget | null;
  activeBlock: DraggableBlockDef | null;
  zoomPct: number;
  activeSheetIdx: number;
  onChangeSheetIdx: (idx: number) => void;
  onSelectTarget: (target: SelectedTemplateTarget | null) => void;
  onDropScalar: (address: string, fieldKey: TemplateScalarKey) => void;
  onDropTableColumn: (
    tableId: string,
    rowIndex: number,
    colIndex: number,
    colKey: TemplateColumnKey,
    recommendedRowMode?: PlanPeriodicity
  ) => void;
  onRemoveScalarTag: (address: string, tagIndex: number) => void;
  onRemoveTableColumnTag: (tableId: string, colIndex: number, keyIndex: number) => void;
  onOpenFullInspector?: () => void;
  onClearActiveBlock?: () => void;
}

interface PopoverAnchorState {
  target: SelectedTemplateTarget;
  rect: {
    top: number;
    left: number;
    bottom: number;
    right: number;
    width: number;
    height: number;
  };
}

const POPOVER_ID_SUGGESTIONS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'escola', label: 'Nome da escola' },
  { key: 'docente', label: 'Professor(a)' },
  { key: 'disciplina', label: 'Disciplina' },
  { key: 'serie', label: 'Ano / Série' },
  { key: 'bimestre', label: 'Bimestre' },
  { key: 'ano_letivo', label: 'Ano letivo' },
  { key: 'periodo_letivo', label: 'Período de datas' },
  { key: 'data_geracao', label: 'Data atual' },
];

const POPOVER_SUMMARY_SUGGESTIONS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'resumo_conteudos', label: 'Conteúdos do bimestre' },
  { key: 'resumo_habilidades', label: 'Habilidades do bimestre' },
  { key: 'resumo_objetivos', label: 'Objetivos do bimestre' },
  { key: 'resumo_estrategias', label: 'Estratégias do bimestre' },
  { key: 'resumo_avaliacoes', label: 'Avaliações do bimestre' },
  { key: 'data_trabalhos', label: 'Data de trabalhos' },
  { key: 'data_avaliacoes', label: 'Data de avaliações' },
  { key: 'data_saresp', label: 'Data SARESP' },
];

const POPOVER_SEMESTER_SUGGESTIONS: { key: TemplateScalarKey; label: string }[] = [
  { key: 'semestre', label: 'Semestre' },
  { key: 'bimestres_incluidos', label: 'Bimestres marcados' },
  { key: 'resumo_semestral', label: 'Síntese semestral' },
];

interface DetectedSpot {
  kind: 'scalar' | 'table';
  badge: string;
  anchorId: string;
  address: string;
  label: string;
  previewText: string;
  target: SelectedTemplateTarget;
}

const MAX_PREVIEW_ROWS = 14;
const MAX_VISIBLE_SPOTS = 10;
const PT_TO_PX = 96 / 72;

const DEFAULT_PAGE_LAYOUT = {
  widthPt: 595.28,
  heightPt: 841.89,
  marginTopPt: 56.7,
  marginRightPt: 56.7,
  marginBottomPt: 56.7,
  marginLeftPt: 56.7,
};

function isDarkHexColor(hex?: string): boolean {
  if (!hex || !/^#[0-9a-fA-F]{6}$/.test(hex)) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.52;
}

function truncatePreview(text: string, maxLen = 72): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function formatScalarFieldsLabel(binding: VisualScalarBinding): string {
  const fields = getScalarBindingFields(binding);
  return fields.map((key) => findScalarBlockDef(key).label).join(' + ');
}

function formatColumnKeysLabel(
  colBinding: VisualColumnCellBinding,
  rowMode: PlanPeriodicity
): string {
  return colBinding.keys
    .filter((k) => k !== 'ignore')
    .map((k) => findColumnBlockDef(k, rowMode).label)
    .join(' + ');
}

function splitResolvedLabelPrefix(
  baseText: string,
  resolvedText: string,
  binding: VisualScalarBinding
): { prefix: string | null; value: string } {
  if (binding.insertMode === 'replace' || baseText.includes('{{')) {
    return { prefix: null, value: resolvedText };
  }
  const trimmed = baseText.trim();
  const colonIdx = trimmed.indexOf(':');
  if (colonIdx > 0 && colonIdx <= 48) {
    const labelPart = trimmed.slice(0, colonIdx).trim();
    const expectedStart = `${labelPart}: `;
    if (resolvedText.startsWith(expectedStart)) {
      return {
        prefix: expectedStart,
        value: resolvedText.slice(expectedStart.length),
      };
    }
  }
  if (trimmed && !trimmed.includes(':') && resolvedText.startsWith(`${trimmed}: `)) {
    const expectedStart = `${trimmed}: `;
    return {
      prefix: expectedStart,
      value: resolvedText.slice(expectedStart.length),
    };
  }
  return { prefix: null, value: resolvedText };
}

function hasActiveTableColumns(colBindings: Record<number, VisualColumnCellBinding>): boolean {
  return Object.values(colBindings).some((cb) => cb.keys.some((k) => k !== 'ignore'));
}

export function TemplatePageView({
  model,
  mapping,
  activePeriodicity,
  previewContext,
  selectedTarget,
  activeBlock,
  zoomPct,
  activeSheetIdx,
  onChangeSheetIdx,
  onSelectTarget,
  onDropScalar,
  onDropTableColumn,
  onRemoveScalarTag,
  onRemoveTableColumnTag,
  onOpenFullInspector,
  onClearActiveBlock,
}: TemplatePageViewProps) {
  const [displayMode, setDisplayMode] = useState<'data' | 'labels'>('data');
  const [flashedAnchorId, setFlashedAnchorId] = useState<string | null>(null);
  const [showAllSpots, setShowAllSpots] = useState(false);
  const [viewportWidth, setViewportWidth] = useState(820);
  const [popoverState, setPopoverState] = useState<PopoverAnchorState | null>(null);
  const [popoverSearch, setPopoverSearch] = useState('');

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const nextWidth = el.clientWidth;
      if (nextWidth > 0) setViewportWidth(nextWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedTarget) {
      setPopoverState(null);
      setPopoverSearch('');
    }
  }, [selectedTarget]);

  useEffect(() => {
    if (!popoverState) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverState(null);
      }
    };
    const handleMouseDown = (e: MouseEvent) => {
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl) return;
      if (popoverRef.current?.contains(targetEl)) return;
      if (targetEl.closest('[data-tpl-field="true"]')) return;
      if (targetEl.closest('[data-tpl-spot-btn="true"]')) return;
      setPopoverState(null);
    };
    const handleReposition = () => {
      setPopoverState((prev) => {
        if (!prev) return null;
        const container = viewportRef.current;
        if (!container) return prev;
        const fieldEls = container.querySelectorAll('[data-tpl-addr]');
        let match: Element | null = null;
        fieldEls.forEach((el) => {
          if (!match && el.getAttribute('data-tpl-addr') === prev.target.address) {
            match = el;
          }
        });
        if (!match) return prev;
        const r = (match as HTMLElement).getBoundingClientRect();
        return {
          target: prev.target,
          rect: {
            top: r.top,
            left: r.left,
            bottom: r.bottom,
            right: r.right,
            width: r.width,
            height: r.height,
          },
        };
      });
    };
    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('scroll', handleReposition, true);
    window.addEventListener('resize', handleReposition);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('scroll', handleReposition, true);
      window.removeEventListener('resize', handleReposition);
    };
  }, [popoverState]);

  const textOverrides = mapping.textOverrides || {};
  const hasOverrideAt = (address: string): boolean =>
    Object.prototype.hasOwnProperty.call(textOverrides, address);
  const getEffectiveText = (address: string, originalText: string): string =>
    hasOverrideAt(address) ? textOverrides[address] : originalText;

  const yearLabel = previewContext?.scalars.ano_letivo || '2027';
  const safeSheetIdx = useMemo(() => {
    const sheets = model.xlsxSheets || [];
    if (sheets.length === 0) return 0;
    return Math.min(activeSheetIdx, sheets.length - 1);
  }, [model.xlsxSheets, activeSheetIdx]);

  const xlsxUsedBounds = useMemo(() => {
    const sheet = model.xlsxSheets?.[safeSheetIdx];
    if (!sheet) return { maxRow: 0, maxCol: 0 };
    const tb = mapping.tableBindings[sheet.tableId];
    let maxRow = 6;
    let maxCol = Math.min(sheet.colCount, 4);

    if (tb && hasActiveTableColumns(tb.columnBindings)) {
      maxRow = Math.max(maxRow, tb.templateRowIndex);
      Object.keys(tb.columnBindings).forEach((colStr) => {
        const cNum = Number(colStr);
        if (Number.isFinite(cNum) && cNum > maxCol) maxCol = cNum;
      });
    }

    sheet.rows.forEach((rowCells, rIdx) => {
      rowCells.forEach((cell, cIdx) => {
        const hasContent = Boolean(
          cell.text.trim() ||
            hasOverrideAt(cell.address) ||
            mapping.scalarBindings[cell.address]
        );
        if (hasContent && !cell.isMergedSlave) {
          maxRow = Math.max(maxRow, rIdx + cell.rowSpan);
          maxCol = Math.max(maxCol, cIdx + cell.colSpan);
        }
      });
    });

    const paddedRow = Math.min(sheet.rowCount, maxRow + 1);
    return {
      maxRow: Math.min(sheet.rowCount, Math.max(1, paddedRow)),
      maxCol: Math.min(sheet.colCount, Math.max(1, maxCol)),
    };
  }, [model.xlsxSheets, safeSheetIdx, mapping]);

  const { spots, spotByAddress, spotByTableId, scalarCount, tableCount } = useMemo(() => {
    const collected: DetectedSpot[] = [];
    const byAddr = new Map<string, DetectedSpot>();
    const byTbl = new Map<string, DetectedSpot>();
    let scalarNum = 1;
    let tableNum = 1;

    const addScalarSpot = (
      address: string,
      originalText: string,
      locationLabel: string,
      binding: VisualScalarBinding,
      tableId?: string,
      rowIndex?: number,
      colIndex?: number
    ) => {
      const effective = getEffectiveText(address, originalText);
      const resolved = previewContext
        ? resolveScalarCellText(effective, binding, previewContext)
        : '';
      const spot: DetectedSpot = {
        kind: 'scalar',
        badge: String(scalarNum++),
        anchorId: `spot-scalar-${address}`,
        address,
        label: formatScalarFieldsLabel(binding),
        previewText: resolved
          ? truncatePreview(resolved, 64)
          : 'Aguardando seleção de aulas',
        target: {
          address,
          locationLabel,
          originalText,
          tableId,
          rowIndex,
          colIndex,
        },
      };
      collected.push(spot);
      byAddr.set(address, spot);
    };

    const visitDocxBlocks = (blocks: VisualDocxBlock[], sectionName: string) => {
      blocks.forEach((block) => {
        if (block.kind === 'paragraph') {
          const binding = mapping.scalarBindings[block.address];
          if (binding) {
            addScalarSpot(
              block.address,
              block.text,
              `${sectionName} · Linha ${block.paragraphIndex + 1}`,
              binding
            );
          }
          return;
        }

        const tb = mapping.tableBindings[block.tableId];
        const hasRepeating = Boolean(tb && hasActiveTableColumns(tb.columnBindings));

        if (hasRepeating && tb) {
          const meta = PLAN_PERIODICITY_META[tb.rowMode];
          const dataset = previewContext
            ? getDatasetForPeriodicity(previewContext, tb.rowMode)
            : [];
          const tplRow = block.rows[tb.templateRowIndex];
          const firstBoundEntry = tplRow?.cells.find(
            (c) => !c.isMergedSlave && tb.columnBindings[c.colIndex]?.keys.some((k) => k !== 'ignore')
          );
          const fallbackCell = tplRow?.cells.find((c) => !c.isMergedSlave);
          const chosenCell = firstBoundEntry || fallbackCell;
          const activeColsCount = Object.values(tb.columnBindings).filter((cb) =>
            cb.keys.some((k) => k !== 'ignore')
          ).length;

          if (chosenCell) {
            const spot: DetectedSpot = {
              kind: 'table',
              badge: `T${tableNum++}`,
              anchorId: `spot-table-${block.tableId}`,
              address: chosenCell.address,
              label: `Tabela ${block.tableIndex + 1} (${meta.label})`,
              previewText: previewContext
                ? `${dataset.length} ${meta.unitLabel} em ${activeColsCount} coluna(s)`
                : `${activeColsCount} coluna(s) configurada(s)`,
              target: {
                address: chosenCell.address,
                locationLabel: `${sectionName} · Tabela ${block.tableIndex + 1} (Linha ${chosenCell.rowIndex + 1}, Coluna ${chosenCell.colIndex + 1})`,
                originalText: chosenCell.text,
                tableId: block.tableId,
                rowIndex: chosenCell.rowIndex,
                colIndex: chosenCell.colIndex,
              },
            };
            collected.push(spot);
            byTbl.set(block.tableId, spot);
          }
        }

        block.rows.forEach((row) => {
          if (hasRepeating && tb && row.rowIndex === tb.templateRowIndex) return;
          row.cells.forEach((cell) => {
            if (cell.isMergedSlave) return;
            const binding = mapping.scalarBindings[cell.address];
            if (binding) {
              addScalarSpot(
                cell.address,
                cell.text,
                `${sectionName} · Tabela ${block.tableIndex + 1} (Linha ${cell.rowIndex + 1}, Coluna ${cell.colIndex + 1})`,
                binding,
                block.tableId,
                cell.rowIndex,
                cell.colIndex
              );
            }
          });
        });
      });
    };

    if (model.fileType === 'docx') {
      (model.docxHeaders || []).forEach((sec) =>
        visitDocxBlocks(sec.blocks, sec.label || 'Cabeçalho')
      );
      visitDocxBlocks(model.docxBlocks || [], 'Corpo');
      (model.docxFooters || []).forEach((sec) =>
        visitDocxBlocks(sec.blocks, sec.label || 'Rodapé')
      );
    } else {
      const sheet = model.xlsxSheets?.[safeSheetIdx];
      if (sheet) {
        const tb = mapping.tableBindings[sheet.tableId];
        const hasRepeating = Boolean(tb && hasActiveTableColumns(tb.columnBindings));

        for (let rIdx = 0; rIdx < xlsxUsedBounds.maxRow; rIdx++) {
          const rowNum = rIdx + 1;
          const rowCells = sheet.rows[rIdx];
          if (!rowCells) continue;

          if (hasRepeating && tb && rowNum === tb.templateRowIndex) {
            const meta = PLAN_PERIODICITY_META[tb.rowMode];
            const dataset = previewContext
              ? getDatasetForPeriodicity(previewContext, tb.rowMode)
              : [];
            const firstBound = rowCells.find(
              (c) => !c.isMergedSlave && tb.columnBindings[c.col]?.keys.some((k) => k !== 'ignore')
            );
            const chosenCell = firstBound || rowCells.find((c) => !c.isMergedSlave);
            const activeColsCount = Object.values(tb.columnBindings).filter((cb) =>
              cb.keys.some((k) => k !== 'ignore')
            ).length;

            if (chosenCell) {
              const spot: DetectedSpot = {
                kind: 'table',
                badge: `T${tableNum++}`,
                anchorId: `spot-table-${sheet.tableId}`,
                address: chosenCell.address,
                label: `Tabela da aba "${sheet.sheetName}" (${meta.label})`,
                previewText: previewContext
                  ? `${dataset.length} ${meta.unitLabel} em ${activeColsCount} coluna(s)`
                  : `${activeColsCount} coluna(s) configurada(s)`,
                target: {
                  address: chosenCell.address,
                  locationLabel: `Aba "${sheet.sheetName}" · Célula ${chosenCell.colLetter}${chosenCell.row}`,
                  originalText: chosenCell.text,
                  tableId: sheet.tableId,
                  rowIndex: chosenCell.row,
                  colIndex: chosenCell.col,
                },
              };
              collected.push(spot);
              byTbl.set(sheet.tableId, spot);
            }
            continue;
          }

          for (let cIdx = 0; cIdx < xlsxUsedBounds.maxCol; cIdx++) {
            const cell = rowCells[cIdx];
            if (!cell || cell.isMergedSlave) continue;
            const binding = mapping.scalarBindings[cell.address];
            if (binding) {
              addScalarSpot(
                cell.address,
                cell.text,
                `Aba "${sheet.sheetName}" · Célula ${cell.colLetter}${cell.row}`,
                binding,
                sheet.tableId,
                cell.row,
                cell.col
              );
            }
          }
        }
      }
    }

    return {
      spots: collected,
      spotByAddress: byAddr,
      spotByTableId: byTbl,
      scalarCount: scalarNum - 1,
      tableCount: tableNum - 1,
    };
  }, [model, mapping, previewContext, safeSheetIdx, xlsxUsedBounds]);

  const handleJumpToSpot = (spot: DetectedSpot) => {
    const container = viewportRef.current;
    let targetEl: HTMLElement | null = null;
    if (container) {
      const anchors = container.querySelectorAll('[data-tpl-anchor]');
      anchors.forEach((el) => {
        if (!targetEl && el.getAttribute('data-tpl-anchor') === spot.anchorId) {
          targetEl = el as HTMLElement;
        }
      });
      if (targetEl) {
        (targetEl as HTMLElement).scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashedAnchorId(spot.anchorId);
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedAnchorId(null);
    }, 1600);
    onSelectTarget(spot.target);
    window.setTimeout(() => {
      const freshContainer = viewportRef.current;
      let match: HTMLElement | null = null;
      if (freshContainer) {
        freshContainer.querySelectorAll('[data-tpl-addr]').forEach((el) => {
          if (!match && el.getAttribute('data-tpl-addr') === spot.target.address) {
            match = el as HTMLElement;
          }
        });
      }
      const elForRect = match || targetEl;
      if (elForRect) {
        const r = (elForRect as HTMLElement).getBoundingClientRect();
        setPopoverSearch('');
        setPopoverState({
          target: spot.target,
          rect: {
            top: r.top,
            left: r.left,
            bottom: r.bottom,
            right: r.right,
            width: r.width,
            height: r.height,
          },
        });
      }
    }, 180);
  };

  const handleTargetClick = (
    target: SelectedTemplateTarget,
    e?: React.MouseEvent<HTMLElement>
  ) => {
    const rectObj = e
      ? e.currentTarget.getBoundingClientRect()
      : null;
    const isSame = selectedTarget?.address === target.address;
    if (activeBlock) {
      if (
        activeBlock.kind === 'column' &&
        target.tableId !== undefined &&
        target.rowIndex !== undefined &&
        target.colIndex !== undefined
      ) {
        onDropTableColumn(
          target.tableId,
          target.rowIndex,
          target.colIndex,
          activeBlock.key as TemplateColumnKey,
          activeBlock.recommendedRowMode || activePeriodicity
        );
      } else if (activeBlock.kind === 'scalar') {
        onDropScalar(target.address, activeBlock.key as TemplateScalarKey);
      }
      onClearActiveBlock?.();
      onSelectTarget(target);
      if (rectObj) {
        setPopoverSearch('');
        setPopoverState({
          target,
          rect: {
            top: rectObj.top,
            left: rectObj.left,
            bottom: rectObj.bottom,
            right: rectObj.right,
            width: rectObj.width,
            height: rectObj.height,
          },
        });
      }
      return;
    }
    if (isSame && popoverState) {
      setPopoverState(null);
      onSelectTarget(null);
      return;
    }
    onSelectTarget(target);
    if (rectObj) {
      setPopoverSearch('');
      setPopoverState({
        target,
        rect: {
          top: rectObj.top,
          left: rectObj.left,
          bottom: rectObj.bottom,
          right: rectObj.right,
          width: rectObj.width,
          height: rectObj.height,
        },
      });
    }
  };

  const renderScalarContent = (
    effectiveText: string,
    binding: VisualScalarBinding,
    spot?: DetectedSpot
  ) => {
    const fieldsLabel = formatScalarFieldsLabel(binding);
    const resolved = previewContext
      ? resolveScalarCellText(effectiveText, binding, previewContext)
      : '';
    const split = resolved
      ? splitResolvedLabelPrefix(effectiveText, resolved, binding)
      : { prefix: null, value: '' };

    return (
      <span className="inline-block w-full">
        {displayMode === 'data' && previewContext && resolved ? (
          <span className="whitespace-pre-line">
            {split.prefix && (
              <span className="text-slate-900 font-semibold">{split.prefix}</span>
            )}
            <span className="text-[#1E3A8A] font-medium">{split.value}</span>
          </span>
        ) : (
          <span className="inline-flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-[#1E3A8A] leading-snug">
            {spot && (
              <span className="sr-only">Campo {spot.badge}: </span>
            )}
            <span className="px-1.5 py-0.5 rounded bg-blue-100 border border-blue-300">
              {fieldsLabel}
            </span>
          </span>
        )}
      </span>
    );
  };

  const renderBadge = (badge: string, kind: 'scalar' | 'table') => (
    <span
      className={`inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 text-[13px] font-bold leading-none tabular-nums shadow-xs select-none ${
        kind === 'table'
          ? 'rounded-full bg-[#15803D] text-white'
          : 'rounded-full bg-[#1D4ED8] text-white'
      }`}
    >
      {badge}
    </span>
  );

  const renderDocxTableBlock = (block: VisualDocxTable, sectionName: string) => {
    const tb = mapping.tableBindings[block.tableId];
    const hasRepeating = Boolean(tb && hasActiveTableColumns(tb.columnBindings));
    const tableSpot = spotByTableId.get(block.tableId);
    const meta = hasRepeating && tb ? PLAN_PERIODICITY_META[tb.rowMode] : null;
    const dataset =
      hasRepeating && tb && previewContext ? getDatasetForPeriodicity(previewContext, tb.rowMode) : [];
    const isTableFlashed = Boolean(tableSpot && flashedAnchorId === tableSpot.anchorId);

    const totalGridWidthPt =
      block.colWidthsPt && block.colWidthsPt.length > 0
        ? block.colWidthsPt.reduce((sum, w) => sum + w, 0)
        : 0;

    return (
      <div key={block.tableId} className="my-2.5">
        {hasRepeating && tb && meta && (
          <div
            data-tpl-anchor={tableSpot?.anchorId}
            className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-t-md border border-b-0 border-emerald-500 bg-emerald-50 text-emerald-950 text-[13px] leading-snug ${
              isTableFlashed ? 'ring-4 ring-emerald-400/70' : ''
            }`}
          >
            <div className="flex items-center gap-2 font-semibold min-w-0">
              {tableSpot && renderBadge(tableSpot.badge, 'table')}
              <Repeat className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Tabela preenchida automaticamente com{' '}
                <strong className="tabular-nums">{dataset.length}</strong> {meta.unitLabel} do
                Currículo {yearLabel}
              </span>
            </div>
            <span className="text-[13px] text-emerald-800 font-medium">
              Clique em uma coluna para ajustar
            </span>
          </div>
        )}

        <table
          className={`w-full border-collapse ${
            totalGridWidthPt > 0 ? 'table-fixed' : 'table-auto'
          } ${
            hasRepeating
              ? `border-2 border-emerald-500 ${isTableFlashed ? 'ring-4 ring-emerald-400/60' : ''}`
              : 'border border-slate-400'
          }`}
          style={{ fontSize: '10pt', lineHeight: 1.35 }}
        >
          {totalGridWidthPt > 0 && block.colWidthsPt && (
            <colgroup>
              {block.colWidthsPt.map((w, idx) => (
                <col key={`${block.tableId}-col-${idx}`} style={{ width: `${(w / totalGridWidthPt) * 100}%` }} />
              ))}
            </colgroup>
          )}
          <tbody>
            {block.rows.map((row) => {
              const isRepeatingRow = hasRepeating && tb && row.rowIndex === tb.templateRowIndex;

              if (isRepeatingRow && tb) {
                if (displayMode === 'data' && previewContext && dataset.length > 0) {
                  const visibleRows = dataset.slice(0, MAX_PREVIEW_ROWS);
                  const hiddenCount = Math.max(0, dataset.length - visibleRows.length);
                  const totalCols = row.cells
                    .filter((c) => !c.isMergedSlave)
                    .reduce((sum, c) => sum + c.colSpan, 0);

                  return (
                    <React.Fragment key={`${block.tableId}-data-rows-${row.rowIndex}`}>
                      {visibleRows.map((dataRow, rOffset) => (
                        <tr
                          key={`${block.tableId}-dr-${rOffset}`}
                          className={rOffset % 2 === 0 ? 'bg-emerald-50/45' : 'bg-white'}
                        >
                          {row.cells.map((cell) => {
                            if (cell.isMergedSlave) return null;
                            const colBinding = tb.columnBindings[cell.colIndex];
                            const hasCol = Boolean(
                              colBinding && colBinding.keys.some((k) => k !== 'ignore')
                            );
                            const valueText = hasCol
                              ? resolveColumnCellBindingValue(colBinding, dataRow)
                              : interpolateInlineTags(
                                  getEffectiveText(cell.address, cell.text),
                                  previewContext
                                );
                            const isSelected = selectedTarget?.address === cell.address;
                            const cellTarget: SelectedTemplateTarget = {
                              address: cell.address,
                              locationLabel: `${sectionName} · Tabela ${block.tableIndex + 1} (Linha ${tb.templateRowIndex + 1}, Coluna ${cell.colIndex + 1})`,
                              originalText: cell.text,
                              tableId: block.tableId,
                              rowIndex: tb.templateRowIndex,
                              colIndex: cell.colIndex,
                            };

                            return (
                              <td
                                key={`${cell.address}-dr-${rOffset}`}
                                colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                                data-tpl-field="true"
                                data-tpl-addr={cell.address}
                                onClick={(e) => handleTargetClick(cellTarget, e)}
                                className={`border border-slate-400 px-2 py-1.5 align-top whitespace-pre-line break-words cursor-pointer transition-colors ${
                                  isSelected
                                    ? 'template-field-blink bg-blue-100'
                                    : 'hover:bg-emerald-100/70'
                                } ${
                                  cell.align === 'center'
                                    ? 'text-center'
                                    : cell.align === 'right'
                                    ? 'text-right'
                                    : 'text-left'
                                } ${hasCol ? 'text-[#1E3A8A]' : 'text-slate-800'}`}
                              >
                                {valueText || <span className="text-slate-400">-</span>}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                      {hiddenCount > 0 && (
                        <tr className="bg-emerald-50/70">
                          <td
                            colSpan={totalCols || 1}
                            className="border border-slate-400 px-3 py-2 text-center text-[13px] font-medium text-emerald-950 tabular-nums"
                          >
                            + {hiddenCount} linha(s) restante(s) serão incluídas no arquivo final
                            baixado.
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                }

                // 'labels' mode or missing previewContext: show column labels in template row
                return (
                  <tr key={`${block.tableId}-tpl-labels-${row.rowIndex}`} className="bg-emerald-50">
                    {row.cells.map((cell) => {
                      if (cell.isMergedSlave) return null;
                      const colBinding = tb.columnBindings[cell.colIndex];
                      const hasCol = Boolean(
                        colBinding && colBinding.keys.some((k) => k !== 'ignore')
                      );
                      const isSelected = selectedTarget?.address === cell.address;
                      const cellTarget: SelectedTemplateTarget = {
                        address: cell.address,
                        locationLabel: `${sectionName} · Tabela ${block.tableIndex + 1} (Linha ${tb.templateRowIndex + 1}, Coluna ${cell.colIndex + 1})`,
                        originalText: cell.text,
                        tableId: block.tableId,
                        rowIndex: tb.templateRowIndex,
                        colIndex: cell.colIndex,
                      };

                      return (
                        <td
                          key={cell.address}
                          colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                          data-tpl-field="true"
                          data-tpl-addr={cell.address}
                          onClick={(e) => handleTargetClick(cellTarget, e)}
                          className={`group relative border border-emerald-400 px-2 py-2 align-top cursor-pointer transition-colors ${
                            isSelected
                              ? 'template-field-blink bg-blue-100'
                              : 'hover:bg-emerald-100'
                          }`}
                        >
                          {hasCol && colBinding ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-400 text-emerald-950 text-[13px] font-semibold leading-snug">
                              {formatColumnKeysLabel(colBinding, tb.rowMode)}
                            </span>
                          ) : (
                            <span className="text-[13px] text-slate-600">
                              {getEffectiveText(cell.address, cell.text) || (
                                <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 text-[#1D4ED8] font-semibold">
                                  <Plus className="w-3.5 h-3.5" /> Escolher
                                </span>
                              )}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              }

              return (
                <tr key={`${block.tableId}-r-${row.rowIndex}`}>
                  {row.cells.map((cell) => {
                    if (cell.isMergedSlave) return null;
                    const scalarBinding = mapping.scalarBindings[cell.address];
                    const spot = spotByAddress.get(cell.address);
                    const effectiveText = getEffectiveText(cell.address, cell.text);
                    const isSelected = selectedTarget?.address === cell.address;
                    const isFlashed = Boolean(spot && flashedAnchorId === spot.anchorId);
                    const isDarkBg = !scalarBinding && !isSelected && isDarkHexColor(cell.fillHex);
                    const displayStaticText = previewContext
                      ? interpolateInlineTags(effectiveText, previewContext)
                      : effectiveText;
                    const cellTarget: SelectedTemplateTarget = {
                      address: cell.address,
                      locationLabel: `${sectionName} · Tabela ${block.tableIndex + 1} (Linha ${cell.rowIndex + 1}, Coluna ${cell.colIndex + 1})`,
                      originalText: cell.text,
                      tableId: block.tableId,
                      rowIndex: cell.rowIndex,
                      colIndex: cell.colIndex,
                    };

                    return (
                      <td
                        key={cell.address}
                        data-tpl-anchor={spot?.anchorId}
                        data-tpl-field="true"
                        data-tpl-addr={cell.address}
                        colSpan={cell.colSpan > 1 ? cell.colSpan : undefined}
                        rowSpan={cell.rowSpan && cell.rowSpan > 1 ? cell.rowSpan : undefined}
                        style={
                          cell.fillHex && !scalarBinding && !isSelected
                            ? { backgroundColor: cell.fillHex }
                            : undefined
                        }
                        onClick={(e) => handleTargetClick(cellTarget, e)}
                        className={`group relative border border-slate-400 px-2 py-1.5 align-top break-words cursor-pointer transition-colors ${
                          isSelected
                            ? 'template-field-blink bg-blue-100'
                            : isFlashed
                            ? 'bg-amber-100 ring-4 ring-inset ring-[#1D4ED8]'
                            : scalarBinding
                            ? 'bg-amber-50/90 ring-2 ring-inset ring-amber-400 hover:bg-amber-100/90'
                            : 'hover:bg-blue-50/40'
                        } ${
                          cell.align === 'center'
                            ? 'text-center'
                            : cell.align === 'right'
                            ? 'text-right'
                            : 'text-left'
                        } ${cell.isBold ? 'font-bold' : ''} ${
                          isDarkBg ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {spot && (
                          <span className="absolute -top-2.5 -right-2 z-10 pointer-events-none">
                            {renderBadge(spot.badge, 'scalar')}
                          </span>
                        )}

                        {scalarBinding ? (
                          <div className={spot ? 'pr-4' : ''}>
                            {renderScalarContent(effectiveText, scalarBinding, spot)}
                          </div>
                        ) : displayStaticText ? (
                          <span className="whitespace-pre-line">{displayStaticText}</span>
                        ) : (
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center justify-center w-full text-[13px] font-semibold text-[#1D4ED8] min-h-[18px]">
                            <Plus className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const renderDocxBlock = (block: VisualDocxBlock, sectionName: string) => {
    if (block.kind === 'table') {
      return renderDocxTableBlock(block, sectionName);
    }

    const scalarBinding = mapping.scalarBindings[block.address];
    const spot = spotByAddress.get(block.address);
    const effectiveText = getEffectiveText(block.address, block.text);
    const isSelected = selectedTarget?.address === block.address;
    const isFlashed = Boolean(spot && flashedAnchorId === spot.anchorId);
    const isBlank = !effectiveText.trim();
    const displayStaticText = previewContext
      ? interpolateInlineTags(effectiveText, previewContext)
      : effectiveText;
    const pTarget: SelectedTemplateTarget = {
      address: block.address,
      locationLabel: `${sectionName} · Linha ${block.paragraphIndex + 1}`,
      originalText: block.text,
    };

    const alignClass =
      block.align === 'center'
        ? 'text-center'
        : block.align === 'right'
        ? 'text-right'
        : 'text-left';

    if (isBlank && !scalarBinding && !isSelected) {
      return (
        <div
          key={block.address}
          data-tpl-field="true"
          data-tpl-addr={block.address}
          onClick={(e) => handleTargetClick(pTarget, e)}
          title="Clique para inserir um dado nesta linha"
          className="group min-h-[16px] px-2 py-0.5 rounded border border-transparent hover:border-dashed hover:border-[#1D4ED8] hover:bg-blue-50/50 cursor-pointer transition-colors flex items-center"
        >
          <span className="opacity-0 group-hover:opacity-100 transition-opacity text-[13px] font-semibold text-[#1D4ED8] inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Inserir dado
          </span>
        </div>
      );
    }

    return (
      <div
        key={block.address}
        data-tpl-anchor={spot?.anchorId}
        data-tpl-field="true"
        data-tpl-addr={block.address}
        onClick={(e) => handleTargetClick(pTarget, e)}
        style={{ fontSize: '11pt', lineHeight: 1.45 }}
        className={`group relative rounded px-2.5 py-1.5 cursor-pointer transition-colors ${alignClass} ${
          block.isBold ? 'font-bold' : ''
        } ${
          isSelected
            ? 'template-field-blink bg-blue-100 border-2 border-[#1D4ED8]'
            : isFlashed
            ? 'bg-amber-100 border-2 border-[#1D4ED8] ring-4 ring-blue-300/70'
            : scalarBinding
            ? 'bg-amber-50/90 border-2 border-amber-400 hover:bg-amber-100/90'
            : 'border border-transparent hover:border-blue-300 hover:bg-blue-50/35 text-slate-900'
        }`}
      >
        {spot && (
          <span className="absolute -top-2.5 -right-2 z-10 pointer-events-none">
            {renderBadge(spot.badge, 'scalar')}
          </span>
        )}
        {scalarBinding ? (
          renderScalarContent(effectiveText, scalarBinding, spot)
        ) : (
          <span className="whitespace-pre-line">{displayStaticText}</span>
        )}
      </div>
    );
  };

  const renderDocxSections = (sections: VisualDocxSection[] | undefined, zone: 'header' | 'footer') => {
    if (!sections || sections.length === 0) return null;
    return (
      <div
        className={
          zone === 'header'
            ? 'pb-3 mb-3 border-b border-dashed border-slate-300 space-y-1.5'
            : 'pt-3 mt-4 border-t border-dashed border-slate-300 space-y-1.5'
        }
      >
        {sections.map((sec) => (
          <div key={sec.partPath} className="space-y-1.5">
            {sec.blocks.map((b) =>
              renderDocxBlock(b, sec.label || (zone === 'header' ? 'Cabeçalho' : 'Rodapé'))
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderDocxPage = () => {
    const blocks = model.docxBlocks || [];
    const hasHeaders = Boolean(model.docxHeaders && model.docxHeaders.length > 0);
    const hasFooters = Boolean(model.docxFooters && model.docxFooters.length > 0);

    if (blocks.length === 0 && !hasHeaders && !hasFooters) {
      return (
        <div className="py-12 text-center text-[16px] text-[var(--ink-secondary)]">
          Nenhum parágrafo ou tabela detectável foi encontrado neste documento .docx.
        </div>
      );
    }

    const layout = model.docxPageLayout || DEFAULT_PAGE_LAYOUT;
    const pageWidthPx = Math.round(layout.widthPt * PT_TO_PX);
    const pageHeightPx = Math.round(layout.heightPt * PT_TO_PX);
    const padTopPx = Math.round(layout.marginTopPt * PT_TO_PX);
    const padRightPx = Math.round(layout.marginRightPt * PT_TO_PX);
    const padBottomPx = Math.round(layout.marginBottomPt * PT_TO_PX);
    const padLeftPx = Math.round(layout.marginLeftPt * PT_TO_PX);

    const availableW = Math.max(260, viewportWidth - 48);
    const fitScale = Math.max(0.6, Math.min(1, availableW / pageWidthPx));
    const effectiveZoom = Number((fitScale * (zoomPct / 100)).toFixed(3));

    return (
      <div
        className="paper-scope bg-white text-slate-900 atelier-paper-sheet mx-auto rounded-[2px] border border-slate-300"
        style={{
          width: `${pageWidthPx}px`,
          minHeight: `${pageHeightPx}px`,
          paddingTop: `${padTopPx}px`,
          paddingRight: `${padRightPx}px`,
          paddingBottom: `${padBottomPx}px`,
          paddingLeft: `${padLeftPx}px`,
          zoom: effectiveZoom,
          fontFamily: 'Calibri, Arial, "Liberation Sans", sans-serif',
        }}
      >
        {renderDocxSections(model.docxHeaders, 'header')}
        <div className="space-y-1.5">{blocks.map((b) => renderDocxBlock(b, 'Corpo'))}</div>
        {renderDocxSections(model.docxFooters, 'footer')}
      </div>
    );
  };

  const renderXlsxPage = () => {
    const sheets = model.xlsxSheets || [];
    if (sheets.length === 0) {
      return (
        <div className="py-12 text-center text-[16px] text-[var(--ink-secondary)]">
          Nenhuma aba encontrada nesta planilha.
        </div>
      );
    }

    const sheet = sheets[safeSheetIdx];
    const tb = mapping.tableBindings[sheet.tableId];
    const hasRepeating = Boolean(tb && hasActiveTableColumns(tb.columnBindings));
    const tableSpot = spotByTableId.get(sheet.tableId);
    const meta = hasRepeating && tb ? PLAN_PERIODICITY_META[tb.rowMode] : null;
    const dataset =
      hasRepeating && tb && previewContext ? getDatasetForPeriodicity(previewContext, tb.rowMode) : [];
    const isTableFlashed = Boolean(tableSpot && flashedAnchorId === tableSpot.anchorId);

    const visibleColCount = xlsxUsedBounds.maxCol;
    const visibleColWidths = Array.from({ length: visibleColCount }, (_, idx) => {
      const charW = sheet.colWidths?.[idx] || 14;
      return Math.max(14, Math.min(48, charW));
    });
    const totalChars = visibleColWidths.reduce((sum, w) => sum + w, 0);
    const pageWidthPx = Math.max(680, Math.min(1180, Math.round(totalChars * 7.6) + 48));

    const availableW = Math.max(260, viewportWidth - 48);
    const fitScale = Math.max(0.6, Math.min(1, availableW / pageWidthPx));
    const effectiveZoom = Number((fitScale * (zoomPct / 100)).toFixed(3));

    const visibleRowIndices = Array.from({ length: xlsxUsedBounds.maxRow }, (_, idx) => idx);

    return (
      <div
        className="paper-scope bg-white text-slate-900 atelier-paper-sheet mx-auto rounded-[2px] border border-slate-300 p-6"
        style={{
          width: `${pageWidthPx}px`,
          zoom: effectiveZoom,
          fontFamily: 'Calibri, Arial, "Liberation Sans", sans-serif',
        }}
      >
        <table
          className="w-full border-collapse table-fixed border border-slate-400"
          style={{ fontSize: '10pt', lineHeight: 1.35 }}
        >
          <colgroup>
            {visibleColWidths.map((w, idx) => (
              <col
                key={`${sheet.tableId}-w-${idx}`}
                style={{ width: `${(w / Math.max(1, totalChars)) * 100}%` }}
              />
            ))}
          </colgroup>
          <tbody>
            {visibleRowIndices.map((rIdx) => {
              const excelRowNum = rIdx + 1;
              const rowCells = sheet.rows[rIdx] || [];
              const isRepeatingRow = hasRepeating && tb && excelRowNum === tb.templateRowIndex;

              if (isRepeatingRow && tb && meta) {
                const sliceCells = rowCells.slice(0, visibleColCount);
                const visibleDataRows =
                  displayMode === 'data' && previewContext && dataset.length > 0
                    ? dataset.slice(0, MAX_PREVIEW_ROWS)
                    : [];
                const hiddenCount =
                  displayMode === 'data' && previewContext
                    ? Math.max(0, dataset.length - visibleDataRows.length)
                    : 0;

                return (
                  <React.Fragment key={`${sheet.tableId}-rep-${excelRowNum}`}>
                    <tr>
                      <td
                        colSpan={visibleColCount}
                        data-tpl-anchor={tableSpot?.anchorId}
                        className={`border-2 border-b-0 border-emerald-500 bg-emerald-50 px-3 py-2 text-[13px] text-emerald-950 ${
                          isTableFlashed ? 'ring-4 ring-emerald-400/70' : ''
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 font-semibold">
                            {tableSpot && renderBadge(tableSpot.badge, 'table')}
                            <Repeat className="w-4 h-4 text-emerald-700 shrink-0" />
                            <span>
                              Tabela preenchida automaticamente com{' '}
                              <strong className="tabular-nums">{dataset.length}</strong>{' '}
                              {meta.unitLabel} do Currículo {yearLabel}
                            </span>
                          </span>
                          <span className="text-[13px] font-medium text-emerald-800">
                            Clique em uma coluna para ajustar
                          </span>
                        </div>
                      </td>
                    </tr>

                    {displayMode === 'data' && previewContext && visibleDataRows.length > 0 ? (
                      <>
                        {visibleDataRows.map((dataRow, dIdx) => (
                          <tr
                            key={`${sheet.tableId}-d-${dIdx}`}
                            className={dIdx % 2 === 0 ? 'bg-emerald-50/45' : 'bg-white'}
                          >
                            {sliceCells.map((cell) => {
                              if (cell.isMergedSlave) return null;
                              const maxAllowedSpan = visibleColCount - (cell.col - 1);
                              const colSpan = Math.min(cell.colSpan, maxAllowedSpan);
                              const colBinding = tb.columnBindings[cell.col];
                              const hasCol = Boolean(
                                colBinding && colBinding.keys.some((k) => k !== 'ignore')
                              );
                              const val = hasCol
                                ? resolveColumnCellBindingValue(colBinding, dataRow)
                                : interpolateInlineTags(
                                    getEffectiveText(cell.address, cell.text),
                                    previewContext
                                  );
                              const isSelected = selectedTarget?.address === cell.address;
                              const cellTarget: SelectedTemplateTarget = {
                                address: cell.address,
                                locationLabel: `Aba "${sheet.sheetName}" · Célula ${cell.colLetter}${cell.row}`,
                                originalText: cell.text,
                                tableId: sheet.tableId,
                                rowIndex: cell.row,
                                colIndex: cell.col,
                              };

                              return (
                                <td
                                  key={`${cell.address}-d-${dIdx}`}
                                  colSpan={colSpan > 1 ? colSpan : undefined}
                                  data-tpl-field="true"
                                  data-tpl-addr={cell.address}
                                  onClick={(e) => handleTargetClick(cellTarget, e)}
                                  className={`border border-slate-400 px-2 py-1.5 align-top whitespace-pre-line break-words cursor-pointer transition-colors ${
                                    isSelected
                                      ? 'template-field-blink bg-blue-100'
                                      : 'hover:bg-emerald-100/70'
                                  } ${
                                    cell.align === 'center'
                                      ? 'text-center'
                                      : cell.align === 'right'
                                      ? 'text-right'
                                      : 'text-left'
                                  } ${hasCol ? 'text-[#1E3A8A]' : 'text-slate-800'}`}
                                >
                                  {val || <span className="text-slate-400">-</span>}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                        {hiddenCount > 0 && (
                          <tr className="bg-emerald-50/70">
                            <td
                              colSpan={visibleColCount}
                              className="border-2 border-t border-emerald-500 px-3 py-2 text-center text-[13px] font-medium text-emerald-950 tabular-nums"
                            >
                              + {hiddenCount} linha(s) restante(s) serão incluídas na planilha final
                              baixada.
                            </td>
                          </tr>
                        )}
                      </>
                    ) : (
                      <tr className="bg-emerald-50">
                        {sliceCells.map((cell) => {
                          if (cell.isMergedSlave) return null;
                          const maxAllowedSpan = visibleColCount - (cell.col - 1);
                          const colSpan = Math.min(cell.colSpan, maxAllowedSpan);
                          const colBinding = tb.columnBindings[cell.col];
                          const hasCol = Boolean(
                            colBinding && colBinding.keys.some((k) => k !== 'ignore')
                          );
                          const isSelected = selectedTarget?.address === cell.address;
                          const cellTarget: SelectedTemplateTarget = {
                            address: cell.address,
                            locationLabel: `Aba "${sheet.sheetName}" · Célula ${cell.colLetter}${cell.row}`,
                            originalText: cell.text,
                            tableId: sheet.tableId,
                            rowIndex: cell.row,
                            colIndex: cell.col,
                          };

                          return (
                            <td
                              key={cell.address}
                              colSpan={colSpan > 1 ? colSpan : undefined}
                              data-tpl-field="true"
                              data-tpl-addr={cell.address}
                              onClick={(e) => handleTargetClick(cellTarget, e)}
                              className={`group border border-emerald-400 px-2 py-2 align-top cursor-pointer transition-colors ${
                                isSelected
                                  ? 'template-field-blink bg-blue-100'
                                  : 'hover:bg-emerald-100'
                              }`}
                            >
                              {hasCol && colBinding ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-400 text-emerald-950 text-[13px] font-semibold leading-snug">
                                  {formatColumnKeysLabel(colBinding, tb.rowMode)}
                                </span>
                              ) : (
                                <span className="text-[13px] text-slate-600">
                                  {getEffectiveText(cell.address, cell.text) || (
                                    <span className="opacity-0 group-hover:opacity-100 inline-flex items-center gap-0.5 text-[#1D4ED8] font-semibold">
                                      <Plus className="w-3.5 h-3.5" /> Escolher
                                    </span>
                                  )}
                                </span>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    )}
                  </React.Fragment>
                );
              }

              return (
                <tr key={`${sheet.tableId}-r-${excelRowNum}`}>
                  {rowCells.slice(0, visibleColCount).map((cell: VisualXlsxCell) => {
                    if (cell.isMergedSlave) return null;
                    const maxColSpan = visibleColCount - (cell.col - 1);
                    const colSpan = Math.min(cell.colSpan, maxColSpan);
                    const maxRowSpan = xlsxUsedBounds.maxRow - rIdx;
                    const rowSpan = Math.min(cell.rowSpan, maxRowSpan);
                    const scalarBinding = mapping.scalarBindings[cell.address];
                    const spot = spotByAddress.get(cell.address);
                    const effectiveText = getEffectiveText(cell.address, cell.text);
                    const isSelected = selectedTarget?.address === cell.address;
                    const isFlashed = Boolean(spot && flashedAnchorId === spot.anchorId);
                    const isDarkBg = !scalarBinding && !isSelected && isDarkHexColor(cell.fillHex);
                    const displayStaticText = previewContext
                      ? interpolateInlineTags(effectiveText, previewContext)
                      : effectiveText;
                    const cellTarget: SelectedTemplateTarget = {
                      address: cell.address,
                      locationLabel: `Aba "${sheet.sheetName}" · Célula ${cell.colLetter}${cell.row}`,
                      originalText: cell.text,
                      tableId: sheet.tableId,
                      rowIndex: cell.row,
                      colIndex: cell.col,
                    };

                    return (
                      <td
                        key={cell.address}
                        data-tpl-anchor={spot?.anchorId}
                        data-tpl-field="true"
                        data-tpl-addr={cell.address}
                        colSpan={colSpan > 1 ? colSpan : undefined}
                        rowSpan={rowSpan > 1 ? rowSpan : undefined}
                        style={
                          cell.fillHex && !scalarBinding && !isSelected
                            ? { backgroundColor: cell.fillHex }
                            : undefined
                        }
                        onClick={(e) => handleTargetClick(cellTarget, e)}
                        className={`group relative border border-slate-400 px-2 py-1.5 align-top break-words cursor-pointer transition-colors ${
                          isSelected
                            ? 'template-field-blink bg-blue-100'
                            : isFlashed
                            ? 'bg-amber-100 ring-4 ring-inset ring-[#1D4ED8]'
                            : scalarBinding
                            ? 'bg-amber-50/90 ring-2 ring-inset ring-amber-400 hover:bg-amber-100/90'
                            : 'hover:bg-blue-50/40'
                        } ${
                          cell.align === 'center'
                            ? 'text-center'
                            : cell.align === 'right'
                            ? 'text-right'
                            : 'text-left'
                        } ${cell.isBold ? 'font-bold' : ''} ${
                          isDarkBg ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {spot && (
                          <span className="absolute -top-2.5 -right-2 z-10 pointer-events-none">
                            {renderBadge(spot.badge, 'scalar')}
                          </span>
                        )}

                        {scalarBinding ? (
                          <div className={spot ? 'pr-4' : ''}>
                            {renderScalarContent(effectiveText, scalarBinding, spot)}
                          </div>
                        ) : displayStaticText ? (
                          <span className="whitespace-pre-line">{displayStaticText}</span>
                        ) : (
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center justify-center w-full text-[13px] font-semibold text-[#1D4ED8] min-h-[18px]">
                            <Plus className="w-3.5 h-3.5" />
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const scalarWord = scalarCount === 1 ? '1 campo' : `${scalarCount} campos`;
  const tableWord = tableCount === 1 ? '1 tabela' : `${tableCount} tabelas`;
  const summaryHeading =
    scalarCount > 0 && tableCount > 0
      ? `O sistema encontrou ${scalarWord} e ${tableWord} para preencher`
      : scalarCount > 0
      ? `O sistema encontrou ${scalarWord} para preencher`
      : tableCount > 0
      ? `O sistema encontrou ${tableWord} para preencher`
      : 'Nenhum campo encontrado automaticamente';

  const visibleSpots = showAllSpots ? spots : spots.slice(0, MAX_VISIBLE_SPOTS);
  const hiddenSpotsCount = Math.max(0, spots.length - visibleSpots.length);

  return (
    <div className="min-w-0 flex flex-col">
      {/* Faixa informando de onde vêm os dados do currículo */}
      {previewContext ? (
        <div className="px-4 py-3 bg-[var(--accent-soft)] border-b border-[var(--accent-border)] flex flex-wrap items-center gap-x-2 gap-y-1 text-[15px] text-[var(--accent-strong)]">
          <Sparkles className="w-5 h-5 shrink-0 text-[var(--accent)]" />
          <span>
            Preenchendo com:{' '}
            <strong>
              {yearLabel === '2027' ? 'Currículo Priorizado 2027' : `Escopo ${yearLabel}`}
            </strong>{' '}
            · {previewContext.scalars.disciplina} · {previewContext.scalars.serie} ·{' '}
            {activePeriodicity === 'semestral'
              ? previewContext.scalars.semestre
              : previewContext.scalars.bimestre}
          </span>
        </div>
      ) : (
        <div className="m-4 p-4 ui-notice flex items-start gap-3 text-[15px]">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[var(--warn-ink)]" />
          <span>
            Selecione a disciplina e pelo menos uma aula no painel ao lado para visualizar o
            preenchimento diretamente na sua página.
          </span>
        </div>
      )}

      {/* Abas de planilha para arquivos Excel com mais de uma aba */}
      {model.fileType === 'xlsx' && (model.xlsxSheets || []).length > 1 && (
        <div className="px-4 py-2.5 bg-[var(--bg-inset)] border-b border-[var(--border-subtle)] flex items-center gap-2 overflow-x-auto atelier-scroll">
          {(model.xlsxSheets || []).map((s, idx) => (
            <button
              key={s.tableId}
              type="button"
              onClick={() => onChangeSheetIdx(idx)}
              className={`ui-btn shrink-0 ${
                idx === safeSheetIdx ? 'ui-btn-success' : 'ui-btn-secondary'
              }`}
            >
              {s.sheetName}
            </button>
          ))}
        </div>
      )}

      {/* Legenda clicável dos campos e tabelas detectados */}
      <div className="px-4 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-card)] space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <p className="text-[16px] font-bold text-[var(--ink-primary)] leading-snug">
            {summaryHeading}
          </p>
          <div
            role="group"
            aria-label="O que mostrar dentro dos campos destacados"
            className="ui-seg shrink-0 w-full md:w-auto"
          >
            <button
              type="button"
              aria-pressed={displayMode === 'data'}
              onClick={() => setDisplayMode('data')}
              className="whitespace-nowrap px-3.5 text-[14px]"
            >
              Dados de {yearLabel}
            </button>
            <button
              type="button"
              aria-pressed={displayMode === 'labels'}
              onClick={() => setDisplayMode('labels')}
              className="whitespace-nowrap px-3.5 text-[14px]"
            >
              Onde entra cada dado
            </button>
          </div>
        </div>

        {spots.length > 0 ? (
          <>
            <div className="flex flex-wrap gap-2">
              {visibleSpots.map((spot) => {
                const isSelected = selectedTarget?.address === spot.target.address;
                return (
                  <button
                    key={spot.anchorId}
                    type="button"
                    data-tpl-spot-btn="true"
                    onClick={() => handleJumpToSpot(spot)}
                    className={`min-h-[44px] max-w-full inline-flex items-center gap-2.5 px-3 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-inset)]'
                    }`}
                  >
                    {renderBadge(spot.badge, spot.kind)}
                    <span className="min-w-0 leading-tight">
                      <span className="block text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                        {spot.label}
                      </span>
                      <span className="block text-[13px] text-[var(--ink-muted)] truncate max-w-[230px]">
                        {spot.previewText}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {spots.length > MAX_VISIBLE_SPOTS && (
              <button
                type="button"
                onClick={() => setShowAllSpots((prev) => !prev)}
                className="min-h-[44px] px-2 text-[14px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                {showAllSpots
                  ? 'Mostrar menos itens'
                  : `Ver todos os ${spots.length} (+${hiddenSpotsCount})`}
              </button>
            )}
          </>
        ) : (
          <p className="text-[15px] text-[var(--ink-secondary)] leading-relaxed">
            Nenhum campo foi identificado automaticamente neste arquivo. Clique em qualquer espaço
            vazio da sua página abaixo para escolher o que entra nele.
          </p>
        )}
      </div>

      {/* Superfície da folha fiel ao documento */}
      <div
        ref={viewportRef}
        className="w-full min-w-0 overflow-x-auto atelier-scroll atelier-drafting-mat p-3 sm:p-6"
      >
        {model.fileType === 'docx' ? renderDocxPage() : renderXlsxPage()}
      </div>

      {/* Menu suspenso de sugestões ancorado fora do container com CSS zoom */}
      {popoverState && (() => {
        const popTarget = popoverState.target;
        const winW = typeof window !== 'undefined' ? window.innerWidth : 1200;
        const winH = typeof window !== 'undefined' ? window.innerHeight : 800;
        const popW = Math.min(360, Math.max(260, winW - 24));
        const maxPopH = Math.min(440, Math.max(260, Math.round(winH * 0.65)));

        const idealLeft = popoverState.rect.left + popoverState.rect.width / 2 - popW / 2;
        const leftPx = Math.max(12, Math.min(winW - popW - 12, Math.round(idealLeft)));

        const spaceBelow = winH - popoverState.rect.bottom - 16;
        const spaceAbove = popoverState.rect.top - 16;
        const placeAbove = spaceBelow < 280 && spaceAbove > spaceBelow;
        const topPx = placeAbove
          ? Math.max(12, Math.round(popoverState.rect.top - Math.min(maxPopH, spaceAbove) - 8))
          : Math.max(12, Math.min(winH - 220, Math.round(popoverState.rect.bottom + 8)));

        const scalarBinding = mapping.scalarBindings[popTarget.address];
        const scalarFields = scalarBinding ? getScalarBindingFields(scalarBinding) : [];

        const tableBinding = popTarget.tableId ? mapping.tableBindings[popTarget.tableId] : undefined;
        const isRepeatingRow = Boolean(
          tableBinding &&
            popTarget.rowIndex !== undefined &&
            tableBinding.templateRowIndex === popTarget.rowIndex
        );
        const colBinding =
          isRepeatingRow && tableBinding && popTarget.colIndex !== undefined
            ? tableBinding.columnBindings[popTarget.colIndex]
            : undefined;
        const colKeys: TemplateColumnKey[] = colBinding
          ? colBinding.keys.filter((k) => k !== 'ignore')
          : [];
        const isInsideTable =
          popTarget.tableId !== undefined &&
          popTarget.rowIndex !== undefined &&
          popTarget.colIndex !== undefined;

        const rawRowMode: PlanPeriodicity = tableBinding?.rowMode || activePeriodicity;
        const effectiveRowMode: PlanPeriodicity = rawRowMode === 'bimestral' ? 'semanal' : rawRowMode;
        const sampleRows = previewContext
          ? getDatasetForPeriodicity(previewContext, effectiveRowMode)
          : [];
        const firstSampleRow = sampleRows[0];

        const q = popoverSearch
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
          .toLowerCase();
        const matchesQuery = (label: string, preview: string) => {
          if (!q) return true;
          const hay = `${label} ${preview}`
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase();
          return hay.includes(q);
        };

        const columnSuggestions = isInsideTable
          ? DRAGGABLE_BLOCKS.filter(
              (b) => b.kind === 'column' && b.category === effectiveRowMode
            )
              .map((b) => {
                const colKey = b.key as TemplateColumnKey;
                const previewVal = firstSampleRow
                  ? resolveColumnCellBindingValue({ keys: [colKey], separator: 'newline' }, firstSampleRow)
                  : '';
                return {
                  key: colKey,
                  label: b.label,
                  preview: previewVal ? truncatePreview(previewVal, 48) : 'Repete em cada linha da tabela',
                };
              })
              .filter((item) => matchesQuery(item.label, item.preview))
          : [];

        const scalarListRaw = [
          ...POPOVER_ID_SUGGESTIONS,
          ...(activePeriodicity === 'semestral' ? POPOVER_SEMESTER_SUGGESTIONS : []),
          ...POPOVER_SUMMARY_SUGGESTIONS,
        ];
        const idKeys = new Set(POPOVER_ID_SUGGESTIONS.map((i) => i.key));
        const filteredIdItems = scalarListRaw
          .filter((item) => idKeys.has(item.key))
          .map((item) => {
            const val = previewContext?.scalars[item.key] || '';
            return {
              ...item,
              preview: val ? truncatePreview(val, 48) : 'Sem prévia disponível',
            };
          })
          .filter((item) => matchesQuery(item.label, item.preview));

        const filteredSummaryItems = scalarListRaw
          .filter((item) => !idKeys.has(item.key))
          .map((item) => {
            const val = previewContext?.scalars[item.key] || '';
            return {
              ...item,
              preview: val ? truncatePreview(val, 48) : 'Sem prévia disponível',
            };
          })
          .filter((item) => matchesQuery(item.label, item.preview));

        return (
          <div
            ref={popoverRef}
            role="dialog"
            aria-label="Sugestões de preenchimento do campo"
            style={{
              position: 'fixed',
              top: `${topPx}px`,
              left: `${leftPx}px`,
              width: `${popW}px`,
              maxHeight: `${maxPopH}px`,
              zIndex: 60,
            }}
            className="flex flex-col rounded-xl border-2 border-[var(--accent)] bg-[var(--bg-card)] shadow-2xl overflow-hidden text-[var(--ink-primary)]"
          >
            {/* Cabeçalho */}
            <div className="px-4 py-3 bg-[var(--accent-soft)] border-b border-[var(--accent-border)] flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <p className="text-[15px] font-bold text-[var(--accent-strong)] leading-snug">
                  O que entra neste campo?
                </p>
                <p className="text-[13px] text-[var(--ink-secondary)] truncate">
                  {popTarget.locationLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPopoverState(null)}
                className="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-lg text-[var(--ink-secondary)] hover:bg-[var(--bg-card)] hover:text-[var(--ink-primary)] cursor-pointer shrink-0"
                aria-label="Fechar sugestões"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Chips vinculados + busca */}
            <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] space-y-2 shrink-0 bg-[var(--bg-card)]">
              {(scalarFields.length > 0 || colKeys.length > 0) && (
                <div className="flex flex-wrap gap-1.5">
                  {colKeys.map((ck, idx) => (
                    <button
                      key={`col-chip-${ck}-${idx}`}
                      type="button"
                      onClick={() => {
                        if (popTarget.tableId && popTarget.colIndex !== undefined) {
                          onRemoveTableColumnTag(popTarget.tableId, popTarget.colIndex, idx);
                        }
                      }}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-[var(--success-soft)] border border-[var(--success-border)] text-[13px] font-semibold text-[var(--success-strong)] cursor-pointer hover:opacity-85"
                      title="Clique para remover"
                    >
                      <span>{findColumnBlockDef(ck, effectiveRowMode).label}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ))}
                  {scalarFields.map((sk, idx) => (
                    <button
                      key={`sc-chip-${sk}-${idx}`}
                      type="button"
                      onClick={() => onRemoveScalarTag(popTarget.address, idx)}
                      className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-border)] text-[13px] font-semibold text-[var(--accent-strong)] cursor-pointer hover:opacity-85"
                      title="Clique para remover"
                    >
                      <span>{findScalarBlockDef(sk).label}</span>
                      <X className="w-3.5 h-3.5" />
                    </button>
                  ))}
                </div>
              )}

              <div className="relative">
                <Search className="w-4 h-4 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={popoverSearch}
                  onChange={(e) => setPopoverSearch(e.target.value)}
                  placeholder="Filtrar sugestão…"
                  aria-label="Filtrar sugestão"
                  className="ui-input min-h-[40px] py-1.5 pl-9 pr-3 text-[14px]"
                />
              </div>
            </div>

            {/* Lista rolável de sugestões */}
            <div className="overflow-y-auto atelier-scroll divide-y divide-[var(--border-subtle)] flex-1">
              {columnSuggestions.length > 0 && (
                <div className="py-1.5">
                  <p className="px-3.5 py-1.5 text-[13px] font-bold uppercase tracking-wide text-[var(--success)]">
                    Colunas da tabela ({PLAN_PERIODICITY_META[effectiveRowMode].label})
                  </p>
                  {columnSuggestions.map((item) => {
                    const existingIdx = colKeys.indexOf(item.key);
                    const isChecked = existingIdx >= 0;
                    return (
                      <button
                        key={`pop-col-${item.key}`}
                        type="button"
                        onClick={() => {
                          if (!popTarget.tableId || popTarget.rowIndex === undefined || popTarget.colIndex === undefined) {
                            return;
                          }
                          if (isChecked) {
                            onRemoveTableColumnTag(popTarget.tableId, popTarget.colIndex, existingIdx);
                          } else {
                            onDropTableColumn(
                              popTarget.tableId,
                              popTarget.rowIndex,
                              popTarget.colIndex,
                              item.key,
                              effectiveRowMode
                            );
                          }
                        }}
                        className={`w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[var(--success-soft)]'
                            : 'hover:bg-[var(--bg-inset)]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                            {item.label}
                          </span>
                          <span className="block text-[13px] text-[var(--ink-muted)] truncate">
                            {item.preview}
                          </span>
                        </span>
                        {isChecked && (
                          <Check className="w-5 h-5 text-[var(--success)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredIdItems.length > 0 && (
                <div className="py-1.5">
                  <p className="px-3.5 py-1.5 text-[13px] font-bold uppercase tracking-wide text-[var(--accent)]">
                    Identificação do plano
                  </p>
                  {filteredIdItems.map((item) => {
                    const existingIdx = scalarFields.indexOf(item.key);
                    const isChecked = existingIdx >= 0;
                    return (
                      <button
                        key={`pop-id-${item.key}`}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            onRemoveScalarTag(popTarget.address, existingIdx);
                          } else {
                            onDropScalar(popTarget.address, item.key);
                          }
                        }}
                        className={`w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[var(--accent-soft)]'
                            : 'hover:bg-[var(--bg-inset)]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                            {item.label}
                          </span>
                          <span className="block text-[13px] text-[var(--ink-muted)] truncate">
                            {item.preview}
                          </span>
                        </span>
                        {isChecked && (
                          <Check className="w-5 h-5 text-[var(--accent)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {filteredSummaryItems.length > 0 && (
                <div className="py-1.5">
                  <p className="px-3.5 py-1.5 text-[13px] font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
                    Resumos pedagógicos e datas
                  </p>
                  {filteredSummaryItems.map((item) => {
                    const existingIdx = scalarFields.indexOf(item.key);
                    const isChecked = existingIdx >= 0;
                    return (
                      <button
                        key={`pop-sum-${item.key}`}
                        type="button"
                        onClick={() => {
                          if (isChecked) {
                            onRemoveScalarTag(popTarget.address, existingIdx);
                          } else {
                            onDropScalar(popTarget.address, item.key);
                          }
                        }}
                        className={`w-full min-h-[44px] px-3.5 py-2 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors ${
                          isChecked
                            ? 'bg-[var(--accent-soft)]'
                            : 'hover:bg-[var(--bg-inset)]'
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block text-[14px] font-semibold text-[var(--ink-primary)] truncate">
                            {item.label}
                          </span>
                          <span className="block text-[13px] text-[var(--ink-muted)] truncate">
                            {item.preview}
                          </span>
                        </span>
                        {isChecked && (
                          <Check className="w-5 h-5 text-[var(--accent)] shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {columnSuggestions.length === 0 &&
                filteredIdItems.length === 0 &&
                filteredSummaryItems.length === 0 && (
                  <p className="px-4 py-6 text-center text-[14px] text-[var(--ink-muted)]">
                    Nenhuma sugestão encontrada para &ldquo;{popoverSearch}&rdquo;.
                  </p>
                )}
            </div>

            {/* Rodapé */}
            <div className="px-3.5 py-2.5 bg-[var(--bg-inset)] border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setPopoverState(null);
                  onOpenFullInspector?.();
                }}
                className="min-h-[44px] px-2 text-[14px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                Mais opções / texto livre
              </button>
              <button
                type="button"
                onClick={() => setPopoverState(null)}
                className="ui-btn ui-btn-primary px-4"
              >
                Concluir
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
